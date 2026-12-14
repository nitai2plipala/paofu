/**
 * 方案1：paofurender() + Vite 预编译
 *
 * 这个文件只定义路由，不绑定任何 Node server，可直接导出给
 * Cloudflare Workers / Vercel Edge / Deno / Bun 使用。
 *
 * - vite build：paofurender("./pages/index.html") 被插件替换为内联虚拟模块
 * - tsx 直跑：由 node-server.ts 显式注入 Node 文件加载器后再导入本文件
 */
import { Hono } from "hono";
import { paofurender } from "@paofu2/core";

const app = new Hono();

const indexTemplate = await paofurender("./pages/index.html");

app.get("/", (c) => {
  const html = indexTemplate.render({
    title: "paofu 方案1示例",
    user: { name: "李四", isVip: true },
    tags: ["SSR", "CSP", "Edge"],
  });
  return c.html(html);
});

export default app;
