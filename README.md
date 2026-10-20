# paofu

> 与 Hono 配合的后端渲染跨平台模块库。

paofu 是一个高效简洁的模板引擎，路由到渲染对应的 HTML，中间由核心库完成。

## 设计哲学：与 Hono 完全对齐

**核心只依赖 Web Standards，通过 adapter 处理 Node 等非原生 Fetch Server 环境。**

支持运行环境：Cloudflare Workers / Vercel Edge / Deno / Bun / Fastly Compute / AWS Lambda / Node.js / Deno Deploy / Netlify Edge / Lambda@Edge。

### 核心原则

- **核心库不引用任何 `node:` 内置模块** — Node 专用功能（如文件读取）隔离在 `@paofu2/core/node` 子入口
- **核心库不使用 `new Function` 或 `eval`** — CF Workers / Vercel Edge 默认禁止 `unsafe-eval`，用手写表达式解析器替代
- **Vite 插件是构建时工具，不进入运行时 bundle** — `node:fs` / `process.cwd()` 只在构建时用
- **运行时产物纯 Web Standards** — 构建后模板渲染函数 = 字符串拼接 + 一个 `escape` helper

## 特性

- **HTML 注释指令**：所有模板语法以 `<!-- @xxx -->` 形式书写，浏览器直接打开 `.html` 文件 UI 不被破坏
- **组件后缀 `.html`**：组件本身就是标准 HTML，可预览、可嵌套、可绑定数据
- **Vite 插件可选**：核心库不依赖 Vite，Vite 插件作为构建时增强
- **跨平台**：与 Hono 的跨平台能力完全对标

## 包结构

```
paofu/
├── core/                              # @paofu2/core 核心库（跨平台、不依赖 Vite）
│   └── src/
│       ├── index.ts                   # 主入口
│       ├── parser.ts                  # HTML 注释 → AST
│       ├── compiler.ts                # AST → 渲染函数
│       ├── expression.ts              # 手写表达式解析器（不用 new Function）
│       ├── loader.ts                  # paofurender / render / renderTemplate
│       ├── node.ts                    # @paofu2/core/node 子入口（Node fs 加载器）
│       ├── registry.ts                # 组件注册表
│       ├── runtime.ts                 # createRenderer
│       └── directives.ts              # 内置指令注册表
├── vite-plugin/                       # @paofu2/vite-plugin 可选 Vite 插件（构建时）
├── hono-adapter/                      # @paofu2/hono-adapter Hono 适配层
├── shared/                            # @paofu2/shared 跨包共享类型与常量
├── examples/
│   ├── basic/                         # Node 最简示例
│   ├── vite-function/                 # 方案1：paofurender()
│   ├── vite-auto-register/           # 方案2：自动注册目录
│   └── edge-cross-platform/          # 跨平台示例（CF Workers / Vercel Edge / Deno / Bun）
├── docs/
│   ├── getting-started.md
│   ├── directives.md
│   ├── api.md
│   ├── vite-plugin.md
│   └── cross-platform.md             # 跨平台规范与平台对照表
├── tests/
└── 开发指南.txt
```

## 快速上手

### 最简示例（任何运行时通用）

```ts
import { render } from "@paofu2/core";

const html = render("<h1><!-- @text title --></h1>", { title: "首页" });
// => <h1>首页</h1>
```

### 与 Hono 配合（跨平台，CF Workers / Vercel Edge / Deno / Bun 通用）

```ts
import { Hono } from "hono";
import { honoRenderer } from "@paofu2/hono-adapter";

const app = new Hono();
const renderer = honoRenderer();
renderer.register("index", "<h1><!-- @text title --></h1>");
app.use(renderer.middleware());

app.get("/", (c) => c.render("index", { title: "首页" }));

// Hono 官方推荐导出方式，CF Workers / Bun / Deno 都识别
export default app;
```

`c.render(name, data)` 通过 Hono 标准的 `c.setRenderer()` + `declare module 'hono'` 扩展 `ContextRenderer` 注入，类型安全且无平台侵入。

### Vite 插件（方案1）

```ts
// vite.config.ts
import paofuPlugin from "@paofu2/vite-plugin";
export default defineConfig({ plugins: [paofuPlugin()] });

// server.ts
import { paofurender } from "@paofu2/core";
const tpl = await paofurender("./pages/index.html");
tpl.render({ title: "首页" });
```

开启 vite-plugin 构建时，`paofurender()` 调用被转换为虚拟模块内联，运行时不读磁盘——**Cloudflare Workers / Vercel Edge 等无文件系统运行时走这条路径**。

不开启 vite-plugin 直接跑 Node 时，需副作用导入 Node 加载器：

```ts
import "@paofu2/core/node"; // 注入 Node fs 加载器，仅 Node 可用
import { paofurender } from "@paofu2/core";
const tpl = await paofurender("./pages/index.html");
```

Deno / Bun 用 `setFileLoader()` 注入对应平台的读文件函数。详见 [跨平台规范](./docs/cross-platform.md)。

### Vite 插件（方案2：自动注册目录）

```ts
// vite.config.ts
import paofuPlugin from "@paofu2/vite-plugin";
export default defineConfig({
  plugins: [paofuPlugin({ dir: "./pages" })],
});

// server.ts
import templates from "virtual:paofu/templates";
templates.render("index", { title: "首页" });
```

## 文档

- [快速开始](./docs/getting-started.md)
- [指令语法](./docs/directives.md)
- [API 参考](./docs/api.md)
- [Vite 插件使用说明](./docs/vite-plugin.md)
- [跨平台规范](./docs/cross-platform.md) ⭐ 必读

## 开发

```bash
pnpm install            # 安装依赖
pnpm build              # 构建所有包
pnpm test               # 运行测试
pnpm typecheck          # 类型检查
```

要求 Node.js ≥ 18，pnpm ≥ 8。

## License

MIT
