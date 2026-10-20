/**
 * Hono 路由到模板的中间件
 *
 * 方便使用者在路由层只声明模板名与数据，
 * 中间件负责把数据交给渲染器并返回 HTML 响应。
 */

import type { MiddlewareHandler } from "hono";
import { render } from "@paofu2/core";

/**
 * 直接渲染 HTML 字符串并返回响应的中间件工厂
 *
 * 适用：路由 handler 里直接 `return c.html(render(source, data))`
 * 这里包装成一个工厂，避免重复样板代码。
 */
export function htmlResponse(
  source: string,
  data: Record<string, unknown> = {},
): MiddlewareHandler {
  return async (c) => {
    const html = render(source, data);
    return c.html(html);
  };
}
