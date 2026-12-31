/** 隐藏 30 天 / 屏蔽 / 取消一个作者（2026-12-23，服务端 modules/access/mutes.ts）：单向，只影响自己的信息流 */
import { SetUserMuteDocument } from '../api/documents';
import { gql } from '../api/graphqlClient';
import type { AuthorMute } from '../models/timeline';
import { trackMute } from '../state/relationships';

export async function setAuthorMute(userId: string, mute: AuthorMute): Promise<void> {
  await trackMute(userId, mute, () => gql(SetUserMuteDocument, { input: { userToMuteId: userId, state: mute } }));
}
