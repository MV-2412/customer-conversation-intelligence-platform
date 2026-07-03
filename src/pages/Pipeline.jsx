import { useState, useEffect, useRef } from "react";
import { runPipeline } from "../lib/scaledownPipeline";

export default function Pipeline({ rawData, onComplete }) {
  const [phase,    setPhase]    = useState("idle"); // idle | analyzing | done | error
  const [done,     setDone]     = useState(0);
  const [total,    setTotal]    = useState(0);
  const [error,    setError]    = useState("");
  const [elapsed,  setElapsed]  = useState(0);
  const [log,      setLog]      = useState([]);
  const timerRef  = useRef(null);
  const startRef  = useRef(null);
  const logRef    = useRef(null);

  const sdKey       = import.meta.env.VITE_SCALEDOWN_API_KEY  || "";
  const totalConvos = rawData ? rawData.reduce((a, d) => a + d.parsed.length, 0) : 0;

  const pct = total > 0 ? Math.round((done / total) * 100) : 0;

  const elapsedSec = (elapsed / 1000).toFixed(0);
  const rate       = elapsed > 0 ? (done / (elapsed / 1000)).toFixed(1) : "-";

  useEffect(() => {
    if (phase === "analyzing") {
      if (!startRef.current) startRef.current = Date.now();
      timerRef.current = setInterval(() => setElapsed(Date.now() - startRef.current), 400);
    } else {
      clearInterval(timerRef.current);
    }
    return () => clearInterval(timerRef.current);
  }, [phase]);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [log]);

  function addLog(msg, type = "info") {
    const ts = new Date().toLocaleTimeString("en-US", { hour12:false, hour:"2-digit", minute:"2-digit", second:"2-digit" });
    setLog(l => [...l.slice(-80), { ts, msg, type }]);
  }

  async function start() {
    if (!sdKey) { setError("Live pipeline unavailable in this deployment."); return; }
    setError(""); setDone(0); setElapsed(0); setLog([]);
    startRef.current = null;
    const all = rawData.flatMap(d => d.parsed);
    setTotal(all.length);
    setPhase("analyzing");
    addLog(`Starting pipeline - ${all.length} conversations`, "info");
    addLog("SLM · structured analysis (sentiment, risk, objective, resolution)", "purple");

    try {
      const prev = { val: 0 };
      const results = await runPipeline(sdKey, all, (d, t) => {
        setDone(d);
        if (Math.floor(d / 50) > Math.floor(prev.val / 50) || d === t) {
          addLog(`SLM: ${d}/${t} analysed`, "purple");
          prev.val = d;
        }
        if (d === t) addLog(`Analysis complete - ${t} records`, "done");
      });

      setPhase("done");
      setTimeout(() => onComplete(results), 800);
    } catch(e) {
      addLog(e.message, "error");
      setError(e.message);
      setPhase("error");
    }
  }

  const circumference = 2 * Math.PI * 38;
  const isRunning = phase === "analyzing";

  return (
    <div style={{ minHeight:"100vh", display:"flex", alignItems:"center", justifyContent:"center", background:"#f7fafc", padding:"24px 16px" }}>
      <div style={{ position:"fixed", inset:0, pointerEvents:"none", backgroundImage:"radial-gradient(#cbd5e0 1px,transparent 1px)", backgroundSize:"24px 24px", opacity:.35 }}/>

      <div style={{ position:"relative", zIndex:1, width:660, display:"flex", flexDirection:"column", gap:20 }}>

        {/* Brand */}
        <div style={{ display:"flex", alignItems:"center", gap:14 }}>
          <div style={{ width:44, height:44, borderRadius:12, background:"linear-gradient(135deg,#006ad9,#1a8dff)", display:"flex", alignItems:"center", justifyContent:"center", boxShadow:"0 4px 14px rgba(37,99,235,.3)", flexShrink:0 }}>
            <svg viewBox="0 0 24 24" fill="none" width="19" height="19">
              <path d="M12 2L2 7l10 5 10-5-10-5z" fill="#fff"/>
              <path d="M2 17l10 5 10-5M2 12l10 5 10-5" stroke="#fff" strokeWidth="1.7" strokeLinecap="round"/>
            </svg>
          </div>
          <div>
            <div style={{ fontSize:17, fontWeight:800, color:"#171923" }}>Conversation Intelligence</div>
            <div style={{ fontSize:11, color:"#a0aec0" }}>Customer Conversation Intelligence Platform</div>
          </div>
          <div style={{ flex:1 }}/>
        </div>

        {/* Card */}
        <div style={{ background:"#fff", borderRadius:16, border:"1px solid #e2e8f0", boxShadow:"0 4px 24px rgba(0,0,0,.07)", overflow:"hidden" }}>
          <div style={{ height:3, background:"linear-gradient(90deg,#6b46c1,#9f7aea,#b794f4)" }}/>

          {/* ── IDLE ── */}
          {phase === "idle" && (
            <div style={{ padding:"30px 32px", display:"flex", gap:24 }}>
              {/* Left */}
              <div style={{ flex:1 }}>
                <div style={{ fontSize:10, fontWeight:700, color:"#6b46c1", textTransform:"uppercase", letterSpacing:".1em", marginBottom:7 }}>Ready to analyse</div>
                <div style={{ fontSize:24, fontWeight:800, color:"#171923", marginBottom:5 }}>{totalConvos.toLocaleString()} conversations</div>
                <div style={{ fontSize:12.5, color:"#718096", lineHeight:1.65, marginBottom:20 }}>
                  An SLM analyses each conversation directly - sentiment, risk, objective, resolution, journey stage, and an abstractive summary in a single structured pass. Results cached locally.
                </div>

                {rawData?.map(d => (
                  <div key={d.key} style={{ display:"flex", alignItems:"center", gap:10, padding:"10px 14px", borderRadius:9, background:"#f7fafc", border:"1px solid #e2e8f0", marginBottom:7 }}>
                    <span style={{ width:7, height:7, borderRadius:"50%", background:"#2f855a", boxShadow:"0 0 0 2px #c6f6d5", flexShrink:0 }}/>
                    <div style={{ flex:1 }}>
                      <div style={{ fontSize:12, fontWeight:700, color:"#1a202c" }}>{d.label}</div>
                      <div style={{ fontSize:10.5, color:"#a0aec0" }}>{d.parsed.length} conversations</div>
                    </div>
                    <span style={{ fontSize:9, fontWeight:700, padding:"2px 8px", borderRadius:6, background:"#f0fff4", color:"#2f855a", border:"1px solid #9ae6b4" }}>Ready</span>
                  </div>
                ))}

                <div style={{ display:"flex", alignItems:"center", gap:8, padding:"9px 13px", borderRadius:8, background:sdKey?"#f0fff4":"#fff5f5", border:`1px solid ${sdKey?"#9ae6b4":"#feb2b2"}`, marginBottom:16, marginTop:4 }}>
                  <span style={{ width:6, height:6, borderRadius:"50%", background:sdKey?"#2f855a":"#c53030", flexShrink:0 }}/>
                  <span style={{ fontSize:11.5, fontWeight:600, color:sdKey?"#276749":"#c53030" }}>
                    {sdKey ? "Ready to run" : "Live pipeline unavailable in this deployment"}
                  </span>
                </div>

                {error && <div style={{ fontSize:12, color:"#c53030", padding:"9px 13px", background:"#fff5f5", borderRadius:8, border:"1px solid #feb2b2", marginBottom:14 }}>{error}</div>}

                <button onClick={start} disabled={!sdKey} style={{
                  width:"100%", padding:"13px 0", borderRadius:10, border:"none",
                  background:sdKey?"linear-gradient(135deg,#553c9a,#6b46c1)":"#e2e8f0",
                  color:sdKey?"#fff":"#a0aec0", fontSize:13.5, fontWeight:700,
                  cursor:sdKey?"pointer":"not-allowed",
                  boxShadow:sdKey?"0 4px 16px rgba(124,58,237,.3)":"none",
                }}>
                  Run Pipeline →
                </button>
              </div>

              {/* Right - pipeline visual */}
              <div style={{ width:185, flexShrink:0, display:"flex", flexDirection:"column", gap:10 }}>
                <div style={{ fontSize:10, fontWeight:700, color:"#a0aec0", textTransform:"uppercase", letterSpacing:".1em", marginBottom:2 }}>Pipeline</div>

                <PhaseCard icon="✦" color="#6b46c1" bg="#faf5ff" border="#d6bcfa"
                  title="SLM"
                  desc="Structured analysis + summary, one call per conversation"
                  tag="Active"
                  tagColor="#6b46c1"
                  tagBg="#faf5ff"
                />
                <div style={{ marginTop:4, padding:"10px 12px", borderRadius:10, background:"#f7fafc", border:"1px solid #e2e8f0" }}>
                  {[["Workers","10 parallel"],["Calls","1 per conversation"],["Est.","~90–150s"]].map(([k,v])=>(
                    <div key={k} style={{ display:"flex", justifyContent:"space-between", marginBottom:4 }}>
                      <span style={{ fontSize:10.5, color:"#a0aec0" }}>{k}</span>
                      <span style={{ fontSize:10.5, fontWeight:700, color:"#1a202c" }}>{v}</span>
                    </div>
                  ))}
                </div>
                <div style={{ fontSize:10, color:"#a0aec0", lineHeight:1.5 }}>
                  LLMs are not used here - they only run in Ask Your Data and Analyze Conversation.
                </div>
              </div>
            </div>
          )}

          {/* ── RUNNING / DONE ── */}
          {(isRunning || phase === "done" || phase === "error") && (
            <div style={{ padding:"28px 32px" }}>
              <div style={{ display:"flex", gap:24 }}>

                {/* Left - progress */}
                <div style={{ flex:1 }}>
                  {/* Ring + counters */}
                  <div style={{ display:"flex", alignItems:"center", gap:18, marginBottom:20 }}>
                    <div style={{ position:"relative", flexShrink:0 }}>
                      <svg width="96" height="96">
                        <circle cx="48" cy="48" r="38" fill="none" stroke="#e2e8f0" strokeWidth="7"/>
                        <circle cx="48" cy="48" r="38" fill="none"
                          stroke={phase==="done"?"#2f855a":"#6b46c1"}
                          strokeWidth="7" strokeLinecap="round"
                          strokeDasharray={`${(pct/100)*circumference} ${circumference}`}
                          transform="rotate(-90 48 48)"
                          style={{ transition:"stroke-dasharray .5s ease, stroke .3s" }}
                        />
                        <text x="48" y="44" textAnchor="middle" fontSize="20" fontWeight="900"
                          fill={phase==="done"?"#276749":"#553c9a"}>{pct}</text>
                        <text x="48" y="58" textAnchor="middle" fontSize="10" fontWeight="600" fill="#a0aec0">%</text>
                      </svg>
                    </div>
                    <div style={{ flex:1 }}>
                      <div style={{ fontSize:10, fontWeight:700, color:"#a0aec0", textTransform:"uppercase", letterSpacing:".07em", marginBottom:3 }}>
                        {phase==="analyzing"?"SLM · Structured Analysis":phase==="done"?"Complete":"Status"}
                      </div>
                      <div style={{ fontSize:22, fontWeight:800, color:"#171923", marginBottom:10 }}>
                        {done.toLocaleString()}
                        <span style={{ fontSize:13, color:"#a0aec0", fontWeight:500 }}> / {total.toLocaleString()}</span>
                      </div>
                      <div style={{ display:"flex", gap:14 }}>
                        <Stat label="Elapsed" value={`${elapsedSec}s`} />
                        <Stat label="Rate"    value={`${rate}/s`} />
                      </div>
                    </div>
                  </div>

                  {/* Phase bar */}
                  <div style={{ marginBottom:6 }}>
                    <PhaseBar
                      label="SLM · Structured Analysis"
                      done={done} total={total}
                      color="#6b46c1" bg="#faf5ff"
                      active={phase==="analyzing"}
                    />
                  </div>

                  {error && (
                    <div style={{ marginTop:10, fontSize:12, color:"#c53030", padding:"9px 13px", background:"#fff5f5", borderRadius:8, border:"1px solid #feb2b2" }}>
                      {error}
                    </div>
                  )}
                </div>

                {/* Right - live log */}
                <div style={{ width:220, flexShrink:0 }}>
                  <div style={{ fontSize:10, fontWeight:700, color:"#a0aec0", textTransform:"uppercase", letterSpacing:".1em", marginBottom:8 }}>Live log</div>
                  <div ref={logRef} style={{
                    height:220, overflowY:"auto", background:"#f7fafc", borderRadius:10,
                    border:"1px solid #e2e8f0", padding:"10px 12px",
                    display:"flex", flexDirection:"column", gap:3,
                  }}>
                    {log.map((l, i) => (
                      <div key={i} style={{ display:"flex", gap:6, alignItems:"flex-start" }}>
                        <span style={{ fontSize:8.5, color:"#cbd5e0", fontFamily:"monospace", flexShrink:0, paddingTop:1 }}>{l.ts}</span>
                        <span style={{
                          fontSize:10.5, lineHeight:1.45,
                          color: l.type==="done"?"#276749":l.type==="error"?"#c53030":l.type==="purple"?"#6b46c1":l.type==="warn"?"#c05621":l.type==="ok"?"#0083ff":"#4a5568",
                          fontWeight: l.type==="done"||l.type==="error"?700:400,
                        }}>{l.msg}</span>
                      </div>
                    ))}
                    {log.length === 0 && <div style={{ fontSize:10.5, color:"#cbd5e0" }}>Waiting…</div>}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div style={{ textAlign:"center", fontSize:11, color:"#a0aec0" }}>
          Results cached in browser · Re-run any time from the sidebar
        </div>
      </div>
    </div>
  );
}


function PhaseCard({ color, bg, border, title, desc, tag, tagColor, tagBg }) {
  return (
    <div style={{ padding:"11px 13px", borderRadius:10, background:bg, border:`1px solid ${border}` }}>
      <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:4 }}>
        <div style={{ fontSize:11, fontWeight:700, color }}>{title}</div>
        <span style={{ fontSize:9, fontWeight:700, padding:"1px 7px", borderRadius:6, background:tagBg, color:tagColor, border:`1px solid ${border}` }}>{tag}</span>
      </div>
      <div style={{ fontSize:10.5, color:"#718096" }}>{desc}</div>
    </div>
  );
}

function PhaseBar({ label, done, total, color, bg, active }) {
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  return (
    <div>
      <div style={{ display:"flex", justifyContent:"space-between", marginBottom:4 }}>
        <div style={{ display:"flex", alignItems:"center", gap:6 }}>
          {active && <span style={{ width:5, height:5, borderRadius:"50%", background:color, animation:"pipulse 1.3s ease-in-out infinite" }}/>}
          <span style={{ fontSize:10.5, fontWeight:active?700:500, color:active?color:"#a0aec0" }}>{label}</span>
        </div>
        <span style={{ fontSize:10, fontWeight:700, color:pct===100?"#276749":color }}>{pct}%</span>
      </div>
      <div style={{ height:5, background:bg, borderRadius:3, overflow:"hidden" }}>
        <div style={{ height:"100%", borderRadius:3, background:color, width:`${pct}%`, transition:"width .4s ease" }}/>
      </div>
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div>
      <div style={{ fontSize:9, fontWeight:600, color:"#a0aec0", textTransform:"uppercase", letterSpacing:".07em", marginBottom:1 }}>{label}</div>
      <div style={{ fontSize:14, fontWeight:800, color:"#171923" }}>{value}</div>
    </div>
  );
}
