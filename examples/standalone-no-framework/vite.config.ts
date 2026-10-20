import { defineConfig } from "vite";
import paofuPlugin from "@paofu2/vite-plugin";

// 方案1（paofurender 调用转换）在非 Hono 环境同样生效：
// 插件只做「paofurender("./x.html") 调用 → 内联虚拟模块 import」的
// 字符串级转换，与路由框架完全无关（本示例路由是 Node 原生 http）。
export default defineConfig({
  plugins: [paofuPlugin()],
  build: {
    ssr: "server.ts",
  },
});
