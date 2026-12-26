# InvoiceAI

InvoiceAI is a web app for Indian small businesses to create and manage invoices. It supports GST calculations, customer and product records, payment tracking, recurring invoices, and reports. Optional AI tools can turn text, voice recordings, or invoice images into draft invoice details for review.

## Features

- Create invoices with line items, GST, and downloadable PDFs
- Manage customers and a reusable product and service catalog
- Track payments, outstanding balances, and reminders
- Schedule recurring invoices
- Import products from CSV or Excel
- Extract invoice details from text, voice, and images
- View revenue, invoice, and customer reports

## Technology

- Frontend: React, Vite, Tailwind CSS
- Backend: Node.js, Express
- Database: MySQL
- Optional integrations: Gemini or Groq for AI features, Razorpay for payment links, and SMTP for email

## Run locally

Requirements: Node.js 18+, npm, and MySQL.

Install dependencies from the project root:

```powershell
npm ci --prefix backend
npm ci --prefix frontend
Copy-Item backend\.env.example backend\.env
```

Edit `backend\.env` with your MySQL credentials and unique JWT secrets. Set the backend port to `5001`, which is the API proxy target in `frontend/vite.config.js`. AI, email, and payment-provider credentials are optional unless you use those features.

Create the database tables and sample data:

```powershell
npm run db:migrate
npm run db:seed
```

After pulling schema changes, run `npm run db:migrate` from the project root before starting the backend. The migration uses `DB_NAME` from `backend\.env`.

Start the backend and frontend in separate terminals:

```powershell
# Backend terminal
$env:PORT = "5001"
npm run dev:backend
```

```powershell
# Frontend terminal
npm run dev:frontend
```

Open `http://localhost:3000`. The API health check is at `http://localhost:5001/api/health`.

The `npm run dev` convenience script starts the backend and frontend on ports `5001` and `3001`, and attempts to start an ngrok tunnel. It requires ngrok to be installed.

For more setup details, see [TEAMMATE_SETUP.md](TEAMMATE_SETUP.md).

## Project structure

```text
backend/     Express API, services, database scripts, and tests
frontend/    React application
database/    SQL schema and migration/seed folders
docs/        Project and API documentation
scripts/     Local development scripts
```

Do not commit `backend/.env` or other credentials. Use `backend/.env.example` as a template.
