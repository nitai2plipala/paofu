/**
 * 表达式求值器
 *
 * 关键约束：不使用 `new Function`、不使用 `eval`。
 *
 * 原因：Cloudflare Workers / Vercel Edge Runtime 默认禁止 `unsafe-eval`，
 * `new Function` 会在这些运行时抛 EvalError，导致核心库不可用。
 * Hono 本身也遵循只依赖 Web Standards 的设计，paofu 作为 Hono 生态
 * 的一员必须保持同样约束。
 *
 * 支持的子集（足以覆盖模板渲染 99% 场景）：
 *  - 标识符：title, user
 *  - 点访问：user.name, user.profile.age
 *  - 索引访问：items[0], map["key"]
 *  - `?.` 语法按 `.` 处理（对象为空时同样返回 undefined），不提供额外语义
 *  - 字面量："str", 'str', 123, true, false, null
 *  - 简单成员链混合：users[0].name
 *
 * 不支持（也不应支持）：
 *  - 函数调用（防 XSS 与副作用）
 *  - 算术 / 逻辑运算（模板里不该写这些）
 *  - 赋值、三元等（同上）
 *
 * 如果使用者需要更复杂逻辑，应当在路由层算好再传 data，
 * 而不是把逻辑塞进模板表达式。
 */

import type { RenderContext } from "@paofu2/shared";

/**
 * 一个已编译的表达式求值器
 */
export interface Evaluator {
  (ctx: RenderContext): unknown;
}

/**
 * 编译一个表达式字符串为求值器
 *
 * 编译失败会返回一个返回 undefined 的 evaluator，
 * 并在控制台告警，避免模板渲染整体崩溃。
 */
export function compileExpression(expression: string): Evaluator {
  // 去掉外层花括号（模板里常见 {{ expr }} 写法）
  const expr = expression.replace(/^\{\{|\}\}$/g, "").trim();
  if (expr === "") return () => undefined;

  const tokens = tokenize(expr);
  const ast = parseExpression(tokens);
  if (ast === null) {
    return () => undefined;
  }
  return (ctx) => evaluate(ast, ctx.data, ctx);
}

// ----------------------- Tokenizer -----------------------

type TokenType =
  | "ident"
  | "string"
  | "dot"
  | "qmark-dot" // ?.
  | "lbracket" // [
  | "rbracket" // ]
  | "string-literal"
  | "number-literal"
  | "true"
  | "false"
  | "null"
  | "unknown"
  | "eof";

interface Token {
  type: TokenType;
  value: string;
  pos: number;
}

/**
 * 把表达式字符串切成 token
 */
function tokenize(src: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    const pos = i;

    // 跳过空白
    if (ch === " " || ch === "\t" || ch === "\n" || ch === "\r") {
      i++;
      continue;
    }

    // 可选链 ?.
    if (ch === "?" && src[i + 1] === ".") {
      tokens.push({ type: "qmark-dot", value: "?.", pos });
      i += 2;
      continue;
    }

    // 点
    if (ch === ".") {
      tokens.push({ type: "dot", value: ".", pos });
      i++;
      continue;
    }

    // 方括号
    if (ch === "[") {
      tokens.push({ type: "lbracket", value: "[", pos });
      i++;
      continue;
    }
    if (ch === "]") {
      tokens.push({ type: "rbracket", value: "]", pos });
      i++;
      continue;
    }

    // 字符串字面量
    if (ch === '"' || ch === "'") {
      const quote = ch;
      let j = i + 1;
      let val = "";
      const escapes: Record<string, string> = {
        n: "\n",
        r: "\r",
        t: "\t",
        b: "\b",
        f: "\f",
        v: "\v",
        "0": "\0",
        "\\": "\\",
        '"': '"',
        "'": "'",
      };
      while (j < src.length && src[j] !== quote) {
        if (src[j] === "\\" && j + 1 < src.length) {
          const escaped = src[j + 1];
          val += escapes[escaped] ?? escaped;
          j += 2;
        } else {
          val += src[j];
          j++;
        }
      }
      if (j >= src.length) {
        // 未闭合字符串
        return tokens;
      }
      tokens.push({ type: "string-literal", value: val, pos });
      i = j + 1;
      continue;
    }

    // 数字字面量：最多一个小数点；第二个点留给成员访问解析，最终会失败
    if (/[0-9]/.test(ch)) {
      let val = "";
      let j = i;
      let dots = 0;
      while (j < src.length && (/[0-9]/.test(src[j]) || src[j] === ".")) {
        if (src[j] === ".") {
          dots++;
          if (dots > 1) break;
        }
        val += src[j];
        j++;
      }
      tokens.push({ type: "number-literal", value: val, pos });
      i = j;
      continue;
    }

    // 标识符 / 关键字
    if (/[a-zA-Z_$]/.test(ch)) {
      let val = "";
      let j = i;
      while (j < src.length && /[a-zA-Z0-9_$]/.test(src[j])) {
        val += src[j];
        j++;
      }
      if (val === "true") tokens.push({ type: "true", value: val, pos });
      else if (val === "false") tokens.push({ type: "false", value: val, pos });
      else if (val === "null") tokens.push({ type: "null", value: val, pos });
      else tokens.push({ type: "ident", value: val, pos });
      i = j;
      continue;
    }

    // 遇到未知字符：产出 unknown token 后停止
    // parser 见 unknown 会判定表达式不支持，整体返回 undefined
    tokens.push({ type: "unknown", value: ch, pos });
    return tokens;
  }
  tokens.push({ type: "eof", value: "", pos: src.length });
  return tokens;
}

