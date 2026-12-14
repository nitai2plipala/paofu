import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import { honoRenderer } from "@paofu2/hono-adapter";

export function createApp() {
  const app = new Hono();
  const renderer = honoRenderer();

  // 不使用 Vite 插件时，可直接读取 HTML 字符串注册到渲染器
  // 这种用法不经过 paofurender()，不需要配置文件加载器
  const indexHtml = readFileSync(
    path.resolve(fileURLToPath(import.meta.url), "../pages/index.html"),
    "utf-8",
  );
  renderer.register("index", indexHtml);

  app.use(renderer.middleware());

  app.get("/", (c) => {
    return c.render("index", {
      title: "paofu 基础示例",
      user: { name: "张三", count: 3, isVip: true },
      projects: [
        { name: "paofu", stars: 42 },
        { name: "hono-paofu", stars: 17 },
        { name: "vite-plugin-paofu", stars: 8 },
      ],
    });
  });

  return app;
}

export const app = createApp();

const isMain = process.argv[1]
  ? pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url
  : false;

if (isMain) {
  serve(app, ({ port }) => {
    console.log(`paofu basic example: http://localhost:${port}`);
  });
}
