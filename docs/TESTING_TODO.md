# InvoiceAI Testing Checklist

This checklist reflects the testing completed on **26 December 2026**. A feature being implemented does not mean its real provider or browser workflow has passed end-to-end testing.

## Covered and verified

- [x] Backend unit tests: voice parsing fallback and safe handling when the Groq key is missing.
- [x] Backend unit tests: Razorpay webhook signature validation, captured-payment checks, INR validation, paise conversion, payment balance reconciliation, and schema idempotency constraints.
- [x] HTTP integration checks: health endpoint returns JSON successfully.
- [x] HTTP integration checks: report endpoint requires authentication.
- [x] HTTP integration checks: unknown API route returns the expected JSON 404.
- [x] Read-only system smoke check: authenticated reports endpoint queried the configured local MySQL database and returned 12 monthly rows and 5 aging buckets.
- [x] Frontend production build completed.
- [x] Backend syntax checks completed for the changed server, route/controller, and voice service files.
- [x] Automatic reminder cadence unit coverage: day 1/7/14, delayed scheduler behavior, and sent-slot deduplication.
- [x] Browser workflow in a disposable MySQL database: register, add a customer with blank optional contact fields, add a catalog item, create a GST invoice, record partial and final payments, and verify paid status and dashboard totals.
- [x] Verify invoice and payment dates remain correct in the UI, and generated PDF is served with `application/pdf`.
- [x] Run the migration against a separately named disposable database and verify the required user-profile and invoice-item columns are present.

Latest recorded results: **26 backend tests passed; frontend production build passed; core invoice workflow and PDF delivery passed in the browser**. The original local database was not used for test writes. Vite emitted a bundle-size warning because the generated JavaScript chunk is over 500 kB.

## Implemented, but real workflow QA is still needed

- [ ] Razorpay test checkout: create a link, complete a test payment, and confirm webhook delivery updates the invoice without a manual refresh.
- [ ] Partial payment, remainder payment, duplicate webhook delivery, invalid signature, and delayed webhook scenarios against Razorpay Test Mode.
- [ ] Confirm a capped payment-link batch (for a ₹2,24,000 invoice: ₹99,998.99, ₹99,998.99, then ₹24,002.02) and verify the combined invoice balance after each webhook.
- [ ] Verify rate-limit retries and partial batch recovery against Razorpay Test Mode; one observed batch created four links and was throttled before its fifth link.
- [ ] Send a real invoice email through the configured SMTP provider and verify delivery and rendered content.
- [ ] Send a real payment reminder; verify the balance, email, reminder log entry, and 24-hour duplicate-send guard.
- [ ] Enable automatic reminders in a test environment; verify day 1/7/14 delivery, failed SMTP retry, and no sends for paid/draft invoices.
- [ ] Create a recurring schedule from an invoice, verify the persisted template and tenant ownership, then pause/resume/delete it.
- [ ] Run a due recurring schedule end to end; verify one invoice is generated, the sequence advances, and configured SMTP sends it. Also check behavior when SMTP is missing or delivery fails.
- [ ] Exercise reports, recurring schedules, and broader invoice edge cases in the browser; the core customer, product, invoice, payment, dashboard, and PDF workflow has been checked in an isolated test database.
- [ ] Check voice recording from a real microphone and confirm repeated recordings do not reuse old transcript data.
- [ ] Check OCR against clean scans and varied messy handwriting; record field-level accuracy for customer, item, quantity, unit price, tax, and totals.
- [ ] Check voice transcription and invoice field extraction across target languages, accents, code-switching, noise, pauses, decimals, and GST amounts.
- [ ] Check the UI on supported desktop and mobile viewport sizes, keyboard navigation, and accessible error/loading states.

## Not implemented yet

- [ ] Reminder history/cadence badges in the invoice UI; automatic email scheduler is implemented but needs live SMTP QA.
- [ ] Revenue-by-customer report and any additional accounting export formats beyond the current CSV report.
- [ ] First-run onboarding guide and profile completion prompts.
- [ ] Invoice branding and template customization (logo, colors, terms, and invoice prefix).
- [ ] Full mobile navigation and responsive layout audit.
- [ ] Deployment readiness checks, automated backup/restore verification, and production monitoring.

## Future test work

- [ ] Add isolated automated tests for report calculations, validation boundaries, and error responses.
- [ ] Add database-backed integration tests using a dedicated disposable test database and fixtures; never run destructive tests against user data.
- [ ] Add browser end-to-end tests (for example, Playwright) for login, invoice creation, payment, reports, voice capture, and OCR review.
- [ ] Add payment reconciliation regression tests for duplicate events, out-of-order events, partial payments, and overpayments.
- [ ] Add OCR/voice evaluation fixtures with expected transcripts and structured invoice fields; track field-level accuracy and false-value rates.
- [ ] Add security checks for authentication, tenant isolation, input validation, rate limits, upload handling, and secret exposure.
- [ ] Add performance checks for report queries, invoice lists, file processing, and concurrent API requests.
- [ ] Add CI to run backend tests, frontend build, lint/type checks if introduced, and security/dependency checks on each change.
- [ ] Define acceptance criteria with the team/guide and run a documented user-acceptance session before calling the project release-ready.

## Suggested QA order

1. Finish real payment and webhook verification in Razorpay Test Mode.
2. Verify email and reminder delivery.
3. Run browser workflows with representative test data.
4. Evaluate voice and OCR with a recorded multilingual and handwritten test set.
5. Complete security, mobile, performance, and acceptance checks.

See [voice-testing.md](voice-testing.md) and [razorpay-testing.md](razorpay-testing.md) for detailed manual procedures.
