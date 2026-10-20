/**
 * 方案2：自动注册目录扫描
 *
 * 扫描 dir 目录下所有 .html 文件，
 * 产出 { name, source, filePath } 列表，
 * 供虚拟模块聚合使用。
 */

import fs from "node:fs/promises";
import type { Dirent } from "node:fs";
import path from "node:path";

/**
 * 扫描结果
 */
export interface ScannedTemplate {
  /** 模板名（按 resolveName 计算得出） */
  name: string;
  /** 源 HTML 字符串 */
  source: string;
  /** 相对工作目录的文件路径（用于虚拟模块 import） */
  filePath: string;
}

/**
 * 递归扫描目录下所有指定后缀文件
 *
 * @param dir 模板目录
 * @param extension 后缀名（如 .html）
 * @param resolveName 名称解析函数
 */
export async function scanTemplates(
  dir: string,
  extension: string,
  resolveName: (filePath: string, dir: string) => string,
): Promise<ScannedTemplate[]> {
  const absDir = path.resolve(process.cwd(), dir);
  const files = await walkDir(absDir, extension);
  const result: ScannedTemplate[] = [];

  for (const filePath of files) {
    const source = await fs.readFile(filePath, "utf-8");
    const name = resolveName(filePath, absDir);
    // filePath 用于虚拟模块 import，保持相对 cwd 的 unix 风格路径
    const relToCwd = path.relative(process.cwd(), filePath).split(path.sep).join("/");
    result.push({ name, source, filePath: relToCwd });
  }

  return result;
}

/**
 * 递归遍历目录，返回所有匹配后缀的文件绝对路径
 */
async function walkDir(dir: string, extension: string): Promise<string[]> {
  let entries: Dirent[];
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }

  const results: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const sub = await walkDir(full, extension);
      results.push(...sub);
    } else if (entry.isFile() && entry.name.endsWith(extension)) {
      results.push(full);
    }
  }
  return results;
}
