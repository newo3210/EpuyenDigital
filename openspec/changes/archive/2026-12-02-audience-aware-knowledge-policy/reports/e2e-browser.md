# Browser E2E — audience-aware-knowledge-policy

Date: 2026-12-02

## Status: NO_DOCKER

The Next.js app was not started. There is no `.env.local` with `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and Docker is not available, so login, catalog, and assistant pages cannot be exercised against a real session.

## What unit tests did cover

- `assistant-panel.test.tsx`: the question form renders; support does not see the attach control.
- `nav-items.test.ts`: `/assistant` is in the panel nav for admin, area lead, operator, and support; knowledge stays admin + area lead.
- `citizen-knowledge-send.test.ts`: the citizen send guard rejects an internal document before any media call.

## Still needs a human or a later agent with the stack

1. `/settings/knowledge` as admin and as area lead: area, visibility, use flags, PDF/text, activate, reindex.
2. Area lead choosing “Toda la organización” is rejected by the RPC (`FORBIDDEN`). The select still offers that option.
3. `/assistant` as operator: draft, sources, attach to note/task, and no WhatsApp message on a claimed thread.
4. Support can ask and cannot attach.
5. Citizen WhatsApp dry-run: public summarize/cite text, no internal file, public `citizen_use=attach` only when `send_mode` allows delivery.
