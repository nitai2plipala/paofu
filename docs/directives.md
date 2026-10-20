# 指令语法

paofu 的所有模板语法以 HTML 注释 `<!-- ... -->` 形式书写。

这是核心设计：浏览器直接打开 `.html` 文件时，注释不会渲染，UI 不被破坏。
所以每个模板本身就是一份合法、可预览的 HTML。

所有指令注释以 `@` 开头，与普通注释区分开。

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
<!-- @endif -->
```

## 列表循环

```html
<ul>
  <!-- @for item in items -->
  <li><!-- @text item.name --></li>
  <!-- @endfor -->
</ul>
```

## 组件嵌套

```html
<!-- @component name="card" title="标题" -->
  <!-- @slot name="body" -->
    <p>插槽内容</p>
  <!-- @endslot -->
<!-- @endcomponent -->
```

## 属性绑定

```html
<a <!-- @bind:href="user.url" -->>个人主页</a>
```

## 自定义指令

```ts
import { registerDirective } from "@paofu2/core";

registerDirective({
  type: "text",
  match(raw) {
    return raw.trim().startsWith("@my-text");
  },
  parse(raw, start, end) {
    // ...
  },
});
```
