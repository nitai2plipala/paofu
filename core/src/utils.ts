/**
 * 工具函数
 */

/**
 * HTML 转义
 *
 * 文本插值默认会转义，防止 XSS。
 * 使用者需要原样输出时使用 `<!-- @raw -->` 指令。
 */
const HTML_ESCAPE_MAP: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(input: string): string {
  return input.replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch] ?? ch);
}
