# paofu 快速开始

## 安装

```bash
pnpm add @paofu2/core @paofu2/hono-adapter hono
```

可选启用 Vite 插件：

```bash
pnpm add -D @paofu2/vite-plugin vite
```

## 最简示例（不使用 Vite 插件）

```ts
import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { honoRenderer } from "@paofu2/hono-adapter";
import { readFileSync } from "node:fs";

const app = new Hono();
const renderer = honoRenderer();

renderer.register("index", readFileSync("./pages/index.html", "utf-8"));
app.use(renderer.middleware());

app.get("/", (c) => c.render!("index", { title: "首页" }));

serve(app);
```

## 模板语法

所有指令以 HTML 注释形式书写，浏览器直接打开 HTML 仍可预览：

```html
<h1><!-- @text title --></h1>
<p>用户：<!-- @text user.name --></p>
```
