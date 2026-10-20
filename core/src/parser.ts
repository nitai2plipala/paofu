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
  const nodes = foldBlocks(flatNodes);
  return { nodes, source };
}

// ----------------------- Flatten 阶段 -----------------------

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
      // 这是一个 paofu 指令
      flushHtml(nodes, source, htmlBufferStart, openIdx);

      const directive = parseDirective(commentBody, openIdx, commentEndPos);
      if (directive) {
        nodes.push({
          kind: "directive",
          directive,
          start: openIdx,
          end: commentEndPos,
        });
        htmlBufferStart = commentEndPos;
      }
      // 无法识别的指令按普通注释保留：不推进 htmlBufferStart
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
function foldBlocks(nodes: TemplateASTNode[]): TemplateASTNode[] {
  const result: TemplateASTNode[] = [];
  let i = 0;
  while (i < nodes.length) {
    const node = nodes[i];
    if (node.kind === "directive") {
      const t = node.directive!.type;
      if (t === "if") {
        const { block, consumed } = foldIf(nodes, i);
        result.push(block);
        i += consumed;
        continue;
      }
      if (t === "for") {
        const { block, consumed } = foldFor(nodes, i);
        result.push(block);
        i += consumed;
        continue;
      }
      if (t === "else-if" || t === "else" || t === "end") {
        // 顶层出现这些标签：非法结构，降级保留为 html 片段
        // 不破坏输出，让使用者能在浏览器里看到原始注释便于排查
        result.push({
          kind: "html",
          content: `<!--${node.directive!.raw}-->`,
          start: node.start,
          end: node.end,
        });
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
): { block: TemplateASTNode; consumed: number } {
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
  let consumed = 1;

  while (i < nodes.length) {
    const node = nodes[i];
    if (node.kind === "directive") {
      const t = node.directive!.type;
      if (t === "end") {
        endOffset = node.end;
        consumed = i - startIndex + 1;
        break;
      }
      if (t === "else-if") {
        branches.push({
          condition: node.directive!.expression,
          children: [],
        });
        currentBranch = branches[branches.length - 1];
        i++;
        consumed = i - startIndex;
        continue;
      }
      if (t === "else") {
        branches.push({
          condition: undefined,
          children: [],
        });
        currentBranch = branches[branches.length - 1];
        i++;
        consumed = i - startIndex;
        continue;
      }
      if (t === "if") {
        // 嵌套 @if：递归折叠
        const inner = foldIf(nodes, i);
        currentBranch.children.push(inner.block);
        i += inner.consumed;
        consumed = i - startIndex;
        continue;
      }
      if (t === "for") {
        // 嵌套 @for：递归折叠
        const inner = foldFor(nodes, i);
        currentBranch.children.push(inner.block);
        i += inner.consumed;
        consumed = i - startIndex;
        continue;
      }
    }
    currentBranch.children.push(node);
    i++;
    consumed = i - startIndex;
  }

  // 没找到 @end：降级，把整个 @if 当普通 html 片段保留
  if (consumed === 1) {
    return {
      block: {
        kind: "html",
        content: `<!--${ifDirective.raw}-->`,
        start: startOffset,
        end: endOffset,
      },
      consumed: 1,
    };
  }

  return {
    block: {
      kind: "directive",
      directive: {
        ...ifDirective,
        branches,
      },
      start: startOffset,
      end: endOffset,
    },
    consumed,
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
): { block: TemplateASTNode; consumed: number } {
  const forNode = nodes[startIndex];
  const forDirective = forNode.directive!;
  const startOffset = forNode.start;
  const children: TemplateASTNode[] = [];

  let i = startIndex + 1;
  let endOffset = forNode.end;
  let consumed = 1;

  while (i < nodes.length) {
    const node = nodes[i];
    if (node.kind === "directive") {
      const t = node.directive!.type;
      if (t === "end") {
        endOffset = node.end;
        consumed = i - startIndex + 1;
        break;
      }
      if (t === "if") {
        const inner = foldIf(nodes, i);
        children.push(inner.block);
        i += inner.consumed;
        consumed = i - startIndex;
        continue;
      }
      if (t === "for") {
        const inner = foldFor(nodes, i);
        children.push(inner.block);
        i += inner.consumed;
        consumed = i - startIndex;
        continue;
      }
      // else-if / else 在 @for 块内出现：非法，降级保留原文
      if (t === "else-if" || t === "else") {
        children.push({
          kind: "html",
          content: `<!--${node.directive!.raw}-->`,
          start: node.start,
          end: node.end,
        });
        i++;
        consumed = i - startIndex;
        continue;
      }
    }
    children.push(node);
    i++;
    consumed = i - startIndex;
  }

  // 没找到 @end：降级
  if (consumed === 1) {
    return {
      block: {
        kind: "html",
        content: `<!--${forDirective.raw}-->`,
        start: startOffset,
        end: endOffset,
      },
      consumed: 1,
    };
  }

  return {
    block: {
      kind: "directive",
      directive: {
        ...forDirective,
        children,
      },
      start: startOffset,
      end: endOffset,
    },
    consumed,
  };
}
