/**
 * paofu vite-plugin 类型定义
 */

import type { DirectiveParser } from "@paofu2/core";

/**
 * 插件配置
 */
export interface PaofuPluginOptions {
  /**
   * 方案2：自动注册模板目录
   *
   * 指定后插件扫描该目录下所有 .html 文件，
   * 在运行时生成虚拟模块 `virtual:paofu/templates`，
   * 使用者可通过该模块按名渲染模板。
   *
   * 不指定则不启用自动注册。
   */
  dir?: string;

  /**
   * 模板文件后缀名，默认 .html
   */
  extension?: string;

  /**
   * 是否启用方案1（paofurender 调用转换）
   *
   * 默认 true，使用者如不希望转换 paofurender 调用可关闭。
   */
  transformLoadTemplate?: boolean;

  /**
   * 自定义模板文件名解析
   *
   * 默认以相对 dir 的路径去掉后缀作为模板名。
   * 例如 pages/index.html -> "index"
   *      pages/user/profile.html -> "user/profile"
   */
  resolveName?: (filePath: string, dir: string) => string;

  /**
   * 自定义指令解析器
   *
   * 构建期需要 `compileCode`，否则预编译产物无法渲染该指令。
   */
  directives?: DirectiveParser[];
}
