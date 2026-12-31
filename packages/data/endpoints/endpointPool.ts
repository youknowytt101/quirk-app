/**
 * 【本版新增】地址池（基础设施优化议案 C-01 第 1 期，设计见 docs/C01_ENDPOINT_FAILOVER_DESIGN.md 第 3.1 / 3.2 节）。
 *
 * 一个池子管一类地址（API 或媒体）：池子第一个是主地址（服务端下发的 URL 用的就是它），其余是备用。
 * - current()：当前在用的地址；冷启动先用上次探测成功的（持久化），没有就用主地址
 * - race()：并发探测，上次成功的先发，其余晚 staggerMs 再发；第一个通的胜出并切过去。全不通就不动
 * - reportFailure() / reportSuccess()：网络层失败（连不上、超时、TLS、代理 52x）计数，连续 failureThreshold 次 →
 *   当前地址记坏 badForMs → 重新竞速（坏地址最后才试）。HTTP 4xx / GraphQL 错误不算失败（地址是通的）
 * - settled()：正在竞速就等它跑完（请求方先等再取 current，免得冷启动第一批请求打到已经坏了的地址上）
 * - 只有一个地址时什么都不做（current 恒为主地址，不探测）
 *
 * 纯逻辑：探测函数、时钟、存储都由调用方注入（config 层接 nitro-fetch 和 MMKV，单测接假的）。
 */

export type ProbeFn = (origin: string, signal: AbortSignal) => Promise<boolean>;

export type PoolStorage = {
  getString: (key: string) => string | undefined;
  set: (key: string, value: string) => void;
};

export type EndpointPoolOptions = {
  /** 存储键（同一存储里区分 api / media） */
  name: string;
  /** 第一个是主地址；去重、去空 */
  urls: readonly string[];
  probe: ProbeFn;
  storage?: PoolStorage | null;
  now?: () => number;
  /** 单个探测超时 */
  probeTimeoutMs?: number;
  /** 上次成功的先发，其余晚这么久再发（正常情况一个请求就定了，省流量） */
  staggerMs?: number;
  failureThreshold?: number;
  badForMs?: number;
};

type Listener = (url: string) => void;

export class EndpointPool {
  readonly name: string;
  readonly urls: readonly string[];
  private readonly probe: ProbeFn;
  private readonly storage: PoolStorage | null;
  private readonly now: () => number;
  private readonly probeTimeoutMs: number;
  private readonly staggerMs: number;
  private readonly failureThreshold: number;
  private readonly badForMs: number;

  private currentUrl: string;
  private failures = 0;
  private readonly badUntil = new Map<string, number>();
  private racing: Promise<string | null> | null = null;
  private readonly listeners = new Set<Listener>();

  constructor(options: EndpointPoolOptions) {
    const urls = [...new Set(options.urls.map((u) => u.trim().replace(/\/+$/, '')).filter(Boolean))];
    if (urls.length === 0) throw new Error(`地址池 ${options.name} 是空的`);
    this.name = options.name;
    this.urls = urls;
    this.probe = options.probe;
    this.storage = options.storage ?? null;
    this.now = options.now ?? Date.now;
    this.probeTimeoutMs = options.probeTimeoutMs ?? 3000;
    this.staggerMs = options.staggerMs ?? 300;
    this.failureThreshold = options.failureThreshold ?? 3;
    this.badForMs = options.badForMs ?? 5 * 60 * 1000;
    const saved = this.storage?.getString(this.storageKey);
    this.currentUrl = saved != null && urls.includes(saved) ? saved : urls[0]!;
  }

  private get storageKey() {
    return `endpoint.${this.name}`;
  }

  get primary(): string {
    return this.urls[0]!;
  }

  get canSwitch(): boolean {
    return this.urls.length > 1;
  }

