# 本版自己补的 R8 keep 规则（plugins/withReleaseMinify.js 在 prebuild 时追加到 android/app/proguard-rules.pro）。
# 只有 release 包实测崩了、确认是 R8 删掉 / 改名了反射用到的类时才往这里加，每条写明原因。
