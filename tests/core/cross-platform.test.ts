import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../../");

/**
 * 收集所有 dist 产物路径
 */
function collectDistFiles(): string[] {
  const pkgs = ["core", "hono-adapter", "shared"];
  const files: string[] = [];
  for (const pkg of pkgs) {
    const dir = path.join(ROOT, pkg, "dist");
    if (!existsSync(dir)) continue;
    for (const name of readdirSync(dir)) {
      if (name.endsWith(".js")) {
        files.push(path.join(dir, name));
      }
    }
  }
  return files;
}

/**
 * 去掉 JS 源码里的注释后再做守卫检查
 *
 * 注释里出现的 `node:fs` / `new Function` 等只是说明文字，
 * 不应被当作真实依赖。只检查实际可执行代码。
 */
function stripComments(code: string): string {
  // 去掉块注释 /* ... */
  let out = code.replace(/\/\*[\s\S]*?\*\//g, "");
  // 去掉行注释 // ...
  out = out.replace(/\/\/[^\n]*/g, "");
  return out;
}

test("运行时产物实际代码不含 node: 内置模块 import", () => {
  const files = collectDistFiles();
  if (files.length === 0) {
    // dist 未构建时跳过
    return;
  }
  for (const f of files) {
    const code = stripComments(readFileSync(f, "utf-8"));
    // @paofu2/core 主入口与 hono-adapter 不应 import 任何 node: 模块
    // 例外：@paofu2/core/dist/node.js 允许 node:fs/promises
    if (f.endsWith("node.js")) continue;
    assert.ok(
      !/from\s+["']node:/.test(code) && !/import\s*\(["']node:/.test(code),
      `${f} contains node: import in actual code`,
    );
  }
});

test("运行时产物实际代码不含 new Function 或 eval", () => {
  const files = collectDistFiles();
  if (files.length === 0) return;
  for (const f of files) {
    const code = stripComments(readFileSync(f, "utf-8"));
    assert.ok(
      !/\bnew Function\b/.test(code),
      `${f} contains new Function in actual code — 违反 CF Workers / Vercel Edge CSP`,
    );
    assert.ok(
      !/\beval\s*\(/.test(code),
      `${f} contains eval() in actual code — 违反 CF Workers / Vercel Edge CSP`,
    );
  }
});

test("运行时产物实际代码不引用 process.cwd / process.env", () => {
  const files = collectDistFiles();
  if (files.length === 0) return;
  for (const f of files) {
    if (f.endsWith("node.js")) continue;
    const code = stripComments(readFileSync(f, "utf-8"));
    assert.ok(
      !/\bprocess\.cwd\b/.test(code) && !/\bprocess\.env\b/.test(code),
      `${f} references process.cwd() or process.env in actual code — Edge Runtime 无 process 全局`,
    );
  }
});
