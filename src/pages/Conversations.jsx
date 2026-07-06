import { useState, useMemo } from "react";
import Header, { DatasetTabs } from "../components/Header";
import RiskRing from "../components/RiskRing";
import { summarize } from "../lib/scaledown";
import { SENTIMENT_COLOR, SENTIMENT_BG, STAGE_COLOR, riskColor, riskBg, riskLabel } from "../lib/insights";
import { useDatasetScope } from "../lib/useDatasetScope";

function SentimentGauge({ sentiment, confidence }) {
  const color = SENTIMENT_COLOR[sentiment] || "#718096";
  const hasConf = confidence != null && confidence > 0;
  return (
    <div style={{ padding:"14px 16px", borderRadius:12, background:SENTIMENT_BG[sentiment]||"#edf2f7", border:`1px solid ${color}30`, display:"flex", alignItems:"center", gap:14 }}>
      {hasConf
        ? <RiskRing score={confidence} max={10} size={60} color={color} />
        : <div style={{ width:60, height:60, borderRadius:"50%", border:`3px dashed ${color}40`, display:"flex", alignItems:"center", justifyContent:"center", fontSize:11, fontWeight:700, color:`${color}60` }}>N/A</div>
      }
      <div>
        <div style={{ fontSize:9, fontWeight:700, textTransform:"uppercase", letterSpacing:".06em", color:"var(--slate-400)", marginBottom:3 }}>Sentiment</div>
        <div style={{ fontSize:18, fontWeight:800, color }}>{sentiment}</div>
        <div style={{ fontSize:10, color:"var(--slate-400)", marginTop:1 }}>
          {hasConf ? `AI confidence ${confidence}/10` : "Reprocess to populate confidence"}
        </div>
      </div>
    </div>
  );
}

function RiskGauge({ score }) {
  const color = riskColor(score);
  const label = riskLabel(score);
  return (
    <div style={{ padding:"14px 16px", borderRadius:12, background:`${color}08`, border:`1px solid ${color}25`, display:"flex", alignItems:"center", gap:14 }}>
      <RiskRing score={score} max={10} size={60} color={color} />
      <div>
        <div style={{ fontSize:9, fontWeight:700, textTransform:"uppercase", letterSpacing:".06em", color:"var(--slate-400)", marginBottom:3 }}>Churn Risk</div>
        <div style={{ fontSize:18, fontWeight:800, color }}>{label}</div>
        <div style={{ fontSize:10, color:"var(--slate-400)", marginTop:1 }}>{score} / 10 score</div>
      </div>
    </div>
  );
}

function TranscriptLine({ line }) {
  const lower = line.toLowerCase();
  const isAgent    = lower.startsWith("agent:");
  const isBot      = lower.startsWith("bot:");
  const isCustomer = lower.startsWith("customer:");
  if (!isAgent && !isBot && !isCustomer) return null;
  const [prefix, ...rest] = line.split(":");
  const text = rest.join(":").trim();
  if (!text) return null;
  const isRight = isAgent || isBot;
  const cfg = isAgent
    ? { bg:"#e6f4ff", color:"#0052ad", tag:"Agent" }
    : isBot
    ? { bg:"#cce6ff", color:"#003a80", tag:"Bot" }
    : { bg:"#f7fafc", color:"#2d3748", tag:"Customer" };
  return (
    <div style={{ display:"flex", justifyContent:isRight?"flex-end":"flex-start", marginBottom:6 }}>
      <div style={{ maxWidth:"80%" }}>
        <div style={{ fontSize:9, fontWeight:700, color:cfg.color, textTransform:"uppercase", letterSpacing:".05em", marginBottom:2, textAlign:isRight?"right":"left" }}>{cfg.tag}</div>
        <div style={{ padding:"7px 11px", borderRadius:10, background:cfg.bg, fontSize:12, color:"var(--slate-800)", lineHeight:1.55,
          borderBottomRightRadius:isRight?2:10, borderBottomLeftRadius:isRight?10:2 }}>{text}</div>
      </div>
    </div>
  );
}

