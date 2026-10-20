/**
 * @paofu2/core/node
 *
 * Node.js 专用文件加载器子入口。
 *
 * 把 `node:fs/promises` 的引用隔离在这个独立模块里，
 * 这样 Cloudflare Workers / Vercel Edge 等无文件系统运行时
 * 只要不 import 本子入口，bundle 就完全扫不到 `node:fs`，
 * 不会因为静态分析到 Node 内置模块而构建失败。
 *
 * 使用方式：
 * ```ts
 * // 在应用启动时导入一次，自动注入 Node 文件加载器
 * import "@paofu2/core/node";
 *
 * import { paofurender } from "@paofu2/core";
 * const tpl = await paofurender("./pages/index.html");
 * ```
 *
 * 也可以显式调用：
 * ```ts
 * import { setNodeFileLoader } from "@paofu2/core/node";
 * setNodeFileLoader();
 * ```
 */

import { setFileLoader } from "./loader.js";
import type { FileLoader } from "./loader.js";

export type { FileLoader } from "./loader.js";

/**
 * 基于 Node.js `node:fs/promises` 的文件加载器
 *
 * 仅在 Node 运行时可用。
 * 导入这个子入口本身就意味着运行环境有 Node fs。
 */
export const nodeFileLoader: FileLoader = async (path) => {
  // 静态 import，让 bundler 明确知道这是一个 Node-only 入口
  const fs = await import("node:fs/promises");
  return fs.readFile(path, "utf-8");
};

/**
 * 把 Node 文件加载器注入到核心库
 *
 * 调用一次后 `paofurender(path)` 即可在 Node 上读盘。
 */
export function setNodeFileLoader(): void {
  setFileLoader(nodeFileLoader);
}

// 副作用导入即注入，方便使用者 `import "@paofu2/core/node"` 一行搞定
setNodeFileLoader();
