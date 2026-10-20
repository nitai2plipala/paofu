/**
 * 组件 / 模板注册表
 *
 * 运行时由这个模块管理已编译的模板。
 *
 * 两个角色：
 *  - 核心场景：使用者手动 `register("name", source)` 注册源 HTML，
 *    registry 内部调用 compiler 编译并缓存渲染函数。
 *  - vite-plugin 场景：构建时虚拟模块直接把编译后的渲染函数注入，
 *    registry 只负责按名查找。
 */

import type {
  ComponentRegistry,
  RegisteredComponent,
  RenderContext,
} from "@paofu2/shared";
import { compile } from "./compiler.js";
import { parse } from "./parser.js";

/**
 * 创建一个注册表实例
 *
 * 每个 Hono 应用 / 渲染作用域可以持有自己的 registry，
 * 互不影响。
 */
export function createRegistry(): ComponentRegistry {
  const map = new Map<string, RegisteredComponent>();
  return {
    get(name) {
      return map.get(name);
    },
    register(name, component) {
      map.set(name, component);
    },
    has(name) {
      return map.has(name);
    },
    list() {
      return Array.from(map.keys());
    },
  };
}

/**
 * 注册一个源 HTML 模板
 *
 * 核心场景下使用者调用：
 *
 * ```ts
 * const templates = createRegistry();
 * registerTemplate(templates, "index", "<h1><!-- @text title --></h1>");
 * templates.get("index")!.render({ data: { title: "hi" } });
 * ```
 *
 * 编译一次，缓存渲染函数。
 */
export function registerTemplate(
  registry: ComponentRegistry,
  name: string,
  source: string,
): RegisteredComponent {
  const ast = parse(source);
  const render = compile(ast);
  const component: RegisteredComponent = {
    name,
    render: (ctx: RenderContext) => render(ctx),
    source,
  };
  registry.register(name, component);
  return component;
}
