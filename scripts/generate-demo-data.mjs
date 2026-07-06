// Generates fully synthetic CRM conversation data for the public portfolio demo.
// No real customer data, names, or phone numbers are used anywhere in this file.
import { writeFileSync, mkdirSync } from "fs";

function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}
const rand = seeded(20260703);
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const pickWeighted = (pairs) => {
  const total = pairs.reduce((a, [, w]) => a + w, 0);
  let r = rand() * total;
  for (const [v, w] of pairs) { r -= w; if (r <= 0) return v; }
  return pairs[0][0];
};
const int = (min, max) => Math.floor(rand() * (max - min + 1)) + min;
const hex = (n) => Array.from({ length: n }, () => "0123456789abcdef"[int(0, 15)]).join("");
const objectId = () => hex(24);
const uuid = () => `${hex(8)}-${hex(4)}-${hex(4)}-${hex(4)}-${hex(12)}`;
const fakePhone = (cc) => cc + Array.from({ length: 9 }, () => int(0, 9)).join("");
const isoDate = (daysAgo, hourOffset = 0) => {
  const d = new Date(Date.UTC(2026, 5, 20) - daysAgo * 86400000 + hourOffset * 3600000);
  return d.toISOString();
};

const FIRST_NAMES = ["Aditi","Rohan","Meera","Kabir","Ishita","Arjun","Tara","Dev","Naina","Vivek","Sana","Yusuf","Alia","Rishi","Pooja","Nikhil","Zara","Aman","Divya","Sameer","Leela","Om","Ritu","Farhan","Nisha","Gaurav","Amrita","Kunal","Simran","Aryan"];
const LAST_NAMES = ["Sharma","Iyer","Khan","Reddy","Kapoor","Bose","Menon","Rao","Malhotra","Sen","Gupta","Chatterjee","Pillai","Verma","Ahmed","Joshi","Nair","Desai","Chauhan","Bhat"];
const fakeName = () => `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`;

const AGENTS = ["Ayesha Kapoor","Priya Nair","Rahul Bose","Sara Iyer","Karan Mehta","Fatima Sheikh","Vikram Rao","Divya Menon"];

mkdirSync("public/data/raw", { recursive: true });
mkdirSync("public/data/processed", { recursive: true });

/* ---------- topic clusters per business ---------- */

const PHARMA_TOPICS = [
  { key: "branch",   team: "Logistics",  stage: "Research",       objectives: ["Find nearest pharmacy branch","Asking for nearest branch location","Wants closest pharmacy outlet"],
    open: ["Hi, where is your nearest branch to my location?","Can you tell me the closest pharmacy outlet?","I need directions to your nearest store"],
    reply: ["Sure! Could you share your area or a pin location so I can find the closest branch for you?","Happy to help — which neighbourhood are you in?"],
    close: ["Thanks, that's very close to me!","Perfect, I'll head there now, thank you."] },
  { key: "stock",    team: "Support",    stage: "Support",        objectives: ["Check medicine stock availability","Ask if a medicine is in stock","Wants to confirm product availability"],
    open: ["Do you have Paracetamol 650mg in stock?","Is Vitamin D3 available at your store?","Checking if you have insulin pens available"],
    reply: ["Let me check with the branch — yes, it's in stock currently.","Yes, we have that available, would you like us to reserve one for you?"],
    close: ["Great, please keep one aside for me.","Thank you, I'll come collect it today."] },
  { key: "delivery", team: "Logistics",  stage: "Post-Purchase",  objectives: ["Delivery is delayed","Ask about delayed delivery status","Wants update on late delivery"],
    open: ["My order was supposed to arrive yesterday, it's still not here","Where is my delivery? It's been 2 days","This is the third time my order is late"],
    reply: ["Sorry for the delay, let me check the status with our delivery partner right away.","I understand the frustration, checking this now and will update you shortly."],
    close: ["Ok, please make sure it comes today.","This is really inconvenient, I expect better next time."] },
  { key: "refill",   team: "Support",    stage: "Retention",      objectives: ["Request prescription refill","Wants recurring prescription renewed","Ask to refill monthly medication"],
    open: ["Can I get a refill on my monthly BP medication?","I need to renew my prescription for this month","Requesting refill for my regular order"],
    reply: ["Sure, could you share your previous order ID or prescription copy?","Yes, we can process that — sending you the payment link now."],
    close: ["Thanks, I've sent the payment.","Perfect, appreciate the quick help."] },
  { key: "billing",  team: "Billing",    stage: "Post-Purchase",  objectives: ["Request invoice copy","Ask for billing receipt","Wants copy of purchase invoice"],
    open: ["Can you send me the invoice for my last order?","I need a GST invoice for my purchase","Please share the receipt for order placed last week"],
    reply: ["Sure, sharing the invoice copy right away.","One moment, generating your invoice now."],
    close: ["Got it, thank you!","Perfect, this is what I needed."] },
  { key: "refund",   team: "Retention",  stage: "Retention",      objectives: ["Wants refund for wrong item delivered","Request refund for damaged product","Demands refund and threatens to stop ordering"],
    open: ["I received the wrong medicine, I want a refund","The package arrived damaged, this is unacceptable, refund now","This is the second mistake, I want my money back or I'm never ordering again"],
    reply: ["I'm very sorry about this, let me get this refunded for you immediately.","Apologies for the inconvenience, I'm escalating this for an urgent refund."],
    close: ["Fine, but this better not happen again.","OK, please make sure it's resolved by today."] },
];

