# InvoiceAI teammate setup

Use this guide to run the project locally for the review from VS Code. Each teammate needs their own Node.js and MySQL installation and their own local environment file.

## Requirements

- Node.js 18 or newer with npm
- MySQL Server running locally
- Git, or a shared copy of this project folder

## 1. Install dependencies

In VS Code, choose **File → Open Folder...** and open the `InvoiceAI` project folder. Open the integrated terminal with **Terminal → New Terminal**. Confirm the terminal is at the project root (the folder containing the root `package.json`), then run:

```powershell
npm ci --prefix backend
npm ci --prefix frontend
```

## 2. Configure the backend

Copy the example environment file and edit the copy:

```powershell
Copy-Item backend\.env.example backend\.env
notepad backend\.env
```

Set `DB_USER` and `DB_PASSWORD` to the local MySQL account. Keep `DB_HOST=localhost`, `DB_PORT=3306`, and `DB_NAME=invoiceai` if using the local defaults. Set unique, non-empty values for `JWT_SECRET` and `JWT_REFRESH_SECRET`.
Set `PORT=5001` so the backend matches the API proxy target in `frontend/vite.config.js`.

For AI features, add `GEMINI_API_KEY=your_key` to `backend\.env`. AI functions need this key and internet access. Email sending also needs working SMTP settings. Google OAuth is optional for the demo; the email/password login is sufficient.

To create and collect Razorpay payment links, add your Razorpay **Test Mode** values to `backend\.env`:

```env
RAZORPAY_KEY_ID=rzp_test_...
RAZORPAY_KEY_SECRET=...
RAZORPAY_WEBHOOK_SECRET=...
```

Payment link creation needs the test key ID and secret. Automatic payment reconciliation also needs a Razorpay test webhook configured to send `payment_link.paid` and `payment_link.partially_paid` to `https://<public-https-host>/api/webhooks/razorpay`. A normal local `localhost` URL cannot receive Razorpay webhooks; use a trusted HTTPS development tunnel for end-to-end webhook testing. See `docs/razorpay-testing.md`.

Do not share or commit `backend\.env`. Share `.env.example` only; each teammate should provide their own secrets.

## 3. Create the database and demo data

With MySQL running and the backend settings saved:

```powershell
npm run db:migrate
npm run db:seed
```

The seed script creates a demo account and sample customers, products, invoices, and a payment if they are not already present. Demo login:

- Email: `demo@invoiceai.com`
- Password: `Demo@12345`

Use this shared demo account only in the local review database.

## 4. Start the app in VS Code

Open two integrated terminals using **Terminal → New Terminal**. Keep both terminals at the project root.

Terminal 1, backend:

```powershell
$env:PORT = "5001"
npm run dev:backend
```

Terminal 2, frontend:

```powershell
npm run dev:frontend
```

Open **http://localhost:3000**. The API runs on **http://localhost:5001**; check **http://localhost:5001/api/health** to confirm it is responding.

Leave both VS Code terminals running during the review. Stop each server afterward with **Ctrl+C** in its terminal.

## Troubleshooting

- **Database connection error:** Start MySQL and verify `DB_USER`, `DB_PASSWORD`, and `DB_PORT` in `backend\.env`; rerun migration and seed.
- **Port already in use:** Stop the other process using port 3000 or 5001 before starting the app.
- **AI extraction/parser fails:** Check `GEMINI_API_KEY` and internet access. The rest of the app can be demoed without AI.
- **Email fails:** SMTP is optional; demo invoice creation, PDF, WhatsApp sharing, and payment recording instead.
- **PDF generation fails:** Ensure backend dependencies installed successfully and retry. Generated PDFs are stored locally and are not automatically included in a shared source folder.

## Recommended review demo

Log in with the demo account, show the dashboard, create or open an invoice, show GST breakdown and PDF, then record a payment and show the updated invoice balance/status. If AI or SMTP credentials are unavailable, state that clearly and use the standard form/PDF/payment flow.

## Important project status note

The frontend production build succeeds, but a successful build does not verify the local MySQL connection or external AI/email services. Teammates should follow the setup above and confirm the main demo path on their own laptop before the review.
