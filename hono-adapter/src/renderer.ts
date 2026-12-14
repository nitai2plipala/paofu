/**
 * Hono 渲染器接入
 *
 * 使用 Hono 官方标准的 `c.setRenderer()` 接入方式，
 * 而不是直接给 context 实例挂方法。
 *
 * 标准 Hono 模式（参考 hono/jsx-renderer）：
 *  - 通过 `declare module 'hono'` 扩展 `ContextRenderer` 接口，
 *    让 `c.render(name, data)` 类型安全
 *  - 中间件里调用 `c.setRenderer((name, data) => Response)`
 *  - 使用者在路由 handler 里 `return c.render("index", { ... })`
 *
 * 这种写法对 Hono 的运行时无侵入，
 * 在所有 Hono 支持的平台（CF Workers / Vercel Edge / Deno / Bun / Node）
 * 行为完全一致。
 */

import type { MiddlewareHandler } from "hono";
import type { ComponentRegistry, TemplateSet } from "@paofu2/shared";
import { createRenderer } from "@paofu2/core";
import type { Renderer } from "@paofu2/core";

/**
 * 扩展 Hono 的 ContextRenderer 类型
 *
 * 让 `c.render(name, data)` 在 TypeScript 里有正确的类型推断，
 * `name` 是模板名，`data` 是模板数据。
 */
declare module "hono" {
  interface ContextRenderer {
    (
      name: string,
      data?: Record<string, unknown>,
    ): Response;
  }
}

/**
 * Hono 渲染器配置
 *
 * `templates` 用于边缘平台：模板已由 Vite 插件预编译成虚拟模块，
 * 这里直接按名取用，不复制进核心注册表。
 */
export interface HonoRendererOptions {
  templates?: TemplateSet;
}

/**
 * Hono 适配渲染器
 */
export interface HonoRenderer {
  /** 该渲染器自己的注册表 */
  registry: ComponentRegistry;
  /** 注册模板 */
  register(name: string, source: string): void;
  /** 渲染一段 HTML 字符串 */
  render(source: string, data?: Record<string, unknown>): string;
  /** 按名渲染已注册模板 */
  renderTemplate(name: string, data?: Record<string, unknown>): string;
  /** Hono 中间件：注入 c.render 能力 */
  middleware(): MiddlewareHandler;
}

/**
 * 创建 Hono 适配渲染器
 *
 * 使用方式：
 * ```ts
 * import { Hono } from "hono";
 * import { honoRenderer } from "@paofu2/hono-adapter";
 *
 * const app = new Hono();
 * const renderer = honoRenderer();
 * renderer.register("index", "<h1><!-- @text title --></h1>");
 * app.use(renderer.middleware());
 *
 * app.get("/", (c) => c.render("index", { title: "首页" }));
 * ```
 */
export function honoRenderer(options: HonoRendererOptions = {}): HonoRenderer {
  const inner: Renderer = createRenderer();

  // 两种场景共用同一个 c.render 接口：
  //  1. 常规 Node：用 register() 把 HTML 注册进实例注册表
  //  2. 边缘平台：把 Vite 预编译模板集合传进来，直接按名渲染
  const renderNamed = (name: string, data: Record<string, unknown> = {}) => {
    const templates = options.templates;
    if (templates && (!templates.has || templates.has(name))) {
      return templates.render(name, data);
    }
    return inner.renderTemplate(name, data);
  };

  return {
    registry: inner.registry,
    register: (name, source) => inner.register(name, source),
    render: (source, data) => inner.render(source, data),
    renderTemplate: renderNamed,

    middleware() {
      return async (c, next) => {
        // 用 Hono 官方推荐的 setRenderer 注入渲染能力
        // 这样 c.render("name", data) 直接返回 Response
        c.setRenderer((name: string, data: Record<string, unknown> = {}) => {
          return c.html(renderNamed(name, data));
        });
        await next();
      };
    },
  };
}

export {
  createRegistry,
  registerTemplate,
  render,
} from "@paofu2/core";
