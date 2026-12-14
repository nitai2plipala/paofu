# 跨平台规范

paofu 的目标与 Hono 完全一致：**核心只依赖 Web Standards**，通过 adapter 处理非原生 Fetch Server 环境。

支持部署到：Cloudflare Workers / Vercel Edge / Deno / Bun / Fastly Compute / AWS Lambda / Node.js / Deno Deploy / Netlify Edge 等。

## 核心原则

1. **核心库不引用任何 `node:` 内置模块**
   - `@paofu2/core` 主入口里不出现 `node:fs`、`node:path`、`node:process` 等
   - Node 专用的功能（如文件读取）隔离在 `@paofu2/core/node` 子入口

2. **核心库不使用 `new Function` 或 `eval`**
   - Cloudflare Workers / Vercel Edge 默认禁止 `unsafe-eval`
   - 表达式求值用手写解析器实现，见 `core/src/expression.ts`

3. **vite-plugin 是构建时工具，不进入运行时 bundle**
   - vite-plugin 用 `node:fs` / `node:path` / `process.cwd()` 是合法的，只在 `vite build` 时执行
   - 构建产物（虚拟模块源码）里零 Node 依赖

4. **运行时产物纯 Web Standards**
   - 构建时预编译后的模板渲染函数 = 字符串拼接 + 少量纯 JS helper（转义、取值、条件判定、循环、扩展数据绑定）
   - 不含 `node:` 模块、不含 `new Function`、不依赖 `@paofu2/core`

## 运行时能力矩阵

| 能力 | Node | Deno | Bun | CF Workers | Vercel Edge |
|---|---|---|---|---|---|
| `render(source, data)` | ✅ | ✅ | ✅ | ✅ | ✅ |
| `renderTemplate(name, data)` | ✅ | ✅ | ✅ | ✅ | ✅ |
| `paofurender(path)` 不开插件 | 需 `setNodeFileLoader()` | `setFileLoader(Deno.readTextFile)` | `setFileLoader(Bun.file().text())` | ❌（无 fs） | ❌（无 fs） |
| `paofurender(path)` 开 vite-plugin | ✅ 构建时内联 | ✅ | ✅ | ✅ | ✅ |
| Hono `c.render(name, data)` | ✅ | ✅ | ✅ | ✅ | ✅ |

## 平台专用写法

### Node.js

```ts
import { Hono } from "hono";
import { serve } from "@hono/node-server";
// Node 文件读取（仅 Node 可用）
import { setNodeFileLoader } from "@paofu2/core/node";

import { paofurender } from "@paofu2/core";
setNodeFileLoader();
const tpl = await paofurender("./pages/index.html");

const app = new Hono();
app.get("/", (c) => c.html(tpl.render({ title: "首页" })));
serve(app);
```

### Cloudflare Workers / Vercel Edge（必须开 vite-plugin）

```ts
// vite.config.ts
import paofuPlugin from "@paofu2/vite-plugin";
export default defineConfig({
  plugins: [paofuPlugin({ dir: "./pages" })],
});

// server.ts —— Hono Web Standards 写法，不绑 @hono/node-server
import { Hono } from "hono";
import { honoRenderer } from "@paofu2/hono-adapter";
import templates from "virtual:paofu/templates";

const app = new Hono();
// 预编译模板直接作为 templates 源，不复制进运行时注册表
app.use(honoRenderer({ templates }).middleware());
app.get("/", (c) => c.render("index", { title: "首页" }));

export default app; // CF Workers / Bun / Deno 都识别这个导出
```

### Deno

```ts
import { paofurender, setFileLoader } from "@paofu2/core";
setFileLoader((p: string) => Deno.readTextFile(p));

const tpl = await paofurender("./pages/index.html");
```

### Bun

```ts
import { paofurender, setFileLoader } from "@paofu2/core";
setFileLoader(async (p: string) => await Bun.file(p).text());

const tpl = await paofurender("./pages/index.html");
```

## 禁止写法

以下写法会破坏跨平台性，不允许出现在 core / hono-adapter 里：

- `import "node:fs"` / `import "node:path"` / `import "node:process"` 等 Node 内置模块
- `new Function(...)` / `eval(...)`（违反 CF Workers / Vercel Edge CSP）
- `process.cwd()` / `process.env`（Edge Runtime 无 `process`）
- `__dirname` / `__filename`（ESM 不存在）
- 依赖 DOM API（`document`、`window`）

vite-plugin 里允许使用 `node:` 模块与 `process.cwd()`，但只能在构建时执行；构建产物的源码里禁止出现这些。

## 检查清单

发布前自检：

- [ ] `@paofu2/core` 主入口 `dist/index.js` 里 grep `node:` 无结果
- [ ] `@paofu2/core` 全部产物 grep `new Function` 无结果
- [ ] `@paofu2/hono-adapter` 产物 grep `node:` 无结果
- [ ] vite-plugin 产出的虚拟模块源码 grep `node:` / `new Function` 无结果
- [ ] `@paofu2/core` 产物不依赖 `process` 全局
