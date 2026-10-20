import { test } from "node:test";
import assert from "node:assert/strict";
import { parse } from "@paofu2/core";

test("parse：识别 text 指令", () => {
  const ast = parse("<h1><!-- @text title --></h1>");
  const directiveNode = ast.nodes.find((n) => n.kind === "directive");
  assert.ok(directiveNode);
  assert.equal(directiveNode!.directive!.type, "text");
  assert.equal(directiveNode!.directive!.expression, "title");
});

test("parse：普通注释归入 html 节点", () => {
  const ast = parse("<!-- 普通 --><p>x</p>");
  const directiveNode = ast.nodes.find((n) => n.kind === "directive");
  assert.equal(directiveNode, undefined);
  const htmlNode = ast.nodes.find((n) => n.kind === "html");
  assert.ok(htmlNode);
  assert.ok(htmlNode!.content!.includes("普通"));
});

test("parse：多个节点顺序正确", () => {
  const ast = parse(
    "<h1><!-- @text a --></h1><p><!-- @text b --></p>",
  );
  // 节点序列：<h1> | @text a | </h1><p> | @text b | </p>
  // 中间的 </h1><p> 之间没有指令，作为一个连续 html 节点刷出
  assert.equal(ast.nodes.length, 5);
  assert.equal(ast.nodes[0].kind, "html");
  assert.equal(ast.nodes[0].content, "<h1>");
  assert.equal(ast.nodes[1].kind, "directive");
  assert.equal(ast.nodes[1].directive!.expression, "a");
  assert.equal(ast.nodes[2].kind, "html");
  assert.equal(ast.nodes[2].content, "</h1><p>");
  assert.equal(ast.nodes[3].kind, "directive");
  assert.equal(ast.nodes[3].directive!.expression, "b");
  assert.equal(ast.nodes[4].kind, "html");
  assert.equal(ast.nodes[4].content, "</p>");
});
