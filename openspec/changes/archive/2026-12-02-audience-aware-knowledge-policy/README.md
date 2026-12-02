# Change: audience-aware-knowledge-policy

**Status:** proposed (awaiting human approval before apply)  
**Audience:** programmers + designers  
**Language:** English artifacts; product chat in Spanish

## Read order

1. `proposal.md` — why / what / impact  
2. `design.md` — decisions, layers, flags, risks  
3. `specs/**` — testable requirements  
4. `tasks.md` — implementation checklist  
5. `../../tmp/audience-aware-knowledge-policy-enriched-us.md` — enriched product intent

## One-liner

One municipal document corpus, two audiences: **strict citizen WhatsApp drafts** vs **looser internal panel assistant** that may share files across areas—policy in SQL/app filters, not fine-tuning.

## Designer focus

- Catalog screens: area filters, visibility, citizen_use, internal_use, share-with areas, activate/reindex  
- Assistant panel: ask → draft + sources → attach to note/task (never auto WhatsApp)  
- Composer error when trying to send internal files to citizens  

## Programmer focus

- Migration + `search_knowledge_chunks(..., audience, actor_areas)`  
- Embed + chat LLM clients; `bot_reply` vs `assistant_ask`  
- Leakage guards on outbound  
