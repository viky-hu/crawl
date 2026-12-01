# Crawl

前端项目使用 Next.js 16 App Router、React 19、TypeScript 5、Tailwind CSS 4、GSAP 3 和 `@gsap/react`。依赖由 pnpm 10.6.1 管理，需要 Node.js 20.9 或更高版本。

## 本地开发

```bash
pnpm install --frozen-lockfile
pnpm dev
```

开发页面运行在 <http://localhost:3000>。首页入口是 `src/app/page.tsx`，`@/` 指向 `src/`。

## 检查和构建

```bash
pnpm lint
pnpm typecheck
pnpm build
pnpm start
```
