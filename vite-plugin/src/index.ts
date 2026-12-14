/**
 * @paofu2/vite-plugin
 *
 * paofu 的可选 Vite 插件。
 *
 * 两种使用方式：
 *
 * 方案1 — 专用函数 paofurender()：
 * ```ts
 * import { paofurender } from "@paofu2/core";
 * const tpl = await paofurender("./pages/index.html");
 * tpl.render({ title: "首页" });
 * ```
 *
 * 方案2 — 自动注册目录：
 * ```ts
 * export default defineConfig({
 *   plugins: [paofuPlugin({ dir: "./pages" })],
 * });
 * ```
 * 然后代码中：
 * ```ts
 * import { render } from "virtual:paofu/templates";
 * render("index", { title: "首页" });
 * ```
 */

import type { Plugin } from "vite";
import { registerDirective } from "@paofu2/core";
import type { PaofuPluginOptions } from "./types.js";
import { loadTemplateTransform } from "./loadTemplate.js";
import { virtualModules } from "./virtualModule.js";

export type { PaofuPluginOptions } from "./types.js";

// 导出 transform 供测试与高级用法使用
export { transformHtmlToModule } from "./transform.js";

/**
 * 创建 paofu Vite 插件
 *
 * 该函数返回一个或多个 Vite 插件实例，
 * 由调用方放入 `vite.config.ts` 的 `plugins` 数组。
 */
export default function paofuPlugin(
  options: PaofuPluginOptions = {},
): Plugin[] {
  const transformLoadTemplate = options.transformLoadTemplate ?? true;
  const plugins: Plugin[] = [];

  // 自定义指令需要在构建期注册，transform 才能为它们生成渲染代码
  for (const directive of options.directives ?? []) {
    registerDirective(directive);
  }

  // 始终启用虚拟模块：方案1 与方案2 都依赖虚拟模块解析
  plugins.push(virtualModules(options));

  // 方案1：识别并转换 paofurender() 调用
  if (transformLoadTemplate) {
    plugins.push(loadTemplateTransform(options.extension ?? ".html"));
  }

  return plugins;
}
