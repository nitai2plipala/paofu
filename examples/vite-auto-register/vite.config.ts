import { defineConfig } from "vite";
import paofuPlugin from "@paofu2/vite-plugin";

// 方案2：指定 dir，插件自动扫描 pages 目录下所有 .html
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
