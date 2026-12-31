/**
 * 前端全部 GraphQL Document 的唯一出口，按来源分三个文件（都是手改维护，不再生成）：
 * - reference.ts：契约起步对齐参考版的 Document（2026-12-05 前由参考版 Document 还原生成，之后手改；删功能时同步删）
 * - referenceInline.ts：参考版里写在组件内的小查询
 * - own.ts：本版自有后端的 Document（参考版没有的操作）
 * 服务端单测和持久化清单脚本按这三个文件名读原文（server/test/documents.ts），改文件名要同步改那边。
 */
export * from './reference';
export * from './referenceInline';
export * from './own';
