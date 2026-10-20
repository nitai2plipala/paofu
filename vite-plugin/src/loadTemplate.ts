/**
 * 方案1：paofurender() 调用转换
 *
 * 在构建阶段识别源码中的 `paofurender("./xxx.html")` 调用，
 * 把它转换成对虚拟模块 `virtual:paofu/template-xxx` 的 import。
 *
 * 转换前：
 * ```ts
 * import { paofurender } from "@paofu2/core";
 * const tpl = await paofurender("./pages/index.html");
 * ```
 *
 * 转换后（构建产物）：
 * ```ts
 * import __paofu_tpl_0 from "virtual:paofu/template-pages/index.html";
 * const tpl = __paofu_tpl_0;
 * ```
 *
 * 虚拟模块由 virtualModule.ts 提供，内联编译后的模板。
 *
 * 注意：虚拟模块 id 故意不使用 `.html` 后缀，
 * 避免 Vite 的 `vite:build-html` 插件把虚拟模块当 HTML 文件用 parse5 解析。
 */

import path from "node:path";
import type { Plugin } from "vite";
import {
  LOAD_TEMPLATE_VIRTUAL_PREFIX,
} from "@paofu2/shared";

/**
 * paofurender 调用识别正则
 *
 * 匹配 `paofurender("..." 或 `paofurender('...' 形式。
 * 后跟 `.html` / `.HTML` 后缀的字符串字面量。
 *
 * 同时捕获可选的 `await` 前缀：
 * 构建时把 `await paofurender("./x.html")` 整体替换为虚拟模块 import 变量，
 * 避免转换后残留 `await <var>` 在 SSR 默认 target 下报 top-level await 错误。
 */
const PAOFURENDER_RE =
  /\bawait\s+paofurender\s*\(\s*(['"])([^'"]+\.(?:html|HTML))\1\s*\)|\bpaofurender\s*\(\s*(['"])([^'"]+\.(?:html|HTML))\3\s*\)/g;

/**
 * 判断文件 id 是否应当被 transform 扫描
 *
 * 跳过：
 *  - node_modules 内的文件（包括 @paofu2/core 自身）
 *  - 虚拟模块
 *  - dist 产物
 */
function shouldSkip(id: string): boolean {
  if (id.includes("\0")) return true;
  if (id.includes("node_modules")) return true;
  if (id.includes("/dist/")) return true;
  if (id.includes("\\dist\\")) return true;
  return false;
}

/**
 * 创建识别并转换 paofurender 调用的 vite 子插件
 */
export function loadTemplateTransform(): Plugin {
  return {
    name: "paofu:load-template-transform",
    enforce: "pre",
    async transform(code, id) {
      if (shouldSkip(id)) return null;
      if (!PAOFURENDER_RE.test(code)) return null;
      // 重置 lastIndex（全局正则复用前必须 reset）
      PAOFURENDER_RE.lastIndex = 0;

      const matches = Array.from(code.matchAll(PAOFURENDER_RE));
      if (matches.length === 0) return null;

      const importLines: string[] = [];
      let replaced = code;
      let idx = 0;

      for (const match of matches) {
        const fullCall = match[0];
        // 两个分支：await 分支路径在 match[2]，无 await 分支在 match[4]
        const rawPath = match[2] ?? match[4];
        if (!rawPath) continue;
        // 规范化路径，避免 Windows 反斜杠
        const normalized = path
          .normalize(rawPath)
          .split(path.sep)
          .join("/");
        // 虚拟模块 id 不带 .html 后缀，避免被 vite:build-html 当 HTML 解析
        const safeName = normalized.replace(/\.html?$/i, "").replace(/[\\/]+/g, "/");
        const virtualId = LOAD_TEMPLATE_VIRTUAL_PREFIX + safeName;
        const varName = `__paofu_tpl_${idx++}`;
        importLines.push(`import ${varName} from ${JSON.stringify(virtualId)};`);
        replaced = replaced.replace(fullCall, varName);
      }

      // 把 import 注入到顶部
      return `${importLines.join("\n")}\n${replaced}`;
    },
  };
}
