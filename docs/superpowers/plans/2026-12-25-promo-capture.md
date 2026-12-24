# AOZ Promo Detection Implementation Plan
> Required execution: native implementation; test first.
**Goal:** reliably detect trusted V3 promo posts and privately ask owner before any broadcast.
**Architecture:** parser and source filter; private card callback; protected backend preview and atomic queue; existing worker delivery.
**Spec:** docs/design.md.
## Global constraints
- Immutable group/source ID, only V3; opt-in; no external raw recipient lists.
- No extra schedule, no background polling, no subscriber messages on test.
- Unknown sender, duplicate code, ambiguous code, expired card, non-owner callback: fail closed.
## Tasks
- [ ] Test parser with Chinese example, URL, unmarked rewards, multiple codes, fullwidth colon, spoofed sender/group, anonymous/group sender, text and caption. Implement source gate and code parser.
- [ ] Test owner-only pending card, KV dedupe, rejection, retry-safe state before wiring callback.
- [ ] Test authenticated, scoped Edge preview and atomic queue/start with concurrent duplicates, audience changed, disabled switch, revoked sources, replay. No live message tests.
- [ ] Integrate source allowlist and backend secret, deploy disabled, verify exact revisions, test private card with mock code without approving a real broadcast. Enable only after user and live probe confirmation.