  current(): string {
    return this.currentUrl;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private switchTo(url: string) {
    this.failures = 0;
    if (url === this.currentUrl) return;
    this.currentUrl = url;
    this.storage?.set(this.storageKey, url);
    for (const listener of this.listeners) listener(url);
  }

  reportSuccess(url: string) {
    if (url === this.currentUrl) this.failures = 0;
  }

  /** 网络层失败。只算当前地址的（切换前发出的旧请求失败不再计） */
  reportFailure(url: string) {
    if (!this.canSwitch || url !== this.currentUrl) return;
    this.failures += 1;
    if (this.failures < this.failureThreshold) return;
    this.failures = 0;
    this.badUntil.set(url, this.now() + this.badForMs);
    void this.race();
  }

  /** 探测顺序：当前地址先（没坏的话），然后没坏的按池子顺序，坏的最后 */
  private order(): string[] {
    const now = this.now();
    const isBad = (u: string) => (this.badUntil.get(u) ?? 0) > now;
    const good = this.urls.filter((u) => !isBad(u));
    const bad = this.urls.filter(isBad);
    const first = good.includes(this.currentUrl) ? [this.currentUrl] : [];
    return [...first, ...good.filter((u) => u !== this.currentUrl), ...bad];
  }

  /** 正在竞速就等它结束（最多约 staggerMs × 地址数 + probeTimeoutMs）；没在竞速立即返回 */
  async settled(): Promise<void> {
    if (this.racing) await this.racing;
  }

  /** 竞速；同时只跑一轮。返回胜出的地址，全不通返回 null（当前地址不变） */
  race(): Promise<string | null> {
    if (!this.canSwitch) return Promise.resolve(this.currentUrl);
    this.racing ??= this.runRace().finally(() => {
      this.racing = null;
    });
    return this.racing;
  }

  private runRace(): Promise<string | null> {
    const order = this.order();
    const controllers: AbortController[] = [];
    const timers: ReturnType<typeof setTimeout>[] = [];
    return new Promise<string | null>((resolve) => {
      let pending = order.length;
      let done = false;
      const finish = (winner: string | null) => {
        if (done) return;
        done = true;
        for (const t of timers) clearTimeout(t);
        for (const c of controllers) c.abort();
        if (winner != null) {
          this.badUntil.delete(winner);
          this.switchTo(winner);
        }
        resolve(winner);
      };
      order.forEach((url, index) => {
        const start = () => {
          if (done) return;
          const controller = new AbortController();
          controllers.push(controller);
          const timer = setTimeout(() => controller.abort(), this.probeTimeoutMs);
          timers.push(timer);
          this.probe(url, controller.signal)
            .catch(() => false)
            .then((ok) => {
              clearTimeout(timer);
              if (ok) finish(url);
              else if (--pending === 0) finish(null);
            });
        };
        if (index === 0) start();
        else timers.push(setTimeout(start, this.staggerMs));
      });
    });
  }
}

/** `https://host[:port]/path` → `https://host[:port]`（RN 的 URL 不全，不用 new URL） */
export function originOf(url: string): string {
  const m = /^(https?:\/\/[^/?#]+)/i.exec(url);
  return m ? m[1]! : url;
}

/** 把 url 的前缀 from 换成 to（只换整段 origin / 前缀，不误伤相似域名） */
export function replacePrefix(url: string, from: string, to: string): string {
  if (from === to) return url;
  if (url === from) return to;
  if (url.startsWith(from) && /[/?#]/.test(url.charAt(from.length))) return to + url.slice(from.length);
  return url;
}

/** 深拷贝改写对象里所有以 from 开头的字符串（媒体 URL 换域名用）；没有要改的就原样返回同一个引用 */
export function rewriteDeep<T>(value: T, from: string, to: string): T {
  if (from === to) return value;
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string') return replacePrefix(v, from, to);
    if (Array.isArray(v)) {
      let changed = false;
      const out = v.map((item) => {
        const next = walk(item);
        if (next !== item) changed = true;
        return next;
      });
      return changed ? out : v;
    }
    if (v != null && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype) {
      let out: Record<string, unknown> | null = null;
      for (const [key, item] of Object.entries(v)) {
        const next = walk(item);
        if (next !== item) {
          out ??= { ...(v as Record<string, unknown>) };
          out[key] = next;
        }
      }
      return out ?? v;
    }
    return v;
  };
  return walk(value) as T;
}
