/**
 * Vite 虚拟模块的 ambient 声明
 *
 * 从包入口引用本文件后，TypeScript 能识别下面两个虚拟模块的导入。
 */

declare module "virtual:paofu/templates" {
  export interface PaofuCompiledTemplate {
    source: string;
    render(data?: Record<string, unknown>): string;
  }

  export const templates: Record<string, PaofuCompiledTemplate>;

  export function render(name: string, data?: Record<string, unknown>): string;
  export function has(name: string): boolean;
  export function list(): string[];

  const templatesModule: {
    render: typeof render;
    has: typeof has;
    list: typeof list;
  };

  export default templatesModule;
}

declare module "virtual:paofu/template/*" {
  export interface PaofuCompiledTemplate {
    source: string;
    render(data?: Record<string, unknown>): string;
  }

  export const source: string;
  export function render(data?: Record<string, unknown>): string;

  const templateModule: PaofuCompiledTemplate;
  export default templateModule;
}
