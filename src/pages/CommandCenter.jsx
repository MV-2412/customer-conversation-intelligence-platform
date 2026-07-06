import { useMemo, useState, useEffect, useCallback } from "react";
import Header, { LivePill, DatasetTabs } from "../components/Header";
import {
  pct, formatLabel, clusterByLabel,
  SENTIMENT_COLOR, RESOLUTION_COLOR, RISK_COLOR, STAGE_COLOR,
} from "../lib/insights";
import { useDatasetScope } from "../lib/useDatasetScope";
import { summarize } from "../lib/scaledown";

/* ── Shared compact building blocks ─────────────────────────────── */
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
function CardShell({ n, title, right, children }) {
  return (
    <div className="card">
      <div className="card-header">
        <span className="card-header-title">{title}</span>
        {right || <NumBadge n={n} />}
      </div>
      <div className="card-body" style={{ padding:20 }}>{children}</div>
    </div>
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
function SentimentBar({ pos, neu, neg, total }) {
  if (!total) return <div style={{ height:8, background:"var(--slate-100)", borderRadius:4 }}/>;
  return (
    <div style={{ display:"flex", height:8, borderRadius:4, overflow:"hidden", gap:1 }}>
      <div style={{ flex:pos, background:SENTIMENT_COLOR.Positive, minWidth:pos?2:0 }}/>
      <div style={{ flex:neu, background:SENTIMENT_COLOR.Neutral, minWidth:neu?2:0 }}/>
      <div style={{ flex:neg, background:SENTIMENT_COLOR.Negative, minWidth:neg?2:0 }}/>
    </div>
  );
}
function SentimentDots({ pos, neu, neg, total }) {
  return (
    <div style={{ display:"flex", gap:1.5, alignItems:"center" }}>
      <div style={{ flex:pos||0, height:5, background:SENTIMENT_COLOR.Positive, borderRadius:2, minWidth:pos?3:0 }}/>
      <div style={{ flex:neu||0, height:5, background:SENTIMENT_COLOR.Neutral, borderRadius:2, minWidth:neu?3:0 }}/>
      <div style={{ flex:neg||0, height:5, background:SENTIMENT_COLOR.Negative, borderRadius:2, minWidth:neg?3:0 }}/>
    </div>
  );
}

const STAGES = Object.keys(STAGE_COLOR);
const STAGE_CFG = Object.fromEntries(Object.entries(STAGE_COLOR).map(([stage, main]) => [
  stage, { main, bg:`${main}10`, border:`${main}40` },
]));
const INSIGHT_INSTRUCTION =
  "You are a senior CX intelligence analyst. Read the enterprise CRM topic report below and " +
  "write a concise, data-driven executive insight in 3-4 sentences covering: what the top customer " +
  "concerns reveal about the business, which topic pattern is most alarming and why, and one specific " +
  "strategic recommendation. No bullet points.\n\n";

export default function CommandCenter({ processed, onNavigateEscalation, onNavigateConversations }) {
  const { datasets, tabCounts, ds, setDs, rows } = useDatasetScope(processed);
  const scaledownKey = import.meta.env.VITE_SCALEDOWN_API_KEY || "";

  const [hoveredTopic, setHoveredTopic] = useState(null);
  const [insight, setInsight] = useState("");
  const [aiState, setAiState] = useState("idle");

  const total = rows.length;

  /* ── Overview stats ── */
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
  const scopedDatasetCount = ds === "all" ? (datasets.length || 1) : 1;

  /* ── Journey funnel ── */
  const stageData = useMemo(()=>{
    return STAGES.map(stage=>{
      const s = rows.filter(r=>r.journey_stage===stage);
      const pos = s.filter(r=>r.sentiment==="Positive").length;
      const neu = s.filter(r=>r.sentiment==="Neutral").length;
      const neg = s.filter(r=>r.sentiment==="Negative").length;
      const res = s.filter(r=>r.resolution==="Resolved").length;
      const esc = s.filter(r=>(r.risk_score||0)>=8).length;
      const avgRisk = s.length ? s.reduce((a,r)=>a+(r.risk_score||0),0)/s.length : 0;
      return { stage, count:s.length, pos, neu, neg, res, esc, avgRisk,
               pctOfTotal: pct(s.length, total), resRate: pct(res, s.length) };
    });
  }, [rows, total]);
  const maxStageCount = Math.max(...stageData.map(s=>s.count), 1);

  /* ── Topics ── */
  const topics = useMemo(()=>{
    const map = {};
    rows.forEach(r=>{
      if (!r.objective||r.objective==="Unable to analyze") return;
      const k = r.objective.trim();
      if (!map[k]) map[k] = { topic:k, count:0, pos:0, neu:0, neg:0, risk:0, esc:0, actions:{} };
      map[k].count++;
      if (r.sentiment==="Positive") map[k].pos++;
      if (r.sentiment==="Neutral")  map[k].neu++;
      if (r.sentiment==="Negative") map[k].neg++;
      map[k].risk += r.risk_score||0;
      if ((r.risk_score||0)>=8) map[k].esc++;
      if (r.action) {
        const a = r.action.trim();
        map[k].actions[a] = (map[k].actions[a]||0) + 1;
      }
    });
    const exactTopics = Object.values(map).sort((a,b)=>b.count-a.count);
    const clustered = clusterByLabel(exactTopics, t => t.topic, (rep, item) => {
      rep.count += item.count; rep.pos += item.pos; rep.neu += item.neu; rep.neg += item.neg;
      rep.risk += item.risk; rep.esc += item.esc;
      for (const [a, c] of Object.entries(item.actions)) rep.actions[a] = (rep.actions[a]||0) + c;
      return rep;
    });
    return clustered
      .map(t=>({ ...t, avgRisk: t.count?t.risk/t.count:0, topAction: Object.entries(t.actions).sort((a,b)=>b[1]-a[1])[0]?.[0] || null }))
      .sort((a,b)=>b.count-a.count);
  }, [rows]);
  const maxTopicCount  = topics[0]?.count || 1;
  const topTopics      = topics.slice(0, 5);
  const negHeavy        = topics.filter(t=>pct(t.neg,t.count)>50).length;

  const generateInsight = useCallback(async () => {
    if (!scaledownKey) return;
    setAiState("loading"); setInsight("");
    try {
      const top10 = topics.slice(0,10).map(t=>`"${t.topic}" (×${t.count}, ${pct(t.neg,t.count)}% neg)`).join(", ");
      const digest =
        `Enterprise CRM topic report - ${total} conversations analysed (dataset: ${ds==="all"?"All Datasets":formatLabel(ds)}).\n` +
        `Top topics by frequency: ${top10}.\n` +
        `${negHeavy} of ${topics.length} unique topics are negative-sentiment-heavy (over half their conversations ended negative).\n` +
        `Most frequent topic: "${topics[0]?.topic||"-"}" appearing ${maxTopicCount} times.`;
      const text = await summarize(digest, scaledownKey, 260, INSIGHT_INSTRUCTION);
      setInsight(text);
      setAiState("done");
    } catch(e) {
      setInsight(e.message);
      setAiState("error");
    }
  }, [scaledownKey, topics, total, ds, negHeavy, maxTopicCount]);

  // Auto-run as soon as topics for the current scope are ready, so the
  // executive insight is already on screen - no click required.
  useEffect(() => {
    if (scaledownKey && aiState === "idle" && topics.length > 0) {
      generateInsight();
    }
  }, [scaledownKey, aiState, topics, generateInsight]);

  function handleDsChange(d) {
    setDs(d);
    setInsight("");
    setAiState("idle");
  }

  return (
    <>
      <Header title="Insights Console" subtitle="Real-time customer conversation intelligence: sentiment, journey, and topics at a glance"
        right={<LivePill label="Pipeline · Processed" />} />
      <div className="page">
        <DatasetTabs datasets={datasets} value={ds} onChange={handleDsChange} counts={tabCounts} />

        {/* KPI Strip */}
        <div className="kpi-strip" style={{ gridTemplateColumns:"repeat(3,1fr)" }}>
          <KPI label="Total Conversations"  value={total.toLocaleString()}    accent="var(--blue-600)" />
          <KPI label="Resolution Rate"      value={`${pct(resolved,total)}%`} accent="#006ad9" foot={`${resolved} resolved`} />
          <KPI label="Needs Attention"      value={critical.toLocaleString()} accent={RISK_COLOR.critical}
            foot={critical > 0 ? "Click to review →" : "No critical risk"}
            onClick={critical > 0 ? () => onNavigateEscalation(ds) : undefined} />
        </div>

        <div className="grid-2" style={{ marginBottom:20 }}>
          {/* Resolution */}
          <CardShell n={1} title="Resolution Outcomes">
            <Headline value={`${pct(resolved,total)}%`} color="#006ad9" label="of conversations fully resolved" />
            {resolution.length === 0 ? <Empty text="No data yet." /> : resolution.map(([name,val]) => (
              <MiniBar key={name} name={name} value={val} max={total} color={RESOLUTION_COLOR[name]||"#718096"} />
            ))}
            <InsightLine color={needsAction>=50?"#171923":"#006ad9"}
              text={`${needsAction}% still need follow-up (unresolved or escalated)`} />
          </CardShell>

          {/* Sentiment */}
          <CardShell n={2} title="Sentiment Distribution">
            <Headline value={`${pct(dominantSentiment[1],total)}%`} color={SENTIMENT_COLOR[dominantSentiment[0]]} label={`Dominant tone: ${dominantSentiment[0]}`} />
            <div style={{ display:"flex", height:10, borderRadius:5, overflow:"hidden", gap:1.5, marginBottom:12 }}>
              {["Positive","Neutral","Negative"].map(k => sentiment[k]>0 && (
                <div key={k} style={{ flex:sentiment[k], background:SENTIMENT_COLOR[k] }}/>
              ))}
            </div>
            <div style={{ display:"flex", justifyContent:"center", gap:28 }}>
              {["Positive","Neutral","Negative"].map(k => (
                <div key={k} style={{ display:"flex", flexDirection:"column", alignItems:"center", gap:4 }}>
                  <span style={{ display:"flex", alignItems:"center", gap:5, fontSize:11, color:"var(--slate-600)", fontWeight:600 }}>
                    <span style={{ width:6, height:6, borderRadius:"50%", background:SENTIMENT_COLOR[k] }}/>{k} sentiment
                  </span>
                  <span style={{ fontSize:13, fontWeight:700, color:"var(--slate-800)" }}>{sentiment[k]||0} ({pct(sentiment[k],total)}%)</span>
                </div>
              ))}
            </div>
            <InsightLine text={`${total.toLocaleString()} conversations scored across ${scopedDatasetCount} dataset(s)`} />
          </CardShell>
        </div>

        {/* Journey Funnel */}
        <div className="card" style={{ marginBottom:20 }}>
          <div className="card-header">
            <span className="card-header-title">Customer Journey Funnel</span>
            <span className="badge badge-gray">{rows.length} conversations · click a stage to inspect</span>
          </div>
          <div className="card-body">
            <div style={{ display:"flex", flexDirection:"column", gap:14 }}>
              {stageData.map((s, i) => {
                const cfg   = STAGE_CFG[s.stage] || STAGE_CFG["Support"];
                const width = pct(s.count, maxStageCount);
                return (
                  <div key={s.stage} className="funnel-row" style={{ display:"flex", alignItems:"center", gap:14, cursor:s.count>0?"pointer":"default" }}
                    onClick={() => s.count>0 && onNavigateConversations({ stage:s.stage, dataset:ds })}>
                    <div style={{ width:22, height:22, borderRadius:6, background:cfg.bg, border:`1px solid ${cfg.border}`, display:"flex", alignItems:"center", justifyContent:"center", fontSize:10, fontWeight:800, color:cfg.main, flexShrink:0 }}>
                      {i+1}
                    </div>
                    <div style={{ width:130, fontSize:12, fontWeight:600, color:"var(--slate-700)", flexShrink:0 }}>
                      {s.stage}
                    </div>
                    <div style={{ flex:1, position:"relative" }}>
                      <div style={{ height:28, background:"var(--slate-50)", borderRadius:6, overflow:"hidden", border:"1px solid var(--slate-100)" }}>
                        <div style={{ height:"100%", width:`${width}%`, background:cfg.main, borderRadius:6, opacity:.85, transition:"width .5s", display:"flex", alignItems:"center", paddingLeft:10, minWidth:s.count>0?40:0 }}>
                          {s.count > 0 && <span style={{ fontSize:12, fontWeight:700, color:"#fff", whiteSpace:"nowrap" }}>{s.count}</span>}
                        </div>
                      </div>
                    </div>
                    <div style={{ width:90, flexShrink:0 }}>
                      <SentimentBar pos={s.pos} neu={s.neu} neg={s.neg} total={s.count}/>
                      <div style={{ display:"flex", justifyContent:"space-between", marginTop:3 }}>
                        <span style={{ fontSize:9, color:"#2f855a", fontWeight:600 }}>{pct(s.pos,s.count)}%</span>
                        <span style={{ fontSize:9, color:"#a0aec0" }}>{pct(s.neu,s.count)}%</span>
                        <span style={{ fontSize:9, color:"#c0524f", fontWeight:600 }}>{pct(s.neg,s.count)}%</span>
                      </div>
                    </div>
                    <div style={{ width:56, textAlign:"center", flexShrink:0 }}>
                      <div style={{ fontSize:14, fontWeight:800, color:s.resRate>=70?"#006ad9":s.resRate>=50?"#4a5568":"#171923" }}>{s.resRate}%</div>
                      <div style={{ fontSize:9, color:"var(--slate-400)", textTransform:"uppercase", letterSpacing:".04em" }}>resolved</div>
                    </div>
                  </div>
                );
              })}
            </div>
            <div style={{ display:"flex", alignItems:"center", gap:14, marginTop:16, paddingTop:14, borderTop:"1px solid var(--slate-100)" }}>
              <div style={{ width:22, flexShrink:0 }}/>
              <div style={{ width:130, flexShrink:0 }}/>
              <div style={{ flex:1 }}/>
              <div style={{ display:"flex", alignItems:"center", gap:12, flexShrink:0 }}>
                {[["#2f855a","Positive"],["#a0aec0","Neutral"],["#c0524f","Negative"]].map(([color,label])=>(
                  <div key={label} style={{ display:"flex", alignItems:"center", gap:5 }}>
                    <div style={{ width:8, height:8, borderRadius:2, background:color, flexShrink:0 }}/>
                    <span style={{ fontSize:10, color:"var(--slate-500)" }}>{label}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* AI Insight panel */}
        {scaledownKey && (
          <div className="card" style={{ marginBottom:20, borderTop:"3px solid #0052ad" }}>
            <div className="card-header">
              <span className="card-header-title">AI Executive Insight</span>
              <button onClick={generateInsight} disabled={aiState==="loading"} title="Regenerate" style={{
                width:26, height:26, borderRadius:8, border:"none", cursor:aiState==="loading"?"not-allowed":"pointer",
                background:aiState==="loading"?"var(--slate-200)":"#e6f4ff", color:aiState==="loading"?"var(--slate-400)":"#0052ad",
                display:"flex", alignItems:"center", justifyContent:"center", fontSize:13,
              }}>
                ↻
              </button>
            </div>
            <div className="card-body">
              {(aiState==="idle"||aiState==="loading") && (
                <div style={{ display:"flex", alignItems:"center", gap:10, color:"var(--slate-500)", fontSize:13 }}>
                  <div style={{ display:"flex", gap:4 }}>
                    {[0,1,2].map(j=><span key={j} style={{ width:7, height:7, borderRadius:"50%", background:"#0052ad", display:"inline-block", animation:`bounce 1.2s ${j*.2}s ease-in-out infinite` }}/>)}
                  </div>
                  SLM is condensing {topics.length} topics across {total} conversations…
                </div>
              )}
              {(aiState==="done"||aiState==="error") && insight && (
                <div style={{ fontSize:13.5, color:aiState==="error"?"#171923":"var(--slate-800)", lineHeight:1.75, padding:"12px 16px", background:aiState==="error"?"#edf2f7":"#e6f4ff", borderRadius:8, border:`1px solid ${aiState==="error"?"#cbd5e0":"#99cdff"}` }}>
                  {insight}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Topic Intelligence */}
        <div className="card" style={{ marginBottom:20 }}>
          <div className="card-header">
            <span className="card-header-title">Topic Frequency · Sentiment</span>
            <span className="badge badge-gray">Top {topTopics.length} topics · click a row to inspect</span>
          </div>
          <div className="card-body">
            <div style={{ display:"flex", gap:12, alignItems:"center", marginBottom:10, paddingBottom:8, borderBottom:"1px solid var(--slate-100)" }}>
              <div style={{ flex:1, fontSize:10, fontWeight:700, textTransform:"uppercase", letterSpacing:".06em", color:"var(--slate-400)" }}>Topic</div>
              <div style={{ width:200, fontSize:10, fontWeight:700, textTransform:"uppercase", letterSpacing:".06em", color:"var(--slate-400)" }}>Frequency</div>
              <div style={{ width:120, fontSize:10, fontWeight:700, textTransform:"uppercase", letterSpacing:".06em", color:"var(--slate-400)" }}>Sentiment</div>
            </div>
            <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
              {topTopics.map((t, i)=>{
                const barW = pct(t.count, maxTopicCount);
                const isHot = pct(t.neg, t.count) > 50;
                const isTrending = i < 3;
                return (
                  <div key={i} className="topic-row" style={{ cursor:"pointer" }}
                    onMouseEnter={()=>setHoveredTopic(i)} onMouseLeave={()=>setHoveredTopic(h=>h===i?null:h)}
                    onClick={() => onNavigateConversations({ search:t.topic, dataset:ds })}>
                    <div style={{ display:"flex", gap:12, alignItems:"center" }}>
                      <div style={{ flex:1, minWidth:0 }}>
                        <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                          <span style={{ fontSize:12, fontWeight:600, color:"var(--slate-800)", lineHeight:1.4, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
                            {t.topic}
                          </span>
                          {isTrending && <span style={{ fontSize:9, fontWeight:700, padding:"1px 6px", borderRadius:6, background:"#e6f4ff", color:"#3399ff", flexShrink:0 }}>TOP</span>}
                          {isHot && <span style={{ fontSize:9, fontWeight:700, padding:"1px 6px", borderRadius:6, background:"#f7e8e7", color:"#c0524f", flexShrink:0 }}>NEGATIVE</span>}
                        </div>
                      </div>
                      <div style={{ width:200, flexShrink:0 }}>
                        <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                          <div style={{ flex:1, height:8, background:"var(--slate-100)", borderRadius:4, overflow:"hidden" }}>
                            <div style={{ height:"100%", width:`${barW}%`, background:"#0083ff", borderRadius:4, opacity:.75 }}/>
                          </div>
                          <span style={{ fontSize:12, fontWeight:700, color:"var(--slate-700)", minWidth:24 }}>{t.count}</span>
                        </div>
                      </div>
                      <div style={{ width:120, flexShrink:0 }}>
                        <SentimentDots pos={t.pos} neu={t.neu} neg={t.neg} total={t.count}/>
                        <div style={{ display:"flex", justifyContent:"space-between", marginTop:2 }}>
                          <span style={{ fontSize:9, color:"#2f855a", fontWeight:600 }}>{pct(t.pos,t.count)}%</span>
                          <span style={{ fontSize:9, color:"#a0aec0" }}>{pct(t.neu,t.count)}%</span>
                          <span style={{ fontSize:9, color:"#c0524f", fontWeight:600 }}>{pct(t.neg,t.count)}%</span>
                        </div>
                      </div>
                    </div>
                    <div style={{ maxHeight: hoveredTopic===i ? 60 : 0, overflow:"hidden", transition:"max-height .25s ease" }}>
                      <div style={{ marginTop:8, padding:"9px 12px", borderRadius:8, background:"#e6f4ff", border:"1px solid #99cdff" }}>
                        <span style={{ fontSize:9, fontWeight:700, textTransform:"uppercase", letterSpacing:".06em", color:"#0083ff" }}>What we can do · </span>
                        <span style={{ fontSize:11.5, color:"#0052ad" }}>{t.topAction || "No repeated recommended action for this topic yet."}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <div style={{ display:"flex", alignItems:"center", gap:12, marginTop:16, paddingTop:14, borderTop:"1px solid var(--slate-100)" }}>
              <div style={{ flex:1 }}/>
              <div style={{ width:200, flexShrink:0 }}/>
              <div style={{ display:"flex", alignItems:"center", gap:12, flexShrink:0 }}>
                {[["#2f855a","Positive"],["#a0aec0","Neutral"],["#c0524f","Negative"]].map(([color,label])=>(
                  <div key={label} style={{ display:"flex", alignItems:"center", gap:5 }}>
                    <div style={{ width:8, height:6, borderRadius:2, background:color, flexShrink:0 }}/>
                    <span style={{ fontSize:10, color:"var(--slate-500)" }}>{label}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* All conversations quick access */}
        <div className="card conversations-cta" onClick={() => onNavigateConversations({ dataset:ds })}>
          <div className="card-body" style={{ display:"flex", alignItems:"center", gap:14, padding:"18px 22px" }}>
            <div style={{ width:38, height:38, borderRadius:10, background:"var(--blue-50)", border:"1px solid var(--blue-100)", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="var(--blue-600)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="18" height="18"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
            </div>
            <div style={{ flex:1 }}>
              <div style={{ fontSize:14, fontWeight:700, color:"var(--slate-900)" }}>Browse every conversation</div>
              <div style={{ fontSize:12, color:"var(--slate-500)", marginTop:2 }}>Full transcripts, AI summaries, and per-conversation risk signals</div>
            </div>
            <svg viewBox="0 0 12 12" fill="none" width="12" height="12" style={{ flexShrink:0 }}><path d="M4 2l4 4-4 4" stroke="var(--blue-500)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/></svg>
          </div>
        </div>
      </div>
    </>
  );
}
