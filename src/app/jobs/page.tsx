import { Suspense } from "react";
import { FeedWorkspace } from "@/features/feed/FeedWorkspace";

export default function JobsPage() {
  return (
    <Suspense
      fallback={
        <div
          className="mono"
          style={{ padding: 32, color: "var(--ink-3)", fontSize: 12.5 }}
        >
          正在载入校招推送终端…
        </div>
      }
    >
      <FeedWorkspace />
    </Suspense>
  );
}
