/**
 * 推送令牌登记 / 注销（2026-12-08，参考版 m1566 的 RegisterPushNotificationToken / DeregisterPushNotificationToken）。
 * 调用方是 features/push/usePushNotifications（登录后登记）和设置页登出（注销）；服务端 server/src/graphql/pushSchema.ts。
 */
import { DeregisterPushNotificationTokenDocument, RegisterPushNotificationTokenDocument } from '../api/documents';
import { gql } from '../api/graphqlClient';

type Result = { pushNotificationToken: { register?: { success: boolean }; deregister?: { success: boolean } } };

/** locale：当前界面语言（推送文案按它出） */
export async function registerPushToken(token: string, locale: string): Promise<void> {
  await gql<Result>(RegisterPushNotificationTokenDocument, { input: { token, locale } });
}

export async function deregisterPushToken(token: string): Promise<void> {
  await gql<Result>(DeregisterPushNotificationTokenDocument, { input: { token } });
}