const TRAVEL_TOPICS = [
  { key: "pricing",  team: "Sales",      stage: "Initial Inquiry",objectives: ["Ask price for tour package","Wants quote for holiday package","Checking cost for group tour"],
    open: ["Hi, can you share the price for the Manali 5N/6D package?","What's the cost for a Goa family trip for 4 people?","Please send me a quote for the Kerala backwaters tour"],
    reply: ["Sure! Let me put together a quote based on your travel dates and group size.","Happy to help — could you confirm number of travellers and preferred dates?"],
    close: ["Sounds good, please send the itinerary too.","That works for our budget, let's proceed."] },
  { key: "booking",  team: "Sales",      stage: "Purchase",       objectives: ["Confirm tour booking","Wants booking confirmation email resent","Ask to finalize package booking"],
    open: ["I'd like to confirm my booking for the Andaman package","Can you resend the booking confirmation email?","Please finalize my booking for next month"],
    reply: ["Great, confirming your booking now and sending the voucher shortly.","Sure, resending the confirmation email right away."],
    close: ["Perfect, received it, thank you!","All good, looking forward to the trip."] },
  { key: "reschedule", team: "Support",  stage: "Post-Purchase",  objectives: ["Reschedule travel dates","Ask to change tour dates","Wants to shift booking to later date"],
    open: ["I need to move my trip dates by two weeks, is that possible?","Can we shift the booking from June to July?","My flight got delayed, need to reschedule the tour"],
    reply: ["Let me check availability for the new dates and get back to you.","Yes, we can shift it — there may be a small rescheduling fee, is that ok?"],
    close: ["Yes that's fine, please go ahead.","Ok understood, please confirm once done."] },
  { key: "cancel",   team: "Retention",  stage: "Retention",      objectives: ["Cancel booking and get refund","Wants to cancel package and demand refund","Threatens to cancel trip entirely"],
    open: ["I want to cancel my booking and get a full refund","This itinerary doesn't match what was promised, I want to cancel","If this isn't fixed I'm cancelling the whole trip"],
    reply: ["I'm sorry to hear that, let me check the cancellation policy and refund options for you.","Let's see how we can fix this before you cancel — can you share more details?"],
    close: ["Ok, please process it quickly.","Alright, let's try to sort this out then."] },
  { key: "docs",     team: "Support",    stage: "Research",       objectives: ["Ask visa document requirements","Wants list of required travel documents","Checking passport validity requirement"],
    open: ["What documents do I need for the Dubai package?","Is a visa required for this tour?","How much passport validity is needed for this trip?"],
    reply: ["For this destination you'll need a valid passport (6 months) and a tourist visa, we can assist with that.","Sure, sending you the full document checklist now."],
    close: ["Thanks, that's clear now.","Great, appreciate the detailed info."] },
  { key: "complaint",team: "Retention",  stage: "Support",        objectives: ["Complaint about poor tour experience","Unhappy with hotel quality on trip","Complaint about guide behaviour"],
    open: ["The hotel on our trip was nothing like what was shown in photos","Our tour guide was rude and unhelpful throughout the trip","Very disappointed with the overall experience on this tour"],
    reply: ["I'm really sorry to hear this, let me look into what happened and make it right.","This isn't the experience we want for you, escalating this internally right away."],
    close: ["I hope this doesn't happen to anyone else.","Ok, I appreciate you looking into it."] },
];

