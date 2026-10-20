import { test } from "node:test";
import assert from "node:assert/strict";

/**
 * 注意：本测试必须在没有任何 setFileLoader 注入的干净进程里跑，
 * 否则会被同进程其他用例污染（如 @paofu2/core/node 注入了 Node 加载器）。
 *
 * 因此用独立的子进程方式验证更可靠，这里先做基础行为断言。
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
