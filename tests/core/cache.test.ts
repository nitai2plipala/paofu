import { test } from "node:test";
import assert from "node:assert/strict";
import {
  clearCompileCache,
  clearCustomDirectives,
  createRenderer,
  registerDirective,
  render,
} from "@paofu2/core";

function countedDirective(onCompile: () => void) {
  return {
    type: "counted",
    match: (raw: string) => raw.trim().startsWith("@counted"),
    parse(raw: string, start: number, end: number) {
      return { raw, start, end };
    },
    compile() {
      onCompile();
      return () => "OK";
    },
  };
}

test("render：同一模板只编译一次", () => {
  let compiles = 0;
  clearCompileCache();
  try {
    registerDirective(countedDirective(() => compiles++));
    const source = "<!-- @counted once -->";

    assert.equal(render(source), "OK");
    assert.equal(render(source), "OK");
    assert.equal(compiles, 1);
  } finally {
    clearCustomDirectives();
    clearCompileCache();
  }
});

test("render：注册自定义指令后缓存失效", () => {
  let compiles = 0;
  clearCompileCache();
  try {
    registerDirective(countedDirective(() => compiles++));
    const source = "<!-- @counted invalidate -->";

    render(source);
    assert.equal(compiles, 1);

    // 即使新指令不匹配当前模板，注册表变化也应使缓存失效
    registerDirective({
      type: "noop",
      match: () => false,
      parse: (raw, start, end) => ({ raw, start, end }),
    });

    render(source);
    assert.equal(compiles, 2);
  } finally {
    clearCustomDirectives();
    clearCompileCache();
  }
});

test("createRenderer().render 同样复用缓存，clearCompileCache 可强制重编译", () => {
  let compiles = 0;
  clearCompileCache();
  try {
    registerDirective(countedDirective(() => compiles++));
    const renderer = createRenderer();
    const source = "<!-- @counted renderer -->";

    assert.equal(renderer.render(source), "OK");
    assert.equal(renderer.render(source), "OK");
    assert.equal(compiles, 1);

    clearCompileCache();
    assert.equal(renderer.render(source), "OK");
    assert.equal(compiles, 2);
  } finally {
    clearCustomDirectives();
    clearCompileCache();
  }
});
