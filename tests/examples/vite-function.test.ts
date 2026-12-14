import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

test("示例 vite-function：Edge 构建产物不含 Node server 依赖", () => {
  const file = new URL(
    "../../examples/vite-function/dist/server.js",
    import.meta.url,
  );
  if (!existsSync(file)) return; // 未构建时跳过

  const code = readFileSync(file, "utf-8");
  assert.ok(!code.includes("@hono/node-server"));
  assert.ok(!code.includes("@paofu2/core/node"));
  assert.ok(/export\s*\{[\s\S]*\bdefault\b/.test(code), "应导出 Hono app");
});
