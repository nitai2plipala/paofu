/**
 * 编译器
 *
 * 把 TemplateAST 编译成一个可执行的渲染函数 `CompiledTemplate`。
 *
 * 编译策略：
 *  - 顺序遍历 AST 节点
 *  - html / text 节点直接拼接为字面量字符串
 *  - directive 节点按指令类型编译为对应的运行时求值逻辑：
 *    - text:  对表达式求值，HTML 转义后输出
 *    - raw:   对表达式求值，原样输出（不转义）
 *    - if/else-if/else: 条件分支，按 truthy 求值选第一个命中分支
 *    - for:   列表循环，为每次迭代构造子上下文，注入 item/index
 *    - component: 从注册表取出子组件并调用其 render
 *    - slot:  从上下文 slots 中取出对应内容输出
 *
 * 表达式求值使用 core/src/expression.ts 中的手写解析器，
 * **不使用 `new Function` 或 `eval`**。
 * 这是跨平台的关键：Cloudflare Workers / Vercel Edge Runtime
 * 默认禁止 unsafe-eval，`new Function` 会抛 EvalError。
 */

import type {
  CompiledTemplate,
  DirectiveNode,
  IfBranch,
  RenderContext,
  TemplateAST,
  TemplateASTNode,
} from "@paofu2/shared";
import { escapeHtml } from "./utils.js";
import { compileExpression } from "./expression.js";
import { findDirectiveParser, getDirectiveRevision } from "./directives.js";
import { parse } from "./parser.js";

/**
 * 把 AST 编译为渲染函数
 */
export function compile(ast: TemplateAST): CompiledTemplate {
  const nodeRenderers = ast.nodes.map(compileNode);

  return function compiledTemplate(ctx: RenderContext): string {
    let out = "";
    for (const render of nodeRenderers) {
      out += render(ctx);
    }
    return out;
  };
}

/**
 * render(source, data) 使用的编译缓存
 *
 * key 是模板源码，value 带自定义指令版本号：
 * 注册 / 清空自定义指令后，旧条目自动失效。
 */
const COMPILE_CACHE_LIMIT = 500;
const compileCache = new Map<
  string,
  { revision: number; template: CompiledTemplate }
>();

/** 编译模板源码；相同源码复用已编译渲染函数（LRU，最多 500 条） */
export function compileSource(source: string): CompiledTemplate {
  const revision = getDirectiveRevision();
  const cached = compileCache.get(source);
  if (cached && cached.revision === revision) {
    // 刷新 LRU 顺序
    compileCache.delete(source);
    compileCache.set(source, cached);
    return cached.template;
  }

  const template = compile(parse(source));
  compileCache.set(source, { revision, template });

  if (compileCache.size > COMPILE_CACHE_LIMIT) {
    const oldest = compileCache.keys().next().value;
    if (oldest !== undefined) compileCache.delete(oldest);
  }
  return template;
}

/** 清空 render(source) 的编译缓存 */
export function clearCompileCache(): void {
  compileCache.clear();
}

/**
 * 单个 AST 节点的编译结果签名：
 * 接收上下文，返回该节点渲染出的 HTML 字符串。
 */
type NodeRenderer = (ctx: RenderContext) => string;

/**
 * 编译单个节点
 */
function compileNode(node: TemplateASTNode): NodeRenderer {
  switch (node.kind) {
    case "html":
    case "text": {
      const content = node.content ?? "";
      return () => content;
    }

    case "directive": {
      return compileDirective(node.directive!);
    }

    default: {
      return () => "";
    }
  }
}

/**
 * 编译指令节点
 */
function compileDirective(directive: DirectiveNode): NodeRenderer {
  switch (directive.type) {
    case "text":
      return compileText(directive.expression, true);

    case "raw":
      return compileText(directive.expression, false);

    case "if":
      return compileIf(directive.branches ?? []);

    case "for":
      return compileFor(directive);

    case "component":
      return compileComponent(directive.attributes ?? {});

    case "slot":
      return compileSlot(directive.attributes?.name ?? "default");

    case "bind":
      return compileBind(directive.attributes ?? {});

    default: {
      // 自定义指令：由注册时提供的 compile 函数产出渲染逻辑
      const parser = findDirectiveParser(directive.raw);
      if (parser?.compile) return parser.compile(directive);
      // end / else-if / else 在 fold 阶段已折叠进 if/for 块，遇到就忽略
      return () => "";
    }
  }
}

/**
 * 编译文本插值 / 原样输出指令
 */
function compileText(expression: string | undefined, escape: boolean): NodeRenderer {
  if (!expression) return () => "";
  const evaluator = compileExpression(expression);
  return (ctx) => {
    const value = evaluator(ctx);
    if (value === null || value === undefined) return "";
    const str = typeof value === "string" ? value : String(value);
    return escape ? escapeHtml(str) : str;
  };
}

/**
 * 编译 @if 块
 *
 * 顺序求值每个分支的 condition，第一个 truthy 命中。
 * @else 分支无 condition，永远命中。
 * 所有分支都不命中时输出空串。
 */
