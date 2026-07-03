// Label-over-value cell - was named MetaItem/MetaCell/MetaBadge in three different pages.
export default function MetaItem({ label, value, mono, ellipsis }) {
  return (
    <div>
      <div style={{ fontSize:9, fontWeight:600, textTransform:"uppercase", letterSpacing:".06em", color:"var(--slate-400)", marginBottom:2 }}>{label}</div>
      <div style={{
        fontSize:11.5, fontWeight:600, color:"var(--slate-700)",
        fontFamily: mono ? "monospace" : "inherit",
        ...(ellipsis ? { maxWidth:200, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" } : {}),
      }}>{value || "-"}</div>
    </div>
  );
}
