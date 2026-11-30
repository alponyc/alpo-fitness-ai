ALPO Fitness AI: Tactical Intelligence OS
The Health Operating System for High-Stakes Professionals.

🧠 Project Vision
ALPO (Adaptive Lifestyle Performance Optimization) is a reasoning engine designed for executives who cannot afford the "Willpower Gap." Unlike static tracking apps, ALPO utilizes Retrieval-Augmented Generation (RAG) to audit real-time health data against a secure, clinical-first data silo.

🛠️ The Technical Stack
Engine: Vite + React + TypeScript

Styling: Tailwind CSS + shadcn/ui (Industrial Slate & Emerald Theme)

Logic: RAG-Audit Framework for nutritional and training pivots.

Deployment: Lovable + GitHub Sync.

🚀 Key Features
Executive MD Vault: A clinical guardrail system containing surgical history (e.g., Left Elbow) and professional stress metrics (37.5hr work week).

Alpo-Vision Scanner: Real-time auditing of nutritional data against the MD Vault to identify inflammatory triggers.

Adaptive Protocol Pivots: Automatically swaps high-risk movements for safe alternatives based on live biometric and injury data.

📈 Proof of Concept (The Genesis)
Context: Successfully managed a job-loss induced cortisol rebound (202.8 lbs).

Current Result: Verified 196.2 lb handle.

Net Impact: 8.8 lbs reduced in 4 days through AI-driven systemic discipline.

🔗 Live Demo & Links
Live MVP: https://alpo-fitness-ai.lovable.app

---

## 🏗️ Phase 1: Trainer-SaaS Foundation (branch `overhaul/trainer-saas-foundation`)

The demo is being rebuilt into a real multi-tenant app: **trainers onboard and track their clients**. The trainer's own personal use is just client #1 under their trainer account — "Built for One. Ready for Many."

### New data model (Supabase)
- `trainers` → `clients` → `daily_ledgers` (Official Daily Ledger: weigh-in, meals Time|Entry|Cal|Prt, workouts, TDEE, NET, Open/Closed) → `md_vault` (injuries/restrictions, conditions, inflammatory triggers) → `chat_threads` / `chat_messages`
- Row Level Security on every table: each trainer sees only their own clients (see migration `20261005120000_*`).

### Gemini daily check-in chat
- Edge Function `supabase/functions/alpo-chat/` replicates the ALPONYCFITNESS conversation flow: casual check-ins are parsed by Gemini (`gemini-2.5-flash`, structured JSON output) into ledger entries, weigh-in deltas, TDEE/NET math, and day-close summaries.
- RAG-style context injection: every turn loads the client's MD Vault + recent ledger history, so the coach audits against injuries (Adaptive Protocol Pivots) and inflammatory triggers, and distinguishes water-spikes from fat gain.
- The Gemini API key lives **server-side only** as the `GEMINI_API_KEY` Edge Function secret. Get one free at https://aistudio.google.com, then: Supabase dashboard → Edge Functions → Secrets → add `GEMINI_API_KEY` → redeploy `alpo-chat`.
- Client: `src/services/alpoChat.ts` (`sendCheckIn`, `getOrCreateThread`, `getGeminiStatus`); config UI hook: `src/hooks/useGeminiSettings.ts`.

See `PHASE1-REPORT.md` for the full build status, what's stubbed, and the Phase 2/3 plan.
