// Shared business rules used across every analytics page - single source of
// truth for risk tiers, sentiment colors, journey stages, and formatting.

export function pct(n, t) {
  return t ? Math.round((n / t) * 100) : 0;
}

export function formatLabel(str) {
  return String(str || "").replace(/[-_]/g, " ").replace(/\b\w/g, l => l.toUpperCase());
}

export function riskTier(score) {
  if (score >= 8) return "critical";
  if (score >= 5) return "medium";
  return "low";
}

// All hex values below are from Chakra UI's palette.
export const RISK_COLOR = { critical: "#c53030", medium: "#c05621", low: "#2f855a" };
export const RISK_BG    = { critical: "#fed7d7", medium: "#feebc8", low: "#c6f6d5" };
export const RISK_LABEL = { critical: "Critical", medium: "High Risk", low: "Low Risk" };

export function riskColor(score) { return RISK_COLOR[riskTier(score)]; }
export function riskBg(score)    { return RISK_BG[riskTier(score)]; }
export function riskLabel(score) { return RISK_LABEL[riskTier(score)]; }

export const SENTIMENT_COLOR = { Positive: "#2f855a", Neutral: "#a0aec0", Negative: "#c53030" };
export const SENTIMENT_BG    = { Positive: "#c6f6d5", Neutral: "#edf2f7", Negative: "#fed7d7" };

export const STAGE_COLOR = {
  "Initial Inquiry": "#6b46c1",
  "Research":        "#0083ff",
  "Purchase":        "#2c7a7b",
  "Post-Purchase":   "#2f855a",
  "Support":         "#c05621",
  "Retention":       "#c53030",
};

// Severity-ordered, not alphabetical: green (done) → blue (in progress) → amber (stalled) → red (critical).
export const RESOLUTION_COLOR = {
  "Resolved":            "#2f855a",
  "Partially Resolved":  "#0083ff",
  "Unresolved":          "#c05621",
  "Escalation Required": "#c53030",
};

export function cleanAgent(a) {
  return a?.replace(/['"{}]/g, "").trim() || "-";
}

// ScaleDown phrases the same intent differently every time ("locate nearest
// pharmacy branch" vs "...by location" vs "...using location data"), which
// fragments one real pattern into several near-duplicate entries. This groups
// items whose labels share enough significant words (Jaccard similarity on
// words longer than 2 characters) into a single cluster, letting the caller
// combine each match into a running representative via `merge`.
const CLUSTER_SIMILARITY_THRESHOLD = 0.4;

function significantWords(s) {
  return new Set(
    String(s || "").toLowerCase().replace(/[^a-z0-9\s]/g, "").split(/\s+/).filter(w => w.length > 2)
  );
}

export function clusterByLabel(items, getLabel, merge) {
  const clusters = []; // { rep, words }
  for (const item of items) {
    const words = significantWords(getLabel(item));
    let target = null;
    let bestSim = 0;
    for (const c of clusters) {
      const intersection = [...words].filter(w => c.words.has(w)).length;
      const union = new Set([...words, ...c.words]).size;
      const sim = union ? intersection / union : 0;
      if (sim >= CLUSTER_SIMILARITY_THRESHOLD && sim > bestSim) { target = c; bestSim = sim; }
    }
    if (target) {
      target.rep = merge(target.rep, item);
    } else {
      clusters.push({ rep: item, words });
    }
  }
  return clusters.map(c => c.rep);
}

// Team ownership - named per-conversation by ScaleDown itself (not a fixed
// list we hand it - see scaledownPipeline.js's ANALYSIS_INSTRUCTIONS), so the
// set of team names is open-ended. A fixed name→color dictionary can't cover
// every possible name, so colors are assigned deterministically from the
// name string instead - the same team name always renders the same color.
const TEAM_PALETTE = [
  { color: "#0083ff", bg: "#cce6ff" },
  { color: "#2c7a7b", bg: "#b2f5ea" },
  { color: "#6b46c1", bg: "#e9d8fd" },
  { color: "#c53030", bg: "#fed7d7" },
  { color: "#2f855a", bg: "#c6f6d5" },
  { color: "#c05621", bg: "#feebc8" },
  { color: "#00a3c4", bg: "#c4f1f9" },
  { color: "#b83280", bg: "#fed7e2" },
];

function teamSlot(team) {
  if (!team) return { color: "#718096", bg: "#edf2f7" };
  let hash = 0;
  for (let i = 0; i < team.length; i++) hash = (hash * 31 + team.charCodeAt(i)) >>> 0;
  return TEAM_PALETTE[hash % TEAM_PALETTE.length];
}

export function teamColor(team) { return teamSlot(team).color; }
export function teamBg(team)    { return teamSlot(team).bg; }
