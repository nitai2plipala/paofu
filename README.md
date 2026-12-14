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
- **运行时产物纯 Web Standards** — 构建后模板渲染函数 = 字符串拼接 + 少量纯 JS helper，无 `node:`、无 `eval`

## 特性

- **HTML 注释指令**：所有模板语法以 `<!-- @xxx -->` 形式书写，浏览器直接打开 `.html` 文件 UI 不被破坏
- **组件后缀 `.html`**：组件本身就是标准 HTML，可预览、可嵌套、可绑定数据
- **Vite 插件可选**：核心库不依赖 Vite，Vite 插件作为构建时增强
- **跨平台**：与 Hono 的跨平台能力完全对标

## 包结构

四个独立发布的包，依赖方向 `shared → core → hono-adapter / vite-plugin`：

```
paofu/
├── shared/        # @paofu2/shared         跨包类型与常量（内部包）
├── core/          # @paofu2/core           渲染内核，见下方源码分层
├── hono-adapter/  # @paofu2/hono-adapter   Hono 适配层
└── vite-plugin/   # @paofu2/vite-plugin    构建期增强（不进运行时）
```

`core/src/` 按职责分层：`parser`（注释 → AST）、`compiler`（AST → 渲染函数）、`expression`（手写表达式求值）、`directives`（指令注册）、`loader`（render / paofurender / renderTemplate）、`registry`、`runtime`、`node`（Node 文件加载器子入口）。可运行示例在 `examples/`，测试在 `tests/`。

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

不开启 vite-plugin 直接跑 Node 时，需显式注入 Node 加载器：

```ts
import { setNodeFileLoader } from "@paofu2/core/node";
import { paofurender } from "@paofu2/core";

setNodeFileLoader(); // 仅 Node 可用；单纯 import 不会改变全局状态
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

## 使用方案速查

paofu 有 5 种使用路径，按"是否需要 Vite / 是否跨平台 / 模板如何组织"选择。A/B/C 是纯运行时（不依赖 Vite），D/E 是构建期增强（Edge 无文件系统时走这两条）：

| 方案 | 入口 | 适用场景 |
|---|---|---|
| A 直接渲染 | `render(source, data)` | 一次性/简单渲染，任何环境 |
| B 具名模板 | `register` + `renderTemplate` | 模板固定、高频复用 |
| C Hono 适配 | `honoRenderer()` + `c.render()` | Web 服务、跨平台部署 |
| D Vite 路径加载 | `paofurender("./x.html")` + 插件 | Edge、明确指定模板路径 |
| E Vite 目录注册 | `virtual:paofu/templates` + 插件 | Edge、模板多且统一管理 |

各方案可组合：如 B 的注册表供 C 使用，D/E 的预编译模板通过 `honoRenderer({ templates })` 接入 C。完整示例见上方"快速上手"与 `examples/`。

## 文档

- [指令语法](./docs/directives.md)
- [API 参考](./docs/api.md)
- [跨平台规范](./docs/cross-platform.md) ⭐ 必读

指令清单以 `docs/directives.md` 为唯一权威；各 npm 包另有精简 README。

## 开发

```bash
pnpm install            # 安装依赖
pnpm build              # 构建所有包
pnpm test               # 运行测试
pnpm typecheck          # 类型检查
```

本地开发要求 Node.js ≥ 20.19、pnpm ≥ 8；发布包的运行时兼容范围仍为 Node.js ≥ 18。

## License

MIT
