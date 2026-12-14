import { test } from "node:test";
import assert from "node:assert/strict";
import { compileExpression } from "@paofu2/core";
import type { RenderContext } from "@paofu2/shared";

function evalExpr(expr: string, data: Record<string, unknown>): unknown {
  const evaluator = compileExpression(expr);
  const ctx: RenderContext = { data };
  return evaluator(ctx);
}

test("标识符：基础取值", () => {
  assert.equal(evalExpr("title", { title: "首页" }), "首页");
});

test("点访问：嵌套对象", () => {
  assert.equal(evalExpr("user.name", { user: { name: "张三" } }), "张三");
  assert.equal(
    evalExpr("user.profile.age", {
      user: { profile: { age: 18 } },
    }),
    18,
  );
});

test("?. 作为点访问别名：null / undefined 安全", () => {
  assert.equal(evalExpr("user?.name", { user: null }), undefined);
  assert.equal(evalExpr("user?.name", { user: undefined }), undefined);
  assert.equal(evalExpr("user?.name", {}), undefined);
  assert.equal(evalExpr("user?.name", { user: { name: "李四" } }), "李四");
});

test("索引访问：数组", () => {
  assert.equal(evalExpr("items[0]", { items: ["a", "b"] }), "a");
  assert.equal(evalExpr("items[1]", { items: ["a", "b"] }), "b");
});

test("索引访问：字符串 key", () => {
  assert.equal(evalExpr('map["key"]', { map: { key: "v" } }), "v");
});

test("混合访问：数组下标后接点访问", () => {
  assert.equal(
    evalExpr("users[0].name", { users: [{ name: "王五" }] }),
    "王五",
  );
});

test("字面量：字符串 / 数字 / 布尔 / null", () => {
  assert.equal(evalExpr('"hello"', {}), "hello");
  assert.equal(evalExpr("123", {}), 123);
  assert.equal(evalExpr("true", {}), true);
  assert.equal(evalExpr("false", {}), false);
  assert.equal(evalExpr("null", {}), null);
});

test("不存在的标识符返回 undefined", () => {
  assert.equal(evalExpr("missing", {}), undefined);
});

test("不支持函数调用（防 XSS 与副作用）", () => {
  assert.equal(evalExpr("alert(1)", {}), undefined);
});

test("不支持算术运算（模板不应写这些）", () => {
  assert.equal(evalExpr("a + b", { a: 1, b: 2 }), undefined);
});

test("父级上下文链查找", () => {
  const parent: RenderContext = { data: { shared: "父级值" } };
  const ctx: RenderContext = { data: { local: "本层值" }, parent };
  const evaluator = compileExpression("shared");
  assert.equal(evaluator(ctx), "父级值");
});

test("禁止访问原型链：点访问与索引访问均返回 undefined", () => {
  const data = { value: { ok: "正常值" } };
  assert.equal(evalExpr("value.__proto__", data), undefined);
  assert.equal(evalExpr("value.constructor", data), undefined);
  assert.equal(evalExpr('value["prototype"]', data), undefined);
  assert.equal(evalExpr('value["__proto__"]', data), undefined);
  assert.equal(evalExpr("value.ok", data), "正常值");
});

test("字符串字面量：正确解码转义字符", () => {
  assert.equal(evalExpr('"a\\nb"', {}), "a\nb");
  assert.equal(evalExpr('"a\\tb"', {}), "a\tb");
  assert.equal(evalExpr("'a\\\"b'", {}), 'a"b');
});

test("数字字面量：多个小数点解析失败", () => {
  assert.equal(evalExpr("1.2.3", {}), undefined);
  assert.equal(evalExpr("1.2", {}), 1.2);
});
