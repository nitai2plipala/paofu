# 指令语法

paofu 的所有模板语法以 HTML 注释 `<!-- ... -->` 形式书写。

这是核心设计：浏览器直接打开 `.html` 文件时，注释不会渲染，UI 不被破坏。
所以每个模板本身就是一份合法、可预览的 HTML。

所有指令注释以 `@` 开头，与普通注释区分开。**指令可以写在模板的任意位置**：
行内、行首、行尾都可以，注释前后允许有文字或标签，例如 `<h1><!-- @text title --></h1>`。
唯一的约束在注释内部——只允许“指令 + 参数”；写错的指令（如 `@textual`、空的 `@text`、
未闭合的块）会原样输出，不会破坏页面。

## 文本插值

```html
<h1><!-- @text title --></h1>
<p>用户名：<!-- @text user.name --></p>
```

`@text` 后的表达式会在渲染数据中求值，HTML 转义后输出，防止 XSS。

## 原样输出（不转义）

```html
<div><!-- @raw content --></div>
```

需要直接输出富文本时使用 `@raw`。

## 条件渲染

```html
<!-- @if user.isAdmin -->
  <button>管理后台</button>
<!-- @else-if user.isEditor -->
  <button>编辑后台</button>
<!-- @else -->
  <p>普通用户</p>
<!-- @end -->
```

跨段指令统一用 `<!-- @end -->` 结束；也可写 `<!-- @end if -->` / `<!-- @end for -->` 方便阅读。
不要使用 `@endif` / `@endfor`，它们不是指令。

上面的例子里，`@if` / `@else` / `@end` 各自独占一行。当控制流指令（`if` / `else-if` /
`else` / `for` / `end`）独占一行时，该行的缩进和换行会被整体吞掉，不会在输出里留下空行。
如果写在行内（前后有其他文字或标签），则按原样处理、不做吞行：
`<ul><!-- @for item in items --><li>...</li><!-- @end --></ul>` 这种紧凑写法完全有效。
`text` / `raw` / `bind` / `component` / `slot` 不受此规则影响，它们所在行的空白保持原样。

## 列表循环

```html
<ul>
  <!-- @for item in items -->
  <li><!-- @text item.name --></li>
  <!-- @end -->
</ul>
```

也支持带索引的写法：`<!-- @for (item, index) in items -->`。

## 组件与插槽

```html
<!-- 调用组件：name 用于查找组件，其余属性作为 props 传入 -->
<!-- @component name="card" title="欢迎" -->

<!-- 组件内部：用 @slot 占位 -->
<div class="card">
  <h3><!-- @text title --></h3>
  <section><!-- @slot name="body" --></section>
</div>
```

`@component` 和 `@slot` 都是单行指令，不要写 `@endcomponent` / `@endslot`（这些标记不存在）。

props 是调用处写在 `@component` 上的普通字符串属性，会覆盖同名的父数据。插槽内容通过渲染数据的 `slots` 传入：

```ts
render(source, {
  title: "父级标题",
  slots: { body: "<p>插槽内容</p>" },
});
```

## 扩展数据绑定

```html
<a><!-- @bind:href="user.url" --><!-- @text user.name --></a>
```

paofu 不在 DOM 属性内部工作。`@bind:key="expr"` 会求值 `expr`，并把结果写入
渲染数据的 `$bind` 对象，例如 `$bind.href`。它供自定义指令、组件或后续表达式读取，
不会修改标签属性。

```html
<!-- @text $bind.href -->
```

## 自定义指令

```ts
import { registerDirective, compileExpression } from "@paofu2/core";

registerDirective({
  type: "upper",
  match: (raw) => raw.trim().startsWith("@upper "),
  parse(raw, start, end) {
    return {
      raw,
      expression: raw.trim().slice("@upper ".length),
      start,
      end,
    };
  },
  // 常规运行时路径
  compile(directive) {
    const evaluator = compileExpression(directive.expression ?? "");
    return (ctx) => String(evaluator(ctx) ?? "").toUpperCase();
  },
  // Vite 预编译路径（构建期生成代码，运行时零编译）
  compileCode(directive, dataExpr) {
    return `__out += String(__paofu_get(${dataExpr}, ${JSON.stringify(
      directive.expression,
    )})).toUpperCase();`;
  },
});
```

在 Vite 中也可通过 `paofuPlugin({ directives: [...] })` 注册，供构建期使用。
