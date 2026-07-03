import { riskColor } from "../lib/insights";

// Circular score gauge - was reimplemented 3x (ChurnRisk RiskBadge, EscalationCenter RiskRing, Conversations Ring).
export default function RiskRing({ score, max = 10, size = 52, color, showMax = true }) {
  const c = color || riskColor(score);
  const r = (size - 12) / 2;
  const circ = 2 * Math.PI * r;
  const scoreFontSize = Math.max(9, Math.round(size * 0.29));
  const maxFontSize   = Math.max(7, Math.round(size * 0.15));
  return (
    <div style={{ display:"flex", flexDirection:"column", alignItems:"center", gap:3, flexShrink:0 }}>
      <svg width={size} height={size}>
        <circle cx={size/2} cy={size/2} r={r} fill={`${c}15`} stroke={`${c}40`} strokeWidth="2"/>
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={c} strokeWidth="3.5"
          strokeDasharray={`${(score/max)*circ} ${circ}`} strokeLinecap="round"
          transform={`rotate(-90 ${size/2} ${size/2})`}/>
        <text x={size/2} y={size/2+scoreFontSize*0.35} textAnchor="middle" fontSize={scoreFontSize} fontWeight="800" fill={c}>{score}</text>
      </svg>
      {showMax && <div style={{ fontSize:maxFontSize, fontWeight:700, color:c, textTransform:"uppercase", letterSpacing:".05em" }}>/{max}</div>}
    </div>
  );
}
