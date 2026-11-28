export default function PageHeader({ eyebrow, title, sub, actions }) {
  return (
    <div
      style={{
        display: "flex", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between",
        gap: 16, padding: "18px 0 18px", borderBottom: "1px solid var(--as1-hairline)", marginBottom: 20,
      }}
    >
      <div style={{ minWidth: 0 }}>
        <p className="ol-eyebrow">{eyebrow}</p>
        <h1 className="ol-h1">{title}</h1>
        {sub && <p className="ol-sub">{sub}</p>}
      </div>
      {actions && <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{actions}</div>}
    </div>
  );
}