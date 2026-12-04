import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const rootDir = process.cwd();
const apiDir = path.join(rootDir, "src", "app", "api");
const apiBackupDir = path.join(rootDir, ".next-static-api-backup");
const nextTypesDir = path.join(rootDir, ".next", "types");
const nextDevTypesDir = path.join(rootDir, ".next", "dev", "types");
const outDir = path.join(rootDir, "out");
const nextBin = path.join(rootDir, "node_modules", "next", "dist", "bin", "next");

function collectFiles(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(full));
    } else if (entry.isFile()) {
      results.push(full);
    }
  }
  return results;
}

const backedUpFiles = [];

try {
  if (fs.existsSync(apiBackupDir)) {
    throw new Error(
      `发现残留备份目录 ${apiBackupDir}，请先检查并恢复 src/app/api 后再构建。`
    );
  }

  const apiFiles = collectFiles(apiDir);
  for (const srcFile of apiFiles) {
    const rel = path.relative(apiDir, srcFile);
    const dstFile = path.join(apiBackupDir, rel);
    fs.mkdirSync(path.dirname(dstFile), { recursive: true });
    fs.copyFileSync(srcFile, dstFile);
    backedUpFiles.push({ srcFile, dstFile });
  }

  for (const { srcFile } of backedUpFiles) {
    fs.unlinkSync(srcFile);
  }

  fs.rmSync(nextTypesDir, { recursive: true, force: true });
  fs.rmSync(nextDevTypesDir, { recursive: true, force: true });
  fs.rmSync(outDir, { recursive: true, force: true });

  const extraArgs = process.argv.slice(2);

  execFileSync(process.execPath, [nextBin, "build", ...extraArgs], {
    cwd: rootDir,
    stdio: "inherit",
    env: {
      ...process.env,
      NEXT_STATIC_EXPORT: "1",
      NEXT_PUBLIC_STATIC_EXPORT: "1",
    },
  });

  const indexHtml = path.join(outDir, "index.html");
  if (!fs.existsSync(indexHtml)) {
    throw new Error(`静态导出构建完成但未找到 ${indexHtml}`);
  }
} finally {
  for (const { srcFile, dstFile } of backedUpFiles) {
    if (fs.existsSync(dstFile)) {
      fs.mkdirSync(path.dirname(srcFile), { recursive: true });
      fs.copyFileSync(dstFile, srcFile);
    }
  }
  if (backedUpFiles.length > 0 && backedUpFiles.every(({ srcFile }) => fs.existsSync(srcFile))) {
    fs.rmSync(apiBackupDir, { recursive: true, force: true });
  }
}
