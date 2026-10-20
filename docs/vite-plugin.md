# Vite 插件使用说明

`@paofu2/vite-plugin` 是 paofu 的可选增强。

核心库 `@paofu2/core` 不依赖 Vite，插件只负责在构建时处理 `.html` 文件。

## 方案1：paofurender() 调用转换

代码中直接调用：

```ts
import { paofurender } from "@paofu2/core";

const tpl = await paofurender("./pages/index.html");
tpl.render({ title: "首页" });
```

`vite.config.ts`：

```ts
import { defineConfig } from "vite";
import paofuPlugin from "@paofu2/vite-plugin";

export default defineConfig({
  plugins: [paofuPlugin()],
});
```

构建时插件识别 `paofurender("./xxx.html")` 调用，把它转换为对虚拟模块 `virtual:paofu/template/xxx.html` 的 import。运行时拿到的就是已经内联好源 HTML 的模板对象，不再读磁盘。

适合 API 直观、明确指定模板路径的场景。

## 方案2：自动注册目录

`vite.config.ts`：

```ts
import { defineConfig } from "vite";
import paofuPlugin from "@paofu2/vite-plugin";

export default defineConfig({
  plugins: [
    paofuPlugin({
      dir: "./pages",
    }),
  ],
});
```

插件扫描 `./pages` 下所有 `.html` 文件，生成模板映射虚拟模块 `virtual:paofu/templates`。

代码中：

```ts
import templates from "virtual:paofu/templates";

templates.render("index", { title: "首页" });
templates.render("user/profile", { name: "张三" });
templates.list();
```

适合模板较多、统一管理的场景。

## 方案选择

| 方案 | 适用场景 |
|---|---|
| 方案1 paofurender | API 直观，希望明确指定模板路径 |
| 方案2 自动注册目录 | 模板多，希望统一管理 |

两种方案可同时启用，由 `PaofuPluginOptions` 控制。
不开启插件时，核心库照常使用。
