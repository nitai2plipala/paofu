/**
 * 解析器
 *
 * 把模板 HTML 字符串解析成 TemplateAST。
 *
 * 两阶段：
 *  1. flatten 阶段：扫描注释，产出扁平节点列表（html 片段 / 指令节点）
 *  2. fold 阶段：把 @if ... @else-if ... @else ... @end 与 @for ... @end
 *     折叠成带 children / branches 的块节点
 *
 * 这样保证：
 *  - 浏览器直接打开 HTML 时，注释不渲染，UI 不被破坏
 *  - core 接收的是合法 HTML 字符串，零额外标记
 *  - 结构性指令 @if / @for 形成嵌套 AST，方便 compiler 递归编译
 */

import type {
  DirectiveNode,
  TemplateAST,
  TemplateASTNode,
} from "@paofu2/shared";
import { DIRECTIVE_PREFIX } from "@paofu2/shared";
import { findDirectiveParser } from "./directives.js";

/**
 * 把源 HTML 字符串解析为 AST
 */
export function parse(source: string): TemplateAST {
  const flatNodes = flattenParse(source);
  const nodes = foldBlocks(flatNodes, source);
  return { nodes, source };
}

// ----------------------- Flatten 阶段 -----------------------

/**
 * 控制流指令类型：这些指令本身不产生输出，独占一行时可以整行吞掉。
 *
 * text / raw / bind / component / slot 不在其中——它们或产生内容、
 * 或有行内语义，吞掉整行会改变用户期望的排版，因此保持原样。
 */
function isControlFlow(type: string): boolean {
  return (
    type === "if" ||
    type === "else-if" ||
    type === "else" ||
    type === "for" ||
    type === "end"
  );
}

/** 只含空白（空格 / 制表符 / 回车）的字符串视为“行内只剩空白” */
function isLineBlank(s: string): boolean {
  return /^[\t \r]*$/.test(s);
}

/**
 * 判断指令注释是否独占一行，并返回需要纳入指令节点的整行范围。
 *
 * “独占一行”指：该行从行首到 `<!--` 之间只有空白，
 * 从 `-->` 到行末也只有空白。满足时把节点范围扩展为：
 *  - start: 行首（吞掉缩进）
 *  - end:   行尾换行符之后（吞掉该行换行）
 *
 * 这样 HTML buffer 不会包含这一行的缩进与换行，渲染后不留空行。
 * 行内写法（前后有文字 / 标签）返回 undefined，节点范围保持注释本身。
 */
function ownLineRange(
  source: string,
  openIdx: number,
  commentEndPos: number,
): { lineStart: number; afterNewline: number } | undefined {
  const lineStart = source.lastIndexOf("\n", openIdx - 1) + 1;
  const nextNl = source.indexOf("\n", commentEndPos);
  const lineEnd = nextNl === -1 ? source.length : nextNl;
  const afterNewline = nextNl === -1 ? source.length : nextNl + 1;

  if (!isLineBlank(source.slice(lineStart, openIdx))) return undefined;
  if (!isLineBlank(source.slice(commentEndPos, lineEnd))) return undefined;

  return { lineStart, afterNewline };
}

/**
 * 扁平扫描：产出 html 片段节点与指令节点的混合列表
 *
 * 维护一个 htmlBufferStart 游标，指向"尚未刷出的 html 片段起点"。
 * 遇到指令注释时，先把 [htmlBufferStart, 注释前) 刷出，
 * 再 push 指令节点，然后推进 htmlBufferStart 到注释后。
 *
 * 普通注释（非指令）不刷出，让它在后续 html 片段里连续输出，
 * 这样普通注释保留在最终 HTML 里（浏览器可见，UI 不破坏）。
 */
