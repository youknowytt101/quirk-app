/** 聊天表情面板里的表情（系统自带的 emoji，不用图片）：表情和脸、手势、爱心、人和动物、吃喝、活动和物品 */
const GROUPS = [
  '😀 😃 😄 😁 😆 😅 🤣 😂 🙂 🙃 😉 😊 😇 🥰 😍 🤩 😘 😗 😚 😙 😋 😛 😜 🤪 😝 🤑 🤗 🤭 🤫 🤔 🤐 🤨 😐 😑 😶 😏 😒 🙄 😬 🤥 😌 😔 😪 🤤 😴 😷 🤒 🤕 🤢 🤮 🤧 🥵 🥶 🥴 😵 🤯 🤠 🥳 😎 🤓 🧐 😕 😟 🙁 😮 😯 😲 😳 🥺 😦 😧 😨 😰 😥 😢 😭 😱 😖 😣 😞 😓 😩 😫 🥱 😤 😡 😠 🤬 😈 👿 💀 💩 🤡 👻 👽 🤖',
  '👍 👎 👌 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ ✋ 🤚 🖐️ 👋 👏 🙌 👐 🤲 🤝 🙏 ✊ 👊 🤛 🤜 💪 ✍️ 💅 👀 👂 👃 👄',
  '❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 💕 💞 💓 💗 💖 💘 💝 💯 💢 💥 💫 💦 💤 🔥 ✨ 🌟 ⭐',
  '🙈 🙉 🙊 🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🐔 🐧 🐤 🦄 🐝 🦋 🐢 🐳 🐬 🌹 🌸 🌻 🌈 ☀️ 🌙 ⛅ 🌧️ ❄️',
  '🍎 🍉 🍓 🍑 🍋 🥑 🍔 🍟 🍕 🌭 🍜 🍣 🍙 🍦 🍰 🎂 🍫 🍿 ☕ 🍵 🧋 🍺 🍻 🥂 🍷',
  '🎉 🎊 🎁 🎈 🎄 🧧 🎵 🎶 🎤 🎧 🎮 🎬 🎨 📷 ⚽ 🏀 🏆 🚗 ✈️ 🚀 🏠 💻 📱 💡 💰 💎 ⏰ 📌 ✅ ❌ ❓ ❗',
];
export const CHAT_EMOJIS: string[] = GROUPS.flatMap((g) => g.split(' '));

/** 光标前面删一个字该删到哪：一整个表情（可能由几个字符组成）或一个字 */
export function deleteBefore(text: string, cursor: number): number {
  if (cursor <= 0) return 0;
  const before = text.slice(0, cursor);
  const emoji = CHAT_EMOJIS.reduce((best, e) => (e.length > best.length && before.endsWith(e) ? e : best), '');
  if (emoji) return cursor - emoji.length;
  return cursor - (Array.from(before.slice(-2)).at(-1)?.length ?? 1);
}
