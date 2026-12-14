/**
 * 指令注册表
 *
 * paofu 的所有模板语法以 HTML 注释形式书写，
 * 指令解析器需要知道如何从注释内容里识别指令名与参数。
 *
 * 这个模块集中维护内置指令的识别规则，
 * 也允许使用者扩展自定义指令。
 */

import type {
  CompiledTemplate,
  DirectiveNode,
  DirectiveType,
} from "@paofu2/shared";
import { BIND_DIRECTIVE, DIRECTIVE_PREFIX } from "@paofu2/shared";

/**
 * 注释内部只允许“指令 + 参数”，不允许把别的内容夹在指令名里。
 * 例如 @textual / @endfoo 不是指令，必须原样输出。
 */
function hasArgument(body: string, keyword: string): boolean {
  return (
    body.length > keyword.length &&
    body.startsWith(keyword) &&
    /\s/.test(body[keyword.length]) &&
    body.slice(keyword.length).trim().length > 0
  );
}

function hasNameAttr(body: string, keyword: string): boolean {
  if (!(body.startsWith(keyword) && /\s/.test(body[keyword.length] ?? ""))) {
    return false;
  }
  const rest = body.slice(keyword.length).trim();
  return /\bname\s*=\s*"/.test(rest);
}

/**
 * 指令解析器接口
 *
 * 输入是注释内去掉首尾 `<!--` `-->` 后的原始内容，
 * 输出是该指令的参数与具名属性。
 */
export interface DirectiveParser {
  /** 匹配的指令类型；自定义指令可使用任意字符串 */
  type: DirectiveType;
  /** 是否能处理某段注释内容 */
  match(raw: string): boolean;
  /** 解析注释内容，产出指令节点 */
  parse(raw: string, start: number, end: number): Omit<DirectiveNode, "type">;
  /** 运行时渲染函数：让自定义指令真正产出 HTML */
  compile?(directive: DirectiveNode): CompiledTemplate;
  /**
   * 构建期代码生成：Vite 预编译路径使用。
   * 返回一段直接拼到 render 函数里的 JS 语句。
   */
  compileCode?(directive: DirectiveNode, dataExpr: string): string;
}

/**
 * 内置指令列表
 *
 * 解析阶段会按顺序尝试每个指令解析器，
 * 第一个匹配成功的胜出。
 *
 * 顺序敏感：
 *  - end 必须早于 if / else-if / else / for：
 *    @end if / @end for 这种带后缀的写法会被 if / for 的 startsWith 误匹配。
 *  - else-if 必须早于 else：@else-if 会被 else 的 startsWith("@else") 误匹配。
 */
const builtinParsers: DirectiveParser[] = [
  {
    type: "end",
    match(raw) {
      const body = raw.trim();
      // 只接受 <!-- @end --> / <!-- @end if --> / <!-- @end for -->
      return /^@end(?:\s+(?:if|for))?$/.test(body);
    },
    parse(raw, start, end) {
      return { raw, start, end };
    },
  },
  {
    type: "else-if",
    match(raw) {
      return hasArgument(raw.trim(), `${DIRECTIVE_PREFIX}else-if`);
    },
    parse(raw, start, end) {
      const body = raw.trim().slice(`${DIRECTIVE_PREFIX}else-if`.length).trim();
      return { raw, expression: body, start, end };
    },
  },
  {
    type: "else",
    match(raw) {
      return raw.trim() === `${DIRECTIVE_PREFIX}else`;
    },
    parse(raw, start, end) {
      return { raw, start, end };
    },
  },
  {
    type: "if",
    match(raw) {
      return hasArgument(raw.trim(), `${DIRECTIVE_PREFIX}if`);
    },
    parse(raw, start, end) {
      const body = raw.trim().slice(`${DIRECTIVE_PREFIX}if`.length).trim();
      return { raw, expression: body, start, end };
    },
  },
  {
    type: "for",
    match(raw) {
      const body = raw.trim();
      return (
        hasArgument(body, `${DIRECTIVE_PREFIX}for`) &&
        parseForExpression(body.slice(`${DIRECTIVE_PREFIX}for`.length).trim()) !==
          undefined
      );
    },
    parse(raw, start, end) {
      const body = raw.trim().slice(`${DIRECTIVE_PREFIX}for`.length).trim();
      // body 形如 "item in list" 或 "(item, index) in list"
      const loop = parseForExpression(body);
      return { raw, expression: body, loop, start, end };
    },
  },
  {
    type: "slot",
    match(raw) {
      return hasNameAttr(raw.trim(), `${DIRECTIVE_PREFIX}slot`);
    },
    parse(raw, start, end) {
      const body = raw.trim().slice(`${DIRECTIVE_PREFIX}slot`.length).trim();
      const attributes = parseAttrs(body);
      return { raw, attributes, start, end };
    },
  },
  {
    type: "component",
    match(raw) {
      return hasNameAttr(raw.trim(), `${DIRECTIVE_PREFIX}component`);
    },
    parse(raw, start, end) {
      const body = raw.trim().slice(`${DIRECTIVE_PREFIX}component`.length).trim();
      const attributes = parseAttrs(body);
      return { raw, attributes, start, end };
    },
  },
  {
    type: "raw",
    match(raw) {
      return hasArgument(raw.trim(), `${DIRECTIVE_PREFIX}raw`);
    },
    parse(raw, start, end) {
      const body = raw.trim().slice(`${DIRECTIVE_PREFIX}raw`.length).trim();
      return { raw, expression: body, start, end };
    },
  },
  {
    type: "bind",
    match(raw) {
      const body = raw.trim();
      const rest = body.slice(BIND_DIRECTIVE.length).trim();
      return body.startsWith(BIND_DIRECTIVE) && /^[a-zA-Z_][\w-]*\s*=\s*"/.test(rest);
    },
    parse(raw, start, end) {
      const body = raw.trim().slice(BIND_DIRECTIVE.length).trim();
      const attributes = parseAttrs(body);
      return { raw, attributes, start, end };
    },
  },
  {
    type: "text",
    match(raw) {
      return hasArgument(raw.trim(), `${DIRECTIVE_PREFIX}text`);
    },
    parse(raw, start, end) {
      const body = raw.trim().slice(`${DIRECTIVE_PREFIX}text`.length).trim();
      return { raw, expression: body, start, end };
    },
  },
];

