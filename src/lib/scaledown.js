const SD_URL = "https://api.scaledown.xyz/summarization/abstractive";

const SUMMARY_INSTRUCTIONS =
  "Summarize this WhatsApp customer support conversation. " +
  "Preserve: what the customer wanted, how they felt, and how/whether it was resolved.";

// x-api-key is the proven-working auth format for this endpoint; the rest
// are kept as fallbacks in case the deployment's auth expectations differ.
async function tryFetch(text, apiKey, instructions, maxTokens) {
  const authFormats = [
    { "x-api-key": apiKey },
    { "Authorization": `Bearer ${apiKey}` },
    { "Authorization": apiKey },
    { "api-key": apiKey },
  ];

  for (const authHeader of authFormats) {
    const resp = await fetch(SD_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeader },
      body: JSON.stringify({ text, instructions, max_tokens: maxTokens }),
    });

    if (resp.status === 403 || resp.status === 401) continue;

    if (!resp.ok) {
      const err = await resp.json().catch(() => ({}));
      throw new Error(err.error?.message || err.message || `HTTP ${resp.status}`);
    }

    const data = await resp.json();
    return (
      data.summary       ||
      data.data?.summary ||
      data.result        ||
      data.output        ||
      data.text          ||
      JSON.stringify(data)
    );
  }

  throw new Error("ScaleDown: authentication failed.");
}

export async function summarize(text, apiKey, maxTokens = 220, instructions = SUMMARY_INSTRUCTIONS) {
  if (!text)   throw new Error("No text to summarize");
  if (!apiKey) throw new Error("Live summarization isn't available in this deployment.");
  return tryFetch(text, apiKey, instructions, maxTokens);
}

// Used in ad-hoc UI summarize buttons - returns null on failure instead of throwing
export async function summarizeSafe(text, apiKey, maxTokens = 220) {
  if (!apiKey || !text) return null;
  try {
    return await tryFetch(text, apiKey, SUMMARY_INSTRUCTIONS, maxTokens);
  } catch {
    return null;
  }
}

// Full structured per-conversation analysis (sentiment, risk, objective, resolution,
// journey stage, summary) via ScaleDown's instructions param - no DeepSeek/GPT involved.
export async function analyzeConversation(text, apiKey, instructions, maxTokens = 700) {
  if (!text)   throw new Error("No text to analyse");
  if (!apiKey) throw new Error("Live analysis isn't available in this deployment.");
  return tryFetch(text, apiKey, instructions, maxTokens);
}
