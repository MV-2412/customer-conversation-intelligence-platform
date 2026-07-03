import { useState, useMemo } from "react";
import Header, { LivePill, DatasetTabs } from "../components/Header";
import { pct, formatLabel, SENTIMENT_COLOR, clusterByLabel } from "../lib/insights";
import { useDatasetScope } from "../lib/useDatasetScope";
import { summarize } from "../lib/scaledown";

const INSIGHT_INSTRUCTION =
  "You are a senior CX intelligence analyst. Read the enterprise CRM topic report below and " +
  "write a concise, data-driven executive insight in 3-4 sentences covering: what the top customer " +
  "concerns reveal about the business, which topic pattern is most alarming and why, and one specific " +
  "strategic recommendation. No bullet points.\n\n";

function SentimentDots({ pos, neu, neg, total }) {
  return (
    <div style={{ display:"flex", gap:1.5, alignItems:"center" }}>
      <div style={{ flex:pos||0, height:5, background:SENTIMENT_COLOR.Positive, borderRadius:2, minWidth:pos?3:0 }}/>
      <div style={{ flex:neu||0, height:5, background:SENTIMENT_COLOR.Neutral, borderRadius:2, minWidth:neu?3:0 }}/>
      <div style={{ flex:neg||0, height:5, background:SENTIMENT_COLOR.Negative, borderRadius:2, minWidth:neg?3:0 }}/>
    </div>
  );
}

