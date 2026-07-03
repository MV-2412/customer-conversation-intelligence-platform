import { useState, useRef, useEffect, useMemo } from "react";
import Header, { LivePill } from "../components/Header";
import { pct, riskTier } from "../lib/insights";
import { getKey } from "../lib/apiKeys";
import TryYourKey from "../components/TryYourKey";

/* ── Models ─────────────────────────────────────────────────────── */
const MODELS = [
  { id: "deepseek/deepseek-chat",                  label: "DeepSeek V3" },
  { id: "openai/gpt-4o-mini",                      label: "GPT-4o Mini" },
  { id: "google/gemma-3-27b-it",                   label: "Gemma 3 27B" },
];


const API_URL = "https://openrouter.ai/api/v1/chat/completions";

const QUESTION_GROUPS = [
  {
    label:"Customer Experience", color:"#0083ff", bg:"#e6f4ff",
    questions:[
      "What is the most common reason customers are unhappy?",
      "Which customer pain points appear most frequently?",
      "What percentage of customers left without a resolution?",
      "What are customers asking about most?",
    ],
  },
  {
    label:"Operations & Risk", color:"#c53030", bg:"#fff5f5",
    questions:[
      "How many conversations need urgent human attention right now?",
      "How many high-risk churn conversations are there?",
      "Which journey stage has the most issues?",
    ],
  },
  {
    label:"Executive Brief", color:"#6b46c1", bg:"#faf5ff",
    questions:[
      "Give me an executive summary of overall performance.",
      "What are the top 3 actions the business should take this week?",
      "What does the data say about our overall customer health?",
    ],
  },
];

/* ── Context builder - ScaleDown summaries as primary content ───── */
function buildContext(processed, activeDs) {
  const rows  = activeDs === "all" ? (processed||[]) : (processed||[]).filter(r => r.dataset === activeDs);
  const total = rows.length;
  if (!total) return "No processed data available.";

  const datasets    = [...new Set(rows.map(r => r.dataset).filter(Boolean))];
  const withSummary = rows.filter(r => r.summary && r.summary.trim());

  const sent = { Positive:0, Neutral:0, Negative:0 };
  rows.forEach(r => { if (r.sentiment) sent[r.sentiment] = (sent[r.sentiment]||0)+1; });

  const res = {};
  rows.forEach(r => { if (r.resolution) res[r.resolution] = (res[r.resolution]||0)+1; });

  const jmap = {};
  rows.forEach(r => { if (r.journey_stage) jmap[r.journey_stage] = (jmap[r.journey_stage]||0)+1; });

  const amap = {};
  rows.forEach(r => {
    const k = r.agent || "Unknown";
    if (!amap[k]) amap[k] = { n:k, t:0, pos:0, neg:0, res:0, risk:0 };
    amap[k].t++;
    if (r.sentiment==="Positive")  amap[k].pos++;
    if (r.sentiment==="Negative")  amap[k].neg++;
    if (r.resolution==="Resolved") amap[k].res++;
    if (riskTier(r.risk_score||0)==="critical") amap[k].risk++;
  });
  const agents = Object.values(amap).sort((a,b)=>b.t-a.t).slice(0,15);

  const high = rows.filter(r=>riskTier(r.risk_score||0)==="critical");
  const med  = rows.filter(r=>riskTier(r.risk_score||0)==="medium").length;
  const low  = rows.filter(r=>riskTier(r.risk_score||0)==="low").length;

  const lines = [
    `=== CRM INTELLIGENCE REPORT ===`,
    `Conversations: ${total} | Datasets: ${datasets.join(", ")}`,
    `ScaleDown AI summaries available: ${withSummary.length}/${total}`,
    ``,
    `SENTIMENT: Positive ${sent.Positive}(${pct(sent.Positive,total)}%) | Neutral ${sent.Neutral}(${pct(sent.Neutral,total)}%) | Negative ${sent.Negative}(${pct(sent.Negative,total)}%)`,
    `RESOLUTION: ${Object.entries(res).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`${k}:${v}(${pct(v,total)}%)`).join(" | ")}`,
    `CHURN RISK: Critical≥8: ${high.length}(${pct(high.length,total)}%) | Med 5-7: ${med}(${pct(med,total)}%) | Low<5: ${low}(${pct(low,total)}%)`,
    `JOURNEY STAGES: ${Object.entries(jmap).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`${k}:${v}`).join(" | ")}`,
    ``,
    `AGENTS (name | convos | resolved% | positive% | negative% | high-risk):`,
    ...agents.map(a=>`  ${a.n} | ${a.t} convos | ${pct(a.res,a.t)}% resolved | ${pct(a.pos,a.t)}% pos | ${pct(a.neg,a.t)}% neg | ${a.risk} high-risk`),
    ``,
    `CRITICAL CONVERSATIONS (risk≥8) - with ScaleDown AI summaries:`,
    ...high.slice(0,30).map(r=>[
      `  [${r.conversation_id}] Agent: ${r.agent} | ${r.dataset} | Sentiment: ${r.sentiment}(conf:${r.sentiment_confidence??'?'}/10) | Risk: ${r.risk_score}/10 | ${r.resolution}`,
      `  Objective: ${r.objective}`,
      r.summary ? `  ScaleDown Summary: ${r.summary}` : `  Summary: ${r.reason||"-"}`,
      r.action  ? `  Recommended Action: ${r.action}` : "",
    ].filter(Boolean).join("\n")),
    ``,
    `ALL CONVERSATIONS (id | dataset | sentiment | risk | objective | resolution | ScaleDown summary):`,
    ...rows.map(r =>
      `${r.conversation_id}|${r.dataset}|${r.sentiment||"?"}|${r.risk_score??0}|${r.objective||"?"}|${r.resolution||"?"}|${r.summary||r.objective||"no summary"}`
    ),
  ];

  return lines.join("\n");
}

