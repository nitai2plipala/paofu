import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { honoRenderer } from "@paofu2/hono-adapter";

const app = new Hono();
const renderer = honoRenderer();

// 不使用 Vite 插件时，可直接读取 HTML 字符串注册到渲染器
// 这种用法不经过 paofurender()，不需要配置文件加载器
// 若想用 paofurender("./pages/index.html") 则需 `import "@paofu2/core/node"` 注入 Node 加载器
const indexHtml = readFileSync(
  path.resolve(fileURLToPath(import.meta.url), "../pages/index.html"),
  "utf-8",
);
renderer.register("index", indexHtml);

app.use(renderer.middleware());

app.get("/", (c) => {
  return c.render!("index", {
    title: "paofu 基础示例",
    user: { name: "张三", count: 3, isVip: true },
    projects: [
      { name: "paofu", stars: 42 },
      { name: "hono-paofu", stars: 17 },
      { name: "vite-plugin-paofu", stars: 8 },
    ],
  });
});

serve(app, ({ port }) => {
  console.log(`paofu basic example: http://localhost:${port}`);
});
