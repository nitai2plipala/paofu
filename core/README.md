# @paofu2/core

基于 HTML 注释指令的跨平台后端渲染模板引擎。模板就是合法 HTML，浏览器可直接打开预览；渲染内核只依赖 Web Standards，可直接运行在 Cloudflare Workers / Vercel Edge / Deno / Bun / Node.js（与 [Hono](https://hono.dev) 的跨平台能力完全对标）。

## 特性

- **合法 HTML 模板**：指令以注释书写（`<!-- @text title -->`），不破坏浏览器预览
- **CSP 安全**：不使用 `new Function` / `eval`，表达式由手写解析器求值
- **跨平台**：核心零 `node:` 依赖，Node 文件加载器隔离在 `@paofu2/core/node` 子入口
- **指令集**：HTML 注释指令，覆盖文本、条件、循环、组件、插槽与扩展数据绑定，并支持自定义指令；完整清单见仓库 `docs/directives.md`
- **自动转义**：`@text` 默认 HTML 转义防 XSS

## 安装

```bash
npm install @paofu2/core
```

## 最小用法

```ts
import { render } from "@paofu2/core";

const html = render(
  "<h1><!-- @text title --></h1><!-- @if user --><p><!-- @text user.name --></p><!-- @end -->",
  { title: "首页", user: { name: "张三" } },
);
// <h1>首页</h1><p>张三</p>
```

## 按名渲染

```ts
import { register, renderTemplate } from "@paofu2/core";

register("greet", "<p>你好，<!-- @text name --></p>");
renderTemplate("greet", { name: "张三" });
```

## 按路径加载（Node）

```ts
import { paofurender } from "@paofu2/core";
import { setNodeFileLoader } from "@paofu2/core/node";

setNodeFileLoader(); // 显式注入；单纯 import 不会改变全局状态

const tpl = await paofurender("./pages/index.html");
tpl.render({ title: "首页" });
```

> Cloudflare Workers / Vercel Edge 等无文件系统运行时请勿调用 `paofurender(path)`，改用 `@paofu2/vite-plugin` 在构建期内联模板。

## 列表与分支

```html
<ul>
  <!-- @for (item, i) in items -->
  <li><!-- @text i -->: <!-- @text item.name --></li>
  <!-- @end -->
</ul>
<!-- @if user.isVip -->
<p>VIP</p>
<!-- @else -->
<p>普通用户</p>
<!-- @end -->
```

完整文档见 [仓库主页](https://github.com/nitai2plipala/paofu)。
