# Decisions

Choices made without asking, with the reason for each (the final pass was autonomous by request).

| # | Decision | Why |
| --- | --- | --- |
| 1 | Groq (`openai/gpt-oss-120b`) is the coach's default model, OpenRouter's free Gemma next, Gemini only when `AI_ALLOW_GEMINI=1`, OpenAI when its key exists. | Groq's free tier has the best mix of tool calling, streaming, speed and daily allowance with no card. Gemini's free tier may train on prompts and is unavailable in the EEA/UK/CH, so it is opt-in. |
| 2 | Without any AI key the coach answers through rules (quick actions) and says it is in a lighter mode. | The app must work for everyone even when every free tier is spent; no paid services. |
| 3 | Every coach action that changes data is a proposal with Confirm, then Undo for 10 seconds. MCP/REST keep acting immediately. | People should never be surprised by a change; external AI clients already confirm on their side. |
| 4 | "Move my next session" without a time picks the next free slot that is not its current one and not on a day with the same hobby. | "Move" means somewhere else; two sessions of one hobby on a day is worse than a later day. |
| 5 | Plan-my-week proposals open the planner on the week of the first proposed session. | Ghost blocks are only useful where you can see them. |
| 6 | The 10-minute chip in lessons shows "10′" on phones, the full label from 640px. | Visible on every screen without crowding the lesson header. |
| 7 | One in-memory limiter (`server/ai/limits.ts`) for the coach and the public doors; the demo cap is 30/hour in production, 1000 in development. | One process serves the app; tests open many demo accounts. |
| 8 | Claude in Chrome was not connected (two retries), so the built-in browser pane was used for the design references and TickTick. | The user signed in to the reference app in the pane and asked for verification there. |
| 9 | The landing page is always dark; the app follows the person's theme. | The brief asks for dark-first; forcing dark inside the app would ignore people who chose light. |
| 10 | "How it works" uses a sticky stage driven by scroll, not scroll-jacking; the segmented bar is buttons that scroll to each step. | Native scrolling stays intact (keyboard, trackpads, screen readers); reduced motion gets a plain list. |
