import { test } from "node:test";
import assert from "node:assert/strict";
import { clearCustomDirectives, registerDirective } from "@paofu2/core";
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

test("transformHtmlToModule：独占行控制指令吞掉整行空白", async () => {
  const source =
    "<ul>\n  <!-- @for item in items -->\n  <li><!-- @text item --></li>\n  <!-- @end -->\n</ul>";
  const code = transformHtmlToModule(source, "pages/x.html");
  const mod = await import("data:text/javascript," + encodeURIComponent(code));
  assert.equal(
    mod.default.render({ items: [1, 2] }),
    "<ul>\n  <li>1</li>\n  <li>2</li>\n</ul>",
  );
});

test("transformHtmlToModule：同一模板生成稳定代码", () => {
  const source =
    "<!-- @for a in xs --><!-- @for b in ys --><!-- @text a --><!-- @end --><!-- @end -->";
  const first = transformHtmlToModule(source, "pages/x.html");
  transformHtmlToModule("<p>other</p>", "pages/other.html");
  const second = transformHtmlToModule(source, "pages/x.html");
  assert.equal(first, second);
});

test("transformHtmlToModule：包含文件路径注释", () => {
  const moduleCode = transformHtmlToModule("<p>x</p>", "pages/x.html");
  assert.ok(moduleCode.includes("pages/x.html"));
});

test("transformHtmlToModule：运行时阻断原型链访问", async () => {
  const moduleCode = transformHtmlToModule(
    "<p><!-- @text value.constructor --></p><b><!-- @text value.ok --></b>",
    "pages/x.html",
  );
  const mod = await import(
    "data:text/javascript," + encodeURIComponent(moduleCode)
  );
  const html = mod.default.render({ value: { ok: "正常值" } });
  assert.equal(html, "<p></p><b>正常值</b>");
});

test("transformHtmlToModule：@bind 写入 $bind", async () => {
  const moduleCode = transformHtmlToModule(
    '<a><!-- @bind:href="url" --><!-- @text $bind.href --></a>',
    "pages/bind.html",
  );
  const mod = await import(
    "data:text/javascript," + encodeURIComponent(moduleCode)
  );
  assert.equal(mod.default.render({ url: "/home" }), "<a>/home</a>");
});

test("transformHtmlToModule：自定义指令 compileCode 生效", async () => {
  try {
    registerDirective({
      type: "upper",
      match: (raw) => raw.trim().startsWith("@upper "),
      parse(raw, start, end) {
        return {
          raw,
          expression: raw.trim().slice("@upper ".length),
          start,
          end,
        };
      },
      compileCode(directive, dataExpr) {
        return `__out += String(__paofu_get(${dataExpr}, ${JSON.stringify(
          directive.expression,
        )})).toUpperCase();`;
      },
    });

    const moduleCode = transformHtmlToModule(
      "<!-- @upper name -->",
      "pages/custom.html",
    );
    const mod = await import(
      "data:text/javascript," + encodeURIComponent(moduleCode)
    );
    assert.equal(mod.default.render({ name: "hi" }), "HI");
  } finally {
    clearCustomDirectives();
  }
});

test("transformHtmlToModule：方括号内可使用循环索引变量", async () => {
  const moduleCode = transformHtmlToModule(
    "<!-- @for (item, index) in users --><!-- @text users[index] -->|<!-- @end -->",
    "pages/index-loop.html",
  );
  const mod = await import(
    "data:text/javascript," + encodeURIComponent(moduleCode)
  );
  assert.equal(mod.default.render({ users: ["A", "B"] }), "A|B|");
});

test("transformHtmlToModule：组件属性作为 props，slots 从数据传入", async () => {
  const moduleCode = transformHtmlToModule(
    '<!-- @component name="card" title="欢迎" -->',
    "pages/component.html",
  );
  const mod = await import(
    "data:text/javascript," + encodeURIComponent(moduleCode)
  );

  const registry = {
    get(name: string) {
      if (name !== "card") return undefined;
      return {
        name,
        render(ctx: {
          data: Record<string, unknown>;
          slots?: Record<string, string>;
        }) {
          return `<h3>${String(ctx.data.title)}</h3><section>${ctx.slots?.body ?? ""}</section>`;
        },
      };
    },
  };

  assert.equal(
    mod.default.render({
      title: "父级标题",
      slots: { body: "<p>内容</p>" },
      registry,
    }),
    "<h3>欢迎</h3><section><p>内容</p></section>",
  );
});
