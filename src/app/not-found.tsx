import { AppLink } from "@/components/navigation/AppLink";
import { BlueprintCorners } from "@/components/ui/BlueprintCorners";
import { ArrowLeftIcon } from "@/components/ui/Icons";

export default function NotFound() {
  return (
    <div
      style={{
        padding: "64px 28px",
        maxWidth: 540,
        margin: "48px auto",
      }}
    >
      <div
        style={{
          position: "relative",
          border: "1px solid var(--line)",
          background: "var(--surface-card)",
          padding: "32px 28px",
          display: "flex",
          flexDirection: "column",
          gap: 14,
        }}
      >
        <BlueprintCorners showTicks />
        <span className="mono" style={{ fontSize: 11, color: "var(--accent)", letterSpacing: "0.1em" }}>
          404 // NOT FOUND
        </span>
        <h1
          style={{
            margin: 0,
            fontFamily: "var(--font-display)",
            fontSize: 24,
            fontWeight: 600,
            color: "var(--ink)",
          }}
        >
          未找到该记录
        </h1>
        <p style={{ margin: 0, fontSize: 13.5, color: "var(--ink-3)", lineHeight: 1.65 }}>
          该招聘或企业编号可能尚未收录，或已不在当前本地数据库中。
        </p>
        <div style={{ marginTop: 8 }}>
          <AppLink
            href="/jobs"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 7,
              padding: "9px 16px",
              background: "var(--accent)",
              color: "#fff",
              fontSize: 13,
              fontWeight: 500,
              letterSpacing: "0.04em",
            }}
          >
            <ArrowLeftIcon size={14} />
            <span>返回校招推送</span>
          </AppLink>
        </div>
      </div>
    </div>
  );
}
