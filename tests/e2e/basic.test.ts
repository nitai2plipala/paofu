import { test } from "node:test";
import assert from "node:assert/strict";
import { Hono } from "hono";
import { honoRenderer } from "@paofu2/hono-adapter";

test("honoRenderer：常规场景用 register + c.render", async () => {
  const app = new Hono();
  const renderer = honoRenderer();
  renderer.register("index", "<h1><!-- @text title --></h1>");
  app.use(renderer.middleware());
  app.get("/", (c) => c.render("index", { title: "常规场景" }));

  const res = await app.request("/");
  assert.equal(res.status, 200);
  assert.equal(await res.text(), "<h1>常规场景</h1>");
});

test("honoRenderer：边缘场景从 templates 源按名渲染", async () => {
  const app = new Hono();
  const renderer = honoRenderer({
    templates: {
      render: (name, data) =>
        `<h1>${name}:${(data as { title?: string }).title ?? ""}</h1>`,
      has: (name) => name === "index",
      list: () => ["index"],
    },
  });
  app.use(renderer.middleware());
  app.get("/", (c) => c.render("index", { title: "预编译" }));

  const res = await app.request("/");
  assert.equal(res.status, 200);
  assert.equal(await res.text(), "<h1>index:预编译</h1>");
});

test("honoRenderer：templates 不含模板时回退内部注册表", async () => {
  const app = new Hono();
  const renderer = honoRenderer({
    templates: {
      render: () => {
        throw new Error("不应被调用");
      },
      has: (name) => name === "edge-only",
    },
  });
  renderer.register("index", "<p>内部注册表</p>");
  app.use(renderer.middleware());
  app.get("/", (c) => c.render("index"));

  const res = await app.request("/");
  assert.equal(await res.text(), "<p>内部注册表</p>");
});
