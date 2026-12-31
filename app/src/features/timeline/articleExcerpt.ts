/** 文章卡片上的正文开头：卡片数据的 text 是「标题 + 全文」（采集的前面还可能有推文自己的话），去掉开头那句标题，换行并成一段 */
export function articleExcerpt(title: string, text: string): string {
  const at = text.indexOf(title);
  const rest = at < 0 ? text : `${text.slice(0, at)}\n${text.slice(at + title.length)}`;
  return rest.replace(/\s+/g, ' ').trim();
}