function flattenParse(source: string): TemplateASTNode[] {
  const nodes: TemplateASTNode[] = [];
  const len = source.length;

  const COMMENT_OPEN = "<!--";
  const COMMENT_CLOSE = "-->";

  let cursor = 0;
  let htmlBufferStart = 0;

  while (cursor < len) {
    const openIdx = source.indexOf(COMMENT_OPEN, cursor);
    if (openIdx === -1) {
      break;
    }

    const closeIdx = source.indexOf(COMMENT_CLOSE, openIdx + COMMENT_OPEN.length);
    if (closeIdx === -1) {
      break;
    }

    const commentStart = openIdx + COMMENT_OPEN.length;
    const commentEnd = closeIdx;
    const commentBody = source.slice(commentStart, commentEnd);
    const commentEndPos = closeIdx + COMMENT_CLOSE.length;

    if (commentBody.trim().startsWith(DIRECTIVE_PREFIX)) {
      // 先确认是合法指令，再决定是否刷出 HTML。
      // 未知/写错的指令整段留在 HTML buffer 里原样输出，避免重复。
      const directive = parseDirective(commentBody, openIdx, commentEndPos);
      if (directive) {
        // 控制流指令独占一行时吞掉整行：节点范围扩展到行首与行尾换行之后，
        // 于是该行的缩进与换行都不会进入 HTML 片段，渲染后不留空行。
        // 行内写法（前后有文字/标签）不满足条件，保持原样。
        const line = isControlFlow(directive.type)
          ? ownLineRange(source, openIdx, commentEndPos)
          : undefined;
        const nodeStart = line ? line.lineStart : openIdx;
        const nodeEnd = line ? line.afterNewline : commentEndPos;

        flushHtml(nodes, source, htmlBufferStart, nodeStart);
        nodes.push({
          kind: "directive",
          directive,
          start: nodeStart,
          end: nodeEnd,
        });
        htmlBufferStart = nodeEnd;
      }
    }
    // 普通注释：归入 html 片段，不推进 htmlBufferStart

    cursor = commentEndPos;
  }

  flushHtml(nodes, source, htmlBufferStart, len);
  return nodes;
}

/**
 * 把源字符串 [start, end) 区间作为一个 html 节点追加到 nodes
 *
 * 空区间会被忽略。
 */
function flushHtml(
  nodes: TemplateASTNode[],
  source: string,
  start: number,
  end: number,
): void {
  if (start >= end) return;
  const content = source.slice(start, end);
  if (content.length === 0) return;
  nodes.push({ kind: "html", content, start, end });
}

/**
 * 把一段注释内容解析为指令节点
 */
function parseDirective(
  raw: string,
  start: number,
  end: number,
): DirectiveNode | undefined {
  const parser = findDirectiveParser(raw);
  if (!parser) return undefined;
  const rest = parser.parse(raw, start, end);
  return { type: parser.type, ...rest };
}

// ----------------------- Fold 阶段 -----------------------

/**
 * 把扁平节点列表里的 @if/@for/@else-if/@else/@end 折叠成块节点
 *
 * 算法：单趟扫描 + 递归下降
 *  - 遇到 @if：开新块，递归收集到 @else-if / @else / @end
 *  - 遇到 @for：开新块，递归收集到 @end
 *  - 遇到 @else-if / @else / @end 在顶层（无对应 @if/@for 开启）：
 *    视为非法结构，降级按普通 html 片段保留注释原文（不破坏输出）
 *  - 其他节点原样保留
 */
interface FoldResult {
  nodes: TemplateASTNode[];
  consumed: number;
}

/** 把任意节点还原成它原本的 HTML 文本（未闭合/非法结构原样吐出） */
function asOriginalHtml(source: string, node: TemplateASTNode): TemplateASTNode {
  return {
    kind: "html",
    content: source.slice(node.start, node.end),
    start: node.start,
    end: node.end,
  };
}

function foldBlocks(nodes: TemplateASTNode[], source: string): TemplateASTNode[] {
  const result: TemplateASTNode[] = [];
  let i = 0;
  while (i < nodes.length) {
    const node = nodes[i];
    if (node.kind === "directive") {
      const t = node.directive!.type;
      if (t === "if") {
        const folded = foldIf(nodes, i, source);
        result.push(...folded.nodes);
        i += folded.consumed;
        continue;
      }
      if (t === "for") {
        const folded = foldFor(nodes, i, source);
        result.push(...folded.nodes);
        i += folded.consumed;
        continue;
      }
      if (t === "else-if" || t === "else" || t === "end") {
        // 顶层出现这些标签：非法结构，原样保留注释文本便于排查
        result.push(asOriginalHtml(source, node));
        i++;
        continue;
      }
    }
    result.push(node);
    i++;
  }
  return result;
}

