// 本版自有。iOS 的连续曲率圆角（规则见 src/theme/radius.ts、DESIGN.md「圆角」）：
// RN 在 iOS 上要写 borderCurve: 'continuous' 才画连续曲率，缺省是普通圆弧。业务代码只写 borderRadius，
// 这里在编译时给 src/ 下每个写了圆角的样式对象补上，只在 iOS 构建里启用（babel.config.js）。
/* global module */
const RADIUS = /^border(?:(?:Top|Bottom)(?:Left|Right|Start|End)|(?:Start|End)(?:Start|End))?Radius$/;

module.exports = function continuousCorners({ types: t }) {
  const nameOf = (p) => {
    if (!t.isObjectProperty(p) || p.computed) return null;
    return t.isIdentifier(p.key) ? p.key.name : t.isStringLiteral(p.key) ? p.key.value : null;
  };
  return {
    name: 'quirk-continuous-corners',
    visitor: {
      ObjectExpression({ node }) {
        // 值是对象的不是样式（主题里的 borderRadius: { sm, md … }）
        const rounded = node.properties.some((p) => RADIUS.test(nameOf(p) ?? '') && !t.isObjectExpression(p.value));
        if (!rounded || node.properties.some((p) => nameOf(p) === 'borderCurve')) return;
        node.properties.push(t.objectProperty(t.identifier('borderCurve'), t.stringLiteral('continuous')));
      },
    },
  };
};
