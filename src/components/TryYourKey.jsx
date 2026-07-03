import { useState } from "react";
import { setKey } from "../lib/apiKeys";

export default function TryYourKey({ keyName, label, placeholder, onSaved }) {
  const [value, setValue] = useState("");
  const [saved, setSaved] = useState(false);

  function save() {
    if (!value.trim()) return;
    setKey(keyName, value.trim());
    setSaved(true);
    onSaved?.();
  }

  if (saved) return null;

  return (
    <div style={{ display:"flex", alignItems:"center", gap:8, padding:"10px 14px", borderRadius:10, background:"var(--slate-50)", border:"1px solid var(--slate-200)", maxWidth:480, margin:"10px auto" }}>
      <span style={{ fontSize:11.5, color:"var(--slate-500)", flexShrink:0 }}>{label}</span>
      <input
        type="password"
        value={value}
        onChange={e => setValue(e.target.value)}
        onKeyDown={e => { if (e.key === "Enter") save(); }}
        placeholder={placeholder}
        style={{ flex:1, fontSize:12, padding:"5px 9px", borderRadius:7, border:"1px solid var(--slate-200)" }}
      />
      <button onClick={save} style={{ fontSize:11, fontWeight:700, padding:"5px 12px", borderRadius:7, border:"none", background:"var(--blue-600)", color:"#fff", cursor:"pointer", flexShrink:0 }}>
        Try it
      </button>
    </div>
  );
}