// ----------------------- Parser -----------------------

type ExprNode =
  | { kind: "ident"; name: string }
  | { kind: "literal"; value: unknown }
  | { kind: "member"; object: ExprNode; property: ExprNode; optional: boolean };

/**
 * 递归下降解析器
 *
 * Grammar:
 *   expression := primary ( memberAccess )*
 *   memberAccess := ( "." | "?." ) ident   // ?. 与 . 等价
 *                | "[" expression "]"
 *   primary := ident | literal
 */
function parseExpression(tokens: Token[]): ExprNode | null {
  if (tokens.length === 0) return null;
  let cursor = 0;

  const base = parsePrimary(tokens, cursor);
  if (base === null) return null;
  cursor = base.next;
  let node: ExprNode = base.node;

  while (cursor < tokens.length) {
    const t = tokens[cursor];
    if (t.type === "eof" || t.type === "rbracket") break;
    // unknown token（如算术运算符 + - * /）导致整体解析失败
    if (t.type === "unknown") return null;

    if (t.type === "dot" || t.type === "qmark-dot") {
      const optional = t.type === "qmark-dot";
      const next = tokens[cursor + 1];
      if (!next || next.type !== "ident") return null;
      node = {
        kind: "member",
        object: node,
        property: { kind: "literal", value: next.value },
        optional,
      };
      cursor += 2;
      continue;
    }

    if (t.type === "lbracket") {
      const inner = parseExpression(tokens.slice(cursor + 1));
      if (inner === null) return null;
      // 找到匹配的 ]
      let depth = 1;
      let j = cursor + 1;
      while (j < tokens.length && depth > 0) {
        if (tokens[j].type === "lbracket") depth++;
        else if (tokens[j].type === "rbracket") depth--;
        if (depth === 0) break;
        j++;
      }
      if (depth !== 0) return null;
      node = {
        kind: "member",
        object: node,
        property: inner,
        optional: false,
      };
      cursor = j + 1;
      continue;
    }

    // 未知 token，解析失败
    return null;
  }

  return node;
}

function parsePrimary(
  tokens: Token[],
  cursor: number,
): { node: ExprNode; next: number } | null {
  const t = tokens[cursor];
  if (!t) return null;

  switch (t.type) {
    case "ident":
      return { node: { kind: "ident", name: t.value }, next: cursor + 1 };
    case "string-literal":
      return { node: { kind: "literal", value: t.value }, next: cursor + 1 };
    case "number-literal": {
      const num = Number(t.value);
      if (Number.isNaN(num)) return null;
      return { node: { kind: "literal", value: num }, next: cursor + 1 };
    }
    case "true":
      return { node: { kind: "literal", value: true }, next: cursor + 1 };
    case "false":
      return { node: { kind: "literal", value: false }, next: cursor + 1 };
    case "null":
      return { node: { kind: "literal", value: null }, next: cursor + 1 };
    default:
      return null;
  }
}

// ----------------------- Evaluator -----------------------

/** 禁止通过模板表达式访问对象的原型链 / 构造器 */
function isUnsafeKey(key: unknown): boolean {
  return (
    key === "__proto__" || key === "constructor" || key === "prototype"
  );
}

function evaluate(node: ExprNode, data: Record<string, unknown>, ctx: RenderContext): unknown {
  switch (node.kind) {
    case "literal":
      return node.value;
    case "ident":
      // 先从当前 data 取，取不到时从父上下文链取
      if (Object.prototype.hasOwnProperty.call(data, node.name)) {
        return data[node.name];
      }
      if (ctx.parent) {
        return evaluate(node, ctx.parent.data, ctx.parent);
      }
      return undefined;
    case "member": {
      const obj = evaluate(node.object, data, ctx);
      if (obj === null || obj === undefined) {
        return node.optional ? undefined : undefined;
      }
      const key = evaluate(node.property, data, ctx);
      if (
        (typeof key === "string" || typeof key === "number") &&
        !isUnsafeKey(key)
      ) {
        return (obj as Record<string | number, unknown>)[key];
      }
      return undefined;
    }
    default:
      return undefined;
  }
}
