import { test } from "node:test";
import assert from "node:assert/strict";
import {
  clearCustomDirectives,
  compileExpression,
  registerDirective,
  render,
} from "@paofu2/core";

test("自定义指令：compile 提供渲染函数后能产出 HTML", () => {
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
      compile(directive) {
        const evaluator = compileExpression(directive.expression ?? "");
        return (ctx) => String(evaluator(ctx) ?? "").toUpperCase();
      },
    });

    assert.equal(render("<!-- @upper name -->", { name: "hi" }), "HI");
  } finally {
    clearCustomDirectives();
  }
});

test("自定义指令：没有 compile 时保持安全降级", () => {
  try {
    registerDirective({
      type: "ignored",
      match: (raw) => raw.trim().startsWith("@ignored"),
      parse(raw, start, end) {
        return { raw, start, end };
      },
    });
    assert.equal(render("<!-- @ignored -->", {}), "");
  } finally {
    clearCustomDirectives();
  }
});
