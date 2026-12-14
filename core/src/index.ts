/**
 * @paofu2/core
 *
 * paofu 核心库入口
 *
 * 跨平台（Node.js / Deno / Bun / Edge Runtime）后端渲染模板引擎。
 * 所有模板语法以 HTML 注释形式书写，浏览器直接打开 HTML 不破坏 UI。
 *
 * 核心库不依赖 Vite，Vite 插件作为可选增强（见 @paofu2/vite-plugin）。
 */

// 核心渲染 API
export {
  render,
  renderTemplate,
  paofurender,
  register,
  setFileLoader,
  getRegistry,
} from "./loader.js";

// 渲染器实例
export { createRenderer } from "./runtime.js";
export type { Renderer } from "./runtime.js";

// 注册表
export { createRegistry, registerTemplate } from "./registry.js";

// 解析与编译（高级用法）
export { parse } from "./parser.js";
export { compile, compileSource, clearCompileCache } from "./compiler.js";
export { compileExpression } from "./expression.js";
export type { Evaluator } from "./expression.js";

// 指令扩展
export {
  registerDirective,
  clearCustomDirectives,
  findDirectiveParser,
} from "./directives.js";
export type { DirectiveParser } from "./directives.js";

// 工具
export { escapeHtml } from "./utils.js";
