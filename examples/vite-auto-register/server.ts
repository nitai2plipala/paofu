import { Hono } from "hono";
import { serve } from "@hono/node-server";
// 方案2：从虚拟模块按名渲染
// vite-plugin 扫描 pages 目录后自动生成该虚拟模块
import templates from "virtual:paofu/templates";

const app = new Hono();

app.get("/", (c) => {
  const html = templates.render("index", {
    title: "paofu 方案2示例",
    features: ["自动注册", "虚拟模块", "零运行时编译"],
  });
  return c.html(html);
});

app.get("/about", (c) => {
  const html = templates.render("about", { author: "王五" });
  return c.html(html);
});

serve(app, ({ port }) => {
  console.log(`paofu vite-auto-register example: http://localhost:${port}`);
});
