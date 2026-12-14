import { test } from "node:test";
import assert from "node:assert/strict";
import {
  getRegistry,
  register,
  registerTemplate,
  render,
  renderTemplate,
} from "@paofu2/core";

test("register + renderTemplate：按名渲染已注册模板", () => {
  register("greet", "<p>你好，<!-- @text name --></p>");
  const html = renderTemplate("greet", { name: "李四" });
  assert.equal(html, "<p>你好，李四</p>");
});

test("renderTemplate：模板不存在抛错", () => {
  assert.throws(() => renderTemplate("not-exists", {}));
});

test("getRegistry：可从包入口拿到默认注册表", () => {
  const registry = getRegistry();
  const name = "__get_registry_test";
  registerTemplate(registry, name, "<p><!-- @text value --></p>");
  assert.equal(registry.has(name), true);
  assert.equal(registry.get(name)!.name, name);
  assert.equal(renderTemplate(name, { value: "ok" }), "<p>ok</p>");
});
