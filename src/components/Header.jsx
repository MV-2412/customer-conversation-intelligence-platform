export default function Header({ title, subtitle, right }) {
  return (
    <header className="header">
      <div style={{ flex: 1 }}>
        <div className="header-title">{title}</div>
        {subtitle && <div style={{ fontSize: 12, color: "var(--slate-500)", marginTop: 1 }}>{subtitle}</div>}
      </div>
      {right}
    </header>
  );
}

export function LivePill({ label = "Pipeline Active" }) {
  return (
    <div className="header-pill">
      <span className="header-dot" />
      {label}
    </div>
  );
}

/* Professional underline-tab dataset selector - used by every data page */
export function DatasetTabs({ datasets = [], value, onChange, counts = {} }) {
  const total = datasets.reduce((a, d) => a + (counts[d] || 0), 0);
  const tabs = [
    { key: "all", label: "All Datasets", count: total },
    ...datasets.map(d => ({
      key:   d,
      label: d.replace(/[-_]/g, " ").replace(/\b\w/g, l => l.toUpperCase()),
      count: counts[d] || 0,
    })),
  ];

  return (
    <div style={{ display: "flex", borderBottom: "1px solid var(--slate-200)", marginBottom: 22, gap: 0 }}>
      {tabs.map(({ key, label, count }) => {
        const active = value === key;
        return (
          <button key={key} onClick={() => onChange(key)} style={{
            padding: "10px 20px", border: "none", background: "none",
            fontSize: 13, fontWeight: active ? 700 : 500,
            color: active ? "var(--blue-600)" : "var(--slate-500)",
            borderBottom: `2px solid ${active ? "var(--blue-600)" : "transparent"}`,
            marginBottom: -1, cursor: "pointer", transition: "all .15s",
            display: "flex", alignItems: "center", gap: 7, whiteSpace: "nowrap",
          }}>
            {label}
            {count > 0 && (
              <span style={{
                fontSize: 10, fontWeight: 700, padding: "1px 7px", borderRadius: 10,
                background: active ? "var(--blue-100)" : "var(--slate-100)",
                color: active ? "var(--blue-700)" : "var(--slate-400)",
                transition: "all .15s",
              }}>
                {count.toLocaleString()}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
