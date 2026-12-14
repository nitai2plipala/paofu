import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { loadTemplateTransform } from "../../vite-plugin/src/loadTemplate.ts";
import { virtualModules } from "../../vite-plugin/src/virtualModule.ts";

test("自定义后缀：paofurender 调用可被转换", async () => {
  const plugin = loadTemplateTransform(".tpl");
  const transform = plugin.transform as (
    code: string,
    id: string,
  ) => Promise<string | null>;
  const result = await transform(
    'const t = await paofurender("./pages/index.tpl");',
    "/app/server.ts",
  );
  assert.ok(result);
  assert.match(result!, /virtual:paofu\/template\/pages\/index/);
});

test("自定义后缀：自动注册虚拟模块使用相同后缀", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "paofu-ext-"));
  try {
    await writeFile(path.join(dir, "index.tpl"), "<h1><!-- @text title --></h1>");

    const plugin = virtualModules({ dir, extension: ".tpl" });
    const resolved = (plugin.resolveId as (id: string) => string)(
      "virtual:paofu/templates",
    );
    const ctx = {
      error(message: string) {
        throw new Error(message);
      },
    };
    const code = await (plugin.load as (this: typeof ctx, id: string) => Promise<string>).call(
      ctx,
      resolved,
    );

    assert.match(code, /virtual:paofu\/template\//);
    assert.ok(!code.includes('.tpl"'), "虚拟模块 id 不应带模板后缀");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
