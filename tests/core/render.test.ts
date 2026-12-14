import { test } from "node:test";
import assert from "node:assert/strict";
import { register, render } from "@paofu2/core";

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

test("指令不受行位置限制：可与文字和标签混排", () => {
  // 已废弃“每条指令独占一行”的旧规则：指令前后可以有任意文字/标签
  const source = "前缀 <!-- @text a --> 中缀 <b><!-- @text b --></b> 后缀";
  assert.equal(
    render(source, { a: "A", b: "B" }),
    "前缀 A 中缀 <b>B</b> 后缀",
  );
});

test("独占行控制指令：吞掉整行缩进与换行，不留空行", () => {
  const source =
    "<ul>\n  <!-- @for item in items -->\n  <li><!-- @text item --></li>\n  <!-- @end -->\n</ul>";
  assert.equal(
    render(source, { items: [1, 2] }),
    "<ul>\n  <li>1</li>\n  <li>2</li>\n</ul>",
  );
});

test("独占行 if / else：分支内容不留空行", () => {
  const source =
    "<!-- @if ok -->\nA\n<!-- @else -->\nB\n<!-- @end -->";
  assert.equal(render(source, { ok: true }), "A\n");
  assert.equal(render(source, { ok: false }), "B\n");
});

test("行内控制指令：不受空白规则影响，原样输出", () => {
  const source =
    "<ul><!-- @for item in items --><li><!-- @text item --></li><!-- @end --></ul>";
  assert.equal(render(source, { items: [1, 2] }), "<ul><li>1</li><li>2</li></ul>");
});

test("非控制流指令独占行：保留原有空白", () => {
  const source = "<div>\n  <!-- @text x -->\n</div>";
  assert.equal(render(source, { x: "X" }), "<div>\n  X\n</div>");
});

test("未知指令：整段原样输出，不重复前缀", () => {
  const source = "A<!-- @foo -->B<!-- @text x -->C";
  assert.equal(render(source, { x: "X" }), "A<!-- @foo -->BXC");
});

test("指令名必须完整：@textual 不是 @text", () => {
  const source = "<p><!-- @textual title --></p>";
  assert.equal(render(source, { title: "X" }), source);
});

test("参数缺失的指令原样输出", () => {
  const source = "<p><!-- @text --></p>";
  assert.equal(render(source, { text: "X" }), source);
});

test("未闭合的 @if：整段原样输出，不吞后续内容", () => {
  const source = "<!-- @if x -->A<p>B</p><!-- @text y -->";
  assert.equal(render(source, { x: false, y: "Y" }), source);
});

test("未闭合的 @for：整段原样输出，不吞后续内容", () => {
  const source = "<!-- @for item in items -->A<p>B</p><!-- @text y -->";
  assert.equal(render(source, { items: [1], y: "Y" }), source);
});

test("正常的 @if / @for 仍按块渲染", () => {
  const source = "<!-- @if ok -->Y<!-- @end --><!-- @for item in items --><!-- @text item --><!-- @end -->";
  assert.equal(render(source, { ok: true, items: ["a", "b"] }), "Yab");
});

test("@for 表达式含多个 in：整段原样输出", () => {
  const source =
    "<!-- @for item in list in other -->X<!-- @end -->";
  assert.equal(render(source, { list: [1] }), source);
});

test("@else 之后的 @else-if：整段原样输出", () => {
  const source =
    "<!-- @if a -->A<!-- @else -->B<!-- @else-if b -->C<!-- @end -->";
  assert.equal(render(source, { a: true, b: true }), source);
});

test("@bind：写入自定义扩展数据 $bind，不修改 DOM 属性", () => {
  const source = '<a><!-- @bind:href="url" --><!-- @text $bind.href --></a>';
  assert.equal(render(source, { url: "/home" }), '<a>/home</a>');
});

test("@component：属性作为 props，slots 从渲染数据传入", () => {
  register(
    "card",
    '<div><h3><!-- @text title --></h3><section><!-- @slot name="body" --></section></div>',
  );
  const html = render('<!-- @component name="card" title="欢迎" -->', {
    title: "父级标题",
    slots: { body: "<p>内容</p>" },
  });
  assert.equal(html, "<div><h3>欢迎</h3><section><p>内容</p></section></div>");
});
