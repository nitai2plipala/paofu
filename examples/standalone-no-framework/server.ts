/**
 * paofu 独立使用示例 —— 无 Hono、无任何路由框架
 *
 * 证明：@paofu2/core 是零框架依赖的纯渲染库，
 * 契约就是「模板 HTML 字符串 + data → HTML 字符串」。
 * Hono 只是一个可选适配层（@paofu2/hono-adapter），不是前置条件。
 *
 * 本示例用 Node 原生 http 模块当路由，
 * 演示 core 的 4 种 API 用法：
 *   1. render(source, data)        —— 直接渲染字符串
 *   2. register + renderTemplate   —— 全局注册表按名渲染
 *   3. paofurender(path)           —— 按路径加载（dev 读盘 / build 内联）
 *   4. createRenderer()            —— 隔离作用域的渲染器实例
 *
 * 路由：
 *   GET /        → 用法3（paofurender 加载的模板）
 *   GET /about   → 用法2（全局注册表）
 *   GET /inline  → 用法1（直接渲染字符串）
 *   GET /stats   → 用法4（隔离作用域渲染器）
 */
import { createServer } from "node:http";
import {
  render, // 用法1：直接渲染一段 HTML 字符串
  register, // 用法2：注册到全局注册表
  renderTemplate, // 用法2：按名渲染
  paofurender, // 用法3：按路径加载模板
  createRenderer, // 用法4：创建隔离作用域的渲染器
} from "@paofu2/core";

// dev 模式（tsx 直跑，不构建）下 paofurender 需要 Node 文件加载器：
// 显式调用才会改变 core 的加载器，单纯 import 不会有全局副作用。
// 走 vite build 后，paofurender 调用会被插件替换成内联虚拟模块，运行时零读盘。
import { setNodeFileLoader } from "@paofu2/core/node";

setNodeFileLoader();

// ------------------------------------------------------------------
// 用法2：全局注册表
// 把模板字符串按名注册到全局默认注册表，任何地方 renderTemplate 取用。
// 适合：模板不多、单应用场景。
// ------------------------------------------------------------------
register(
  "about",
  `<!DOCTYPE html>
<html lang="zh">
<head><meta charset="UTF-8" /><title><!-- @text title --></title></head>
<body>
  <h1><!-- @text title --></h1>
  <p>这个模板是用 register() 注册到全局注册表、renderTemplate() 按名渲染的</p>
</body>
</html>`,
);

// ------------------------------------------------------------------
// 用法4：隔离作用域渲染器
// createRenderer() 返回带独立注册表的渲染器实例，
// 多应用 / 多租户场景下互不污染（"about" 不存在于 isolated 的注册表里）。
// ------------------------------------------------------------------
const isolated = createRenderer();
isolated.register(
  "stats",
  `<p>隔离渲染器：<!-- @text label --></p>`,
);

// ------------------------------------------------------------------
// 用法3：按路径加载（方案1 专用函数）
// dev（tsx 直跑）：走上面注入的 Node 加载器读盘
// build（vite build）：插件把这个调用替换成内联虚拟模块，运行时不读盘
// 同一份代码，两种环境自动切换，无需改动。
// ------------------------------------------------------------------
const indexTpl = await paofurender("./pages/index.html");

// ------------------------------------------------------------------
// Node 原生 http 当路由 —— 换成 Express / Fastify / Koa 就是换个壳
// ------------------------------------------------------------------
const server = createServer((req, res) => {
  const url = req.url ?? "/";

  if (url === "/") {
    // 用法3：paofurender 返回的对象，render(data) 出 HTML
    const html = indexTpl.render({
      title: "paofu 独立运行",
      user: { name: "张三", isVip: true },
      tags: ["无框架", "纯函数", "任意路由"],
    });
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(html);
    return;
  }

  if (url === "/about") {
    // 用法2：按名渲染全局注册表里的模板
    const html = renderTemplate("about", { title: "关于 - 全局注册表" });
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(html);
    return;
  }

  if (url === "/inline") {
    // 用法1：直接渲染一段字符串，不经过任何注册表 / 文件
    // 最轻量的用法：模板就在手边（比如代码里内联、或从数据库取出的字符串）
    const html = render(
      "<ul><!-- @for (item, i) in langs --><li><!-- @text i -->: <!-- @text item --></li><!-- @end --></ul>",
      { langs: ["TypeScript", "JavaScript"] },
    );
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(html);
    return;
  }

  if (url === "/stats") {
    // 用法4：隔离渲染器渲染它自己注册的模板
    const html = isolated.renderTemplate("stats", { label: "ok" });
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(html);
    return;
  }

  res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
  res.end("Not Found");
});

server.listen(3000, () => {
  console.log("paofu standalone (no framework): http://localhost:3000");
});
