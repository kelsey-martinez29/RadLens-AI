const ROWS = {
  done: { mark: "✓", color: "var(--as1-ok)" },
  running: { mark: "•", color: "var(--as1-accent)" },
  blocked: { mark: "!", color: "var(--as1-warn)" },
  failed: { mark: "×", color: "var(--as1-danger)" },
  pending: { mark: "·", color: "var(--as1-text-muted)" },
};

export default function PipelineStages({ stages = [], dense = false }) {
  return (
    <ol style={{ listStyle: "none", margin: 0, padding: 0 }}>
      {stages.map((s, i) => {
        const row = ROWS[s.status] || ROWS.pending;
        const last = i === stages.length - 1;
        return (
          <li key={s.key} style={{ display: "grid", gridTemplateColumns: "18px 1fr", gap: 10, paddingBottom: last ? 0 : dense ? 8 : 12 }}>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
              <span
                className="ol-mono grid place-items-center"
                style={{
                  width: 17, height: 17, borderRadius: "50%",
                  border: `1px solid ${s.status === "pending" ? "var(--as1-hairline-lift)" : row.color}`,
                  color: row.color, fontSize: 10, lineHeight: 1, flex: "0 0 auto",
                  background: s.status === "running" ? "rgba(0,229,255,0.1)" : "transparent",
                }}
                aria-hidden="true"
              >
                {row.mark}
              </span>
              {!last && <span style={{ flex: 1, width: 1, background: "var(--as1-hairline)", marginTop: 3 }} />}
            </div>
            <div style={{ minWidth: 0, paddingTop: 1 }}>
              <p style={{ fontSize: dense ? 11.5 : 12.5, color: s.status === "pending" ? "var(--as1-text-muted)" : "var(--as1-text)" }}>
                {s.label}
              </p>
              {s.detail && (
                <p style={{ fontSize: 11, color: s.status === "blocked" ? "var(--as1-warn)" : "var(--as1-text-2)", marginTop: 2, lineHeight: 1.45 }}>
                  {s.detail}
                </p>
              )}
              {s.at && !dense && (
                <p className="ol-mono" style={{ fontSize: 9.5, color: "var(--as1-text-muted)", marginTop: 3 }}>
                  {new Date(s.at).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "UTC" })} UTC
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}