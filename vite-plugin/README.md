# @paofu2/vite-plugin

paofu 的 Vite 插件：构建时把 `.html` 模板预编译成纯字符串拼接的渲染函数，运行时零 parse / 零编译、零文件 IO，产物不含 `node:fs` 与 `new Function`，可直接部署到 Cloudflare Workers / Vercel Edge 等边缘运行时。

支持两种使用方式，可单独或同时开启。

## 安装

```bash
npm install -D @paofu2/vite-plugin
```

## 方案1：`paofurender()` 调用转换

源码中正常调用 `paofurender()`，插件在构建期把它替换成内联虚拟模块——**同一份代码 dev（读盘）/ build（内联）自动切换**：

```ts
// vite.config.ts
import { defineConfig } from "vite";
import paofuPlugin from "@paofu2/vite-plugin";

export default defineConfig({
  plugins: [paofuPlugin()], // 方案1 默认开启
  build: { ssr: "server.ts" },
});
```

```ts
// server.ts
import { paofurender } from "@paofu2/core";
// dev 直跑时在 Node 启动入口显式调用 setNodeFileLoader()；
// Edge 构建不需要文件加载器，模板由下面这行在构建期内联。

const tpl = await paofurender("./pages/index.html");
// dev  → 读磁盘
// build → 已被替换为内联预编译模板，运行时不读盘
tpl.render({ title: "首页" });
```

## 方案2：目录自动注册

指定 `dir` 后，目录下每个 `.html` 自动成为可按名渲染的模板：

```ts
// vite.config.ts
export default defineConfig({
  plugins: [paofuPlugin({ dir: "./pages" })],
  build: { ssr: "server.ts" },
});
```

```ts
// server.ts
// pages/index.html → "index"，pages/user/profile.html → "user/profile"
import templates from "virtual:paofu/templates";

templates.render("index", { title: "首页" });
templates.has("index");
templates.list();
```

> 方案2 的虚拟模块只在 Vite 构建 / dev server 下可解析，不能脱离 Vite 直接 `tsx` 运行。

## 插件选项

| 选项 | 默认 | 说明 |
|---|---|---|
| `dir` | 不设置 | 方案2 开关：扫描目录，生成 `virtual:paofu/templates` |
| `extension` | `".html"` | 模板文件后缀 |
| `transformLoadTemplate` | `true` | 方案1 开关：是否转换 `paofurender()` 调用 |
| `resolveName` | 相对路径去后缀 | 自定义模板名 |

完整文档见 [仓库主页](https://github.com/nitai2plipala/paofu)。
