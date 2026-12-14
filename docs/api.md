# API 参考

## @paofu2/core

### render(source, data)

直接渲染一段 HTML 字符串。

```ts
import { render } from "@paofu2/core";

render("<h1><!-- @text title --></h1>", { title: "首页" });
// => "<h1>首页</h1>"
```

相同模板源码会被编译一次并复用（LRU 缓存，最多 500 条）；注册或清空自定义指令时缓存自动失效。也可调用 `clearCompileCache()` 手动清空。

### register(name, source)

注册一个模板到默认注册表，供 `renderTemplate` 按名调用。

### getRegistry()

返回默认注册表（`ComponentRegistry`），可直接 `register(name, component)` 或查询已注册模板。

```ts
import { getRegistry, registerTemplate } from "@paofu2/core";

registerTemplate(getRegistry(), "index", "<h1>你好</h1>");
```

### renderTemplate(name, data)

按名渲染已注册模板。

### paofurender(path)

异步加载模板文件，返回 `{ render }` 对象。

```ts
import { paofurender } from "@paofu2/core";
const tpl = await paofurender("./pages/index.html");
tpl.render({ title: "首页" });
```

**两种运行环境**：

1. **开启 `@paofu2/vite-plugin`（推荐，Edge Runtime 必须走这条）**：构建阶段该调用会被插件识别并转换为对 `virtual:paofu/template/xxx.html` 虚拟模块的 import，运行时拿到的是已经内联好源 HTML 的模板对象，**完全不读磁盘**。Cloudflare Workers / Vercel Edge / Deno Deploy 等无文件系统运行时只需走这条路径。

2. **不开启 vite-plugin（Node / Deno / Bun 等有文件系统的运行时）**：底层调用通过 `setFileLoader()` 注入的文件加载器。核心库**不默认引用 `node:fs`**，避免 Edge bundler 静态扫到 Node 内置模块导致构建失败。

   - Node：`setNodeFileLoader()` from `@paofu2/core/node`（显式注入）
   - Deno：`setFileLoader((p) => Deno.readTextFile(p))`
   - Bun：`setFileLoader(async (p) => await Bun.file(p).text())`

不配置文件加载器直接调用 `paofurender(path)` 会抛错，提示三选一。

### createRenderer()

创建带独立注册表的渲染器实例，避免多实例污染。

```ts
const r = createRenderer();
r.register("index", "...");
r.renderTemplate("index", { ... });
```

### createRegistry()

创建独立的组件注册表。

### @paofu2/core/node（Node 专用子入口）

```ts
import { setNodeFileLoader } from "@paofu2/core/node";

setNodeFileLoader(); // 显式注入；单纯 import 不会改变全局状态
```

把 `node:fs/promises` 的引用隔离在独立子入口里，Cloudflare Workers / Vercel Edge 等运行时只要不 import 该子入口，bundle 就完全扫不到 `node:fs`，不会构建失败。

### setFileLoader(loader)

注入自定义文件读取实现，用于 Deno / Bun / 自定义运行时。

### parse(source) / compile(ast)

高级用法：单独使用解析器与编译器。

## @paofu2/vite-plugin

### default export: paofuPlugin(options)

```ts
paofuPlugin({ dir: "./pages" })
```

返回 Vite 插件数组。

### PaofuPluginOptions

| 字段 | 类型 | 说明 |
|---|---|---|
| `dir` | `string` | 方案2：自动注册模板目录 |
| `extension` | `string` | 模板后缀名，默认 `.html` |
| `transformLoadTemplate` | `boolean` | 是否启用方案1，默认 `true` |
| `resolveName` | `(filePath, dir) => string` | 自定义模板名解析 |
| `directives` | `DirectiveParser[]` | 自定义指令；构建期需提供 `compileCode` |

## @paofu2/hono-adapter

### honoRenderer(options?)

创建 Hono 适配渲染器。两条场景共用同一个 `c.render(name, data)`：

- 常规 Node：用 `register()` 注册 HTML 字符串到实例注册表。
- 边缘平台：把 Vite 预编译的 `templates` 虚拟模块传入 `templates` 选项，按名直接渲染。

```ts
// 常规场景
const r = honoRenderer();
r.register("index", "...");
app.use(r.middleware());

// 边缘场景：模板已由 Vite 构建时预编译
import templates from "virtual:paofu/templates";
const edge = honoRenderer({ templates });

app.get("/", (c) => c.render("index", { ... }));
```

`templates` 若提供 `has(name)`，`c.render` 会先查它，找不到再回退到内部注册表。

### htmlResponse(source, data)

返回一个中间件，直接渲染 HTML 字符串并响应。
