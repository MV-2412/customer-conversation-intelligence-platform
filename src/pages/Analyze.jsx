import { useState, useMemo } from "react";
import Header, { LivePill } from "../components/Header";
import { getKey } from "../lib/apiKeys";
import TryYourKey from "../components/TryYourKey";

const SYSTEM = `You are an enterprise CRM conversation intelligence engine used by Fortune 500 companies.
Analyse the business chat provided and respond in EXACTLY this structured format - no extra text, no preamble:

SENTIMENT: <Positive|Neutral|Negative>
SENTIMENT_SCORE: <1-10, where 1=extremely negative, 10=extremely positive>
OBJECTIVE: <what the customer wants, max 15 words>
RESOLUTION: <how the interaction ended, max 12 words>
JOURNEY: <customer lifecycle stage, max 8 words>
ACTION: <recommended next step for the team, max 20 words>
CONFIDENCE: <High|Medium|Low>
HEALTH_SCORE: <1-10, your overall assessment of this interaction's outcome: 1=severely negative/unresolved, 10=fully positive/resolved>
COMPETITOR_MENTION: <exact competitor name if mentioned, else None>
COMPLIANCE_FLAG: <regulatory or legal concern e.g. GDPR/PCI/Consumer Rights/Data Privacy, else None>
CSAT_PREDICTION: <predicted customer satisfaction score 1-10>
RETENTION_RISK: <High|Medium|Low>
ESCALATION_NEEDED: <Yes|No>
KEY_ENTITIES: <comma-separated list of booking IDs, product names, locations, or key reference numbers>`;

const SAMPLE = `CUSTOMER: Hi, I booked a tour to Manali last week and I still haven't received my confirmation email.
AGENT: Hi! Could you please share your booking ID?
CUSTOMER: It's TH-2024-8841
AGENT: Let me check that for you. One moment.
AGENT: I can see your booking is confirmed. The email may have gone to spam. Can you check?
CUSTOMER: I checked spam, nothing there.
AGENT: I'll resend it right now. You should receive it within 5 minutes.
CUSTOMER: Okay thank you.
AGENT: Done! Is there anything else I can help you with?
CUSTOMER: No that's fine, thank you.`;

const FIELD_CONFIG = [
  { key:"SENTIMENT",          label:"Sentiment",               color:"var(--blue-700)",   bg:"var(--blue-50)",    icon:"●", group:"core" },
  { key:"SENTIMENT_SCORE",    label:"Sentiment Score",         color:"var(--blue-600)",   bg:"var(--blue-50)",    icon:"◉", group:"core", isScore:true, max:10 },
  { key:"OBJECTIVE",          label:"Customer Objective",      color:"var(--slate-700)",  bg:"var(--slate-50)",   icon:"◎", group:"core" },
  { key:"RESOLUTION",         label:"Resolution Status",       color:"var(--green-600)",  bg:"var(--green-50)",   icon:"✓", group:"core" },
  { key:"JOURNEY",            label:"Journey Stage",           color:"var(--purple-600)", bg:"var(--purple-100)", icon:"◈", group:"core" },
  { key:"ACTION",             label:"Recommended Action",      color:"var(--blue-600)",   bg:"var(--blue-50)",    icon:"→", group:"core" },
  { key:"CONFIDENCE",         label:"AI Confidence",           color:"var(--slate-600)",  bg:"var(--slate-100)",  icon:"◯", group:"core" },
  { key:"COMPETITOR_MENTION", label:"Competitor Intelligence", color:"var(--red-600)",    bg:"var(--red-50)",     icon:"⚑", group:"intel" },
  { key:"COMPLIANCE_FLAG",    label:"Compliance Flag",         color:"var(--amber-700)",  bg:"var(--amber-50)",   icon:"⚠", group:"intel" },
  { key:"CSAT_PREDICTION",    label:"CSAT Prediction",         color:"var(--green-600)",  bg:"var(--green-50)",   icon:"★", group:"intel", isScore:true, max:10 },
  { key:"RETENTION_RISK",     label:"Retention Risk",          color:"var(--red-600)",    bg:"var(--red-50)",     icon:"⚐", group:"intel" },
  { key:"ESCALATION_NEEDED",  label:"Escalation Required",     color:"var(--amber-600)",  bg:"var(--amber-50)",   icon:"↑", group:"intel" },
  { key:"KEY_ENTITIES",       label:"Key Entities Detected",   color:"var(--slate-700)",  bg:"var(--slate-50)",   icon:"◆", group:"intel" },
];

const MODELS = [
  { id:"deepseek/deepseek-chat", label:"DeepSeek V3"  },
  { id:"openai/gpt-4o-mini",    label:"GPT-4o Mini"  },
  { id: "google/gemma-3-27b-it", label: "Gemma 3 27B"  },
];

function parseResult(raw) {
  const out = {};
  for (const line of (raw || "").split("\n")) {
    const m = line.match(/^([A-Z_]+):\s*(.+)/);
    if (m) out[m[1]] = m[2].trim();
  }
  return out;
}

