/**
 * 跨平台 Hono + paofu 示例
 *
 * 关键设计：使用 Hono 的 `export default app` 模式，
 * 不绑定任何平台专用 server 适配（如 @hono/node-server）。
 *
 * 同一份代码可部署到：
 *  - Cloudflare Workers（直接 wrangler deploy）
 *  - Vercel Edge（直接 vercel deploy）
 *  - Deno / Bun（export default { port, fetch: app.fetch }）
 *  - Node（通过 @hono/node-server 包一层，见 examples/basic）
 *
 * 这是 Hono 官方推荐的"Web Standards first"写法，
 * paofu 完全对齐这种设计。
 */

import { Hono } from "hono";
import { honoRenderer } from "@paofu2/hono-adapter";
// 方案2：从虚拟模块按名渲染（构建时预编译，运行时零 IO）
import templates from "virtual:paofu/templates";

const app = new Hono();
const renderer = honoRenderer();

// 把 paofu 渲染能力接入 Hono 的 c.render
app.use(renderer.middleware());

app.get("/", (c) => {
  // c.render 由 honoRenderer 注入，类型安全（ContextRenderer 已扩展）
  return c.render("index", {
    title: "paofu 跨平台示例",
    env: detectRuntime(),
  });
});

/**
 * 检测当前运行时
 *
 * 不使用 process.* 之类的 Node-only API，
 * 只用 Web Standards（navigator.userAgent）+ 各运行时特有的全局对象。
 */
function detectRuntime(): string {
  // @ts-expect-error — Cloudflare Workers 全局
  if (typeof caches !== "undefined" && typeof WebSocketPair !== "undefined") {
    return "Cloudflare Workers";
  }
  if (typeof Deno !== "undefined") return "Deno";
  if (typeof Bun !== "undefined") return "Bun";
  if (typeof EdgeRuntime !== "undefined") return "Vercel Edge";
  if (typeof process !== "undefined" && process.versions?.node) {
    return "Node.js " + process.versions.node;
  }
  return "Unknown";
}

// Hono 官方推荐导出方式：直接 export default app
// CF Workers / Bun / Deno 都会识别这个导出
export default app;
