import { useState, useRef, useEffect, useMemo } from "react";
import { pct, riskTier } from "../lib/insights";
import { getKey } from "../lib/apiKeys";
import TryYourKey from "./TryYourKey";

const MODELS = [
  { id: "deepseek/deepseek-chat", label: "DeepSeek V3" },
  { id: "openai/gpt-4o-mini",     label: "GPT-4o Mini" },
  { id: "google/gemma-3-27b-it",  label: "Gemma 3 27B" },
];

const API_URL = "https://openrouter.ai/api/v1/chat/completions";

const QUICK_QUESTIONS = [
  { text:"What is the most common reason customers are unhappy?",     color:"#0083ff" },
  { text:"How many conversations need urgent human attention right now?", color:"#171923" },
  { text:"Give me an executive summary of overall performance.",      color:"#0052ad" },
  { text:"What are the top 3 actions the business should take this week?", color:"#0052ad" },
];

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

export default function AskAIWidget({ processed }) {
  const [open,      setOpen]      = useState(false);
  const [keyTick,   setKeyTick]   = useState(0);
  const apiKey = useMemo(() => getKey("openrouter"), [keyTick]);

  const datasets = useMemo(() =>
    [...new Set((processed||[]).map(r=>r.dataset).filter(Boolean))],
  [processed]);

  const [localDs,   setLocalDs]   = useState("all");
  const [messages,  setMessages]  = useState([]);
  const [input,     setInput]     = useState("");
  const [loading,   setLoading]   = useState(false);
  const [modelIdx,  setModelIdx]  = useState(0);
  const bottomRef = useRef(null);

  const model      = MODELS[modelIdx];
  const context    = useMemo(() => buildContext(processed, localDs), [processed, localDs]);
  const sdCount    = useMemo(() => (processed||[]).filter(r=>r.summary&&r.summary.trim()).length, [processed]);
  const totalCount = (processed||[]).length;

  useEffect(() => { if (open) bottomRef.current?.scrollIntoView({ behavior:"smooth" }); }, [messages, open]);

  async function send(text) {
    if (!text.trim() || loading) return;
    const q = text.trim();
    setInput("");
    const newMsgs = [...messages, { role:"user", text:q }];
    setMessages(newMsgs);
    setLoading(true);

    if (!apiKey) {
      setMessages(m => [...m, { role:"ai", text:"Add your own OpenRouter API key below to try live chat." }]);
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
      {open && (
        <div className="ai-widget-panel">
          <div className="ai-widget-header">
            <div style={{ display:"flex", alignItems:"center", gap:8 }}>
              <div style={{ width:26, height:26, borderRadius:8, background:"linear-gradient(135deg,#0052ad,#1a8dff)", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
                <svg viewBox="0 0 24 24" fill="none" width="12" height="12"><circle cx="12" cy="12" r="4" fill="#fff"/><path d="M12 3v1m0 16v1M3 12h1m16 0h1" stroke="#fff" strokeWidth="2" strokeLinecap="round"/></svg>
              </div>
              <div>
                <div style={{ fontSize:12.5, fontWeight:700, color:"var(--slate-900)" }}>Ask me anything!</div>
                <div style={{ fontSize:9.5, color:"var(--slate-400)" }}>SLM · {sdCount}/{totalCount} summaries grounded</div>
              </div>
            </div>
            <button className="ai-widget-close" onClick={() => setOpen(false)}>
              <svg viewBox="0 0 12 12" fill="none" width="11" height="11"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>
            </button>
          </div>

          {/* Scope + model */}
          <div className="ai-widget-controls">
            {["all",...datasets].map(d => {
              const lbl = d==="all"?"All":d.replace(/[-_]/g," ").replace(/\b\w/g,l=>l.toUpperCase());
              const act = localDs===d;
              return (
                <button key={d} onClick={()=>{setLocalDs(d);setMessages([]);}} className={`ai-chip${act?" active":""}`}>{lbl}</button>
              );
            })}
            <div style={{ flex:1 }}/>
            {apiKey && (
              <select
                className="ai-model-select"
                value={modelIdx}
                onChange={e => setModelIdx(Number(e.target.value))}
                aria-label="Model"
              >
                {MODELS.map((m, i) => <option key={i} value={i}>{m.label}</option>)}
              </select>
            )}
          </div>

          {/* Messages */}
          <div className="ai-widget-messages">
            {messages.length===0 && (
              <div style={{ padding:"6px 2px 10px" }}>
                <div style={{ fontSize:12, color:"var(--slate-500)", marginBottom:10, lineHeight:1.5 }}>
                  Ask anything about your <strong style={{ color:"var(--slate-700)" }}>{totalCount}</strong> conversations. Scope: <strong style={{ color:"var(--slate-700)" }}>{dsLabel}</strong>.
                </div>
                <div style={{ display:"flex", flexDirection:"column", gap:6 }}>
                  {QUICK_QUESTIONS.map((q,i) => (
                    <div key={i} onClick={() => send(q.text)} className="ai-quick-q" style={{ borderLeftColor:q.color }}>
                      {q.text}
                    </div>
                  ))}
                </div>
                {!apiKey && (
                  <div style={{ marginTop:12 }}>
                    <TryYourKey
                      keyName="openrouter"
                      label="Try it live:"
                      placeholder="Paste your OpenRouter API key"
                      onSaved={() => setKeyTick(t => t + 1)}
                    />
                  </div>
                )}
              </div>
            )}
            {messages.map((m,i)=>(
              <div key={i} style={{ display:"flex", gap:8, marginBottom:12, justifyContent:m.role==="user"?"flex-end":"flex-start" }}>
                {m.role==="ai" && (
                  <div style={{ width:22, height:22, borderRadius:7, background:"linear-gradient(135deg,#0052ad,#1a8dff)", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0, marginTop:2 }}>
                    <svg viewBox="0 0 24 24" fill="none" width="10" height="10"><circle cx="12" cy="12" r="4" fill="#fff"/><path d="M12 3v1m0 16v1M3 12h1m16 0h1" stroke="#fff" strokeWidth="2" strokeLinecap="round"/></svg>
                  </div>
                )}
                <div style={{ maxWidth:"82%", padding:"8px 12px", borderRadius:11, background:m.role==="user"?"var(--blue-600)":"var(--slate-50)", color:m.role==="user"?"#fff":"var(--slate-800)", fontSize:12.5, lineHeight:1.6, borderBottomRightRadius:m.role==="user"?"4px":11, borderBottomLeftRadius:m.role==="ai"?"4px":11, whiteSpace:"pre-wrap" }}>
                  {m.text || (m.streaming ? <span style={{ opacity:.4 }}>Thinking…</span> : "")}
                </div>
              </div>
            ))}
            <div ref={bottomRef}/>
          </div>

          {/* Input */}
          <div className="ai-widget-input">
            <input placeholder={`Ask about your ${dsLabel} data…`} value={input} onChange={e=>setInput(e.target.value)}
              onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();send(input);}}} disabled={loading}/>
            <button onClick={()=>send(input)} disabled={!input.trim()||loading}>
              {loading?"…":"Send"}
            </button>
          </div>
        </div>
      )}

      <button className="ai-widget-button" onClick={() => setOpen(o => !o)} aria-label="Ask me anything!">
        {open ? (
          <svg viewBox="0 0 16 16" fill="none" width="16" height="16"><path d="M3 3l10 10M13 3L3 13" stroke="#fff" strokeWidth="1.8" strokeLinecap="round"/></svg>
        ) : (
          <svg viewBox="0 0 24 24" fill="none" width="17" height="17"><circle cx="12" cy="12" r="4" fill="#fff"/><path d="M12 3v1m0 16v1M3 12h1m16 0h1M5.6 5.6l.7.7m11.4-.7-.7.7M5.6 18.4l.7-.7m11.4.7-.7-.7" stroke="#fff" strokeWidth="1.8" strokeLinecap="round"/></svg>
        )}
        <span>{open ? "Close" : "Ask me anything!"}</span>
      </button>
    </>
  );
}