const SYSTEM_PROMPT = `You are a senior CRM Intelligence analyst.
The data below includes ScaleDown AI-generated abstractive summaries of each conversation - use these summaries as the primary source of truth about what happened in each interaction.
Answer ONLY from the provided data. Quote specific numbers, percentages, and conversation IDs.
When referencing a conversation, cite its ScaleDown summary to support your answer.
Be concise and executive-focused. If data is insufficient, say so clearly.`;

export default function AskAI({ processed }) {
  const [keyTick, setKeyTick] = useState(0);
  const apiKey = useMemo(() => getKey("openrouter"), [keyTick]);

  const datasets = useMemo(() =>
    [...new Set((processed||[]).map(r=>r.dataset).filter(Boolean))],
  [processed]);

  const [localDs,   setLocalDs]   = useState("all");
  const [messages,  setMessages]  = useState([]);
  const [input,     setInput]     = useState("");
  const [loading,   setLoading]   = useState(false);
  const [modelIdx,  setModelIdx]  = useState(0);
  const [activeGrp, setActiveGrp] = useState(0);
  const bottomRef = useRef(null);

  const model         = MODELS[modelIdx];
  const context       = useMemo(() => buildContext(processed, localDs), [processed, localDs]);
  const sdCount       = useMemo(() => (processed||[]).filter(r=>r.summary&&r.summary.trim()).length, [processed]);
  const totalCount    = (processed||[]).length;

  function switchDs(ds) { setLocalDs(ds); setMessages([]); }

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior:"smooth" }); }, [messages]);

  async function send(text) {
    if (!text.trim() || loading) return;
    const q = text.trim();
    setInput("");
    const newMsgs = [...messages, { role:"user", text:q }];
    setMessages(newMsgs);
    setLoading(true);

    if (!apiKey) {
      setMessages(m => [...m, { role:"ai", text:"Add your own OpenRouter API key above to try live chat." }]);
      setLoading(false);
      return;
    }

    setMessages(m => [...m, { role:"ai", text:"", streaming:true }]);

    try {
      const resp = await fetch(API_URL, {
        method:  "POST",
        headers: { "Content-Type":"application/json", "Authorization":`Bearer ${apiKey}` },
        body: JSON.stringify({
          model:    model.id,
          messages: [
            { role:"system", content:`${SYSTEM_PROMPT}\n\nDATA:\n${context}` },
            ...newMsgs.map(m => ({ role:m.role==="ai"?"assistant":"user", content:m.text })),
          ],
          temperature:0.1, max_tokens:1000, stream:true,
        }),
      });

      if (!resp.ok) {
        const err = await resp.json().catch(()=>({}));
        throw new Error(err.error?.message || `HTTP ${resp.status}`);
      }

      const reader = resp.body.getReader();
      const dec    = new TextDecoder();
      let buf = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream:true });
        const lines = buf.split("\n");
        buf = lines.pop();
        for (const line of lines) {
          const t = line.trim();
          if (!t.startsWith("data: ")) continue;
          const d = t.slice(6);
          if (d === "[DONE]") continue;
          try {
            const delta = JSON.parse(d).choices?.[0]?.delta?.content || "";
            if (delta) setMessages(m => { const u=[...m]; u[u.length-1]={...u[u.length-1],text:u[u.length-1].text+delta}; return u; });
          } catch {}
        }
      }
      setMessages(m => { const u=[...m]; u[u.length-1]={...u[u.length-1],streaming:false}; return u; });
    } catch(e) {
      setMessages(m => [...m.slice(0,-1), { role:"ai", text:`Error: ${e.message}` }]);
    }
    setLoading(false);
  }

  const dsLabel = localDs==="all" ? "All Datasets" : localDs.replace(/[-_]/g," ").replace(/\b\w/g,l=>l.toUpperCase());

  return (
    <>
      <Header title="Ask Your Data" right={
        <div style={{ display:"flex", gap:8, alignItems:"center" }}>
          <div style={{ display:"flex", alignItems:"center", gap:6, padding:"4px 12px", borderRadius:20, background:"#faf5ff", border:"1px solid #d6bcfa" }}>
            <span style={{ width:6, height:6, borderRadius:"50%", background:"#6b46c1", display:"inline-block", boxShadow:"0 0 0 2px #e9d8fd" }}/>
            <span style={{ fontSize:11, fontWeight:700, color:"#6b46c1" }}>SLM · {sdCount}/{totalCount} summaries</span>
          </div>
          <LivePill label="LLM · Live" />
        </div>
      } />

      <div style={{ display:"flex", flex:1, overflow:"hidden", height:"calc(100vh - 56px)" }}>

        {/* Left: question groups */}
        <div style={{ width:248, flexShrink:0, borderRight:"1px solid var(--slate-200)", overflowY:"auto", padding:"14px 10px", display:"flex", flexDirection:"column", gap:8 }}>
          {QUESTION_GROUPS.map((grp, gi) => (
            <div key={gi}>
              <div onClick={() => setActiveGrp(activeGrp===gi?-1:gi)} style={{ fontSize:10, fontWeight:700, textTransform:"uppercase", letterSpacing:".07em", color:grp.color, padding:"5px 8px", borderRadius:6, background:activeGrp===gi?grp.bg:"transparent", cursor:"pointer", marginBottom:3 }}>
                {grp.label}
              </div>
              {activeGrp===gi && grp.questions.map((q,qi) => (
                <div key={qi} onClick={() => send(q)} style={{ padding:"7px 10px", borderRadius:8, fontSize:11.5, color:"var(--slate-700)", cursor:"pointer", lineHeight:1.45, marginBottom:3, background:"var(--slate-50)", border:"1px solid var(--slate-100)" }}>
                  {q}
                </div>
              ))}
            </div>
          ))}
        </div>

        {/* Right: chat */}
        <div style={{ flex:1, display:"flex", flexDirection:"column" }}>

          {/* Scope + Model bar */}
          <div style={{ padding:"9px 16px", borderBottom:"1px solid var(--slate-100)", display:"flex", alignItems:"center", gap:8, flexWrap:"wrap" }}>
            <span style={{ fontSize:10, fontWeight:700, textTransform:"uppercase", letterSpacing:".06em", color:"var(--slate-400)" }}>Scope</span>
            {["all",...datasets].map(d => {
              const lbl = d==="all"?"All Datasets":d.replace(/[-_]/g," ").replace(/\b\w/g,l=>l.toUpperCase());
              const act = localDs===d;
              return (
                <button key={d} onClick={()=>switchDs(d)} style={{ padding:"3px 11px", borderRadius:10, fontSize:11, fontWeight:600, cursor:"pointer", border:act?"none":"1px solid var(--slate-200)", background:act?"var(--blue-600)":"var(--white)", color:act?"#fff":"var(--slate-500)", transition:"all .15s" }}>
                  {lbl}
                </button>
              );
            })}
            <div style={{ flex:1 }}/>
            <span style={{ fontSize:10, fontWeight:700, textTransform:"uppercase", letterSpacing:".06em", color:"var(--slate-400)" }}>Model</span>
            {MODELS.map((m, i) => {
              if (!apiKey) return null;
              const act = modelIdx===i;
              const bg  = act ? "#0083ff" : "var(--white)";
              return (
                <button key={i} onClick={()=>setModelIdx(i)} style={{ padding:"3px 11px", borderRadius:10, fontSize:11, fontWeight:600, cursor:"pointer", border:act?"none":"1px solid var(--slate-200)", background:bg, color:act?"#fff":"var(--slate-500)", transition:"all .15s" }}>
                  {m.label}
                </button>
              );
            })}
          </div>

          {/* Messages */}
          <div style={{ flex:1, overflowY:"auto", padding:"20px 22px" }}>
            {messages.length===0 && (
              <div style={{ textAlign:"center", marginTop:50 }}>
                <div style={{ display:"inline-flex", alignItems:"center", gap:8, padding:"8px 18px", borderRadius:20, background:"#faf5ff", border:"1px solid #d6bcfa", marginBottom:18 }}>
                  <span style={{ width:8, height:8, borderRadius:"50%", background:"#6b46c1", display:"inline-block" }}/>
                  <span style={{ fontSize:12, fontWeight:700, color:"#6b46c1" }}> SLM + LLM Hybrid </span>
                </div>
                <div style={{ fontSize:17, fontWeight:700, color:"var(--slate-800)", marginBottom:6 }}>
                  Ask anything about your {processed?.length||0} conversations
                </div>
                <div style={{ fontSize:13, color:"var(--slate-500)", marginBottom:4 }}>
                  Scope: <strong style={{ color:"var(--slate-700)" }}>{dsLabel}</strong>
                </div>
                <div style={{ fontSize:12, color:"var(--slate-400)", marginBottom:14 }}>
                  {sdCount > 0
                    ? `${sdCount} SLM summaries in context - answers grounded in actual conversation content`
                    : "Abstractive summaries aren't available for this dataset yet"}
                </div>
                {!apiKey && (
                  <TryYourKey
                    keyName="openrouter"
                    label="Try it live:"
                    placeholder="Paste your OpenRouter API key"
                    onSaved={() => setKeyTick(t => t + 1)}
                  />
                )}
              </div>
            )}
            {messages.map((m,i)=>(
              <div key={i} style={{ display:"flex", gap:10, marginBottom:16, justifyContent:m.role==="user"?"flex-end":"flex-start" }}>
                {m.role==="ai" && (
                  <div style={{ width:28, height:28, borderRadius:9, background:"linear-gradient(135deg,#0052ad,#1a8dff)", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0, marginTop:2 }}>
                    <svg viewBox="0 0 24 24" fill="none" width="13" height="13"><circle cx="12" cy="12" r="4" fill="#fff"/><path d="M12 3v1m0 16v1M3 12h1m16 0h1" stroke="#fff" strokeWidth="2" strokeLinecap="round"/></svg>
                  </div>
                )}
                <div style={{ maxWidth:"75%", padding:"10px 14px", borderRadius:12, background:m.role==="user"?"var(--blue-600)":"var(--slate-50)", color:m.role==="user"?"#fff":"var(--slate-800)", fontSize:13, lineHeight:1.65, borderBottomRightRadius:m.role==="user"?"4px":12, borderBottomLeftRadius:m.role==="ai"?"4px":12, whiteSpace:"pre-wrap", boxShadow:"0 1px 3px rgba(0,0,0,.06)" }}>
                  {m.text || (m.streaming ? <span style={{ opacity:.4 }}>Thinking…</span> : "")}
                </div>
              </div>
            ))}
            <div ref={bottomRef}/>
          </div>

          {/* Input */}
          <div style={{ padding:"11px 16px", borderTop:"1px solid var(--slate-100)", display:"flex", gap:8 }}>
            <input className="input" placeholder={`Ask about your ${dsLabel} data…`} value={input} onChange={e=>setInput(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();send(input);}}} style={{ flex:1, fontSize:13 }} disabled={loading}/>
            <button onClick={()=>send(input)} disabled={!input.trim()||loading} style={{ padding:"9px 18px", borderRadius:10, fontSize:13, fontWeight:600, border:"none", cursor:"pointer", background:!input.trim()||loading?"var(--slate-200)":"var(--blue-600)", color:!input.trim()||loading?"var(--slate-400)":"#fff", flexShrink:0 }}>
              {loading?"…":"Send"}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