function buildConversation({ businessKey, topics, idx, wrapped }) {
  const topic = pick(topics);
  const custName = fakeName();
  const custPhone = fakePhone(businessKey === "greenleaf" ? "91" : "971");
  const agentName = pick(AGENTS);
  const daysAgo = int(0, 45);
  const sentimentLabel = pickWeighted([["Positive", 4], ["Neutral", 4], ["Negative", 2]]);
  const isComplaintish = ["refund", "cancel", "complaint"].includes(topic.key);
  const sentiment = isComplaintish ? pickWeighted([["Negative", 6], ["Neutral", 3], ["Positive", 1]]) : sentimentLabel;
  const resolution = sentiment === "Negative"
    ? pickWeighted([["Unresolved", 3], ["Escalation Required", 3], ["Partially Resolved", 3]])
    : pickWeighted([["Resolved", 6], ["Partially Resolved", 2], ["Unresolved", 1]]);
  const riskBase = sentiment === "Negative" ? int(5, 10) : sentiment === "Neutral" ? int(2, 6) : int(1, 4);
  const risk_score = resolution === "Escalation Required" ? Math.max(riskBase, 7) : riskBase;
  const reason = risk_score >= 5 ? pick([
    "Customer expressed strong dissatisfaction and threatened churn",
    "Repeated issue with no resolution offered yet",
    "Explicit escalation or refund demand made by customer",
    "Delivery/service failure impacting customer trust",
  ]) : "";
  const action = pick([
    `Follow up with ${topic.team.toLowerCase()} team within 24 hours`,
    "Offer goodwill gesture and confirm resolution with customer",
    "Escalate to senior agent for priority handling",
    "Send confirmation and close loop once action is completed",
  ]);

  const convId = wrapped ? objectId() : objectId();
  const accountId = businessKey === "greenleaf" ? "68a86975426f9f0608f849a2" : "68b1f2c9426f9f0608f8412c";
  const channelId = businessKey === "greenleaf" ? "68df7304be28d8541440efc4" : "68df7304be28d8541440ef11";
  const contactId = objectId();
  const assigneeId = objectId();
  const botId = objectId();

  const wrapId = (v) => wrapped ? { $oid: v } : v;
  const wrapDate = (v) => wrapped ? { $date: v } : v;

  const messages = [];
  let t = daysAgo;
  const push = (obj) => messages.push(obj);

  push({
    _id: wrapId(objectId()), conversationId: wrapId(convId), accountId: wrapId(accountId), channelId: wrapId(channelId),
    channelType: "log", localMessageId: uuid(), contactId: wrapId(contactId), sender: wrapId("65bf53f4a9efad83f396ea46"),
    log: { actor: { type: "system", source: "incoming-message" }, action: { event: "initiate" }, time: wrapDate(isoDate(t, 0)) },
    __v: 0, createdAt: wrapDate(isoDate(t, 0)), updatedAt: wrapDate(isoDate(t, 0)),
  });
  push({
    _id: wrapId(objectId()), conversationId: wrapId(convId), accountId: wrapId(accountId), channelId: wrapId(channelId),
    channelType: "log", localMessageId: uuid(), contactId: wrapId(contactId), sender: wrapId(botId),
    log: { actor: { type: "system", source: "assignment-rule" }, action: { event: "assign", assign: { type: "bot", toId: wrapId(botId), bot: { name: "Front Desk Bot" } } }, time: wrapDate(isoDate(t, 0.1)) },
    __v: 0, createdAt: wrapDate(isoDate(t, 0.1)), updatedAt: wrapDate(isoDate(t, 0.1)),
  });

  const openLine = pick(topic.open).replace("{name}", custName);
  push({
    _id: wrapId(objectId()), conversationId: wrapId(convId), accountId: wrapId(accountId), channelId: wrapId(channelId),
    channelType: "whatsapp", localMessageId: uuid(), contactId: wrapId(contactId), sender: wrapId(contactId),
    whatsapp: { id: `wamid.${hex(40)}`, from: custPhone, time: wrapDate(isoDate(t, 0.2)), status: "received", statusTime: wrapDate(isoDate(t, 0.2)), type: "text", text: { body: openLine } },
    __v: 0, createdAt: wrapDate(isoDate(t, 0.2)), updatedAt: wrapDate(isoDate(t, 0.2)),
  });

  push({
    _id: wrapId(objectId()), conversationId: wrapId(convId), accountId: wrapId(accountId), channelId: wrapId(channelId),
    channelType: "log", localMessageId: uuid(), contactId: wrapId(contactId), sender: wrapId(assigneeId),
    log: { actor: { id: wrapId(assigneeId), type: "user", source: "app", user: { name: agentName } }, action: { event: "assign", assign: { type: "user", toId: wrapId(assigneeId), user: { name: agentName } } }, time: wrapDate(isoDate(t, 0.3)) },
    __v: 0, createdAt: wrapDate(isoDate(t, 0.3)), updatedAt: wrapDate(isoDate(t, 0.3)),
  });

  push({
    _id: wrapId(objectId()), conversationId: wrapId(convId), accountId: wrapId(accountId), channelId: wrapId(channelId),
    channelType: "whatsapp", localMessageId: uuid(), contactId: wrapId(contactId), sender: wrapId(assigneeId), userId: wrapId(assigneeId),
    whatsapp: { id: `wamid.${hex(40)}`, to: custPhone, time: wrapDate(isoDate(t, 0.4)), status: "delivered", statusTime: wrapDate(isoDate(t, 0.45)), type: "text", text: { body: pick(topic.reply) } },
    context: { type: "default", buttonClick: [], medium: "inbox", source: "gb-web-app" },
    __v: 0, createdAt: wrapDate(isoDate(t, 0.4)), updatedAt: wrapDate(isoDate(t, 0.4)),
  });

  push({
    _id: wrapId(objectId()), conversationId: wrapId(convId), accountId: wrapId(accountId), channelId: wrapId(channelId),
    channelType: "whatsapp", localMessageId: uuid(), contactId: wrapId(contactId), sender: wrapId(contactId),
    whatsapp: { id: `wamid.${hex(40)}`, from: custPhone, time: wrapDate(isoDate(t, 0.5)), status: "received", statusTime: wrapDate(isoDate(t, 0.5)), type: "text", text: { body: pick(topic.close) } },
    __v: 0, createdAt: wrapDate(isoDate(t, 0.5)), updatedAt: wrapDate(isoDate(t, 0.5)),
  });

  if (resolution === "Resolved" || resolution === "Partially Resolved") {
    push({
      _id: wrapId(objectId()), conversationId: wrapId(convId), accountId: wrapId(accountId), channelId: wrapId(channelId),
      channelType: "log", localMessageId: uuid(), contactId: wrapId(contactId), sender: wrapId(assigneeId),
      log: { actor: { id: wrapId(assigneeId), type: "user", source: "app", user: { name: agentName } }, action: { event: "resolve" }, time: wrapDate(isoDate(t, 0.6)) },
      __v: 0, createdAt: wrapDate(isoDate(t, 0.6)), updatedAt: wrapDate(isoDate(t, 0.6)),
    });
  }

  const status = resolution === "Resolved" || resolution === "Partially Resolved" ? "CLOSE" : "OPEN";

  const conversation = {
    _id: wrapId(convId), accountId: wrapId(accountId), channelId: wrapId(channelId), channelType: "whatsapp",
    contactId: wrapId(contactId), latestMessageId: wrapId(messages[messages.length - 1]._id.$oid ?? messages[messages.length - 1]._id),
    status, viewIds: [], userId: wrapId(assigneeId), userUnreadCount: int(0, 2), pinnedBy: [],
    whatsapp: { waId: custPhone, senderId: wrapId(contactId) },
    assigneeId: wrapId(assigneeId), assigneeType: "user",
    messageCount: { sent: 3, userSent: 1, received: 2, botSent: 0 },
    tags: [], mentionedUsers: [], createdAt: wrapDate(isoDate(t, 0)), updatedAt: wrapDate(isoDate(t, 0.6)),
    toSync: true, __v: 0, messages,
  };

  const objective = pick(topic.objectives);
  const transcript = [
    `Customer: ${openLine}`,
    `Agent: ${pick(topic.reply)}`,
    `Customer: ${pick(topic.close)}`,
  ].join("\n");

  const summary = `${custName} contacted support about "${objective.toLowerCase()}". ` +
    `The conversation was handled by ${agentName} and ended with a ${resolution.toLowerCase()} outcome, ` +
    `with the customer's tone assessed as ${sentiment.toLowerCase()}.`;

  const processed = {
    conversation_id: convId,
    dataset: businessKey,
    agent: agentName,
    status,
    createdAt: isoDate(t, 0),
    text: transcript,
    sentiment,
    sentiment_confidence: int(5, 10),
    objective,
    resolution,
    risk_score,
    reason,
    action,
    journey_stage: topic.stage,
    team: topic.team,
    summary,
  };

  return { conversation, processed };
}

function buildDataset(businessKey, topics, count, wrapped) {
  const conversations = [];
  const processedRows = [];
  for (let i = 0; i < count; i++) {
    const { conversation, processed } = buildConversation({ businessKey, topics, idx: i, wrapped });
    conversations.push(conversation);
    processedRows.push(processed);
  }
  return { conversations, processedRows };
}

const greenleaf = buildDataset("greenleaf", PHARMA_TOPICS, 70, false);
const wanderloop = buildDataset("wanderloop", TRAVEL_TOPICS, 45, true);

writeFileSync("public/data/raw/greenleaf-pharmacy-conversations.json", JSON.stringify(greenleaf.conversations, null, 2));
writeFileSync("public/data/raw/wanderloop-travel-conversations.json", JSON.stringify(wanderloop.conversations, null, 2));
writeFileSync("public/data/processed/demo-processed.json", JSON.stringify([...greenleaf.processedRows, ...wanderloop.processedRows], null, 2));

console.log("Generated:");
console.log(" - greenleaf:", greenleaf.conversations.length, "conversations");
console.log(" - wanderloop:", wanderloop.conversations.length, "conversations");
console.log(" - processed rows:", greenleaf.processedRows.length + wanderloop.processedRows.length);
