/**
 * paofu 共享常量
 */

/**
 * 指令注释前缀
 *
 * 所有 paofu 指令都以 HTML 注释形式书写，
 * 注释内容必须以该前缀开头才会被识别为指令。
 *
 * 示例：<!-- @text user.name -->
 * 浏览器直接打开 HTML 时，注释不渲染，UI 不被破坏。
 */
export const DIRECTIVE_PREFIX = "@";

/**
 * 组件标签前缀
 *
 * 以自定义标签形式引用组件时使用的前缀，
 * 例如 <pao-button> 会被运行时识别为组件引用。
 */
export const COMPONENT_TAG_PREFIX = "pao-";

/**
 * 属性绑定指令前缀
 *
 * <!-- @bind:href="..." --> 形式绑定属性。
 */
export const BIND_DIRECTIVE = "bind:";

/**
 * 虚拟模块 ID 前缀
 *
 * vite-plugin 在运行时通过虚拟模块向应用注入
 * 自动注册的模板映射，所有虚拟模块都以该前缀开头。
 */
export const VIRTUAL_MODULE_PREFIX = "virtual:paofu/";

/**
 * 自动注册虚拟模块 ID（方案2）
 *
 * 使用者 `import templates from "virtual:paofu/templates"`
 * 即可拿到运行时渲染入口。
 */
export const TEMPLATES_VIRTUAL_ID = "virtual:paofu/templates";

/**
 * loadTemplate 虚拟模块 ID 前缀（方案1）
 *
 * 方案1 中 vite-plugin 把 `paofurender("./x.html")` 调用
 * 转换为对该前缀虚拟模块的 import，从而内联模板内容。
 */
export const LOAD_TEMPLATE_VIRTUAL_PREFIX = "virtual:paofu/template/";

/**
 * 默认模板扫描目录
 */
export const DEFAULT_TEMPLATE_DIR = "./pages";

/**
 * 组件后缀名
 *
 * 所有组件本身就是标准 HTML 文件。
 */
export const TEMPLATE_EXTENSION = ".html";
