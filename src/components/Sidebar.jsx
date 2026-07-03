const NAV = [
  { id: "overview",       label: "Manager Overview",     icon: IconGrid },
  { id: "conversations",  label: "Conversations",        icon: IconChat },
  { id: "escalation",     label: "Escalation Center",    icon: IconZap,    badgeKey: "critical" },
  { id: "journey",        label: "Journey Analytics",    icon: IconFunnel },
  { id: "topics",         label: "Topic Intelligence",   icon: IconCluster },
  { id: "askai",          label: "Ask Your Data",        icon: IconSparkle },
  { id: "analyze",        label: "Analyze Conversation", icon: IconScan },
];

export default function Sidebar({ page, setPage, badges = {}, onClearCache }) {
  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <div className="sidebar-brand-mark">
          <svg viewBox="0 0 24 24" fill="none" width="20" height="20">
            <path d="M12 2L2 7l10 5 10-5-10-5z" fill="#fff"/>
            <path d="M2 17l10 5 10-5M2 12l10 5 10-5" stroke="#fff" strokeWidth="1.7" strokeLinecap="round"/>
          </svg>
        </div>
        <span className="sidebar-brand-text">Conversation Intelligence</span>
      </div>

      <nav className="sidebar-nav">
        {NAV.map(({ id, label, icon: Icon, badgeKey }) => (
          <div
            key={id}
            className={`sidebar-item${page === id ? " active" : ""}`}
            onClick={() => setPage(id)}
          >
            <Icon />
            <span>{label}</span>
            {badgeKey && badges[badgeKey] != null && (
              <span className="sidebar-badge">{badges[badgeKey]}</span>
            )}
          </div>
        ))}
      </nav>

      {onClearCache && (
        <div className="sidebar-footer">
          <button className="sidebar-reset" onClick={onClearCache}>↺ Re-process Data</button>
        </div>
      )}
    </aside>
  );
}

/* ── Icons ──────────────────────────────────────────── */
function IconGrid() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>;
}
function IconChat() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>;
}
function IconZap() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>;
}
function IconFunnel() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>;
}
function IconCluster() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="2"/><circle cx="5" cy="5" r="2"/><circle cx="19" cy="5" r="2"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="19" r="2"/><line x1="12" y1="10" x2="5" y2="7"/><line x1="12" y1="10" x2="19" y2="7"/><line x1="12" y1="14" x2="5" y2="17"/><line x1="12" y1="14" x2="19" y2="17"/></svg>;
}
function IconSparkle() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v1m0 16v1M3 12h1m16 0h1M5.6 5.6l.7.7m11.4-.7-.7.7M5.6 18.4l.7-.7m11.4.7-.7-.7M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z"/></svg>;
}
function IconScan() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="23 7 23 1 17 1"/><line x1="16" y1="8" x2="23" y2="1"/><polyline points="1 17 1 23 7 23"/><line x1="8" y1="16" x2="1" y2="23"/><polyline points="23 17 23 23 17 23"/><line x1="16" y1="16" x2="23" y2="23"/><polyline points="1 7 1 1 7 1"/><line x1="8" y1="8" x2="1" y2="1"/></svg>;
}
