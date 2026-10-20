import { test } from "node:test";
import assert from "node:assert/strict";
import { render, register, renderTemplate } from "@paofu2/core";

test("register + renderTemplate：按名渲染已注册模板", () => {
  register("greet", "<p>你好，<!-- @text name --></p>");
  const html = renderTemplate("greet", { name: "李四" });
  assert.equal(html, "<p>你好，李四</p>");
});

test("renderTemplate：模板不存在抛错", () => {
  assert.throws(() => renderTemplate("not-exists", {}));
});
