# Razorpay payment-link testing

## Configuration

Use Razorpay **Test Mode** credentials only. Put these values in `backend/.env`:

```env
RAZORPAY_KEY_ID=rzp_test_...
RAZORPAY_KEY_SECRET=...
RAZORPAY_WEBHOOK_SECRET=...
RAZORPAY_MAX_PAYMENT_AMOUNT=99998.99
```

Restart the backend after editing `.env`. Do not commit or share this file.
`RAZORPAY_MAX_PAYMENT_AMOUNT` is the per-link cap in rupees. InvoiceAI caps each link below ₹99,999 (default ₹99,998.99), even if a higher value is configured. If Razorpay rejects that amount as above the account limit, InvoiceAI halves the chunk and retries, then uses the smaller accepted size for the remaining links. If Razorpay rate-limits the batch, the API retries with exponential backoff and honors `Retry-After`. It creates multiple links for the whole outstanding balance. Captured payments from all links are combined on the same invoice; unpaid amounts remain due. For example, a ₹2,24,000 invoice at the default cap creates three links; if the account limit is about ₹50,000, it creates more smaller links.

Run `npm run db:migrate` after pulling the feature. The schema migration creates the new `invoice_payment_links` and `payment_provider_events` tables without changing existing invoice/payment tables.

## Manual flow

1. Start MySQL and the app, then sign in.
2. Open an unpaid invoice and click **Generate payment link**.
3. Copy the link or share it through WhatsApp. The invoice amount is calculated by the server from the current outstanding balance.
4. Complete a test payment using Razorpay test mode.
5. Refresh the invoice. A valid signed webhook should add a payment record and update the invoice balance/status. Repeat with a partial payment, then pay the remainder.

## Webhook setup

In Razorpay Test Mode, create a webhook pointed at:

```text
https://<public-https-host>/api/webhooks/razorpay
```

Subscribe to `payment_link.paid` and `payment_link.partially_paid`. Set a webhook secret, then put the same value in `RAZORPAY_WEBHOOK_SECRET`. Webhook signatures are checked against the raw request body. Repeated event IDs and payment IDs are protected by unique database keys.

Razorpay requires a publicly reachable HTTPS endpoint for webhook delivery. Use a trusted HTTPS tunnel only in development. The local endpoint itself is not reachable at `localhost` from Razorpay.

## Troubleshooting amount limits

If Razorpay returns an error such as `amount exceeds maximum amount allowed`, it rejected the invoice's current balance under the account's per-transaction limit. Check **Account & Settings → Transaction Limits** in Razorpay Dashboard or contact Razorpay to request an increase. The allowed maximum depends on the business category. InvoiceAI now reports this as a clear account-limit message and does not create a local payment-link record when Razorpay rejects the request.

## Automated checks

From the project root:

```powershell
npm --prefix backend test
npm run build
```

The backend tests cover raw-body signature checks, captured and uncaptured events, INR validation, currency conversion to paise, reconciliation balance calculations, and schema idempotency keys. They do not make live Razorpay requests or exercise a real MySQL transaction. Complete the manual test above before describing webhook reconciliation as end-to-end verified.