export default function TopicIntelligence({ processed }) {
  const scaledownKey = import.meta.env.VITE_SCALEDOWN_API_KEY || "";

  const { datasets, tabCounts, ds, setDs, rows } = useDatasetScope(processed);

  const [insight, setInsight] = useState("");
  const [aiState, setAiState] = useState("idle"); // idle | loading | done | error
  const [hovered, setHovered] = useState(null);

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

    // ScaleDown phrases the same underlying request differently each time,
    // so exact-string grouping above still leaves near-duplicate topics
    // (e.g. "locate nearest pharmacy branch" vs "...by location"). Cluster
    // those together before ranking, combining every stat, not just the count.
    const exactTopics = Object.values(map).sort((a,b)=>b.count-a.count);
    const clustered = clusterByLabel(exactTopics, t => t.topic, (rep, item) => {
      rep.count += item.count;
      rep.pos   += item.pos;
      rep.neu   += item.neu;
      rep.neg   += item.neg;
      rep.risk  += item.risk;
      rep.esc   += item.esc;
      for (const [a, c] of Object.entries(item.actions)) rep.actions[a] = (rep.actions[a]||0) + c;
      return rep;
    });

    return clustered
      .map(t=>({
        ...t,
        avgRisk: t.count?t.risk/t.count:0,
        topAction: Object.entries(t.actions).sort((a,b)=>b[1]-a[1])[0]?.[0] || null,
      }))
      .sort((a,b)=>b.count-a.count);
  }, [rows]);

  const maxCount  = topics[0]?.count || 1;
  const total     = rows.length;
  const topTopics = topics.slice(0, 5);

  const negHeavy = topics.filter(t=>pct(t.neg,t.count)>50).length;
  const trending  = topics.slice(0, 3).map(t=>t.topic);

  async function generateInsight() {
    if (!scaledownKey) return;
    setAiState("loading"); setInsight("");
    try {
      const top10 = topics.slice(0,10).map(t=>`"${t.topic}" (×${t.count}, ${pct(t.neg,t.count)}% neg)`).join(", ");
      const digest =
        `Enterprise CRM topic report - ${total} conversations analysed (dataset: ${ds==="all"?"All Datasets":formatLabel(ds)}).\n` +
        `Top topics by frequency: ${top10}.\n` +
        `${negHeavy} of ${topics.length} unique topics are negative-sentiment-heavy (over half their conversations ended negative).\n` +
        `Most frequent topic: "${topics[0]?.topic||"-"}" appearing ${maxCount} times.`;

      const text = await summarize(digest, scaledownKey, 260, INSIGHT_INSTRUCTION);
      setInsight(text);
      setAiState("done");
    } catch(e) {
      setInsight(e.message);
      setAiState("error");
    }
  }

  return (
    <>
      <Header title="Topic Intelligence" subtitle="AI-clustered customer concerns - frequency, sentiment, and escalation risk by topic"
        right={<LivePill label="SLM · Live Insights" />} />
      <div className="page">
        <DatasetTabs datasets={datasets} value={ds} onChange={d=>{setDs(d);setInsight("");setAiState("idle");}} counts={tabCounts}/>

        {/* KPIs */}
        <div className="kpi-strip" style={{ gridTemplateColumns:"repeat(4,1fr)", marginBottom:22 }}>
          <div className="kpi-card blue">
            <div className="kpi-label">Unique Topics</div>
            <div className="kpi-value">{topics.length}</div>
            <div className="kpi-foot">Distinct customer issues</div>
          </div>
          <div className="kpi-card red">
            <div className="kpi-label">Negative-Heavy Topics</div>
            <div className="kpi-value" style={{color:"#c53030"}}>{negHeavy}</div>
            <div className="kpi-foot">&gt;50% negative sentiment</div>
          </div>
          <div className="kpi-card amber">
            <div className="kpi-label">Top Topic Volume</div>
            <div className="kpi-value" style={{color:"#c05621"}}>{maxCount}</div>
            <div className="kpi-foot">{topics[0]?.topic?.split(" ").slice(0,4).join(" ")||"-"}</div>
          </div>
          <div className="kpi-card green">
            <div className="kpi-label">Conversations Mapped</div>
            <div className="kpi-value" style={{color:"#2f855a"}}>{rows.filter(r=>r.objective&&r.objective!=="Unable to analyze").length}</div>
            <div className="kpi-foot">{pct(rows.filter(r=>r.objective&&r.objective!=="Unable to analyze").length,total)}% coverage</div>
          </div>
        </div>

        {/* AI Insight panel */}
        {scaledownKey && (
          <div className="card" style={{ marginBottom:20, borderTop:"3px solid #6b46c1" }}>
            <div className="card-header">
              <span className="card-header-title">AI Executive Insight</span>
              <button onClick={generateInsight} disabled={aiState==="loading"} style={{
                padding:"5px 14px", borderRadius:8, fontSize:11, fontWeight:700, border:"none", cursor:aiState==="loading"?"not-allowed":"pointer",
                background:aiState==="loading"?"var(--slate-200)":"#6b46c1", color:aiState==="loading"?"var(--slate-400)":"#fff",
              }}>
                {aiState==="loading"?"Condensing…":"Generate Insight"}
              </button>
            </div>
            <div className="card-body">
              {aiState==="idle" && (
                <div style={{ fontSize:13, color:"var(--slate-400)", fontStyle:"italic" }}>
                  Click "Generate Insight" to get an SLM-condensed executive summary of the top topic patterns.
                </div>
              )}
              {aiState==="loading" && (
                <div style={{ display:"flex", alignItems:"center", gap:10, color:"var(--slate-500)", fontSize:13 }}>
                  <div style={{ display:"flex", gap:4 }}>
                    {[0,1,2].map(j=><span key={j} style={{ width:7, height:7, borderRadius:"50%", background:"#6b46c1", display:"inline-block", animation:`bounce 1.2s ${j*.2}s ease-in-out infinite` }}/>)}
                  </div>
                  SLM is condensing {topics.length} topics across {total} conversations…
                </div>
              )}
              {(aiState==="done"||aiState==="error") && insight && (
                <div style={{ fontSize:13.5, color:aiState==="error"?"#c53030":"var(--slate-800)", lineHeight:1.75, padding:"12px 16px", background:aiState==="error"?"#fff5f5":"#faf5ff", borderRadius:8, border:`1px solid ${aiState==="error"?"#feb2b2":"#e9d8fd"}` }}>
                  {insight}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Topic frequency chart */}
        <div className="card">
          <div className="card-header">
            <span className="card-header-title">Topic Frequency · Sentiment</span>
            <span className="badge badge-gray">Top {topTopics.length} topics</span>
          </div>
          <div className="card-body">
            {/* Column headers */}
            <div style={{ display:"flex", gap:12, alignItems:"center", marginBottom:10, paddingBottom:8, borderBottom:"1px solid var(--slate-100)" }}>
              <div style={{ flex:1, fontSize:10, fontWeight:700, textTransform:"uppercase", letterSpacing:".06em", color:"var(--slate-400)" }}>Topic</div>
              <div style={{ width:200, fontSize:10, fontWeight:700, textTransform:"uppercase", letterSpacing:".06em", color:"var(--slate-400)" }}>Frequency</div>
              <div style={{ width:120, fontSize:10, fontWeight:700, textTransform:"uppercase", letterSpacing:".06em", color:"var(--slate-400)" }}>Sentiment</div>
            </div>

            <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
              {topTopics.map((t, i)=>{
                const barW = pct(t.count, maxCount);
                const isHot = pct(t.neg, t.count) > 50;
                const isTrending = i < 3;
                return (
                  <div key={i} onMouseEnter={()=>setHovered(i)} onMouseLeave={()=>setHovered(h=>h===i?null:h)}>
                    <div style={{ display:"flex", gap:12, alignItems:"center" }}>
                      {/* Topic */}
                      <div style={{ flex:1, minWidth:0 }}>
                        <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                          <span style={{ fontSize:12, fontWeight:600, color:"var(--slate-800)", lineHeight:1.4, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
                            {t.topic}
                          </span>
                          {isTrending && <span style={{ fontSize:9, fontWeight:700, padding:"1px 6px", borderRadius:6, background:"#feebc8", color:"#c05621", flexShrink:0 }}>TOP</span>}
                          {isHot && <span style={{ fontSize:9, fontWeight:700, padding:"1px 6px", borderRadius:6, background:"#fed7d7", color:"#c53030", flexShrink:0 }}>NEGATIVE</span>}
                        </div>
                      </div>

                      {/* Frequency bar */}
                      <div style={{ width:200, flexShrink:0 }}>
                        <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                          <div style={{ flex:1, height:8, background:"var(--slate-100)", borderRadius:4, overflow:"hidden" }}>
                            <div style={{ height:"100%", width:`${barW}%`, background:"#0083ff", borderRadius:4, opacity:.75 }}/>
                          </div>
                          <span style={{ fontSize:12, fontWeight:700, color:"var(--slate-700)", minWidth:24 }}>{t.count}</span>
                        </div>
                      </div>

                      {/* Sentiment bar */}
                      <div style={{ width:120, flexShrink:0 }}>
                        <SentimentDots pos={t.pos} neu={t.neu} neg={t.neg} total={t.count}/>
                        <div style={{ display:"flex", justifyContent:"space-between", marginTop:2 }}>
                          <span style={{ fontSize:9, color:"#2f855a", fontWeight:600 }}>{pct(t.pos,t.count)}%</span>
                          <span style={{ fontSize:9, color:"#a0aec0" }}>{pct(t.neu,t.count)}%</span>
                          <span style={{ fontSize:9, color:"#c53030", fontWeight:600 }}>{pct(t.neg,t.count)}%</span>
                        </div>
                      </div>

                    </div>

                    {/* Slide-down reveal - what the company can do about this topic */}
                    <div style={{ maxHeight: hovered===i ? 60 : 0, overflow:"hidden", transition:"max-height .25s ease" }}>
                      <div style={{ marginTop:8, padding:"9px 12px", borderRadius:8, background:"#e6f4ff", border:"1px solid #99cdff" }}>
                        <span style={{ fontSize:9, fontWeight:700, textTransform:"uppercase", letterSpacing:".06em", color:"#0083ff" }}>What we can do · </span>
                        <span style={{ fontSize:11.5, color:"#0052ad" }}>{t.topAction || "No repeated recommended action for this topic yet."}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Legend */}
            <div style={{ display:"flex", gap:16, marginTop:20, paddingTop:14, borderTop:"1px solid var(--slate-100)", flexWrap:"wrap" }}>
              {[["#2f855a","Positive"],["#a0aec0","Neutral"],["#c53030","Negative"]].map(([color,label])=>(
                <div key={label} style={{ display:"flex", alignItems:"center", gap:5 }}>
                  <div style={{ width:10, height:6, borderRadius:2, background:color }}/>
                  <span style={{ fontSize:11, color:"var(--slate-500)" }}>{label} sentiment</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
