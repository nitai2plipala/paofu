import { defineConfig } from "vite";
import paofuPlugin from "@paofu2/vite-plugin";

// 方案1：开启 paofurender 调用转换（默认即开启）
export default defineConfig({
  plugins: [paofuPlugin()],
  build: {
    ssr: "server.ts",
  },
});