function compileIf(branches: IfBranch[]): NodeRenderer {
  if (branches.length === 0) return () => "";

  const compiledBranches = branches.map((b) => ({
    evaluator: b.condition ? compileExpression(b.condition) : null,
    childRenderers: b.children.map(compileNode),
  }));

  return (ctx) => {
    for (const branch of compiledBranches) {
      if (branch.evaluator === null) {
        // @else 分支：前面都没命中才会到这里
        let out = "";
        for (const r of branch.childRenderers) out += r(ctx);
        return out;
      }
      const value = branch.evaluator(ctx);
      if (isTruthy(value)) {
        let out = "";
        for (const r of branch.childRenderers) out += r(ctx);
        return out;
      }
    }
    return "";
  };
}

/**
 * 编译 @for 块
 *
 * 对 iterable 求值后遍历，为每次迭代构造子上下文：
 *  - 注入 item 变量到子上下文 data
 *  - 若声明了 index 别名，也注入
 *  - 子上下文 parent 指向父上下文，使内层能访问外层变量
 */
function compileFor(directive: DirectiveNode): NodeRenderer {
  const loop = directive.loop;
  if (!loop) return () => "";

  const iterableEvaluator = compileExpression(loop.iterable);
  const childRenderers = (directive.children ?? []).map(compileNode);

  return (ctx) => {
    const iterable = iterableEvaluator(ctx);
    const items = toIterable(iterable);
    if (items.length === 0) return "";

    let out = "";
    for (let i = 0; i < items.length; i++) {
      const childData: Record<string, unknown> = {};
      childData[loop.item] = items[i];
      if (loop.index) childData[loop.index] = i;
      const childCtx: RenderContext = {
        data: childData,
        parent: ctx,
        registry: ctx.registry,
        slots: ctx.slots,
      };
      for (const r of childRenderers) out += r(childCtx);
    }
    return out;
  };
}

/**
 * 把任意值规整成可迭代数组
 *
 * - 数组：原样返回
 * - 字符串：按字符拆分
 * - 数字：0..n-1
 * - 其他对象的可枚举 own values：Object.values
 * - null/undefined：空数组
 */
function toIterable(value: unknown): unknown[] {
  if (value === null || value === undefined) return [];
  if (Array.isArray(value)) return value;
  if (typeof value === "string") return Array.from(value);
  if (typeof value === "number") {
    const arr: number[] = [];
    for (let i = 0; i < value; i++) arr.push(i);
    return arr;
  }
  if (typeof value === "object") {
    return Object.values(value as Record<string, unknown>);
  }
  return [];
}

/**
 * truthy 判定
 *
 * 模板里的条件判断语义与 JS 一致：
 *  - false / 0 / "" / null / undefined 为假
 *  - 其他为真
 */
function isTruthy(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  if (typeof value === "string") return value.length > 0;
  return true;
}

/**
 * 编译组件引用指令
 *
 * <!-- @component name="button" title="确定" -->
 * 从注册表取出名为 name 的组件，把 attributes 作为 props 传给子上下文。
 */
function compileComponent(attrs: Record<string, string>): NodeRenderer {
  const name = attrs.name;
  if (!name) return () => "";
  const props = Object.entries(attrs).filter(
    ([key]) =>
      key !== "name" &&
      key !== "__proto__" &&
      key !== "constructor" &&
      key !== "prototype",
  );

  return (ctx) => {
    const registry = ctx.registry;
    if (!registry) return "";
    const component = registry.get(name);
    if (!component) return "";

    const childData: Record<string, unknown> = { ...ctx.data };
    for (const [key, value] of props) childData[key] = value;

    const childCtx: RenderContext = {
      data: childData,
      parent: ctx,
      registry,
      slots: (ctx.data.slots as Record<string, string> | undefined) ?? ctx.slots,
    };
    return component.render(childCtx);
  };
}

/**
 * 编译插槽指令
 *
 * <!-- @slot name="header" -->
 * 从上下文 slots 里取出对应内容，没有则输出空串。
 */
function compileSlot(slotName: string): NodeRenderer {
  return (ctx) => {
    const slots = ctx.slots;
    if (!slots) return "";
    return slots[slotName] ?? "";
  };
}

/**
 * 编译扩展数据绑定指令
 *
 * <!-- @bind:href="url" --> 不修改 DOM 属性，而是把表达式结果写入
 * ctx.data.$bind.href，供自定义指令 / 组件 / 后续模板表达式读取。
 */
function compileBind(attrs: Record<string, string>): NodeRenderer {
  const entries = Object.entries(attrs).map(([key, expression]) => ({
    key,
    evaluator: compileExpression(expression),
  }));
  if (entries.length === 0) return () => "";

  return (ctx) => {
    let target = ctx.data.$bind;
    if (!target || typeof target !== "object") {
      target = {};
      ctx.data.$bind = target;
    }
    const bind = target as Record<string, unknown>;
    for (const entry of entries) {
      bind[entry.key] = entry.evaluator(ctx);
    }
    return "";
  };
}
