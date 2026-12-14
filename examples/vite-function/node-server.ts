/**
 * Node 专用启动入口
 *
 * Edge 平台请直接使用 server.ts 导出的 app，不要导入本文件。
 * 这里先显式注入 Node 文件加载器，再动态导入 server.ts，
 * 保证 tsx 直跑时 paofurender() 能读到模板。
 */
import { serve } from "@hono/node-server";
import { setNodeFileLoader } from "@paofu2/core/node";

setNodeFileLoader();

const { default: app } = await import("./server.ts");

serve(app, ({ port }) => {
  console.log(`paofu vite-function example: http://localhost:${port}`);
});
