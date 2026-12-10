# Deutschmoment

A daily German speaking journal. Record a short voice entry each day, get an AI transcript with grammar/vocabulary corrections, look up words in a quick dictionary, review flashcards with spaced repetition, and track streaks and mistake trends.

## Tech stack

- **Framework:** TanStack Start + React + TypeScript
- **Styling & UI:** Astryx Design (`@astryxdesign/core`) + StyleX
- **Database & Storage:** Drizzle ORM + Turso SQLite + Cloudflare R2 (audio recording storage)
- **AI:** Google Gemini (`@google/genai`)
- **Runtime & Deployment:** Bun, Vite, Cloudflare Workers (Wrangler)

## Getting started

```bash
bun install
cp .env.example .env
bun run db:push
bun run dev
```

Fill in `.env` with your Turso/libSQL database credentials and Gemini API key.
