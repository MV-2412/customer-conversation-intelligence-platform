import { useState, useMemo } from "react";
import Header, { LivePill, DatasetTabs } from "../components/Header";
import MetaItem from "../components/MetaItem";
import { summarize } from "../lib/scaledown";
import { pct, riskTier, RISK_COLOR, RISK_BG, SENTIMENT_COLOR, SENTIMENT_BG } from "../lib/insights";
import { useDatasetScope } from "../lib/useDatasetScope";

const TIER_CFG = {
  critical: { label:"Critical",  bg:RISK_BG.critical, color:RISK_COLOR.critical, border:"#718096" },
  medium:   { label:"High",      bg:RISK_BG.medium,   color:RISK_COLOR.medium,   border:"#cbd5e0" },
  low:      { label:"Monitor",   bg:RISK_BG.low,      color:RISK_COLOR.low,      border:"#99cdff" },
};

const PAGE_SIZE = 6;

export default function EscalationCenter({ processed, initialDataset = "all" }) {
  const scaledownKey = import.meta.env.VITE_SCALEDOWN_API_KEY || "";

  const { datasets, tabCounts, ds, setDs, rows: dsRows } = useDatasetScope(processed, initialDataset);

  const [filter,      setFilter]      = useState("all");
  const [team,         setTeam]        = useState("all");
  const [search,       setSearch]      = useState("");
  const [summaries,    setSummaries]   = useState({});
  const [expandedId,   setExpandedId]  = useState(null);
  const [visibleCount, setVisibleCount]= useState(PAGE_SIZE);

  function toggleExpand(id) {
    setExpandedId(prev => prev === id ? null : id);
  }

  async function fetchSummary(r) {
    if (!r?.text) return;
    const key = r.conversation_id;
    if (r.summary) {
      setSummaries(s => ({ ...s, [key]: { loading:false, text:r.summary, error:"" } }));
      return;
    }
    if (summaries[key]?.text || summaries[key]?.loading) return;
    setSummaries(s => ({ ...s, [key]: { loading:true, text:"", error:"" } }));
    try {
      const text = await summarize(r.text, scaledownKey);
      setSummaries(s => ({ ...s, [key]: { loading:false, text, error:"" } }));
    } catch(e) {
      setSummaries(s => ({ ...s, [key]: { loading:false, text:"", error:e.message } }));
    }
  }

  // Only show conversations that have meaningful risk (≥ 4) - no fake data
  const all = useMemo(() =>
    [...dsRows]
      .filter(r => !r.analysis_failed && (r.risk_score||0) >= 4)
      .sort((a, b) => (b.risk_score||0) - (a.risk_score||0)),
  [dsRows]);

  const critical = useMemo(()=>all.filter(r=>(r.risk_score||0)>=8),[all]);
  const high     = useMemo(()=>all.filter(r=>(r.risk_score||0)>=5&&(r.risk_score||0)<8),[all]);
  const monitor  = useMemo(()=>all.filter(r=>(r.risk_score||0)<5),[all]);

  // Team names come from the AI, not a fixed list - build the filter from
  // whatever teams actually appear among the current escalations.
  const teams = useMemo(()=>
    [...new Set(all.map(r=>r.team).filter(Boolean))].sort(),
  [all]);

  const visible = useMemo(()=>{
    let list = filter==="critical"?critical:filter==="high"?high:filter==="monitor"?monitor:all;
    if (team !== "all") list = list.filter(r=>r.team===team);
    if (search) {
      const q = search.toLowerCase();
      list = list.filter(r=>
        (r.conversation_id||"").toLowerCase().includes(q)||
        (r.objective||"").toLowerCase().includes(q)||
        (r.agent||"").toLowerCase().includes(q)
      );
    }
    return list;
  },[all,filter,team,search,critical,high,monitor]);

  return (
    <>
      <Header title="Escalation Center" subtitle="Live risk triage - prioritised by AI-scored risk level"
        right={<LivePill label={`${critical.length} critical`} />} />
      <div className="page">
        <DatasetTabs datasets={datasets} value={ds}
          onChange={d=>{setDs(d);setFilter("all");setTeam("all");setSearch("");setExpandedId(null);setVisibleCount(PAGE_SIZE);}} counts={tabCounts} />

        {/* KPIs */}
        <div className="kpi-strip" style={{ gridTemplateColumns:"repeat(4,1fr)", marginBottom:22 }}>
          <div className="kpi-card red">
            <div className="kpi-label">Critical · Risk 8–10</div>
            <div className="kpi-value" style={{ color:RISK_COLOR.critical }}>{critical.length}</div>
            <div className="kpi-foot">Immediate action required</div>
          </div>
          <div className="kpi-card amber">
            <div className="kpi-label">High Risk · 5–7</div>
            <div className="kpi-value" style={{ color:RISK_COLOR.medium }}>{high.length}</div>
            <div className="kpi-foot">Respond today</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">Monitor · 1–4</div>
            <div className="kpi-value" style={{ color:RISK_COLOR.low }}>{monitor.length}</div>
            <div className="kpi-foot">Track this week</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">Total Escalations</div>
            <div className="kpi-value">{all.length}</div>
            <div className="kpi-foot">{pct(all.length,dsRows.length)}% of all convos</div>
          </div>
        </div>

        {/* Filter + search */}
        <div style={{ display:"flex", gap:8, marginBottom:18, alignItems:"center" }}>
          {[
            { key:"all",      label:`All (${all.length})` },
            { key:"critical", label:`Critical (${critical.length})` },
            { key:"high",     label:`High Risk (${high.length})` },
            { key:"monitor",  label:`Monitor (${monitor.length})` },
          ].map(({key,label})=>(
            <button key={key} onClick={()=>{setFilter(key);setVisibleCount(PAGE_SIZE);}} style={{
              padding:"7px 14px", borderRadius:20, fontSize:12, fontWeight:600,
              border:"1px solid var(--slate-200)", cursor:"pointer",
              background:filter===key?"var(--blue-600)":"var(--white)",
              color:filter===key?"#fff":"var(--slate-600)",
            }}>{label}</button>
          ))}
          {teams.length > 0 && (
            <>
              <div style={{ width:1, height:20, background:"var(--slate-200)" }}/>
              <select value={team} onChange={e=>{setTeam(e.target.value);setVisibleCount(PAGE_SIZE);}} style={{
                padding:"6px 10px", borderRadius:20, fontSize:12, fontWeight:600,
                border:"1px solid var(--slate-200)", background:"var(--white)", color:"var(--slate-600)", cursor:"pointer",
              }}>
                <option value="all">All teams</option>
                {teams.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </>
          )}
          <div style={{flex:1}}/>
          <input className="input" placeholder="Search ID, objective, agent…" value={search}
            onChange={e=>{setSearch(e.target.value);setVisibleCount(PAGE_SIZE);}} style={{width:260,fontSize:12}}/>
        </div>

        {/* Two-column grid - a middle partition down the centre, a row divider
            between pairs - so twice as many escalations fit on screen at once. */}
        <div className="card" style={{ display:"grid", gridTemplateColumns:"1fr 1fr" }}>
          {visible.slice(0, visibleCount).map((r,i,arr)=>{
            const tier = TIER_CFG[riskTier(r.risk_score||0)];
            const s = summaries[r.conversation_id] || {};
            const isOpen = expandedId === r.conversation_id;
            const isLeftCol      = i % 2 === 0;
            const hasRightNeighbor = isLeftCol && i+1 < arr.length;
            const isLastRow       = Math.floor(i/2) === Math.floor((arr.length-1)/2);
            return (
              <div key={i} style={{
                borderLeft:  `4px solid ${tier.color}`,
                borderRight: hasRightNeighbor ? "1px solid var(--slate-100)" : "none",
                borderBottom: isLastRow ? "none" : "1px solid var(--slate-100)",
                cursor:"pointer",
              }} onClick={()=>toggleExpand(r.conversation_id)}>
                <div style={{ padding:"9px 16px" }}>
                  <div style={{ display:"flex", gap:12, alignItems:"center" }}>
                    <span className="conv-id" style={{ flexShrink:0 }}>{r.conversation_id||"-"}</span>
                    <span style={{ flex:1, minWidth:0, fontSize:12.5, fontWeight:500, color:"var(--slate-700)", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
                      {r.objective||"-"}
                    </span>
                    <span style={{ padding:"2px 9px", borderRadius:10, fontSize:10.5, fontWeight:700, background:tier.bg, color:tier.color, border:`1px solid ${tier.border}`, flexShrink:0 }}>
                      {tier.label}
                    </span>
                    <span style={{ padding:"2px 9px", borderRadius:10, fontSize:10.5, fontWeight:600, background:SENTIMENT_BG[r.sentiment]||"var(--slate-100)", color:SENTIMENT_COLOR[r.sentiment]||"var(--slate-600)", flexShrink:0 }}>
                      {r.sentiment}
                    </span>
                    <svg viewBox="0 0 12 12" fill="none" width="10" height="10" style={{ transform:isOpen?"rotate(180deg)":"none", transition:"transform .2s", flexShrink:0 }}>
                      <path d="M2 4l4 4 4-4" stroke="var(--slate-400)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                  </div>

                  {isOpen && (
                    <div style={{ marginTop:14, paddingTop:14, borderTop:"1px solid var(--slate-100)" }} onClick={e=>e.stopPropagation()}>
                      <div style={{ display:"flex", gap:18, flexWrap:"wrap", marginBottom:10 }}>
                        <MetaItem label="Agent" value={r.agent} mono/>
                        <MetaItem label="Stage" value={r.journey_stage}/>
                        {r.sentiment_confidence != null && (
                          <MetaItem label="Confidence" value={`${r.sentiment_confidence}/10`}/>
                        )}
                      </div>

                      <div style={{ display:"flex", gap:10 }}>
                        {r.reason && (
                          <div style={{ flex:1, background:"#edf2f7", borderLeft:"3px solid #171923", borderRadius:"0 8px 8px 0", padding:"9px 14px" }}>
                            <div style={{ fontSize:9, fontWeight:700, textTransform:"uppercase", letterSpacing:".07em", color:"#171923", marginBottom:3 }}>Risk Signal</div>
                            <div style={{ fontSize:12, color:"var(--slate-700)", lineHeight:1.6 }}>{r.reason}</div>
                          </div>
                        )}
                        {r.action && (
                          <div style={{ flex:1, background:"#e6f4ff", borderLeft:"3px solid #0083ff", borderRadius:"0 8px 8px 0", padding:"9px 14px" }}>
                            <div style={{ fontSize:9, fontWeight:700, textTransform:"uppercase", letterSpacing:".07em", color:"#0083ff", marginBottom:3 }}>Action Required</div>
                            <div style={{ fontSize:12, color:"var(--slate-700)", lineHeight:1.6 }}>{r.action}</div>
                          </div>
                        )}
                      </div>

                      {/* ScaleDown summary */}
                      {(r.summary || scaledownKey) && r.text && (
                        <div style={{ marginTop:8, background:"#e6f4ff", borderLeft:"3px solid #0052ad", borderRadius:"0 8px 8px 0", padding:"9px 14px" }}>
                          <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:s.text?6:0 }}>
                            <div style={{ fontSize:9, fontWeight:700, textTransform:"uppercase", letterSpacing:".07em", color:"#0052ad" }}>SLM · Conversation Summary</div>
                            {!s.text && !s.loading && (
                              <button onClick={()=>fetchSummary(r)} style={{ fontSize:9, fontWeight:700, padding:"2px 8px", borderRadius:6, border:"none", background:"#0052ad", color:"#fff", cursor:"pointer" }}>Summarize</button>
                            )}
                          </div>
                          {s.loading && <div style={{ fontSize:11, color:"#0052ad" }}>Summarising…</div>}
                          {s.error   && <div style={{ fontSize:11, color:"#171923" }}>{s.error}</div>}
                          {s.text    && <div style={{ fontSize:12, color:"var(--slate-700)", lineHeight:1.6 }}>{s.text}</div>}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {visible.length > visibleCount && (
          <button onClick={()=>setVisibleCount(c=>c+PAGE_SIZE)} style={{
            display:"block", width:"100%", marginTop:12, padding:"9px 0", borderRadius:8,
            border:"1px solid var(--slate-200)", background:"var(--slate-50)", color:"var(--slate-600)",
            fontSize:12, fontWeight:600, cursor:"pointer",
          }}>
            Show {Math.min(PAGE_SIZE, visible.length-visibleCount)} more ({visible.length-visibleCount} remaining)
          </button>
        )}

        {visible.length===0 && (
          <div className="empty">
            <div className="empty-title">No escalations match this filter.</div>
          </div>
        )}
      </div>
    </>
  );
}
