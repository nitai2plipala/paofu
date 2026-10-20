import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { paofurender } from "@paofu2/core";
// 在 Node 上跑且不依赖 vite-plugin 构建时，
// 必须显式注入 Node 文件加载器（副作用导入即可）
// Cloudflare Workers / Vercel Edge 等无文件系统运行时应删除下面这行，
// 改为统一走 vite-plugin 构建时内联（见 vite.config.ts）
import "@paofu2/core/node";

const app = new Hono();

// 方案1：使用 paofurender 加载模板
// - 开启 vite-plugin 构建时，该调用被识别并转换为内联虚拟模块，运行时不读盘
// - 不开启 vite-plugin 直接跑 tsx 时，由上面注入的 Node 加载器读盘
const indexTemplate = await paofurender("./pages/index.html");

app.get("/", (c) => {
  const html = indexTemplate.render({
    title: "paofu 方案1示例",
    user: { name: "李四", isVip: true },
    tags: ["SSR", "CSP", "Edge"],
  });
  return c.html(html);
});

serve(app, ({ port }) => {
  console.log(`paofu vite-function example: http://localhost:${port}`);
});
