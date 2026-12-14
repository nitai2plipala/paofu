import { test } from "node:test";
import assert from "node:assert/strict";
import { app } from "../../examples/basic/server.ts";

test("示例 basic：Hono 路由渲染注册模板", async () => {
  const res = await app.request("/");
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /paofu 基础示例/);
  assert.match(html, /VIP 用户/);
  assert.match(html, /paofu（42 星）/);
});