/**
 * 折叠 @if 块
 *
 * 从 startIndex 指向 @if 节点开始，
 * 收集到与之配对的 @end 为止，中间的 @else-if / @else 作为分支。
 *
 * 返回折叠后的块节点与消费的节点数。
 */
function foldIf(
  nodes: TemplateASTNode[],
  startIndex: number,
  source: string,
): FoldResult {
  const ifNode = nodes[startIndex];
  const ifDirective = ifNode.directive!;
  const startOffset = ifNode.start;
  const branches: NonNullable<DirectiveNode["branches"]> = [
    {
      condition: ifDirective.expression,
      children: [],
    },
  ];
  let currentBranch = branches[0];

  let i = startIndex + 1;
  let endOffset = ifNode.end;
  let closed = false;
  let invalid = false;

  while (i < nodes.length) {
    const node = nodes[i];
    if (node.kind === "directive") {
      const t = node.directive!.type;
      if (t === "end") {
        endOffset = node.end;
        closed = true;
        i++;
        break;
      }
      if (t === "else-if") {
        // @else 之后不能再出现 @else-if：整段按原样输出
        if (branches.some((b) => b.condition === undefined)) invalid = true;
        branches.push({
          condition: node.directive!.expression,
          children: [],
        });
        currentBranch = branches[branches.length - 1];
        i++;
        continue;
      }
      if (t === "else") {
        if (branches.some((b) => b.condition === undefined)) invalid = true;
        branches.push({
          condition: undefined,
          children: [],
        });
        currentBranch = branches[branches.length - 1];
        i++;
        continue;
      }
      if (t === "if") {
        // 嵌套 @if：递归折叠
        const inner = foldIf(nodes, i, source);
        currentBranch.children.push(...inner.nodes);
        i += inner.consumed;
        continue;
      }
      if (t === "for") {
        // 嵌套 @for：递归折叠
        const inner = foldFor(nodes, i, source);
        currentBranch.children.push(...inner.nodes);
        i += inner.consumed;
        continue;
      }
    }
    currentBranch.children.push(node);
    i++;
  }

  // 没有配对的 @end，或分支顺序非法：整段原样吐出
  if (!closed || invalid) {
    return {
      nodes: nodes.slice(startIndex, i).map((n) => asOriginalHtml(source, n)),
      consumed: i - startIndex,
    };
  }

  return {
    nodes: [
      {
        kind: "directive",
        directive: {
          ...ifDirective,
          branches,
        },
        start: startOffset,
        end: endOffset,
      },
    ],
    consumed: i - startIndex,
  };
}

/**
 * 折叠 @for 块
 *
 * 从 startIndex 指向 @for 节点开始，
 * 收集到与之配对的 @end 为止，中间所有节点（含嵌套 @if/@for）作为 children。
 */
function foldFor(
  nodes: TemplateASTNode[],
  startIndex: number,
  source: string,
): FoldResult {
  const forNode = nodes[startIndex];
  const forDirective = forNode.directive!;
  const startOffset = forNode.start;
  const children: TemplateASTNode[] = [];

  let i = startIndex + 1;
  let endOffset = forNode.end;
  let closed = false;

  while (i < nodes.length) {
    const node = nodes[i];
    if (node.kind === "directive") {
      const t = node.directive!.type;
      if (t === "end") {
        endOffset = node.end;
        closed = true;
        i++;
        break;
      }
      if (t === "if") {
        const inner = foldIf(nodes, i, source);
        children.push(...inner.nodes);
        i += inner.consumed;
        continue;
      }
      if (t === "for") {
        const inner = foldFor(nodes, i, source);
        children.push(...inner.nodes);
        i += inner.consumed;
        continue;
      }
      // else-if / else 在 @for 块内出现：非法，降级保留原文
      if (t === "else-if" || t === "else") {
        children.push(asOriginalHtml(source, node));
        i++;
        continue;
      }
    }
    children.push(node);
    i++;
  }

  // 没有配对的 @end：整段原样吐出
  if (!closed) {
    return {
      nodes: nodes.slice(startIndex, i).map((n) => asOriginalHtml(source, n)),
      consumed: i - startIndex,
    };
  }

  return {
    nodes: [
      {
        kind: "directive",
        directive: {
          ...forDirective,
          children,
        },
        start: startOffset,
        end: endOffset,
      },
    ],
    consumed: i - startIndex,
  };
}
