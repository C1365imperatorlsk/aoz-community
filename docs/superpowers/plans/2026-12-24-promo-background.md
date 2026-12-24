# Background promo implementation plan
Goal: Click send, then close Hub safely; existing AOZ bot sends from an isolated durable Serverless task.
1. Test database claim, start, exact capability, source identity; expired lease becomes uncertain; no double claim, explicit 429 retries. Add additive migration and explicit ownership/actor validation.
2. Test batch worker with fake Telegram API: 100 recipients, 10 concurrency, rate floor, 403 exclusion, 429 delays, timeout/unknown no resend; implement narrow service endpoint and preserve existing report.
3. Test Sauron task wake/continuation with fixtures; only trusted bot sender, no credentials in input or logs. Reuse existing minute tick only for active local work, no idle requests.
4. UI after explicit confirmation calls background start if available; no polling when closed; refresh reports; otherwise continues existing manual mode.
5. Full verification and separated release gate. Verify actual Telegram serverless bot-to-bot capability before enabling; no live test campaign.
