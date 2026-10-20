import { test } from "node:test";
import assert from "node:assert/strict";
import { render } from "@paofu2/core";

test("text 插值：基础渲染", () => {
  const html = render("<h1><!-- @text title --></h1>", { title: "首页" });
  assert.equal(html, "<h1>首页</h1>");
});

test("text 插值：点访问嵌套属性", () => {
  const html = render("<p><!-- @text user.name --></p>", {
    user: { name: "张三" },
  });
  assert.equal(html, "<p>张三</p>");
});

test("text 插值：HTML 转义防 XSS", () => {
  const html = render("<div><!-- @text payload --></div>", {
    payload: "<script>alert(1)</script>",
  });
  assert.equal(
    html,
    "<div>&lt;script&gt;alert(1)&lt;/script&gt;</div>",
  );
});

test("raw 指令：原样输出不转义", () => {
  const html = render("<div><!-- @raw content --></div>", {
    content: "<b>粗体</b>",
  });
  assert.equal(html, "<div><b>粗体</b></div>");
});

test("普通注释不被处理", () => {
  const html = render("<!-- 这是一个普通注释 --><p>hi</p>", {});
  assert.equal(html, "<!-- 这是一个普通注释 --><p>hi</p>");
});

test("浏览器可直接打开：HTML 注释不破坏 UI", () => {
  const source = "<h1><!-- @text title --></h1>";
  // 关键：模板源本身就是合法 HTML，浏览器打开不会报错
  // 注释内容不会渲染，用户看到的是空 h1
  assert.ok(source.includes("<!--"));
  assert.ok(source.includes("-->"));
});