const customParsers: DirectiveParser[] = [];

/**
 * 自定义指令注册表版本号。
 * 每次注册 / 清空都会自增，编译缓存据此失效。
 */
let directiveRevision = 0;

export function getDirectiveRevision(): number {
  return directiveRevision;
}

/**
 * 注册自定义指令解析器
 */
export function registerDirective(parser: DirectiveParser): void {
  customParsers.push(parser);
  directiveRevision++;
}

/**
 * 查找能处理某段注释内容的指令解析器
 *
 * 自定义指令优先于内置指令，方便使用者覆盖默认行为。
 */
export function findDirectiveParser(raw: string): DirectiveParser | undefined {
  return (
    customParsers.find((p) => p.match(raw)) ||
    builtinParsers.find((p) => p.match(raw))
  );
}

/**
 * 清空自定义指令注册表（主要给测试用）
 */
export function clearCustomDirectives(): void {
  customParsers.length = 0;
  directiveRevision++;
}

/**
 * 解析 @for 指令的表达式
 *
 * 支持两种形式：
 *  - `item in list`
 *  - `(item, index) in list`
 *
 * 返回 LoopDescriptor，调用方挂到 directive.loop。
 */
export function parseForExpression(body: string): {
  item: string;
  index?: string;
  iterable: string;
} | undefined {
  if (!body) return undefined;

  // 从右往左找 " in "：左边部分必须整体是合法别名，
  // 因此 `item in list in other` 会因为左侧 `item in list` 非法而拒绝解析。
  const matches = Array.from(body.matchAll(/\bin\b/g));
  const inMatch = matches[matches.length - 1];
  if (!inMatch || inMatch.index === undefined) return undefined;

  const leftRaw = body.slice(0, inMatch.index).trim();
  const iterable = body.slice(inMatch.index + inMatch[0].length).trim();
  if (!leftRaw || !iterable) return undefined;

  let item: string;
  let index: string | undefined;

  if (leftRaw.startsWith("(") && leftRaw.endsWith(")")) {
    // (item, index) 形式
    const inner = leftRaw.slice(1, -1).trim();
    const parts = inner.split(",").map((s) => s.trim()).filter(Boolean);
    if (parts.length === 0) return undefined;
    item = parts[0];
    if (parts.length >= 2) index = parts[1];
  } else {
    item = leftRaw;
  }

  // 别名必须是合法标识符
  if (!/^[a-zA-Z_$][\w$]*$/.test(item)) return undefined;
  if (index && !/^[a-zA-Z_$][\w$]*$/.test(index)) return undefined;

  return { item, index, iterable };
}

/**
 * 简易属性解析
 *
 * 把 `name="value" other="x"` 形式解析成键值对。
 * 不依赖完整 HTML 解析器，足够处理模板里常见的属性写法。
 */
function parseAttrs(input: string): Record<string, string> {
  const result: Record<string, string> = {};
  const re = /([a-zA-Z_][\w-]*)\s*=\s*"([^"]*)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(input)) !== null) {
    result[m[1]] = m[2];
  }
  return result;
}
