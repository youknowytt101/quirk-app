/**
 * 【本版新增，2026-11-26】会话里的「我」（useSessionStore.user：设置页卡片、编辑资料的大头像等用）按服务端刷新。
 *
 * 会话摘要是登录时存下的快照，以前之后再也不更新：换设备 / 旧版本 / 后台改过头像，或者本地裁剪图被清掉，
 * 快照里就一直是「没头像」，设置页、编辑资料显示随机色默认头像（用户报的问题）；
 * 而且头像是签名 URL，12 ~ 24 小时就过期，快照里的旧 URL 过一天也加载不出来。
 * 所以：App 进主界面时、进设置 / 编辑资料时、换完头像后，都用 getMe 拉一次覆盖快照。
 * 同时只发一个请求；失败保持原样；拉回来时已换账号 / 登出就丢弃（session.updateUser 里判）。
 * 2026-11-27：force（换完头像后用）——在路上的请求可能是改之前发的，拿回来是旧头像，会把刚换的盖掉；
 * 这时不复用它、立刻另发一次，旧请求回来时结果不再写入（只有最后发的那次能写）。
 */
import { useFocusEffect } from '@react-navigation/native';
import { useCallback } from 'react';

import { repositories } from '@quirk/data';
import { useSessionStore } from '@quirk/data/state/session';

let inFlight: Promise<void> | null = null;
/** 每发一次加一；只有最后发的那次能写会话 */
let seq = 0;

function fetchOnce(): Promise<void> {
  const mySeq = ++seq;
  const promise = repositories.feed
    .getMe()
    .then((me) => {
      if (mySeq !== seq) return;
      const current = useSessionStore.getState().user;
      if (current == null || current.id !== me.id) return;
      useSessionStore.getState().updateUser({ ...current, ...me });
    })
    .catch(() => undefined)
    .finally(() => {
      if (inFlight === promise) inFlight = null;
    });
  inFlight = promise;
  return promise;
}

export function refreshSessionUser(opts: { force?: boolean } = {}): Promise<void> {
  const session = useSessionStore.getState();
  if (session.status !== 'signedIn' || session.user == null) return Promise.resolve();
  if (inFlight && !opts.force) return inFlight;
  return fetchOnce();
}

/** 页面聚焦时刷新一次（设置页、编辑资料页） */
export function useRefreshSessionUserOnFocus() {
  useFocusEffect(
    useCallback(() => {
      void refreshSessionUser();
    }, []),
  );
}
