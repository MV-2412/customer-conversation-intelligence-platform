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

// Monochrome palette: severity reads through shade, not hue. Blue = good,
// grey = neutral/caution, near-black = worst - a gradient rather than a
// traffic-light of colors.
export const RISK_COLOR = { critical: "#171923", medium: "#4a5568", low: "#1a8dff" };
export const RISK_BG    = { critical: "#e2e8f0", medium: "#edf2f7", low: "#e6f4ff" };
export const RISK_LABEL = { critical: "Critical", medium: "High Risk", low: "Low Risk" };

export function riskColor(score) { return RISK_COLOR[riskTier(score)]; }
export function riskBg(score)    { return RISK_BG[riskTier(score)]; }
export function riskLabel(score) { return RISK_LABEL[riskTier(score)]; }

// Sentiment is the one place hue carries meaning - brand green for positive,
// a subtle (desaturated) red for negative - everything else in the app stays
// on blue/grey/black variants so sentiment reads as the one signal that pops.
export const SENTIMENT_COLOR = { Positive: "#2f855a", Neutral: "#a0aec0", Negative: "#c0524f" };
export const SENTIMENT_BG    = { Positive: "#e6f6ec", Neutral: "#edf2f7", Negative: "#f7e8e7" };

// Categorical (not severity-ordered) - a light-to-dark blue ramp through the
// early funnel stages, settling into grey/black for the stages that carry
// the most support load and risk.
export const STAGE_COLOR = {
  "Initial Inquiry": "#66b3ff",
  "Research":        "#1a8dff",
  "Purchase":        "#006ad9",
  "Post-Purchase":   "#003a80",
  "Support":         "#4a5568",
  "Retention":       "#171923",
};

// Severity-ordered, not alphabetical: blue (done) -> lighter blue (in progress) -> grey (stalled) -> black (critical).
// A distinct, deeper blue than other "good" indicators elsewhere (risk, AI
// accents) so different domains don't all blur into one identical shade.
export const RESOLUTION_COLOR = {
  "Resolved":            "#006ad9",
  "Partially Resolved":  "#3399ff",
  "Unresolved":          "#a0aec0",
  "Escalation Required": "#171923",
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
  { color: "#4a5568", bg: "#e2e8f0" },
  { color: "#006ad9", bg: "#99cdff" },
  { color: "#2d3748", bg: "#cbd5e0" },
  { color: "#1a8dff", bg: "#e6f4ff" },
  { color: "#718096", bg: "#edf2f7" },
  { color: "#0052ad", bg: "#cce6ff" },
  { color: "#171923", bg: "#e2e8f0" },
];

function teamSlot(team) {
  if (!team) return { color: "#718096", bg: "#edf2f7" };
  let hash = 0;
  for (let i = 0; i < team.length; i++) hash = (hash * 31 + team.charCodeAt(i)) >>> 0;
  return TEAM_PALETTE[hash % TEAM_PALETTE.length];
}

export function teamColor(team) { return teamSlot(team).color; }
export function teamBg(team)    { return teamSlot(team).bg; }
