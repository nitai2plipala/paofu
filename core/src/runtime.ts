/**
 * 运行时辅助
 *
 * 提供 Hono 适配层与 vite-plugin 虚拟模块共同需要的运行时入口：
 *  - createRenderer：构造一个带作用域的渲染器实例
 *  - bindRegistry：把外部 registry 绑定到渲染上下文
 */

import type {
  ComponentRegistry,
  RenderContext,
} from "@paofu2/shared";
import { compile } from "./compiler.js";
import { parse } from "./parser.js";
import { createRegistry, registerTemplate } from "./registry.js";

/**
 * 渲染器实例
 *
 * 一个 Hono 应用通常持有一个渲染器实例，
 * 内部维护自己的注册表，避免不同应用互相污染。
 */
export interface Renderer {
  /** 该渲染器自己的注册表 */
  registry: ComponentRegistry;
  /** 注册模板 */
  register(name: string, source: string): void;
  /** 渲染一段 HTML 字符串 */
  render(source: string, data?: Record<string, unknown>): string;
  /** 按名渲染已注册模板 */
  renderTemplate(name: string, data?: Record<string, unknown>): string;
}

/**
 * 创建一个渲染器实例
 *
 * ```ts
 * const renderer = createRenderer();
 * renderer.register("index", "<h1><!-- @text title --></h1>");
 * renderer.renderTemplate("index", { title: "首页" });
 * ```
 */
export function createRenderer(): Renderer {
  const registry = createRegistry();
  return {
    registry,
    register(name, source) {
      registerTemplate(registry, name, source);
    },
    render(source, data = {}) {
      const ast = parse(source);
      const template = compile(ast);
      const ctx: RenderContext = { data, registry };
      return template(ctx);
    },
    renderTemplate(name, data = {}) {
      const component = registry.get(name);
      if (!component) {
        throw new Error(`[paofu] template "${name}" not registered`);
      }
      const ctx: RenderContext = { data, registry };
      return component.render(ctx);
    },
  };
}