function riskColor(val) {
  if (!val) return "#718096";
  const v = val.toLowerCase();
  if (v === "high" || v === "critical" || v === "yes") return "#c53030";
  if (v === "medium") return "#c05621";
  return "#2f855a";
}

function ScoreBar({ value, max = 10, color }) {
  const num = parseInt(value) || 0;
  const pct = Math.round((num / max) * 100);
  return (
    <div style={{ display:"flex", alignItems:"center", gap:10 }}>
      <div style={{ flex:1, height:8, background:"var(--slate-100)", borderRadius:4, overflow:"hidden" }}>
        <div style={{ height:"100%", width:`${pct}%`, background:color, borderRadius:4, transition:"width .4s" }}/>
      </div>
      <span style={{ fontSize:15, fontWeight:800, color, minWidth:36 }}>{value}<span style={{ fontSize:10, fontWeight:500, color:"var(--slate-400)" }}>/{max}</span></span>
    </div>
  );
}

export default function Analyze() {
  const [text,     setText]    = useState(SAMPLE);
  const [result,   setResult]  = useState(null);
  const [loading,  setLoading] = useState(false);
  const [error,    setError]   = useState("");
  const [modelIdx, setModelIdx]= useState(0);
  const [keyTick,  setKeyTick] = useState(0);

  const selectedModel = MODELS[modelIdx];
  const apiKey = useMemo(() => getKey("openrouter"), [keyTick]);

  async function analyse() {
    if (!text.trim() || !apiKey) return;
    setLoading(true); setError(""); setResult(null);

    try {
      const resp = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method:"POST",
        headers:{ "Content-Type":"application/json", Authorization:`Bearer ${apiKey}` },
        body: JSON.stringify({
          model: selectedModel.id,
          messages:[
            { role:"system", content:SYSTEM },
            { role:"user",   content:text },
          ],
          temperature:0.1, max_tokens:600,
        }),
      });
      const data = await resp.json();
      if (data.error) throw new Error(data.error.message);
      const raw = data.choices?.[0]?.message?.content || "";
      setResult(parseResult(raw));
    } catch (err) {
      setError(`Error: ${err.message || "Please try again."}`);
    }
    setLoading(false);
  }

  const coreFields  = FIELD_CONFIG.filter(f => f.group === "core");
  const intelFields = FIELD_CONFIG.filter(f => f.group === "intel");

  // Health score comes directly from AI - no formula
  const healthScore  = result?.HEALTH_SCORE ? parseInt(result.HEALTH_SCORE) || null : null;
  const healthColor  = healthScore >= 7 ? "#2f855a" : healthScore >= 4 ? "#c05621" : "#c53030";
  const healthBg     = healthScore >= 7 ? "#f0fff4" : healthScore >= 4 ? "#fffaf0" : "#fff5f5";
  const healthBorder = healthScore >= 7 ? "#9ae6b4" : healthScore >= 4 ? "#fbd38d" : "#fc8181";

  return (
    <>
      <Header
        title="Analyze Conversation"
        subtitle="Enterprise-grade AI analysis of any business conversation"
        right={<LivePill label={`LLM · ${selectedModel.label}`} />}
      />
      <div className="page">
        <div style={{ display:"flex", gap:14, marginBottom:14, alignItems:"center" }}>
          <div style={{ flex:1 }}>
            <div className="page-eyebrow">Live Intelligence</div>
            <div className="page-title">Conversation Analyser</div>
            <div className="page-desc">
              Paste any CRM or WhatsApp chat transcript. 13-point enterprise analysis in under 3 seconds.
            </div>
          </div>
          <div style={{ display:"flex", gap:6, alignItems:"center", flexShrink:0 }}>
            <span style={{ fontSize:11, color:"var(--slate-500)", fontWeight:600 }}>Model:</span>
            {MODELS.map((m, i) => (
              <button key={m.id} onClick={() => setModelIdx(i)} style={{
                padding:"5px 11px", borderRadius:8, fontSize:11, fontWeight:600,
                border:`1px solid ${modelIdx===i?"var(--blue-400)":"var(--slate-200)"}`,
                background: modelIdx===i ? "var(--blue-50)" : "var(--white)",
                color: modelIdx===i ? "var(--blue-700)" : "var(--slate-500)",
                cursor:"pointer",
              }}>{m.label}</button>
            ))}
          </div>
        </div>

        <div className="grid-2-1">
          {/* Input */}
          <div className="card">
            <div className="card-header">
              <span className="card-header-title">Paste Conversation Transcript</span>
              <button className="btn btn-ghost" style={{ fontSize:12 }} onClick={() => setText(SAMPLE)}>Load sample</button>
            </div>
            <div className="card-body">
              <textarea
                value={text}
                onChange={e => setText(e.target.value)}
                placeholder={"CUSTOMER: ...\nAGENT: ...\nCUSTOMER: ..."}
                style={{
                  width:"100%", height:340, resize:"vertical",
                  padding:"12px", border:"1px solid var(--slate-200)", borderRadius:8,
                  fontFamily:"monospace", fontSize:12, lineHeight:1.65,
                  color:"var(--slate-800)", outline:"none", background:"var(--slate-50)",
                }}
              />
              {error && (
                <div style={{ marginTop:10, padding:"10px 14px", background:"var(--red-50)", borderRadius:8, fontSize:12, color:"var(--red-600)", lineHeight:1.5 }}>{error}</div>
              )}
              {!apiKey && (
                <TryYourKey
                  keyName="openrouter"
                  label="Try it live:"
                  placeholder="Paste your OpenRouter API key"
                  onSaved={() => setKeyTick(t => t + 1)}
                />
              )}
              <button
                className="btn btn-primary"
                style={{ marginTop:14, width:"100%", justifyContent:"center", fontSize:14, padding:"10px 0" }}
                onClick={analyse}
                disabled={loading || !text.trim() || !apiKey}
              >
                {loading ? `Analysing with ${selectedModel.label}…` : "Analyse with AI"}
              </button>
            </div>
          </div>

          {/* Results */}
          <div className="card">
            <div className="card-header">
              <span className="card-header-title">Analysis Results</span>
              {result && <span className="badge badge-blue">13 signals</span>}
            </div>
            <div className="card-body" style={{ padding:result ? "14px 16px" : "20px" }}>
              {!result && !loading && (
                <div className="empty" style={{ paddingTop:50 }}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                  <div className="empty-title">No analysis yet</div>
                  <div className="empty-desc">Paste a conversation and click Analyse</div>
                </div>
              )}
              {loading && (
                <div className="empty" style={{ paddingTop:50 }}>
                  <div style={{ display:"flex", gap:5, marginBottom:12 }}>
                    {[0,1,2].map(j => (
                      <span key={j} style={{ width:8, height:8, borderRadius:"50%", background:"var(--blue-400)", display:"inline-block", animation:`bounce 1.2s ${j*0.2}s ease-in-out infinite` }}/>
                    ))}
                  </div>
                  <div className="empty-title" style={{ color:"var(--blue-600)" }}>Analysing transcript…</div>
                  <div className="empty-desc">{selectedModel.label} is processing 13 intelligence signals</div>
                </div>
              )}
              {result && (
                <div style={{ display:"flex", flexDirection:"column", gap:10 }}>

                  {/* AI Health Score - from model, not formula */}
                  {healthScore != null && (
                    <div style={{ padding:"12px 14px", borderRadius:10, marginBottom:2, background:healthBg, border:`1px solid ${healthBorder}`, display:"flex", alignItems:"center", gap:12 }}>
                      <div style={{ flex:1 }}>
                        <div style={{ fontSize:9, fontWeight:700, textTransform:"uppercase", letterSpacing:".07em", color:"var(--slate-400)", marginBottom:4 }}>
                          Conversation Health Score · AI Assessment
                        </div>
                        <ScoreBar value={healthScore} max={10} color={healthColor} />
                      </div>
                    </div>
                  )}

                  {/* Core signals */}
                  <div style={{ fontSize:9, fontWeight:700, textTransform:"uppercase", letterSpacing:".08em", color:"var(--slate-400)", marginBottom:2 }}>
                    Core Analysis
                  </div>
                  {coreFields.map(({ key, label, color, bg, icon, isScore, max }) => (
                    result[key] ? (
                      <div key={key} style={{ padding:"9px 12px", borderRadius:8, background:bg, border:`1px solid ${bg}` }}>
                        <div style={{ fontSize:9, fontWeight:700, textTransform:"uppercase", letterSpacing:".06em", color, marginBottom:4 }}>
                          {icon} {label}
                        </div>
                        {isScore
                          ? <ScoreBar value={result[key]} max={max} color={color} />
                          : <div style={{ fontSize:13, fontWeight:600, color:"var(--slate-800)", lineHeight:1.4 }}>{result[key]}</div>
                        }
                      </div>
                    ) : null
                  ))}

                  {/* Enterprise Intelligence */}
                  <div style={{ fontSize:9, fontWeight:700, textTransform:"uppercase", letterSpacing:".08em", color:"var(--slate-400)", marginTop:6, marginBottom:2 }}>
                    Enterprise Intelligence
                  </div>
                  {intelFields.map(({ key, label, color, bg, icon, isScore, max }) => {
                    const val = result[key];
                    if (!val || val.toLowerCase() === "none") return null;
                    const dynColor = ["RETENTION_RISK","ESCALATION_NEEDED","COMPLIANCE_FLAG","COMPETITOR_MENTION"].includes(key)
                      ? riskColor(val) : color;
                    return (
                      <div key={key} style={{ padding:"9px 12px", borderRadius:8, background:bg, border:`1px solid ${bg}` }}>
                        <div style={{ fontSize:9, fontWeight:700, textTransform:"uppercase", letterSpacing:".06em", color:dynColor, marginBottom:4 }}>
                          {icon} {label}
                        </div>
                        {isScore
                          ? <ScoreBar value={val} max={max} color={dynColor} />
                          : <div style={{ fontSize:13, fontWeight:600, color:"var(--slate-800)", lineHeight:1.4 }}>{val}</div>
                        }
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
