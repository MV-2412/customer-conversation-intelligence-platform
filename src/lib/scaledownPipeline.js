import { analyzeConversation } from "./scaledown.js";

const CONCUR      = 10;
const MAX_ATTEMPT = 3;
const MAX_TOKENS   = 750;

const ANALYSIS_INSTRUCTIONS = `You are a CRM conversation intelligence analyst for enterprise clients.
Analyse this WhatsApp customer support conversation and return ONLY a valid JSON object - no markdown, no preamble, no trailing text.

ANALYSIS RULES (follow precisely):
• sentiment - judge the customer's emotional state at the END of the conversation, not the opening:
  "Positive"  = customer is satisfied, resolved, or genuinely appreciative at the end
  "Neutral"   = outcome is ambiguous, acknowledged but unclear, or purely transactional
  "Negative"  = customer is frustrated, upset, unresolved, or expressed dissatisfaction at the end
• sentiment_confidence (1–10) - how explicitly the conversation signals this sentiment:
  9–10 = customer directly stated how they feel (e.g. "thank you so much", "I'm very frustrated")
  6–8  = clear signals from tone and word choice
  3–5  = mixed signals or short/ambiguous conversation
  1–2  = near-impossible to judge from the text
• resolution - choose exactly one:
  "Resolved"             = issue fully fixed and customer confirmed satisfaction or signed off positively
  "Partially Resolved"   = some action taken but issue not fully closed at end of conversation
  "Unresolved"           = no progress made, agent could not help, or customer left without solution
  "Escalation Required"  = agent explicitly escalated OR customer demanded manager/escalation
• risk_score (1–10) - customer churn / business risk:
  1–3  = Low: satisfied customer, resolved interaction, no churn signals
  4–6  = Moderate: mild frustration, partial resolution, worth monitoring
  7–8  = High: clear dissatisfaction, unresolved issue, probable churn
  9–10 = Severe: explicit churn intent ("I'm cancelling"), regulatory risk, or serious complaint
• summary - a 2-3 sentence abstractive summary preserving what the customer wanted, how they felt, and how/whether it was resolved.
• team - read what this conversation is actually ABOUT (not the journey stage) and name the internal business team best suited to own it, using your own judgment - do not pick from a fixed list. Use a short, standard business-team name (1-3 words, Title Case, e.g. "Sales", "Technical Support", "Billing", "Logistics", "HR") that a real company would recognise as a department. If genuinely ambiguous, name the team that would field the FIRST message, not the last.

Return exactly these keys:
{
  "sentiment":            "Positive"|"Negative"|"Neutral",
  "sentiment_confidence": <integer 1-10>,
  "objective":            "<what the customer wants - 8 words max>",
  "resolution":           "Resolved"|"Unresolved"|"Partially Resolved"|"Escalation Required",
  "risk_score":           <integer 1-10>,
  "reason":               "<12-word risk signal - MUST be empty string \\"\\" if risk_score < 5>",
  "action":               "<recommended next step for the support team - 15 words max>",
  "journey_stage":        "Initial Inquiry"|"Research"|"Purchase"|"Post-Purchase"|"Support"|"Retention",
  "team":                 "<the business team you determined, 1-3 words>",
  "summary":              "<2-3 sentence abstractive summary>"
}`;

// The model occasionally emits a raw, unescaped control character (usually a
// literal newline) inside a string value instead of "\n" - technically
// invalid JSON that makes JSON.parse throw "Bad control character in string
// literal" and fail the whole conversation. Escape control chars, but only
// while inside a string, so real formatting whitespace between tokens is
// left untouched.
function sanitizeJson(str) {
  let out = "";
  let inString = false;
  let escaped = false;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (inString) {
      if (escaped) { out += ch; escaped = false; continue; }
      if (ch === "\\") { out += ch; escaped = true; continue; }
      if (ch === '"') { inString = false; out += ch; continue; }
      const code = ch.charCodeAt(0);
      if (code <= 0x1f) {
        if (ch === "\n") out += "\\n";
        else if (ch === "\r") out += "\\r";
        else if (ch === "\t") out += "\\t";
        else out += "\\u" + code.toString(16).padStart(4, "0");
        continue;
      }
      out += ch;
    } else {
      if (ch === '"') inString = true;
      out += ch;
    }
  }
  return out;
}

function parseResponse(raw) {
  const s = raw.indexOf("{"), e = raw.lastIndexOf("}");
  if (s === -1 || e === -1) throw new Error("no JSON object found");
  return JSON.parse(sanitizeJson(raw.slice(s, e + 1)));
}

async function processOne(conv, apiKey) {
  const base = {
    conversation_id: conv.id,
    dataset:         conv.dataset,
    agent:           conv.agentName,
    status:          conv.status,
    createdAt:       conv.createdAt,
    updatedAt:       conv.updatedAt,
    text:            conv.text,
  };

  for (let attempt = 1; attempt <= MAX_ATTEMPT; attempt++) {
    try {
      const raw = await analyzeConversation(conv.text, apiKey, ANALYSIS_INSTRUCTIONS, MAX_TOKENS);
      const ai  = parseResponse(raw);
      return { ...base, ...ai };
    } catch {
      if (attempt < MAX_ATTEMPT) await new Promise(r => setTimeout(r, 2000 * attempt));
    }
  }

  return { ...base, analysis_failed: true };
}

// ScaleDown-only pipeline - one instructed call per conversation returns
// sentiment, risk, objective, resolution, journey stage, and an abstractive
// summary in a single pass. No DeepSeek/GPT calls happen here; those only
// run inside Ask Your Data and Analyze Conversation.
// onProgress(done, total)
export async function runPipeline(apiKey, parsedConvos, onProgress) {
  const total = parsedConvos.length;
  const results = new Array(total).fill(null);
  const queue = parsedConvos.map((conv, idx) => ({ idx, conv }));
  let done = 0;

  async function worker() {
    while (queue.length > 0) {
      const job = queue.shift();
      if (!job) break;
      results[job.idx] = await processOne(job.conv, apiKey);
      done++;
      onProgress(done, total);
    }
  }

  await Promise.all(Array.from({ length: CONCUR }, worker));
  return results;
}
