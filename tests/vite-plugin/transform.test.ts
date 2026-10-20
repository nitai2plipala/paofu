import { test } from "node:test";
import assert from "node:assert/strict";
import { transformHtmlToModule } from "@paofu2/vite-plugin";

test("transformHtmlToModule：导出 source 与 render", () => {
  const source = "<h1><!-- @text title --></h1>";
  const moduleCode = transformHtmlToModule(source, "pages/index.html");

  assert.ok(moduleCode.includes("export const source"), "应有 source 导出");
  assert.ok(moduleCode.includes("export function render"), "应有 render 函数导出");
  assert.ok(moduleCode.includes("export default"), "应有 default 导出");
  assert.ok(moduleCode.includes(JSON.stringify(source)), "应内联原始 HTML");
  // 跨平台守卫：产物实际代码不应含 new Function / node: 模块
  // 注释里的说明文字不算
  const stripped = moduleCode.replace(/\/\/[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.ok(!/\bnew Function\b/.test(stripped), "产物实际代码不含 new Function");
  assert.ok(!/from\s+["']node:/.test(stripped), "产物实际代码不含 node: 模块");
});

test("transformHtmlToModule：包含文件路径注释", () => {
  const moduleCode = transformHtmlToModule("<p>x</p>", "pages/x.html");
  assert.ok(moduleCode.includes("pages/x.html"));
});