export default function Conversations({ processed, initialDataset = "all", initialSearch = "", initialStage = "" }) {
  const scaledownKey = import.meta.env.VITE_SCALEDOWN_API_KEY || "";

  const { datasets, tabCounts, ds, setDs } = useDatasetScope(processed, initialDataset);

  const [search,        setSearch]        = useState(initialSearch);
  const [stageFilter,   setStageFilter]   = useState(initialStage);
  const [sentFilter,    setSentFilter]    = useState("All");
  const [selected,      setSelected]      = useState(null);
  const [showTranscript,setShowTranscript]= useState(false);
  const [summaries,     setSummaries]     = useState({});

  function switchDs(next) { setDs(next); setSelected(null); setSentFilter("All"); setSearch(""); setStageFilter(""); setShowTranscript(false); }

  function selectConv(i) {
    setSelected(prev => {
      if (prev === i) { setShowTranscript(false); return null; }
      setShowTranscript(false);
      return i;
    });
  }

  async function fetchSummary(conv) {
    if (!conv?.text) return;
    const key = conv.id;
    if (conv.pipelineSummary) {
      setSummaries(s => ({ ...s, [key]: { loading:false, text:conv.pipelineSummary, error:"" } }));
      return;
    }
    if (summaries[key]?.text || summaries[key]?.loading) return;
    setSummaries(s => ({ ...s, [key]: { loading:true, text:"", error:"" } }));
    try {
      const text = await summarize(conv.text, scaledownKey);
      setSummaries(s => ({ ...s, [key]: { loading:false, text, error:"" } }));
    } catch(e) {
      setSummaries(s => ({ ...s, [key]: { loading:false, text:"", error:e.message } }));
    }
  }

  const convos = useMemo(() => {
    const rows = ds === "all" ? (processed||[]) : (processed||[]).filter(r=>r.dataset===ds);
    return rows.map((c,i) => ({
      idx:                i,
      id:                 c.conversation_id || c.id || `conv-${i}`,
      sentiment:          c.sentiment || "Neutral",
      sentimentConfidence:c.sentiment_confidence ?? null,
      objective:          c.objective || "Not specified",
      resolution:         c.resolution || "Unresolved",
      risk:               c.risk_score || 0,
      reason:             c.reason || "",
      action:             c.action || "",
      agent:              c.agent || "-",
      dataset:            c.dataset || "",
      stage:              c.journey_stage || "",
      text:               c.text || "",
      pipelineSummary:    c.summary || "",
      analysisFailed:     c.analysis_failed || false,
    }));
  }, [processed, ds]);

  const counts = useMemo(() => ({
    All:      convos.length,
    Positive: convos.filter(c=>c.sentiment==="Positive").length,
    Neutral:  convos.filter(c=>c.sentiment==="Neutral").length,
    Negative: convos.filter(c=>c.sentiment==="Negative").length,
  }), [convos]);

  const filtered = useMemo(() => {
    let list = convos;
    if (sentFilter !== "All") list = list.filter(c=>c.sentiment===sentFilter);
    if (stageFilter) list = list.filter(c=>c.stage===stageFilter);
    if (search) {
      const q = search.toLowerCase();
      list = list.filter(c =>
        c.objective.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q) ||
        (c.agent||"").toLowerCase().includes(q)
      );
    }
    return list;
  }, [convos, sentFilter, stageFilter, search]);

  const sel = selected != null ? filtered[selected] : null;
  const transcriptLines = sel?.text?.split("\n").filter(Boolean) || [];
  const selSummary = sel ? (summaries[sel.id] || {}) : {};

  return (
    <>
      <Header title="Conversations" subtitle={`${filtered.length} of ${convos.length} conversations`} />
      <div style={{ padding:"0 20px", borderBottom:"1px solid var(--slate-200)", background:"var(--white)" }}>
        <DatasetTabs datasets={datasets} value={ds} onChange={switchDs} counts={tabCounts} />
      </div>
      <div style={{ display:"flex", flex:1, overflow:"hidden", height:"calc(100vh - 112px)" }}>

        {/* ── LIST ── */}
        <div style={{ width:380, flexShrink:0, borderRight:"1px solid var(--slate-200)", display:"flex", flexDirection:"column", background:"var(--white)" }}>
          <div style={{ padding:"10px 12px", borderBottom:"1px solid var(--slate-100)", display:"flex", flexDirection:"column", gap:6 }}>
            <input className="input" placeholder="Search objective, ID, agent…"
              value={search} onChange={e=>{setSearch(e.target.value);setSelected(null);}} style={{fontSize:12}}/>
            {stageFilter && (
              <div className="stage-filter-chip" onClick={()=>setStageFilter("")}>
                Stage: {stageFilter} <span>✕</span>
              </div>
            )}
            <div style={{ display:"flex", gap:4 }}>
              {["All","Positive","Neutral","Negative"].map(s=>(
                <button key={s} onClick={()=>{setSentFilter(s);setSelected(null);}} style={{
                  flex:1, padding:"3px 0", borderRadius:8, fontSize:10, fontWeight:700, cursor:"pointer", border:"none",
                  background: sentFilter===s ? (SENTIMENT_COLOR[s]||"var(--blue-600)") : "var(--slate-100)",
                  color: sentFilter===s ? "#fff" : "var(--slate-500)",
                }}>
                  {s} ({counts[s]})
                </button>
              ))}
            </div>
          </div>

          <div style={{ flex:1, overflowY:"auto" }}>
            {filtered.length===0 && <div className="empty"><div className="empty-title">No results.</div></div>}
            {filtered.map((c,i)=>{
              const isActive = selected===i;
              return (
                <div key={c.id} onClick={()=>selectConv(i)} style={{
                  padding:"11px 13px", borderBottom:"1px solid var(--slate-100)", cursor:"pointer",
                  borderLeft:`3px solid ${isActive?"var(--blue-500)":SENTIMENT_COLOR[c.sentiment]||"#a0aec0"}`,
                  background: isActive?"#e6f4ff":"var(--white)", transition:"background .1s",
                }}>
                  <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:4 }}>
                    <span className="conv-id" style={{ fontSize:9.5 }}>{c.id}</span>
                    <div style={{ display:"flex", gap:4 }}>
                      {c.analysisFailed
                        ? <span style={{ fontSize:9, fontWeight:700, padding:"1px 7px", borderRadius:8, background:"#e2e8f0", color:"#171923" }}>Failed</span>
                        : <>
                            <span style={{ fontSize:10, fontWeight:700, padding:"1px 7px", borderRadius:8, background:SENTIMENT_BG[c.sentiment], color:SENTIMENT_COLOR[c.sentiment] }}>{c.sentiment}</span>
                            <span style={{ fontSize:10, fontWeight:700, padding:"1px 7px", borderRadius:8, background:riskBg(c.risk), color:riskColor(c.risk) }}>{c.risk}/10</span>
                          </>
                      }
                    </div>
                  </div>
                  <div style={{ fontSize:12, fontWeight:600, color:"var(--slate-800)", lineHeight:1.4, marginBottom:5, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{c.objective}</div>
                  <div style={{ display:"flex", gap:4, flexWrap:"wrap" }}>
                    {c.stage && (
                      <span style={{ fontSize:9, fontWeight:700, padding:"1px 7px", borderRadius:6, background:`${STAGE_COLOR[c.stage]||"#171923"}15`, color:STAGE_COLOR[c.stage]||"#171923" }}>{c.stage}</span>
                    )}
                    <span style={{ fontSize:9, fontWeight:700, padding:"1px 7px", borderRadius:6, background:riskBg(c.risk), color:riskColor(c.risk) }}>{riskLabel(c.risk)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* ── DETAIL ── */}
        <div style={{ flex:1, overflowY:"auto", background:"var(--slate-50)" }}>
          {!sel ? (
            <div className="empty" style={{ marginTop:100 }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="40" height="40">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
              </svg>
              <div className="empty-title">Select a conversation</div>
              <div className="empty-desc">Click any row to see full AI analysis</div>
            </div>
          ) : sel.analysisFailed ? (
            <div className="empty" style={{ marginTop:100 }}>
              <div className="empty-title">Analysis failed for this conversation</div>
              <div className="empty-desc">Re-run the pipeline to reprocess. Raw transcript is preserved.</div>
              {transcriptLines.length > 0 && (
                <div style={{ marginTop:24, width:"100%", maxWidth:500 }}>
                  {transcriptLines.map((line,li)=><TranscriptLine key={li} line={line}/>)}
                </div>
              )}
            </div>
          ) : (
            <div style={{ padding:"20px 22px", display:"flex", flexDirection:"column", gap:12 }}>

              {/* Header card */}
              <div style={{ background:"var(--white)", borderRadius:12, border:"1px solid var(--slate-200)", padding:"16px 18px" }}>
                <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:10 }}>
                  <div>
                    <div style={{ fontSize:9, fontWeight:600, color:"var(--slate-400)", textTransform:"uppercase", letterSpacing:".05em", marginBottom:3 }}>Conversation ID</div>
                    <span className="conv-id" style={{ cursor:"pointer" }}
                      onClick={()=>navigator.clipboard?.writeText(sel.id)} title="Click to copy">
                      {sel.id} <span style={{ fontSize:9, color:"var(--blue-400)", marginLeft:4 }}>copy</span>
                    </span>
                  </div>
                  <div style={{ display:"flex", gap:5, flexWrap:"wrap", justifyContent:"flex-end" }}>
                    {sel.dataset && <span style={{ fontSize:10, fontWeight:600, padding:"3px 9px", borderRadius:8, background:"var(--slate-100)", color:"var(--slate-600)" }}>{sel.dataset}</span>}
                    {sel.stage && <span style={{ fontSize:10, fontWeight:700, padding:"3px 9px", borderRadius:8, background:`${STAGE_COLOR[sel.stage]||"#171923"}15`, color:STAGE_COLOR[sel.stage]||"#171923" }}>{sel.stage}</span>}
                    <span style={{ fontSize:10, fontWeight:700, padding:"3px 9px", borderRadius:8, background:sel.resolution==="Resolved"?"#cce6ff":"#e2e8f0", color:sel.resolution==="Resolved"?"#006ad9":"#171923" }}>{sel.resolution}</span>
                  </div>
                </div>
                <div style={{ fontSize:15, fontWeight:700, color:"var(--slate-900)", lineHeight:1.5 }}>{sel.objective}</div>
                {sel.agent && sel.agent !== "-" && (
                  <div style={{ marginTop:7, fontSize:10.5, color:"var(--slate-400)", fontFamily:"monospace" }}>Agent · {sel.agent}</div>
                )}
              </div>

              {/* ScaleDown AI Summary */}
              <div style={{ background:"var(--white)", borderRadius:12, border:"1px solid #99cdff", overflow:"hidden" }}>
                <div style={{ padding:"8px 14px", background:"#e6f4ff", borderBottom:"1px solid #99cdff", display:"flex", alignItems:"center", justifyContent:"space-between" }}>
                  <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                    <span style={{ width:7, height:7, borderRadius:"50%", background:"#0052ad", display:"inline-block" }}/>
                    <span style={{ fontSize:10, fontWeight:700, textTransform:"uppercase", letterSpacing:".07em", color:"#0052ad" }}>SLM · AI Summary</span>
                  </div>
                  {!selSummary.text && !selSummary.loading && (sel.pipelineSummary || scaledownKey) && (
                    <button onClick={() => fetchSummary(sel)} style={{
                      padding:"3px 10px", borderRadius:7, fontSize:10, fontWeight:700, border:"none",
                      background:"#0052ad", color:"#fff", cursor:"pointer",
                    }}>
                      Summarize
                    </button>
                  )}
                </div>
                <div style={{ padding:"12px 16px", minHeight:44 }}>
                  {!selSummary.text && !selSummary.loading && !selSummary.error && (
                    <div style={{ fontSize:12, color:"var(--slate-400)", fontStyle:"italic" }}>
                      {sel.pipelineSummary ? "Pipeline summary available - click Summarize to load." : "Click Summarize to generate an abstractive summary."}
                    </div>
                  )}
                  {selSummary.loading && (
                    <div style={{ display:"flex", alignItems:"center", gap:8, fontSize:12, color:"#0052ad" }}>
                      <div style={{ display:"flex", gap:3 }}>
                        {[0,1,2].map(j => <span key={j} style={{ width:6, height:6, borderRadius:"50%", background:"#0052ad", display:"inline-block", animation:`bounce 1.2s ${j*.2}s ease-in-out infinite` }}/>)}
                      </div>
                      SLM is summarising…
                    </div>
                  )}
                  {selSummary.error && <div style={{ fontSize:12, color:"#171923" }}>{selSummary.error}</div>}
                  {selSummary.text  && <div style={{ fontSize:13, color:"var(--slate-800)", lineHeight:1.7 }}>{selSummary.text}</div>}
                </div>
              </div>

              {/* Sentiment + Risk gauges */}
              <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}>
                <SentimentGauge sentiment={sel.sentiment} confidence={sel.sentimentConfidence} />
                <RiskGauge score={sel.risk} />
              </div>

              {/* Risk signal */}
              {sel.reason && (
                <div style={{ background:"var(--white)", borderRadius:12, border:"1px solid #a0aec0", overflow:"hidden" }}>
                  <div style={{ padding:"8px 14px", background:"#edf2f7", borderBottom:"1px solid #cbd5e0", display:"flex", alignItems:"center", gap:6 }}>
                    <span style={{ width:7, height:7, borderRadius:"50%", background:"#171923", display:"inline-block" }}/>
                    <span style={{ fontSize:10, fontWeight:700, textTransform:"uppercase", letterSpacing:".07em", color:"#171923" }}>Risk Signal</span>
                  </div>
                  <div style={{ padding:"12px 16px", fontSize:13, color:"var(--slate-700)", lineHeight:1.65 }}>{sel.reason}</div>
                </div>
              )}

              {/* Recommendation */}
              {sel.action && (
                <div style={{ background:"var(--white)", borderRadius:12, border:"1px solid #99cdff", overflow:"hidden" }}>
                  <div style={{ padding:"8px 14px", background:"#e6f4ff", borderBottom:"1px solid #99cdff", display:"flex", alignItems:"center", gap:6 }}>
                    <span style={{ width:7, height:7, borderRadius:"50%", background:"#0083ff", display:"inline-block" }}/>
                    <span style={{ fontSize:10, fontWeight:700, textTransform:"uppercase", letterSpacing:".07em", color:"#0083ff" }}>AI Recommendation</span>
                  </div>
                  <div style={{ padding:"12px 16px", fontSize:13, color:"var(--slate-700)", lineHeight:1.65 }}>{sel.action}</div>
                </div>
              )}

              {/* Transcript - click to reveal */}
              {transcriptLines.length > 0 && (
                <div style={{ background:"var(--white)", borderRadius:12, border:"1px solid var(--slate-200)", overflow:"hidden" }}>
                  <div onClick={() => setShowTranscript(s => !s)} style={{ padding:"10px 16px", borderBottom: showTranscript?"1px solid var(--slate-100)":"none", display:"flex", alignItems:"center", justifyContent:"space-between", cursor:"pointer", userSelect:"none" }}>
                    <div style={{ display:"flex", alignItems:"center", gap:7 }}>
                      <svg viewBox="0 0 16 16" fill="none" width="13" height="13"><path d="M2 4h12M2 8h8M2 12h10" stroke="var(--slate-400)" strokeWidth="1.5" strokeLinecap="round"/></svg>
                      <span style={{ fontSize:11, fontWeight:700, textTransform:"uppercase", letterSpacing:".07em", color:"var(--slate-500)" }}>Conversation Transcript</span>
                      <span style={{ fontSize:10, color:"var(--slate-400)" }}>· {transcriptLines.filter(l=>l.trim()).length} messages</span>
                    </div>
                    <div style={{ display:"flex", alignItems:"center", gap:5 }}>
                      <span style={{ fontSize:10, fontWeight:600, color:"var(--blue-600)" }}>{showTranscript?"Hide":"View"}</span>
                      <svg viewBox="0 0 12 12" fill="none" width="11" height="11" style={{ transform:showTranscript?"rotate(180deg)":"none", transition:"transform .2s" }}>
                        <path d="M2 4l4 4 4-4" stroke="var(--blue-500)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                    </div>
                  </div>
                  {showTranscript && (
                    <div style={{ padding:"14px 16px", maxHeight:360, overflowY:"auto" }}>
                      {transcriptLines.map((line, li) => <TranscriptLine key={li} line={line} />)}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
