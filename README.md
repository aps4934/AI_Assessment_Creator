# VedaAI Assessment Creator

A deployable full-stack AI assessment creator for teachers. The app includes a polished assignment form, live generation progress, structured question paper output, queue-driven backend flow, WebSocket updates, and PDF export hooks.

## Stack

- Frontend: Next.js, TypeScript, Zustand, Socket.IO client
- Backend: Node.js, Express, TypeScript, BullMQ, Socket.IO, MongoDB-compatible repository, Redis-compatible queue state
- Shared: Zod schemas and paper types

## What it does

- Teacher creates an assignment with validation
- Optional file upload support for PDF/text
- Background generation job with live status updates
- Structured AI-style paper output grouped by sections
- Regenerate action and PDF download button

## Run locally

1. Copy `.env.example` to `.env` and adjust values.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the app:
   ```bash
   npm run dev
   ```

If you want the full queue-backed flow, point `MONGO_URL` and `REDIS_URL` at local or managed MongoDB/Redis services. If those values are left empty, the API falls back to the in-memory/local generation path so the app still runs for review and demo purposes.

## Apps

- `apps/web` - Next.js frontend
- `apps/api` - Express backend and worker
- `packages/shared` - shared schemas and utilities

## Deployment notes

- Deploy the web app to Vercel or any Node host supporting Next.js.
- Deploy the API to a Node host with MongoDB and Redis access.
- Set `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_WS_URL` to the API host.
- Use the `AI_PROVIDER=local` fallback for deterministic demo generation or swap in a real LLM provider later.
- No Docker setup is required for the build or demo path.

## Architecture

1. Frontend submits assignment form.
2. API stores the assignment and enqueues a generation job.
3. Worker builds a structured paper payload.
4. Result is stored and broadcast over WebSocket.
5. Frontend listens and renders the paper in an exam-style layout.
