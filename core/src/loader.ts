/**
 * 模板加载器
 *
 * 对外暴露的核心 API：
 *
 *  - `paofurender(path)`：方案1 专用函数，返回一个模板渲染器
 *    - 在 vite-plugin 构建阶段，插件识别该调用并转换为内联虚拟模块，
 *      运行时拿到的就是已经内联好源 HTML 的模板对象，完全不读磁盘。
 *    - 在不开启 vite-plugin 的 Node/Deno/Bun 运行时，
 *      通过 `setFileLoader()` 注入对应平台的文件读取函数后才能用。
 *      Edge Runtime（Cloudflare Workers / Vercel Edge）没有文件系统，
 *      不应使用 `paofurender()` 直接读盘，应统一走 Vite 插件构建时内联。
 *
 *  - `render(source, data)`：直接渲染一段 HTML 字符串
 *    - 不涉及文件 IO，适合 vite-plugin 虚拟模块或手写模板。
 *
 *  - `renderTemplate(name, data)`：方案2 入口
 *    - 从 registry 里按名查找并渲染。
 */

import type {
  ComponentRegistry,
  RenderContext,
} from "@paofu2/shared";
import { compile } from "./compiler.js";
import { parse } from "./parser.js";
import {
  createRegistry,
  registerTemplate,
} from "./registry.js";

/**
 * 默认全局注册表
 *
 * 不强制使用者管理注册表时，可以使用这个默认实例。
 * vite-plugin 虚拟模块也会向这里写入。
 */
const defaultRegistry = createRegistry();

/**
 * 获取默认注册表，方便使用者手动注册或 vite-plugin 注入。
 */
export function getRegistry(): ComponentRegistry {
  return defaultRegistry;
}

/**
 * 直接渲染一段 HTML 字符串
 *
 * 适用：手写模板字符串、vite-plugin 虚拟模块内的渲染。
 *
 * @param source 模板 HTML 字符串
 * @param data 模板数据
 */
export function render(
  source: string,
  data: Record<string, unknown> = {},
): string {
  const ast = parse(source);
  const template = compile(ast);
  const ctx: RenderContext = {
    data,
    registry: defaultRegistry,
  };
  return template(ctx);
}

/**
 * 注册一个源 HTML 模板到默认注册表
 */
export function register(name: string, source: string): void {
  registerTemplate(defaultRegistry, name, source);
}

/**
 * 按名渲染已注册的模板（方案2 入口）
 */
export function renderTemplate(
  name: string,
  data: Record<string, unknown> = {},
): string {
  const component = defaultRegistry.get(name);
  if (!component) {
    throw new Error(`[paofu] template "${name}" not registered`);
  }
  const ctx: RenderContext = {
    data,
    registry: defaultRegistry,
  };
  return component.render(ctx);
}

/**
 * 方案1 专用函数：加载模板文件
 *
 * 使用者写：
 * ```ts
 * import { paofurender } from "@paofu2/core";
 * const index = await paofurender("./pages/index.html");
 * const html = index.render({ title: "首页" });
 * ```
 *
 * 行为分两种环境：
 *
 * 1. 开启 vite-plugin（构建阶段，推荐方案，Edge Runtime 必须走这条）：
 *    插件识别 `paofurender("./xxx.html")` 调用，
 *    把它转换成对 `virtual:paofu/template/xxx.html` 虚拟模块的 import，
 *    运行时拿到的就是已经内联好源 HTML 的模板对象，**完全不读磁盘**。
 *
 * 2. 不开启 vite-plugin（Node / Deno / Bun 等有文件系统的运行时）：
 *    底层调用通过 `setFileLoader()` 注入的文件读取函数。
 *    默认实现不引用任何 `node:fs`，避免 Edge bundler 误扫到 Node 内置模块；
 *    使用者需要显式从 `@paofu2/core/node` 导入 Node 加载器，或自己注入。
 *
 *    Cloudflare Workers / Vercel Edge 等无文件系统运行时，
 *    不应在不开启 vite-plugin 的情况下调用 `paofurender(path)`，
 *    那会抛出明确错误提示使用者开启插件或改用 `render(source)` / `renderTemplate(name)`。
 */
export async function paofurender(
  path: string,
): Promise<{ render: (data: Record<string, unknown>) => string }> {
  const source = await readFile(path);
  const ast = parse(source);
  const template = compile(ast);
  return {
    render: (data) => {
      const ctx: RenderContext = {
        data,
        registry: defaultRegistry,
      };
      return template(ctx);
    },
  };
}

/**
 * 文件加载器类型
 *
 * 由各平台 / 运行时各自注入实现：
 *  - Node: `@paofu2/core/node` 子入口提供基于 `node:fs/promises` 的实现
 *  - Deno: 使用者用 `Deno.readTextFile` 注入
 *  - Bun: 使用者用 `Bun.file(path).text()` 注入
 *  - Edge Runtime: 不应使用文件加载器，走 vite-plugin 构建时内联
 */
export type FileLoader = (path: string) => Promise<string>;

/**
 * 当前注入的文件加载器
 *
 * 默认是 `unconfiguredLoader`，调用时直接抛错，
 * 避免核心库静态依赖 `node:fs` 导致 Edge bundler 构建失败。
 */
let readFileImpl: FileLoader = unconfiguredLoader;

/**
 * 未配置文件加载器时的默认实现
 *
 * 明确抛错，提示使用者三选一：
 *  1. 开启 vite-plugin，让构建时把模板内联
 *  2. 从 `@paofu2/core/node` 导入 Node 加载器
 *  3. 自己实现一个 FileLoader 注入
 *
 * 关键：这里**不**写 `import("node:fs/promises")`，
 * 否则 Vercel/CF 的 esbuild 会在 bundle 阶段就尝试解析 `node:fs`，
 * 直接构建失败，根本轮不到运行时 try/catch 兜底。
 */
function unconfiguredLoader(path: string): Promise<string> {
  return Promise.reject(
    new Error(
      `[paofu] no file loader configured for path "${path}".\n` +
        "Choose one:\n" +
        "  1. Enable @paofu2/vite-plugin so templates are inlined at build time (recommended for Edge Runtime).\n" +
        "  2. Import the Node loader: `import { setNodeFileLoader } from \"@paofu2/core/node\"`.\n" +
        "  3. Provide your own loader via `setFileLoader(loader)`.",
    ),
  );
}

/**
 * 注入自定义文件读取实现
 *
 * 用于 Deno / Bun / 自定义运行时。
 * Node 使用者可以直接 `import "@paofu2/core/node"` 自动注入 Node 实现。
 */
export function setFileLoader(loader: FileLoader): void {
  readFileImpl = loader;
}

/**
 * 内部使用的文件读取函数
 */
function readFile(path: string): Promise<string> {
  return readFileImpl(path);
}
