import Header, { LivePill, DatasetTabs } from "../components/Header";
import { pct, SENTIMENT_COLOR, RESOLUTION_COLOR, RISK_COLOR } from "../lib/insights";
import { useDatasetScope } from "../lib/useDatasetScope";
import { useMemo } from "react";

/* ── Shared compact building blocks - headline metric, numbered badge, ──── */
/* ── mini bar row, one-line insight. Keeps each card chart-first, light on text. */
function NumBadge({ n }) {
  return <span style={{ fontSize:9, fontWeight:800, color:"var(--blue-600)", background:"var(--blue-50)", padding:"3px 7px", borderRadius:6, letterSpacing:".02em" }}>{String(n).padStart(2,"0")}</span>;
}

function Headline({ value, color, label }) {
  return (
    <div style={{ marginBottom:16 }}>
      <div style={{ fontSize:30, fontWeight:800, color, lineHeight:1 }}>{value}</div>
      <div style={{ fontSize:11.5, color:"var(--slate-500)", marginTop:5 }}>{label}</div>
    </div>
  );
}

function MiniBar({ name, value, max, color }) {
  return (
    <div style={{ marginBottom:10 }}>
      <div style={{ display:"flex", justifyContent:"space-between", marginBottom:3, gap:8 }}>
        <span style={{ fontSize:11, color:"var(--slate-600)", fontWeight:500, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{name}</span>
        <span style={{ fontSize:11, fontWeight:700, color:"var(--slate-700)", flexShrink:0 }}>{value}</span>
      </div>
      <div style={{ height:5, borderRadius:3, background:"var(--slate-100)", overflow:"hidden" }}>
        <div style={{ height:"100%", width:`${Math.round((value/max)*100)}%`, background:color, borderRadius:3, transition:"width .4s" }}/>
      </div>
    </div>
  );
}

function InsightLine({ text, color = "#0083ff" }) {
  return (
    <div style={{ display:"flex", alignItems:"flex-start", gap:6, marginTop:12, paddingTop:12, borderTop:"1px solid var(--slate-100)" }}>
      <span style={{ width:5, height:5, borderRadius:"50%", background:color, flexShrink:0, marginTop:5 }}/>
      <span style={{ fontSize:11, color:"var(--slate-500)", lineHeight:1.45 }}>{text}</span>
    </div>
  );
}

function CardShell({ n, title, children }) {
  return (
    <div className="card">
      <div className="card-header">
        <span className="card-header-title">{title}</span>
        <NumBadge n={n} />
      </div>
      <div className="card-body" style={{ padding:20 }}>{children}</div>
    </div>
  );
}

// Top-level snapshot only. Journey-stage breakdown lives in Journey
// Analytics, topic frequency lives in Topic Intelligence - this page
// must not re-render those.
export default function Overview({ processed, onNavigate }) {
  const { datasets, tabCounts, ds, setDs, rows } = useDatasetScope(processed);

  const total = rows.length;

  const sentiment = useMemo(() => {
    const c = { Positive:0, Neutral:0, Negative:0 };
    rows.forEach(r => { if (r.sentiment) c[r.sentiment] = (c[r.sentiment]||0) + 1; });
    return c;
  }, [rows]);

  const resolution = useMemo(() => {
    const c = {};
    rows.forEach(r => { if (r.resolution) c[r.resolution] = (c[r.resolution]||0) + 1; });
    return Object.entries(c).sort((a,b) => b[1]-a[1]);
  }, [rows]);

  const resolved   = rows.filter(r => r.resolution === "Resolved").length;
  const critical   = rows.filter(r => (r.risk_score||0) >= 8).length;
  const dominantSentiment = Object.entries(sentiment).sort((a,b)=>b[1]-a[1])[0] || ["Neutral",0];
  const stalled     = resolution.find(([k]) => k === "Unresolved")?.[1] || 0;
  const escalated   = resolution.find(([k]) => k === "Escalation Required")?.[1] || 0;
  const needsAction = pct(stalled + escalated, total);

  // How many datasets the current view actually spans - a single dataset
  // tab always means 1, regardless of how many datasets exist overall.
  const scopedDatasetCount = ds === "all" ? (datasets.length || 1) : 1;

  return (
    <>
      <Header title="Manager Overview" right={<LivePill label="Pipeline · Processed" />} />
      <div className="page">
        <DatasetTabs datasets={datasets} value={ds} onChange={setDs} counts={tabCounts} />

        {/* KPI Strip */}
        <div className="kpi-strip" style={{ gridTemplateColumns:"repeat(3,1fr)" }}>
          <KPI label="Total Conversations"  value={total.toLocaleString()}    accent="var(--blue-600)" />
          <KPI label="Resolution Rate"      value={`${pct(resolved,total)}%`} accent="#2f855a" foot={`${resolved} resolved`} />
          <KPI label="Needs Attention"      value={critical.toLocaleString()} accent={RISK_COLOR.critical}
            foot={critical > 0 ? "Click to review →" : "No critical risk"}
            onClick={critical > 0 && onNavigate ? () => onNavigate("escalation", ds) : undefined} />
        </div>

        <div className="grid-2">

          {/* 01 - Resolution */}
          <CardShell n={1} title="Resolution Outcomes">
            <Headline value={`${pct(resolved,total)}%`} color="#2f855a" label="of conversations fully resolved" />
            {resolution.length === 0 ? <Empty text="No data yet." /> : resolution.map(([name,val]) => (
              <MiniBar key={name} name={name} value={val} max={total} color={RESOLUTION_COLOR[name]||"#718096"} />
            ))}
            <InsightLine color={needsAction>=50?"#c53030":"#2f855a"}
              text={`${needsAction}% still need follow-up (unresolved or escalated)`} />
          </CardShell>

          {/* 02 - Sentiment */}
          <CardShell n={2} title="Sentiment Distribution">
            <Headline value={`${pct(dominantSentiment[1],total)}%`} color={SENTIMENT_COLOR[dominantSentiment[0]]} label={`Dominant tone: ${dominantSentiment[0]}`} />
            <div style={{ display:"flex", height:10, borderRadius:5, overflow:"hidden", gap:1.5, marginBottom:12 }}>
              {["Positive","Neutral","Negative"].map(k => sentiment[k]>0 && (
                <div key={k} style={{ flex:sentiment[k], background:SENTIMENT_COLOR[k] }}/>
              ))}
            </div>
            <div style={{ display:"flex", flexDirection:"column", gap:6 }}>
              {["Positive","Neutral","Negative"].map(k => (
                <div key={k} style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
                  <span style={{ display:"flex", alignItems:"center", gap:5, fontSize:11, color:"var(--slate-600)" }}>
                    <span style={{ width:6, height:6, borderRadius:"50%", background:SENTIMENT_COLOR[k] }}/>{k}
                  </span>
                  <span style={{ fontSize:11, fontWeight:700, color:"var(--slate-700)" }}>{sentiment[k]||0} ({pct(sentiment[k],total)}%)</span>
                </div>
              ))}
            </div>
            <InsightLine text={`${total.toLocaleString()} conversations scored across ${scopedDatasetCount} dataset(s)`} />
          </CardShell>

        </div>
      </div>
    </>
  );
}

function KPI({ label, value, foot, accent, onClick }) {
  return (
    <div
      className={`kpi-card${onClick ? " clickable" : ""}`}
      style={{ borderTop:`3px solid ${accent||"var(--slate-200)"}`, cursor: onClick ? "pointer" : "default" }}
      onClick={onClick}
    >
      <div className="kpi-label" style={{ marginBottom:8 }}>{label}</div>
      <div className="kpi-value" style={{ color:accent||"var(--slate-900)" }}>{value}</div>
      {foot && <div className="kpi-foot" style={{ color: onClick ? "var(--blue-600)" : undefined, fontWeight: onClick ? 600 : 400 }}>{foot}</div>}
    </div>
  );
}

function Empty({ text }) {
  return <div style={{ padding:"12px 0", textAlign:"center", fontSize:12, color:"var(--slate-400)" }}>{text}</div>;
}
