# zh-Hans board release checklist (not live)
 
Message rendering and the translation worker can now distinguish the two scripts when given a canonical language ID. The existing stored `zh` remains Traditional. The language is still gated in the browser, and the live board must not send new language IDs until the storage and edge paths below are addressed together.

- `backend/aoz-board/index.ts`: canonicalize explicit script and known region aliases before applying an allowlist; do not collapse via `split(/[-_]/)`. Exercise legacy, explicit script, region and unknown input from Telegram and client requests.
- `backend/sql/aoz_portuguese_language.sql`: prior example of coordinated changes to notice preference, outbox, listing revision, and analytics validation. Inspect the effective functions from migration order; do not replay old migrations. Update storage and all active write/receive validators together, including translation jobs.
- `backend/sql/aoz_board_v09_translation.sql`: normalization must keep both scripts, and the existing cache-key source/target dimensions must remain distinct. Include the additional target in `backend/sql/aoz_board_guarded_record_and_translation_retention.sql`; otherwise live Simplified Chinese cache rows could be marked unused. Keep leases, quotas, content redaction, and authorization unchanged.
- In disposable staging, validate listing languages, cache isolation in both directions, outbox preference and notification text, target script through the selected provider, and all old aliases. Use synthetic fixtures, do not read real listings or send bot messages during development. No frontend release flag until the full app is accepted.
 
Azure documents the two separate language tags in its [language support table](https://learn.microsoft.com/azure/ai-services/Translator/language-support). This branch's worker tests use stubbed providers, and are not a real provider quality acceptance test.
