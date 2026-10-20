import { defineConfig } from "vite";
import paofuPlugin from "@paofu/vite-plugin";

// 方案2：自动注册目录
// 构建时把 pages/*.html 全部预编译成独立渲染函数，
// 运行时 bundle 零 node:fs、零 new Function、零 @paofu/core 依赖
export default defineConfig({
  plugins: [
    paofuPlugin({
      dir: "./pages",
    }),
  ],
  build: {
    ssr: "server.ts",
  },
});
