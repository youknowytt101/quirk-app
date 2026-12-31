/**
 * 【本版新增】统一的错误分类（BACKEND_INTEGRATION_PLAN A-5）。
 *
 * 页面以后按 kind 决定文案和行为（无网络 / 超时可重试、无权限、冲突、校验失败……），不用再认各数据源自己的错误类：
 * - api 数据源的 ApiError（网络层，api/apiError）
 * - 超时的 RequestTimeoutError（按 name 'TimeoutError' 认）
 * 页面现有的 catch 不用改（它们只显示固定文案）；需要细化时 `toAppError(e).kind` 判断即可。
 *
 * GraphQL 错误码（extensions.code）按自有后端约定分类：UNAUTHENTICATED / AUTHENTICATION → auth，FORBIDDEN → forbidden，
 * NOT_FOUND → notFound，CONFLICT / ALREADY_EXISTS → conflict，BAD_USER_INPUT / VALIDATION → validation（extensions.field 给字段），
 * RATE_LIMITED → rateLimited，MAINTENANCE → maintenance，其余 → server。码表待后端定稿时再核对（待确认）。
 * extensions.detail（业务细分）原样放进 detail。
 * 纯函数、不依赖原生模块，便于 node 单测。
 */
import { ApiError } from './api/apiError';

export type AppErrorKind =
  'network' | 'timeout' | 'auth' | 'forbidden' | 'notFound' | 'conflict' | 'validation' | 'rateLimited' | 'maintenance' | 'server' | 'notSupported';

/** 这些类型的失败值得「重试」按钮 */
const RETRYABLE: ReadonlySet<AppErrorKind> = new Set(['network', 'timeout', 'rateLimited', 'maintenance', 'server']);

export class AppError extends Error {
  readonly kind: AppErrorKind;
  /** 服务端的错误码（GraphQL extensions.code、业务错误名）；没有就不给 */
  readonly code?: string;
  /** 校验失败时出错的字段 */
  readonly field?: string;
  /** 业务细分（GraphQL extensions.detail） */
  readonly detail?: string;
  readonly retryable: boolean;
  readonly cause?: unknown;

  constructor(kind: AppErrorKind, message: string, options: { code?: string; field?: string; detail?: string; cause?: unknown; retryable?: boolean } = {}) {
    super(message);
    this.name = 'AppError';
    this.kind = kind;
    this.code = options.code;
    this.field = options.field;
    this.detail = options.detail;
    this.cause = options.cause;
    this.retryable = options.retryable ?? RETRYABLE.has(kind);
  }
}

const GRAPHQL_CODE_KINDS: Record<string, AppErrorKind> = {
  UNAUTHENTICATED: 'auth',
  AUTHENTICATION: 'auth',
  FORBIDDEN: 'forbidden',
  NOT_FOUND: 'notFound',
  CONFLICT: 'conflict',
  ALREADY_EXISTS: 'conflict',
  BAD_USER_INPUT: 'validation',
  VALIDATION: 'validation',
  RATE_LIMITED: 'rateLimited',
  MAINTENANCE: 'maintenance',
};

function kindOfStatus(status: number): AppErrorKind {
  if (status === 401) return 'auth';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'notFound';
  if (status === 409) return 'conflict';
  if (status === 400 || status === 422) return 'validation';
  if (status === 429) return 'rateLimited';
  if (status === 503) return 'maintenance';
  return 'server';
}

function fromApiError(e: ApiError): AppError {
  switch (e.kind) {
    case 'network':
      return new AppError('network', e.message, { cause: e });
    case 'timeout':
      return new AppError('timeout', e.message, { cause: e });
    case 'unauthenticated':
      return new AppError('auth', e.message, { cause: e, code: e.graphQLErrors[0]?.extensions?.code });
    // 游客写操作本地拦下（登录页已弹出），不重试
    case 'login-required':
      return new AppError('auth', e.message, { cause: e, code: 'LOGIN_REQUIRED' });
    case 'not-supported':
      return new AppError('notSupported', e.message, { cause: e });
    case 'http':
      return new AppError(e.status != null ? kindOfStatus(e.status) : 'server', e.message, { cause: e });
    case 'graphql': {
      const first = e.graphQLErrors[0];
      const code = typeof first?.extensions?.code === 'string' ? first.extensions.code : undefined;
      const field = typeof first?.extensions?.field === 'string' ? (first.extensions.field as string) : undefined;
      const detail = typeof first?.extensions?.detail === 'string' ? (first.extensions.detail as string) : undefined;
      // 没有错误码（例如结果为空）当服务端错误，但不建议自动重试
      const kind = code != null ? (GRAPHQL_CODE_KINDS[code] ?? 'server') : 'server';
      return new AppError(kind, e.message, { cause: e, code, field, detail, retryable: code != null && RETRYABLE.has(kind) });
    }
  }
}

/** 任意抛出来的东西 → AppError */
export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (error instanceof ApiError) return fromApiError(error);
  if (error instanceof Error) {
    if (error.name === 'TimeoutError') return new AppError('timeout', error.message, { cause: error });
    if (error.name === 'AbortError') return new AppError('network', error.message, { cause: error, retryable: false });
    return new AppError('server', error.message, { cause: error, retryable: false });
  }
  return new AppError('server', 'Unknown error', { cause: error, retryable: false });
}
