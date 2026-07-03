import { useMemo } from "react";
import Header, { LivePill, DatasetTabs } from "../components/Header";
import { pct, SENTIMENT_COLOR, STAGE_COLOR } from "../lib/insights";
import { useDatasetScope } from "../lib/useDatasetScope";

const STAGES = Object.keys(STAGE_COLOR);

const STAGE_CFG = Object.fromEntries(Object.entries(STAGE_COLOR).map(([stage, main]) => [
  stage, { main, bg:`${main}10`, border:`${main}40` },
]));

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

export default function JourneyAnalytics({ processed }) {
  const { datasets, tabCounts, ds, setDs, rows } = useDatasetScope(processed);

  const stageData = useMemo(()=>{
    const total = rows.length;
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
  }, [rows]);

  const maxCount = Math.max(...stageData.map(s=>s.count), 1);

  const totalEsc    = stageData.reduce((a,s)=>a+s.esc, 0);
  const worstStage  = [...stageData].sort((a,b)=>b.avgRisk-a.avgRisk)[0];
  const bestStage   = [...stageData].filter(s=>s.count>0).sort((a,b)=>b.resRate-a.resRate)[0];

  return (
    <>
      <Header title="Journey Analytics" subtitle="Customer lifecycle stage breakdown - volume, sentiment, and resolution by stage"
        right={<LivePill label="SLM · Processed" />} />
      <div className="page">
        <DatasetTabs datasets={datasets} value={ds} onChange={setDs} counts={tabCounts}/>

        {/* KPIs */}
        <div className="kpi-strip" style={{ gridTemplateColumns:"repeat(3,1fr)", marginBottom:24 }}>
          <div className="kpi-card red">
            <div className="kpi-label">Stage with Most Risk</div>
            <div className="kpi-value" style={{ fontSize:15, fontWeight:700, color:"#c53030", lineHeight:1.3 }}>
              {worstStage?.stage||"-"}
            </div>
            <div className="kpi-foot">Avg risk {worstStage?.avgRisk.toFixed(1)||"-"}/10</div>
          </div>
          <div className="kpi-card green">
            <div className="kpi-label">Best Resolution Stage</div>
            <div className="kpi-value" style={{ fontSize:15, fontWeight:700, color:"#2f855a", lineHeight:1.3 }}>
              {bestStage?.stage||"-"}
            </div>
            <div className="kpi-foot">{bestStage?.resRate||0}% resolved</div>
          </div>
          <div className="kpi-card amber">
            <div className="kpi-label">High-Risk Conversations</div>
            <div className="kpi-value" style={{ color:"#c05621" }}>{totalEsc}</div>
            <div className="kpi-foot">Risk ≥ 8 across all stages</div>
          </div>
        </div>

        {/* Funnel */}
        <div className="card" style={{ marginBottom:20 }}>
          <div className="card-header">
            <span className="card-header-title">Customer Journey Funnel</span>
            <span className="badge badge-gray">{rows.length} conversations</span>
          </div>
          <div className="card-body">
            <div style={{ display:"flex", flexDirection:"column", gap:14 }}>
              {stageData.map((s, i) => {
                const cfg   = STAGE_CFG[s.stage] || STAGE_CFG["Support"];
                const width = pct(s.count, maxCount);
                return (
                  <div key={s.stage} style={{ display:"flex", alignItems:"center", gap:14 }}>
                    {/* Stage number */}
                    <div style={{ width:22, height:22, borderRadius:6, background:cfg.bg, border:`1px solid ${cfg.border}`, display:"flex", alignItems:"center", justifyContent:"center", fontSize:10, fontWeight:800, color:cfg.main, flexShrink:0 }}>
                      {i+1}
                    </div>

                    {/* Label */}
                    <div style={{ width:130, fontSize:12, fontWeight:600, color:"var(--slate-700)", flexShrink:0 }}>
                      {s.stage}
                    </div>

                    {/* Bar */}
                    <div style={{ flex:1, position:"relative" }}>
                      <div style={{ height:28, background:"var(--slate-50)", borderRadius:6, overflow:"hidden", border:"1px solid var(--slate-100)" }}>
                        <div style={{ height:"100%", width:`${width}%`, background:cfg.main, borderRadius:6, opacity:.85, transition:"width .5s", display:"flex", alignItems:"center", paddingLeft:10, minWidth:s.count>0?40:0 }}>
                          {s.count > 0 && <span style={{ fontSize:12, fontWeight:700, color:"#fff", whiteSpace:"nowrap" }}>{s.count}</span>}
                        </div>
                      </div>
                    </div>

                    {/* Sentiment mini bar */}
                    <div style={{ width:90, flexShrink:0 }}>
                      <SentimentBar pos={s.pos} neu={s.neu} neg={s.neg} total={s.count}/>
                      <div style={{ display:"flex", justifyContent:"space-between", marginTop:3 }}>
                        <span style={{ fontSize:9, color:"#2f855a", fontWeight:600 }}>{pct(s.pos,s.count)}%</span>
                        <span style={{ fontSize:9, color:"#a0aec0" }}>{pct(s.neu,s.count)}%</span>
                        <span style={{ fontSize:9, color:"#c53030", fontWeight:600 }}>{pct(s.neg,s.count)}%</span>
                      </div>
                    </div>

                    {/* Resolution rate */}
                    <div style={{ width:56, textAlign:"center", flexShrink:0 }}>
                      <div style={{ fontSize:14, fontWeight:800, color:s.resRate>=70?"#2f855a":s.resRate>=50?"#c05621":"#c53030" }}>
                        {s.resRate}%
                      </div>
                      <div style={{ fontSize:9, color:"var(--slate-400)", textTransform:"uppercase", letterSpacing:".04em" }}>resolved</div>
                    </div>

                    {/* Avg risk */}
                    <div style={{ width:48, textAlign:"center", flexShrink:0 }}>
                      <div style={{ fontSize:13, fontWeight:700, color:s.avgRisk>=7?"#c53030":s.avgRisk>=4?"#c05621":"#2f855a" }}>
                        {s.avgRisk.toFixed(1)}
                      </div>
                      <div style={{ fontSize:9, color:"var(--slate-400)", textTransform:"uppercase", letterSpacing:".04em" }}>risk</div>
                    </div>

                    {/* Escalations */}
                    <div style={{ width:40, textAlign:"center", flexShrink:0 }}>
                      {s.esc > 0
                        ? <span style={{ fontSize:11, fontWeight:700, padding:"2px 7px", borderRadius:8, background:"#fed7d7", color:"#c53030" }}>{s.esc}</span>
                        : <span style={{ color:"var(--slate-200)", fontSize:11 }}>-</span>
                      }
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Legend */}
            <div style={{ display:"flex", gap:16, marginTop:20, paddingTop:16, borderTop:"1px solid var(--slate-100)" }}>
              {[["#2f855a","Positive"],["#a0aec0","Neutral"],["#c53030","Negative"]].map(([color,label])=>(
                <div key={label} style={{ display:"flex", alignItems:"center", gap:5 }}>
                  <div style={{ width:10, height:10, borderRadius:2, background:color }}/>
                  <span style={{ fontSize:11, color:"var(--slate-500)" }}>{label}</span>
                </div>
              ))}
              <div style={{ flex:1 }}/>
              <div style={{ fontSize:11, color:"var(--slate-400)" }}>Bars: resolution rate · Risk: avg score · Red badge: high-risk count (≥8)</div>
            </div>
          </div>
        </div>

      </div>
    </>
  );
}
