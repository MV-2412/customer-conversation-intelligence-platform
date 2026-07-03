import { useState, useEffect } from "react";
import Sidebar             from "./components/Sidebar";
import Overview           from "./pages/Overview";
import Conversations      from "./pages/Conversations";
import EscalationCenter   from "./pages/EscalationCenter";
import JourneyAnalytics   from "./pages/JourneyAnalytics";
import TopicIntelligence  from "./pages/TopicIntelligence";
import AskAI              from "./pages/AskAI";
import Analyze            from "./pages/Analyze";
import Pipeline           from "./pages/Pipeline";
import { parseDataset }   from "./lib/parseRaw";

const BASE = import.meta.env.BASE_URL;

const RAW_FILES = [
  { key: "medon",         file: `${BASE}data/raw/medon-last-500-conversations-full.json`, label: "Medon · 500 Conversations"        },
  { key: "thrillophilia", file: `${BASE}data/raw/conversations_with_messages_50.json`,    label: "Thrillophilia · 50 Conversations" },
];

const PRECOMPUTED_FILE = `${BASE}data/processed/analyzed.json`;
const STORAGE_KEY = "crm_intel_v5";

export default function App() {
  const [page,               setPage]              = useState("overview");
  const [escalationDataset,  setEscalationDataset]  = useState("all");
  const [rawData,   setRawData]   = useState(null);
  const [processed, setProcessed] = useState(null);
  const [loadErr,   setLoadErr]   = useState("");

  // Every navigation action explicitly states its target dataset scope
  // (defaulting to "all") so a stale scope from a previous cross-page jump
  // never leaks into a plain sidebar click.
  function goToPage(id, dataset = "all") {
    setEscalationDataset(dataset);
    setPage(id);
  }

  useEffect(() => {
    (async () => {
      try {
        const datasets = await Promise.all(
          RAW_FILES.map(async ({ key, file, label }) => {
            const resp = await fetch(file);
            if (!resp.ok) throw new Error(`Could not load ${file} - make sure it is in public/data/raw/`);
            const arr = await resp.json();
            return { key, label, parsed: parseDataset(arr, key) };
          })
        );
        setRawData(datasets);
        const cached = localStorage.getItem(STORAGE_KEY);
        if (cached) {
          try { setProcessed(JSON.parse(cached)); return; } catch {}
        }
        // No local cache yet - load the pre-computed analysis shipped with
        // the site so the dashboard renders immediately without needing an
        // API key in the browser. Falls through to the live Pipeline if
        // this file isn't present.
        const preResp = await fetch(PRECOMPUTED_FILE);
        if (preResp.ok) {
          const preResults = await preResp.json();
          localStorage.setItem(STORAGE_KEY, JSON.stringify(preResults));
          setProcessed(preResults);
        }
      } catch (e) {
        setLoadErr(e.message);
      }
    })();
  }, []);

  function handleProcessed(results) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(results));
    setProcessed(results);
  }

  function clearCache() {
    localStorage.removeItem(STORAGE_KEY);
    setProcessed(null);
  }

  if (!rawData && !loadErr) {
    return (
      <div style={{ minHeight:"100vh", display:"flex", alignItems:"center", justifyContent:"center", background:"var(--slate-50)", flexDirection:"column", gap:14 }}>
        <div style={{ width:32, height:32, border:"3px solid var(--blue-200)", borderTopColor:"var(--blue-600)", borderRadius:"50%", animation:"spin 1s linear infinite" }}/>
        <div style={{ color:"var(--slate-500)", fontSize:13, fontWeight:500 }}>Loading conversation data…</div>
      </div>
    );
  }

  if (loadErr) {
    return (
      <div style={{ minHeight:"100vh", display:"flex", alignItems:"center", justifyContent:"center", background:"var(--slate-50)" }}>
        <div style={{ background:"var(--white)", padding:36, borderRadius:14, maxWidth:500, border:"1px solid var(--slate-200)", boxShadow:"var(--shadow-md)" }}>
          <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:14 }}>
            <div style={{ width:36, height:36, borderRadius:10, background:"var(--red-50)", border:"1px solid var(--red-100)", display:"flex", alignItems:"center", justifyContent:"center" }}>
              <svg viewBox="0 0 16 16" fill="none" width="16" height="16"><path d="M8 3v5M8 11v1" stroke="#dc2626" strokeWidth="1.5" strokeLinecap="round"/><circle cx="8" cy="8" r="6.5" stroke="#dc2626" strokeWidth="1.3"/></svg>
            </div>
            <div style={{ fontSize:16, fontWeight:700, color:"var(--slate-900)" }}>Data Load Error</div>
          </div>
          <div style={{ fontSize:13, color:"var(--slate-600)", lineHeight:1.65, marginBottom:16 }}>{loadErr}</div>
          <div style={{ padding:"12px 14px", background:"var(--slate-50)", borderRadius:8, fontSize:11.5, color:"var(--slate-500)", fontFamily:"monospace", lineHeight:1.9, border:"1px solid var(--slate-200)" }}>
            Expected in project root:<br/>
            public/data/raw/medon-last-500-conversations-full.json<br/>
            public/data/raw/conversations_with_messages_50.json
          </div>
        </div>
      </div>
    );
  }

  if (!processed) {
    return <Pipeline rawData={rawData} onComplete={handleProcessed}
      scaledownKey={import.meta.env.VITE_SCALEDOWN_API_KEY || ""} />;
  }

  const highRisk = processed.filter(r => r.risk_score >= 8).length;
  const badges   = { critical: highRisk };

  return (
    <div className="shell">
      <Sidebar page={page} setPage={goToPage} badges={badges} onClearCache={clearCache} />
      <main className="main">
        {page === "overview"    && <Overview          processed={processed} onNavigate={goToPage} />}
        {page === "conversations"&& <Conversations    processed={processed} />}
        {page === "escalation"  && <EscalationCenter  processed={processed} initialDataset={escalationDataset} />}
        {page === "journey"     && <JourneyAnalytics  processed={processed} />}
        {page === "topics"      && <TopicIntelligence processed={processed} />}
        {page === "askai"       && <AskAI             processed={processed} />}
        {page === "analyze"     && <Analyze />}
      </main>
    </div>
  );
}
