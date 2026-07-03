# Customer Conversation Intelligence Platform

**Enterprise-grade AI conversation intelligence for customer-facing teams.**

This platform transforms raw customer conversations into real-time business intelligence, automatically surfacing sentiment, intent, churn risk, resolution health, and journey drop-off, so support and success teams can act on what matters instead of reading transcripts one by one. Built for teams that need AI-driven decision support at scale, without standing up a data science pipeline.

## Why It Matters

- **Faster decisions** - AI-generated insights replace hours of manual conversation review
- **Proactive risk detection** - surfaces at-risk customers and critical escalations before they churn
- **Executive-ready reporting** - sentiment, resolution, and journey analytics presented for leadership, not just analysts
- **Zero infrastructure overhead** - fully client-side, deployable anywhere, no backend to maintain

## Core Capabilities

- **Overview & Pipeline** - real-time operational snapshot of conversation volume and health
- **Conversation & Topic Intelligence** - AI-classified themes, intents, and recurring issues
- **Journey Analytics** - visualize customer journey stages and drop-off points
- **Escalation Center** - prioritized view of conversations that need attention now
- **Ask AI** - natural-language Q&A over your own conversation data
- **Analyze** - deep-dive analytics for data-driven teams

## AI Engine

Customer Conversation Intelligence Platform is powered by a dual-model AI architecture:

- **SLM (Small Language Model)** - high-precision classification and structured entity extraction
- **LLM (Large Language Model)** - natural-language generation for the conversational Ask AI experience

This hybrid approach keeps every insight explainable and auditable, a requirement for enterprise deployment, while still delivering conversational, human-readable answers on demand.

## Tech Stack

React 19 · Vite · Recharts · SLM API · LLM API

## Getting Started

```
npm install
npm run dev
```

Open http://localhost:5173

### Environment Variables

Create a `.env` file in the project root:

```
VITE_OPENROUTER_API_KEY=your_key_here   # LLM key
VITE_SCALEDOWN_API_KEY=your_key_here    # SLM key
```

## Available Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start local dev server |
| `npm run build` | Production build |
| `npm run preview` | Preview production build |
| `npm run lint` | Run Oxlint |
