# @paofu2/hono-adapter

paofu 模板引擎与 [Hono](https://hono.dev) 的适配层。通过 Hono 官方标准的 `c.setRenderer()` 机制接入，`c.render(name, data)` 类型安全，对 Hono 运行时零侵入。

## 安装

```bash
npm install @paofu2/hono-adapter @paofu2/core hono
```

## 最小用法

```ts
import { Hono } from "hono";
import { honoRenderer } from "@paofu2/hono-adapter";

const app = new Hono();
const renderer = honoRenderer();

// 注册模板（合法 HTML，浏览器可直接打开预览）
renderer.register(
  "index",
  "<h1><!-- @text title --></h1><!-- @if user.isVip --><p>VIP</p><!-- @end -->",
);

// 中间件注入 c.render 能力（内部走 Hono 官方 c.setRenderer）
app.use(renderer.middleware());

app.get("/", (c) => {
  // 类型由 declare module 'hono' 扩展，写错参数编译期报错
  return c.render("index", { title: "首页", user: { isVip: true } });
});

export default app;
```

配合 `@paofu2/vite-plugin` 在构建期把 `pages/` 目录的 `.html` 模板预编译内联，可在 Cloudflare Workers / Vercel Edge 上零 IO 渲染。

完整文档见 [仓库主页](https://github.com/nitai2plipala/paofu)。
