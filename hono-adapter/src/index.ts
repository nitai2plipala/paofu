/**
 * @paofu2/hono-adapter
 *
 * paofu 与 Hono 框架的适配层。
 * 提供 Hono 中间件与渲染器，把 Hono 路由连接到 paofu 模板引擎。
 *
 * 使用示例：
 * ```ts
 * import { Hono } from "hono";
 * import { honoRenderer } from "@paofu2/hono-adapter";
 *
 * const app = new Hono();
 * const renderer = honoRenderer();
 * renderer.register("index", "<h1><!-- @text title --></h1>");
 * app.use(renderer.middleware());
 *
 * app.get("/", (c) => c.render!("index", { title: "首页" }));
 * ```
 */

export { honoRenderer } from "./renderer.js";
export type { HonoRenderer, HonoRendererOptions } from "./renderer.js";
export { htmlResponse } from "./middleware.js";
