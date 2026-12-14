/**
 * paofu 共享类型定义
 *
 * 这里的类型会被 core / vite-plugin / hono-adapter 共同引用，
 * 保证各模块对模板 AST、渲染上下文、指令等数据结构理解一致。
 */

/**
 * 指令类型枚举
 *
 * 所有模板语法以 HTML 注释 `<!-- @xxx -->` 形式表达，
 * 不同前缀代表不同语义。
 */
export type BuiltinDirectiveType =
  | "text" // 文本插值 <!-- @text {expr} -->
  | "if" // 条件渲染 <!-- @if {expr} -->
  | "else" // 否则分支 <!-- @else -->
  | "else-if" // 否则条件 <!-- @else-if {expr} -->
  | "for" // 列表渲染 <!-- @for {item} in {list} -->
  | "end" // 块闭合：统一用 <!-- @end -->
  | "slot" // 插槽占位 <!-- @slot name="xxx" -->
  | "component" // 组件引用 <!-- @component name="xxx" -->
  | "raw" // 原样输出不转义 <!-- @raw {expr} -->
  | "bind"; // 扩展数据绑定 <!-- @bind:key="{expr}" -->

/** 内置指令 + 使用者通过 registerDirective 注册的自定义指令 */
export type DirectiveType = BuiltinDirectiveType | (string & {});

/**
 * 条件分支
 *
 * 一个 @if 块由若干分支组成：
 *  - 第一个分支 condition 必有，对应 @if
 *  - 后续分支 condition 可选，对应 @else-if（有 condition）/ @else（无 condition）
 */
export interface IfBranch {
  /** 该分支的条件表达式，@else 分支没有 */
  condition?: string;
  /** 该分支的子节点 */
  children: TemplateASTNode[];
}

/**
 * 循环描述
 *
 * @for 指令的表达式形如：
 *  - `item in list`
 *  - `(item, index) in list`
 *
 * 解析后拆成 item 别名、可选 index 别名、可迭代表达式三部分。
 */
export interface LoopDescriptor {
  /** 当前迭代项的别名 */
  item: string;
  /** 当前迭代索引的别名（可选） */
  index?: string;
  /** 被迭代的可迭代对象的表达式 */
  iterable: string;
}

/**
 * 指令 AST 节点
 *
 * 对应模板中的一个注释指令。
 */
export interface DirectiveNode {
  /** 指令类型 */
  type: DirectiveType;
  /** 原始注释内容，用于调试与回放 */
  raw: string;
  /** 指令参数，如表达式字符串、绑定的属性名等 */
  expression?: string;
  /** 指令具名参数，如 slot name、组件 name */
  attributes?: Record<string, string>;
  /** @if 块的分支列表（仅 type 为 if 时有效） */
  branches?: IfBranch[];
  /** @for 块的循环描述（仅 type 为 for 时有效） */
  loop?: LoopDescriptor;
  /** 块内子节点（仅 type 为 if / for 时有效，单一分支场景下也可直接放 children） */
  children?: TemplateASTNode[];
  /** 在源 HTML 中的起始偏移 */
  start: number;
  /** 在源 HTML 中的结束偏移 */
  end: number;
}

/**
 * 模板 AST 节点类型
 *
 * 模板被解析成一棵由文本片段、HTML 片段、指令节点混合组成的树。
 */
export type TemplateASTNodeKind = "text" | "html" | "directive";

/**
 * 模板 AST 节点
 */
export interface TemplateASTNode {
  kind: TemplateASTNodeKind;
  /** 文本 / HTML 片段内容（kind 为 text / html 时有效） */
  content?: string;
  /** 指令节点（kind 为 directive 时有效） */
  directive?: DirectiveNode;
  /** 子节点（用于嵌套结构） */
  children?: TemplateASTNode[];
  /** 节点在源 HTML 中的起始偏移 */
  start: number;
  /** 节点在源 HTML 中的结束偏移 */
  end: number;
}

/**
 * 模板 AST 根节点
 */
export interface TemplateAST {
  /** 根节点列表 */
  nodes: TemplateASTNode[];
  /** 源 HTML 字符串 */
  source: string;
}

/**
 * 渲染上下文
 *
 * 渲染时传递给模板的数据与运行时能力。
 */
export interface RenderContext {
  /** 模板数据，模板表达式从这里取值 */
  data: Record<string, unknown>;
  /** 父级上下文，用于作用域链查找 */
  parent?: RenderContext;
  /** 插槽内容，由外层组件传入 */
  slots?: Record<string, string>;
  /** 注册表引用，用于运行时查找子组件 */
  registry?: ComponentRegistry;
}

/**
 * 组件注册表接口
 *
 * core 与 vite-plugin 都会用到这个抽象，
 * 运行时由 registry 实现，构建时由虚拟模块实现。
 */
export interface ComponentRegistry {
  /** 根据名称查找已注册的模板渲染函数 */
  get(name: string): RegisteredComponent | undefined;
  /** 注册一个组件 */
  register(name: string, component: RegisteredComponent): void;
  /** 判断组件是否已注册 */
  has(name: string): boolean;
  /** 列出所有已注册组件名 */
  list(): string[];
}

/**
 * 单个预编译模板（Vite 插件虚拟模块产出的对象）
 *
 * 边缘平台场景：模板在构建时预编译，运行时只有 render 字符串拼接。
 */
export interface TemplateSource {
  /** 原始模板文本，便于调试 */
  source?: string;
  /** 用数据渲染模板 */
  render(data?: Record<string, unknown>): string;
}

/**
 * 模板集合（Vite 插件 `virtual:paofu/templates` 默认导出）
 *
 * Hono 适配层通过它按名渲染，不需要把预编译模板复制进注册表。
 */
export interface TemplateSet {
  render(name: string, data?: Record<string, unknown>): string;
  has?(name: string): boolean;
  list?(): string[];
}

/**
 * 已注册的组件
 */
export interface RegisteredComponent {
  /** 组件名 */
  name: string;
  /** 编译后的渲染函数，接收上下文返回 HTML 字符串 */
  render: (ctx: RenderContext) => string;
  /** 源 HTML 字符串，用于调试与 SSR 回退 */
  source?: string;
}

/**
 * 编译后的模板函数签名
 *
 * core 的 compiler 会把 AST 编译成这种函数。
 */
export type CompiledTemplate = (ctx: RenderContext) => string;
