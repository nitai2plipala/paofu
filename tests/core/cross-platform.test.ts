import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../../");

/**
 * 会实际发布到 Edge 的产物目录。
 * vite-plugin 本身是构建时工具，允许使用 node:，不在此列。
 */
const RUNTIME_DIRS = [
  "core/dist",
  "hono-adapter/dist",
  "shared/dist",
  "examples/vite-function/dist",
];

function collectDistFiles(): string[] {
  const files: string[] = [];
  for (const rel of RUNTIME_DIRS) {
    const dir = path.join(ROOT, rel);
    assert.ok(
      existsSync(dir),
      `[paofu] missing build output: ${rel}. Run \`pnpm build\` first.`,
    );
    walk(dir, files);
  }
  assert.ok(files.length > 0, "[paofu] no runtime bundle found");
  return files;
}

function walk(dir: string, files: string[]): void {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, files);
    else if (entry.name.endsWith(".js")) files.push(full);
  }
}

/**
 * 去掉注释但保留字符串内容，避免字符串里的 `//` 被误删。
 */
function stripComments(code: string): string {
  let out = "";
  let state:
    | "code"
    | "line"
    | "block"
    | "single"
    | "double"
    | "template" = "code";
  let i = 0;

  while (i < code.length) {
    const ch = code[i];
    const next = code[i + 1];

    if (state === "code") {
      if (ch === "/" && next === "/") {
        state = "line";
        i += 2;
        continue;
      }
      if (ch === "/" && next === "*") {
        state = "block";
        i += 2;
        continue;
      }
      if (ch === "'") state = "single";
      else if (ch === '"') state = "double";
      else if (ch === "`") state = "template";
      out += ch;
      i++;
      continue;
    }

    if (state === "line") {
      if (ch === "\n") {
        state = "code";
        out += ch;
      }
      i++;
      continue;
    }

    if (state === "block") {
      if (ch === "*" && next === "/") {
        state = "code";
        i += 2;
      } else {
        i++;
      }
      continue;
    }

    // 字符串 / 模板字面量内部
    if (ch === "\\") {
      out += ch;
      if (i + 1 < code.length) out += code[i + 1];
      i += 2;
      continue;
    }
    out += ch;
    if (
      (state === "single" && ch === "'") ||
      (state === "double" && ch === '"') ||
      (state === "template" && ch === "`")
    ) {
      state = "code";
    }
    i++;
  }
  return out;
}

/** core/node 是明确允许的 Node 专用子入口 */
function isNodeOnlyEntry(file: string): boolean {
  return file.replace(/\\/g, "/").endsWith("/core/dist/node.js");
}

test("运行时产物实际代码不含 node: 内置模块 import", () => {
  for (const f of collectDistFiles()) {
    if (isNodeOnlyEntry(f)) continue;
    const code = stripComments(readFileSync(f, "utf-8"));
    assert.ok(
      !/from\s+["']node:/.test(code) &&
        !/import\s*\(["']node:/.test(code) &&
        !/require\s*\(["']node:/.test(code),
      `${f} contains node: import in actual code`,
    );
  }
});

test("运行时产物实际代码不含 new Function 或 eval", () => {
  for (const f of collectDistFiles()) {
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
  for (const f of collectDistFiles()) {
    if (isNodeOnlyEntry(f)) continue;
    const code = stripComments(readFileSync(f, "utf-8"));
    assert.ok(
      !/\bprocess\.cwd\b/.test(code) && !/\bprocess\.env\b/.test(code),
      `${f} references process.cwd() or process.env in actual code — Edge Runtime 无 process 全局`,
    );
  }
});

test("跨平台守卫覆盖所有运行时目录（构建缺失即失败）", () => {
  const files = collectDistFiles();
  assert.ok(
    files.some((f) => f.includes("hono-adapter")),
    "应覆盖 hono-adapter",
  );
  assert.ok(
    files.some((f) => f.includes("vite-function")),
    "应覆盖 Edge 示例 bundle",
  );
});
