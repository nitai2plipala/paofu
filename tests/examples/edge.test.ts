import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Hono } from "hono";
import { honoRenderer } from "@paofu2/hono-adapter";
import { transformHtmlToModule } from "@paofu2/vite-plugin";

test("示例 vite-function：预编译模板经 templates 源渲染", async () => {
  const source = await readFile(
    new URL("../../examples/vite-function/pages/index.html", import.meta.url),
    "utf-8",
  );
  const code = transformHtmlToModule(source, "pages/index.html");
  const compiled = await import(
    "data:text/javascript," + encodeURIComponent(code)
  );

  const app = new Hono();
  const renderer = honoRenderer({
    templates: {
      render(name, data) {
        if (name !== "index") throw new Error(`template not found: ${name}`);
        return compiled.default.render(data);
      },
      has: (name) => name === "index",
      list: () => ["index"],
    },
  });
  app.use(renderer.middleware());
  app.get("/", (c) =>
    c.render("index", {
      title: "Edge",
      user: { isVip: true },
      tags: ["SSR"],
    }),
  );

  const res = await app.request("/");
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /<title>Edge<\/title>/);
  assert.match(html, /会员：是/);
  assert.match(html, /<li>SSR<\/li>/);
});
