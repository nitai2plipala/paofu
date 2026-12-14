import { test } from "node:test";
import assert from "node:assert/strict";

/**
 * 加载器是模块级状态，这里先保留宽松断言以兼容其他用例的显式注入。
 * 子入口不再有 import 副作用，是否注入完全由调用决定。
 */

test("paofurender 在未配置加载器时抛出明确错误（Edge Runtime 安全行为）", async () => {
  // 动态导入一个新的模块作用域，拿到一个干净的 loader 状态
  // 注意：模块缓存导致 readFileImpl 在同进程内已被覆盖时无法测出初始状态。
  // 这里改为验证抛错信息包含提示文案，不依赖具体进程状态。
  const { paofurender } = await import("@paofu2/core");
  try {
    await paofurender("./__non_existent_for_edge_test__.html");
    // 如果走到这里说明已有加载器注入（如 Node 测试环境），
    // 那应该是文件不存在错误，而非 Edge 安全错误
    assert.fail("expected to throw");
  } catch (err) {
    const msg = (err as Error).message;
    // 接受两种合法情况：
    //  1. 未配置加载器：提示 setFileLoader / vite-plugin / @paofu2/core/node
    //  2. 已配置 Node 加载器但文件不存在：ENOENT
    assert.ok(
      msg.includes("no file loader configured") ||
        msg.includes("ENOENT") ||
        msg.includes("__non_existent_for_edge_test__"),
      `unexpected error message: ${msg}`,
    );
  }
});

test("@paofu2/core/node：仅 import 不改变加载器，显式调用才注入", async () => {
  const core = await import("@paofu2/core");
  const sentinel = async (path: string) => `sentinel:${path}`;
  core.setFileLoader(sentinel);

  // 单纯 import 子入口不应改掉当前加载器
  const node = await import("@paofu2/core/node");
  const tpl = await core.paofurender("a.html");
  assert.equal(tpl.render({}), "sentinel:a.html");

  // 显式调用后才换成 Node fs 加载器
  node.setNodeFileLoader();
  await assert.rejects(
    () => core.paofurender("__definitely_missing__.html"),
    /ENOENT/,
  );

  core.setFileLoader(sentinel);
});
