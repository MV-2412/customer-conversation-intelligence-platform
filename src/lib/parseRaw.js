/* Extract readable text from a single WhatsApp message object */
function extractMsgText(msg) {
  if (msg.log) return null; // system events handled separately
  const wa = msg.whatsapp;
  if (!wa) return null;

  // Plain text
  if (wa.text && wa.text.body) return wa.text.body;
  if (wa.body && typeof wa.body === "string") return wa.body;

  // Template message
  if (wa.template) {
    return wa.template.body
      || (wa.template.name ? `[Template: ${wa.template.name}]` : null);
  }

  // Interactive: bot menu or customer reply
  if (wa.interactive) {
    const ia = wa.interactive;
    if (ia.body && ia.body.text) return ia.body.text;
    if (ia.type === "button_reply") return ia.button_reply?.title || "[Button Reply]";
    if (ia.type === "list_reply")   return ia.list_reply?.title   || "[List Reply]";
    return `[${ia.type}]`;
  }

  return null;
}

function msgRole(msg) {
  if (msg.log)    return "system";
  if (msg.botId)  return "bot";
  // userId can be a plain string (Medon) or { $oid: "..." } object (Thrillophilia)
  const uid = msg.userId;
  if (uid && (typeof uid === "string" || uid.$oid)) return "agent";
  return "customer";
}

/* Parse one raw conversation object from the MongoDB export */
export function parseConversation(conv, datasetKey) {
  const id = typeof conv._id === "string"
    ? conv._id
    : conv._id?.$oid || "";

  const agentObjectId = typeof conv.assigneeId === "string"
    ? conv.assigneeId
    : conv.assigneeId?.$oid || "";

  const status    = conv.status || "UNKNOWN";
  const createdAt = conv.createdAt?.$date || conv.createdAt || "";
  const updatedAt = conv.updatedAt?.$date || conv.updatedAt || "";

  const msgs = conv.messages || [];

  // Agent name - two formats:
  // Medon:        log.action.assign.type==="user" && log.action.assign.user.name
  // Thrillophilia: log.actor.type==="user" && log.actor.user.name (on initiate event)
  let agentName = "";
  for (const m of msgs) {
    if (!m.log) continue;
    const assign = m.log.action?.assign;
    if (assign?.type === "user" && assign.user?.name) {
      agentName = assign.user.name;
      break;
    }
    const actor = m.log.actor;
    if (actor?.type === "user" && actor.user?.name) {
      agentName = actor.user.name;
      break;
    }
  }

  // Build conversation transcript (skip system events, include role prefix)
  const lines = [];
  for (const m of msgs) {
    const role = msgRole(m);
    if (role === "system") continue;
    const text = extractMsgText(m);
    if (!text) continue;
    const clean = text.trim().replace(/\n+/g, " ");
    if (!clean || clean.startsWith("[")) continue; // skip empty or bracket-only
    const prefix = role === "agent" ? "Agent" : role === "bot" ? "Bot" : "Customer";
    lines.push(`${prefix}: ${clean}`);
  }

  const shortAgentId = agentObjectId.slice(-6);

  return {
    id,
    agentId:      shortAgentId,
    agentName:    agentName || `Agent ${shortAgentId}`,
    status,
    createdAt,
    updatedAt,
    dataset:      datasetKey,
    text:         lines.join("\n"),
    messageCount: lines.length,
  };
}

/* Parse an entire dataset array */
export function parseDataset(arr, datasetKey) {
  return arr.map(conv => parseConversation(conv, datasetKey));
}
