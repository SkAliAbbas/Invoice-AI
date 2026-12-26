# 📘 InvoiceAI — Master Project Reference Document
> **Purpose:** This document is the single source of truth for the InvoiceAI project.
> Any AI assistant reading this can immediately understand the full project, its current state,
> what is built, what is broken, what is fake, and what needs to be built next.
> **Last updated:** October 2026

---

## 1. 🎯 THE PROBLEM BEING SOLVED

**Target Market:** Micro and Small businesses (MSMEs) in India — freelancers, small manufacturers,
service providers, traders in Tier 1/2/3 cities.

**Market Size:** ~$67.5B B2B Services sector. ~60M+ MSMEs in India.

**The Pain:**
Micro-SMEs waste 10+ hours per week on invoice management because:
- Enterprise ERP (Tally, Zoho Books) is expensive (₹18,000+/year) and complex
- Excel/WhatsApp screenshots are error-prone and unprofessional
- Manual GST calculations (CGST/SGST/IGST) are confusing and error-prone
- Payment follow-ups are done manually over calls/WhatsApp

**InvoiceAI's Mission:**
> "Tell it what you sold. It creates, sends, and chases payment — while you focus on your business."

The differentiator is: every competitor is a **form**, InvoiceAI should be a **conversation**.

---

## 2. 🏗️ PROJECT ARCHITECTURE

### Monorepo Structure
```
InvoiceAI/
├── backend/          ← Node.js + Express API server
├── frontend/         ← React + Vite + TailwindCSS SPA
├── database/         ← Migration & seed scripts
├── docs/             ← All project documentation (you are here)
└── package.json      ← Root workspace config
```

### Tech Stack
| Layer | Technology |
|---|---|
| Frontend | React 18, Vite, TailwindCSS, React Router v6 |
| UI Components | Lucide React (icons), Framer Motion (animations), Recharts (charts) |
| Backend | Node.js, Express.js 4 |
| Database | MySQL (via mysql2 with connection pooling) |
| Auth | JWT (access token 7d + refresh token 30d) + Google OAuth |
| PDF Generation | Puppeteer (Chromium headless) |
| Email | Nodemailer (SMTP/Gmail) |
| Security | Helmet, CORS, express-rate-limit (100 req/15min) |
| Logging | Morgan (HTTP) + Winston (app logs) |
| File Upload | Multer |

### Running the Project
```bash
# Backend (port 5000)
cd backend && npm run dev

# Frontend (port 5173)
cd frontend && npm run dev

# Database
cd backend && npm run db:migrate
cd backend && npm run db:seed
```

---

## 3. 🌐 BACKEND — Full API Reference

### Base URL
- Development: `http://localhost:5000/api`
- Health check: `GET /api/health`

### Auth Routes (`/api/auth`)
| Method | Endpoint | Description | Auth |
|---|---|---|---|
| POST | `/auth/register` | Register with name, email, password, business_name | No |
| POST | `/auth/login` | Login with email + password | No |
| POST | `/auth/google` | Google OAuth login with id_token | No |
| POST | `/auth/refresh` | Refresh access token | No |
| GET | `/auth/me` | Get current user | ✅ |
| PUT | `/auth/profile` | Update name, business_name, gstin, address, phone | ✅ |
| POST | `/auth/logout` | Logout, clear refresh token | ✅ |

**Token Storage:** `localStorage.accessToken` + `localStorage.refreshToken`
**Token format:** `Authorization: Bearer <accessToken>`
**Auto-refresh:** Yes — `frontend/src/services/api.js` interceptor retries on 401

### Customer Routes (`/api/customers`)
| Method | Endpoint | Description |
|---|---|---|
| GET | `/customers` | List with pagination, search, status filter |
| GET | `/customers/:id` | Single customer with lifetime_value + outstanding |
| POST | `/customers` | Create: name, email, phone, company, gstin, address, city, state, pincode |
| PATCH | `/customers/:id` | Update any field |
| DELETE | `/customers/:id` | Delete (blocked if has invoices — deactivate instead) |

**Customer fields:** `id, user_id, name, email, phone, company, gstin, address, city, state, pincode, notes, status, avg_days_to_pay`

### Product Routes (`/api/products`)
| Method | Endpoint | Description |
|---|---|---|
| GET | `/products` | List with search |
| POST | `/products` | Create with name, description, unit_price, unit, gst_rate |
| PATCH | `/products/:id` | Update |
| DELETE | `/products/:id` | Delete |

### Invoice Routes (`/api/invoices`)
| Method | Endpoint | Description |
|---|---|---|
| GET | `/invoices` | List with status/customer/search/date filters + pagination |
| GET | `/invoices/:id` | Full invoice with items + payments |
| POST | `/invoices` | Create — auto-generates invoice_number (INV-YYYY-0001) |
| PATCH | `/invoices/:id` | Update (blocked if status=paid) |
| PATCH | `/invoices/:id/status` | Change status: draft/sent/cancelled |
| POST | `/invoices/:id/send-email` | Send PDF via email + marks as sent |
| POST | `/invoices/:id/generate-pdf` | Generate PDF via Puppeteer, save to `/generated-pdf/` |
| DELETE | `/invoices/:id` | Delete (blocked if paid) |

**Invoice statuses:** `draft → sent → partial → paid` or `cancelled / overdue`
**GST Logic:** `is_interstate=true` → IGST only. `false` → CGST 50% + SGST 50%
**Important field:** `created_via_nlp` (boolean) — exists in DB but **NOT YET USED**

### Payment Routes (`/api/payments`)
| Method | Endpoint | Description |
|---|---|---|
| GET | `/payments` | List payments, filterable by invoice_id |
| POST | `/payments` | Record payment (amount, date, method, reference_no) |
| DELETE | `/payments/:id` | Reverse a payment (recalculates invoice status) |

**Payment methods:** `bank_transfer, upi, cash, cheque, card`
**Auto-status update:** When `amount_paid >= total_amount` → invoice becomes `paid`
**Also updates:** `customers.avg_days_to_pay` when fully paid

### Dashboard Route (`/api/dashboard`)
| Method | Endpoint | Returns |
|---|---|---|
| GET | `/dashboard` | stats, monthly_revenue (6mo), recent_invoices (5), top_customers (5), status_breakdown |

**Stats include:** total_invoices, total_revenue, total_outstanding, overdue_count, paid_count, today_invoices, today_revenue

---

## 4. 🖥️ FRONTEND — Pages & Components

### Routes (from `App.jsx`)
| Route | Component | Status |
|---|---|---|
| `/auth/login` | LoginPage | ✅ Built |
| `/auth/register` | RegisterPage | ✅ Built |
| `/auth/forgot-password` | ForgotPasswordPage | ✅ Built |
| `/dashboard` | DashboardPage | ⚠️ Uses dummy data |
| `/customers` | CustomersPage | ⚠️ Needs API wiring |
| `/products` | ProductsPage | ⚠️ Needs API wiring |
| `/invoices` | InvoicesPage | ⚠️ Needs API wiring |
| `/invoices/new` | CreateInvoicePage | ❌ Static shell only |
| `/invoices/:id` | InvoiceDetailPage | ❌ Static shell only |
| `/payments` | PaymentsPage | ⚠️ Needs API wiring |
| `/reports` | ReportsPage | ❌ Placeholder only |
| `/ai-assistant` | AIPage | ❌ Fake/static UI |
| `/settings` | SettingsPage | ⚠️ Needs API wiring |

### Components
| Component | Purpose | Notes |
|---|---|---|
| `Sidebar.jsx` | Left nav, collapsible | Dark + light mode, NavLinks |
| `TopNavbar.jsx` | Top header bar | Search, notifications, user menu |
| `SectionCard.jsx` | Reusable card wrapper | title + action slot |
| `PageHeader.jsx` | Page title + subtitle + action button | |
| `AIWidget.jsx` | Dashboard AI suggestions widget | Static suggestions, not wired |
| `InvoicePreview.jsx` | Live invoice preview panel | Static dummy content |
| `PDFViewer.jsx` | Embedded PDF viewer | Shell only |
| `StatCard.jsx` | KPI stat card | Used in dashboard |

### State Management
- **Auth:** `AuthContext` (`frontend/src/context/AuthContext.jsx`) — React Context
- **API calls:** `frontend/src/services/api.js` — Axios with JWT interceptor + auto-refresh
- **Services:** `frontend/src/services/` — separate service files per domain

### Key Patterns
```js
// All API calls go through:
import api from '../services/api';
const { data } = await api.get('/invoices');

// Auth state:
const { user, login, logout } = useAuth();
```

---

## 5. 🗄️ DATABASE SCHEMA

Database: **MySQL**, DB name: `invoiceai`

### Tables

**`users`**
```
id, name, email, password_hash, google_id, avatar_url,
business_name, gstin, address, phone, refresh_token,
is_verified, created_at, updated_at
```

**`customers`**
```
id, user_id, name, email, phone, company, gstin,
address, city, state, pincode, notes, status,
avg_days_to_pay, created_at
```

**`products`**
```
id, user_id, name, description, unit_price, unit, gst_rate,
is_active, created_at
```

**`invoices`**
```
id, user_id, customer_id, invoice_number, invoice_date, due_date,
status (draft/sent/partial/paid/overdue/cancelled),
subtotal, cgst_amount, sgst_amount, igst_amount, total_amount, amount_paid,
is_interstate, notes, terms, pdf_path, created_via_nlp,
created_at, updated_at
```

**`invoice_items`**
```
id, invoice_id, product_id, name, description,
quantity, unit, unit_price, gst_rate, gst_amount,
total_price, sort_order
```

**`invoice_sequences`**
```
user_id, prefix (default: INV), last_number
→ generates: INV-2026-0001, INV-2026-0002...
```

**`payments`**
```
id, invoice_id, user_id, amount, payment_date,
payment_method, reference_no, notes, created_at
```

---

## 6. 🔧 ENVIRONMENT VARIABLES

### Backend (`backend/.env`)
```env
PORT=5000
NODE_ENV=development
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_password
DB_NAME=invoiceai
JWT_SECRET=your_secret
JWT_EXPIRES_IN=7d
JWT_REFRESH_SECRET=your_refresh_secret
JWT_REFRESH_EXPIRES_IN=30d
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
CLIENT_URL=http://localhost:5173
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your_email@gmail.com
SMTP_PASS=your_app_password
EMAIL_FROM=InvoiceAI <your_email@gmail.com>
```

### Frontend (`frontend/.env`)
```env
VITE_API_URL=http://localhost:5000/api
```

---

## 7. 🚨 CRITICAL GAPS (What Is Fake / Broken)

### ❌ GAP 1 — Dashboard uses dummy data (PRIORITY: IMMEDIATE)
**File:** `frontend/src/pages/DashboardPage.jsx` line 8
```js
// CURRENT (WRONG):
import { dashboardStats, revenueData, recentTransactions, aiSuggestions } from '../constants/dummyData';

// FIX: Call GET /api/dashboard on mount, replace all dummy imports
```

### ❌ GAP 2 — CreateInvoicePage is a static shell
**File:** `frontend/src/pages/CreateInvoicePage.jsx`
- Has hardcoded text "Northstar Labs", "Pro Analytics x1", "$3,240"
- No form state, no API calls, no real functionality
- **Needs:** Full form with customer dropdown, line items, GST toggle, submit to POST /api/invoices

### ❌ GAP 3 — InvoiceDetailPage is a static shell
**File:** `frontend/src/pages/InvoiceDetailPage.jsx`
- Hardcoded data, no `useParams()`, doesn't call GET /api/invoices/:id
- **Needs:** Real data fetching, PDF download button, send email button, record payment button

### ❌ GAP 4 — AIPage is 100% fake
**File:** `frontend/src/pages/AIPage.jsx`
- Static chat bubbles with hardcoded "You have 4 overdue invoices totaling $7,840"
- No backend AI endpoint exists
- **Needs:** Real Gemini API integration

### ❌ GAP 5 — created_via_nlp flag exists but nothing uses it
**DB field:** `invoices.created_via_nlp`
- Planned for NLP invoice creation, never implemented
- **Needs:** `/api/ai/parse-invoice` endpoint + frontend NLP input

### ⚠️ GAP 6 — Most list pages are not wired to API
CustomersPage, ProductsPage, InvoicesPage, PaymentsPage — unclear if they
fetch from API or show dummy data. Needs verification and wiring.

---

## 8. 🗺️ DEVELOPMENT PHASES (Master Plan)

> Each phase has a clear goal, list of tasks, files to touch, and a "done" definition.
> Complete Phase 1 fully before moving to Phase 2.

---

### ✅ PHASE 0 — Foundation (DONE)
**Goal:** Establish a working backend + basic frontend shell.
**Status:** Complete

**What was built:**
- [x] Express server with all 6 route groups mounted
- [x] MySQL schema: users, customers, products, invoices, invoice_items, payments, invoice_sequences
- [x] Auth: register, login, Google OAuth, JWT access + refresh tokens
- [x] Invoice CRUD with auto GST calculation (CGST/SGST/IGST)
- [x] Invoice number auto-generation (INV-YYYY-0001)
- [x] PDF generation via Puppeteer (professional Indian GST invoice template)
- [x] Email sending via Nodemailer
- [x] Payment recording with auto invoice status update
- [x] Dashboard analytics SQL queries
- [x] React frontend scaffold with routing, AuthContext, Sidebar, TopNavbar
- [x] Dark-themed dashboard UI (with dummy data)

**Done Definition:** ✅ Server starts, user can register/login, all API endpoints return correct data.

---

### 🔴 PHASE 1 — Make It Real (Priority: NOW)
**Goal:** Replace all dummy/hardcoded frontend data with real API calls.
Every page must show actual data from the database.
**Estimated time:** 3–4 days

#### Task 1.1 — Wire Dashboard to Real API
- **File:** `frontend/src/pages/DashboardPage.jsx`
- **Remove:** `import { dashboardStats, revenueData, recentTransactions, aiSuggestions } from '../constants/dummyData'`
- **Add:** `useEffect` calling `GET /api/dashboard`
- **Map:** `stats` → KPI cards, `monthly_revenue` → AreaChart, `recent_invoices` → table, `top_customers` → right panel
- **Done:** Dashboard shows real numbers from DB

#### Task 1.2 — Build CreateInvoicePage (Full Form)
- **File:** `frontend/src/pages/CreateInvoicePage.jsx`
- **Remove:** All hardcoded text ("Northstar Labs", "$3,240", etc.)
- **Add:**
  - Customer dropdown (fetch from `GET /api/customers`)
  - Product search + add line items
  - Quantity, unit, unit_price inputs per line item
  - GST rate per item + is_interstate toggle
  - Auto-calculated subtotal / CGST / SGST / IGST / total (live preview)
  - Notes + Terms textarea
  - Invoice date + Due date pickers
  - Submit → `POST /api/invoices` → redirect to `/invoices/:id`
- **Done:** User can create a real invoice stored in DB

#### Task 1.3 — Build InvoiceDetailPage
- **File:** `frontend/src/pages/InvoiceDetailPage.jsx`
- **Add:**
  - `useParams()` to get invoice ID
  - Fetch `GET /api/invoices/:id` on mount
  - Display: customer info, dates, line items table, GST breakdown, status badge
  - Action buttons: Download PDF (`POST /api/invoices/:id/generate-pdf`), Send Email (`POST /api/invoices/:id/send-email`), Record Payment
  - Payment history section
  - Status change dropdown
- **Done:** Clicking any invoice shows real data + all actions work

#### Task 1.4 — Wire InvoicesPage (List)
- **File:** `frontend/src/pages/InvoicesPage.jsx`
- **Add:** Fetch `GET /api/invoices` with search, status filter, pagination
- **Done:** Invoice list shows real records, search works

#### Task 1.5 — Wire CustomersPage
- **File:** `frontend/src/pages/CustomersPage.jsx`
- **Add:** Fetch `GET /api/customers`, Create form → `POST /api/customers`, Edit/Delete
- **Done:** Full customer management works

#### Task 1.6 — Wire ProductsPage
- **File:** `frontend/src/pages/ProductsPage.jsx`
- **Add:** Fetch `GET /api/products`, Create form → `POST /api/products`, Edit/Delete
- **Done:** Full product/service catalog works

#### Task 1.7 — Wire PaymentsPage
- **File:** `frontend/src/pages/PaymentsPage.jsx`
- **Add:** Fetch `GET /api/payments`, display payment history with invoice links
- **Done:** Payment ledger shows real transactions

#### Task 1.8 — Wire SettingsPage
- **File:** `frontend/src/pages/SettingsPage.jsx`
- **Add:** Fetch user profile (`GET /api/auth/me`), update form → `PUT /api/auth/profile`
- **Fields:** name, business_name, gstin, address, phone
- **Done:** User can update their business profile

**Phase 1 Done Definition:**
> Zero dummy data visible anywhere. All pages fetch from real API. A new user can
> register → add a customer → create an invoice → generate PDF → send email.

---

### 🟡 PHASE 2 — The AI Moat (Priority: HIGH)
**Goal:** Add the features that make InvoiceAI fundamentally different from every competitor.
**Estimated time:** 4–5 days

#### Task 2.1 — NLP Invoice Parser (Core Differentiator)
**Backend:**
- Install: `npm install @google/generative-ai` in backend
- Create: `backend/routes/ai.routes.js` → mount at `/api/ai`
- Create: `backend/controllers/ai.controller.js`
- Create endpoint: `POST /api/ai/parse-invoice`
  ```
  Input:  { "text": "Invoice to Rahul Enterprises, 3 days consulting at 25000/day, 18% GST" }
  Output: { customer_name, items: [{name, qty, unit_price, gst_rate}], due_days, notes }
  ```
- Gemini prompt should: extract structured fields, handle Indian formats (₹, "per day", "kg", "units")
- Add env var: `GEMINI_API_KEY` in `backend/.env`

**Frontend:**
- Add NLP input bar at top of `CreateInvoicePage.jsx`
- Placeholder: "Describe your invoice in plain English..."
- On submit → call `POST /api/ai/parse-invoice` → auto-fill all form fields
- Set `created_via_nlp: true` in the submit payload
- Done: User types a sentence → form fills itself → user just hits Save

#### Task 2.2 — AI Proactive Insights on Dashboard
**Backend:**
- Create endpoint: `POST /api/ai/insights`
  - Internally fetches dashboard data
  - Sends to Gemini: "Given this business data: [stats], generate 2-3 short actionable insights in English"
  - Returns array of insight strings
- Rate limit: cache insights for 1 hour per user (avoid repeated Gemini calls)

**Frontend:**
- Replace static `AIWidget.jsx` with real API call to `/api/ai/insights`
- Display as dismissible alert cards on dashboard
- Example output: "3 invoices totalling ₹45,000 are overdue 15+ days. Draft reminder emails?"
- Each insight card has an action button (e.g., "Draft Email", "View Invoices")
- Done: Dashboard shows real, personalized AI insights every time user opens it

#### Task 2.3 — WhatsApp Invoice Sharing
**Frontend only (zero backend cost):**
- Add "Share on WhatsApp" button to `InvoiceDetailPage.jsx`
- Generate deep link:
  ```js
  const msg = `Hi ${customerName}, please find Invoice #${invoiceNumber} for ₹${amount}. View/download: ${pdfUrl}`;
  window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`);
  ```
- If Razorpay link exists (Phase 3), include payment link in message
- Done: One tap shares invoice to WhatsApp with PDF link

#### Task 2.4 — Real AI Chat on AIPage
- **File:** `frontend/src/pages/AIPage.jsx`
- Replace static hardcoded chat with real chat interface
- Call `POST /api/ai/chat` with user message + conversation history
- Gemini system prompt includes user's dashboard data as context
- Support questions like: "Which customers owe me money?", "Create invoice for Suresh", "Summarize this month"
- Done: AI assistant can answer real questions about the user's business data

**Phase 2 Done Definition:**
> User can create an invoice by typing a sentence. Dashboard shows personalized AI insights.
> Invoices can be shared to WhatsApp. AI chat answers real business questions.

---

### 🟠 PHASE 3 — Indian Market Features (Priority: HIGH)
**Goal:** Add India-specific features that make this the obvious choice over competitors.
**Estimated time:** 4–5 days

#### Task 3.1 — UPI Payment Link (Razorpay Integration)
**Backend:**
- **Implemented:** `POST /api/invoices/:id/payment-link` creates one active Razorpay installment link at a time.
- **Implemented:** the backend creates all installment links needed for the outstanding balance, with every link capped below ₹99,999 (default ₹99,998.99; configurable lower for account limits). Captured amounts from every link reconcile into the same invoice and unpaid balance remains due.
- **Implemented:** signed Razorpay webhooks record captured payments and reconcile partial/full balances idempotently.

**Frontend:**
- **Implemented:** payment link creation, copy/share, current installment and balance display on `InvoiceDetailPage.jsx`.
- QR code display and embedding the provider link in PDF remain future work.

**Remaining:** verify sequential installment checkout and webhook updates end to end in Razorpay Test Mode.

#### Task 3.2 — Recurring Invoices
**Backend:**
- **Implemented:** `recurring_invoices` table stores a user-owned customer, item template, frequency, next date, due days, and last run result.
  ```sql
  id, user_id, customer_id, template_items (JSON), frequency (weekly/monthly/quarterly),
  next_date, last_generated, is_active, notes, terms, created_at
  ```
- **Implemented:** authenticated `GET/POST/PATCH/DELETE /api/recurring` endpoints.
- **Implemented:** backend scheduler checks due schedules each minute, locks each schedule during invoice creation, reuses the standard GST and invoice-number calculations, then advances the schedule. Missed occurrences are skipped to avoid sending a backlog of invoices at once.
- If SMTP is configured, generated invoices are emailed and marked sent. Without SMTP or after a delivery failure, the generated invoice stays a draft and the schedule shows an error for follow-up.

**Frontend:**
- **Implemented:** "Make recurring" action on invoice details with weekly/monthly/quarterly choices and a first scheduled date.
- **Implemented:** recurring schedule page to review, pause, resume, and delete schedules.

**Remaining:** Run end-to-end schedule, SMTP delivery, and failure-recovery QA with a dedicated test database and mail account.

#### Task 3.3 — Automated Payment Reminders
**Backend:**
- **Manual reminder sending implemented:** `POST /api/invoices/:id/send-reminder` sends a payment reminder email from the invoice detail page and records the attempt in `invoice_reminders`. It prevents repeated sends within 24 hours and rejects draft, cancelled, and fully paid invoices.
- **Implemented:** opt-in background scheduler checks overdue unpaid invoices once per minute when `REMINDER_ENABLED=true` and SMTP credentials are configured.
- **Implemented:** automatic email cadence at overdue days 1, 7, and 14; each cadence slot is stored uniquely per invoice. On downtime, it sends only the latest eligible missed cadence rather than a burst.
- **Implemented:** only issued invoices with an outstanding balance and a customer email are eligible. Failed deliveries can retry after one hour; stale pending sends can be reclaimed after ten minutes.
- **Implemented:** schema and additive migration add a nullable cadence slot while preserving manual reminder records.
- **Configuration:** set `REMINDER_ENABLED=true` in `backend/.env` to enable automatic sends. It defaults to disabled. SMTP credentials are also required.

**Frontend:**
- Manual "Send Reminder" button on `InvoiceDetailPage.jsx` is implemented.
- Automatic scheduler is implemented; reminder history/cadence badges in the UI remain future work.

**Phase 3 Done Definition:**
> User sends invoice with QR code → customer pays UPI → auto-marked paid.
> Retainer clients are billed automatically every month.
> Overdue invoices receive scheduled email reminders when the feature and SMTP are enabled.

---

### 🟢 PHASE 4 — Polish & Growth (Priority: MEDIUM)
**Goal:** Make the product feel premium, fast, and ready for real users.
**Estimated time:** 5–7 days

#### Task 4.1 — Reports Page
- **File:** `frontend/src/pages/ReportsPage.jsx`
- **Implemented:** `GET /api/reports/summary?year=YYYY` returns monthly CGST/SGST/IGST, taxable and invoice totals, B2B invoice count, and outstanding aging buckets.
- Revenue by customer (bar chart)
- Outstanding aging report (0-30 days, 30-60, 60-90, 90+)
- **Implemented:** interactive monthly invoiced/GST chart, GST summary and aging tables, and CSV export in `ReportsPage.jsx`.
- Revenue by customer and separate endpoints are still pending.

#### Task 4.2 — 60-Second Onboarding
- Only collect: Business Name (required), Name, Email, Password
- Everything else (GSTIN, address, logo) deferred to Settings
- Show a "Complete your profile" nudge (non-blocking) after first login
- First-time user sees a quick 3-step guide: Add Customer → Create Invoice → Send

#### Task 4.3 — Invoice Template Customization
- Allow user to upload logo (stored via Multer in `/uploads/`)
- 2-3 color theme choices for PDF (violet, blue, green)
- Custom terms & conditions default text
- Custom invoice prefix (INV → your initials, e.g. RS-2026-0001)

#### Task 4.4 — Mobile Responsiveness Audit
- Test all pages on 375px (iPhone SE) and 390px (iPhone 14) screens
- Fix table overflows (Invoices, Customers)
- Bottom navigation bar for mobile (replace sidebar)
- Touch-friendly button sizes (min 44px tap targets)

#### Task 4.5 — Performance & Production Readiness
- Add Redis or in-memory caching for dashboard queries
- Compress PDF files before serving
- Add database indexes on `invoices.user_id`, `invoices.status`, `invoices.due_date`
- Add `CHANGELOG.md` and `CONTRIBUTING.md`
- Docker compose setup for deployment

**Phase 4 Done Definition:**
> App works perfectly on mobile. Reports page is complete. New user gets value in <60 seconds.
> Production deployment is straightforward.

---

### 🔵 PHASE 5 — Scale & Monetize (Future)
**Goal:** Build the business model and scale features.
**When:** After Phase 4 is complete and first real users onboarded.

| Feature | Description |
|---|---|
| Hindi / Regional UI | Localize for tier-2/3 city users |
| Multi-user / Team | Add team members to one business account |
| Tally Export | Export data as Tally-compatible XML |
| GST Filing Helper | One-click GSTR-1 data export |
| Customer Portal | Customers can view their invoices via a public link |
| Android App | React Native wrapper for key flows |
| Freemium Model | Free: 10 invoices/mo. Pro ₹299/mo: unlimited |
| API Access | Let accountants/ERP systems integrate |

---

## 8b. 📅 PHASE TIMELINE SUMMARY

```
PHASE 0 — Foundation         ████████████████████  ✅ DONE
PHASE 1 — Make It Real       ████████░░░░░░░░░░░░  🔴 NOW (3-4 days)
PHASE 2 — AI Moat            ░░░░░░░░████████░░░░  🟡 Next (4-5 days)
PHASE 3 — India Features     ░░░░░░░░░░░░░░░█████  🟠 Sprint 3 (4-5 days)
PHASE 4 — Polish             ░░░░░░░░░░░░░░░░░███  🟢 Sprint 4 (5-7 days)
PHASE 5 — Scale              ░░░░░░░░░░░░░░░░░░░░  🔵 Future
```

**Total to MVP (Phases 1-3):** ~12-14 days of focused work
**Total to polished product (Phases 1-4):** ~18-21 days

---

## 9. 🇮🇳 INDIAN MARKET CONTEXT

### Why India Specifically
- GST compliance is mandatory → built-in CGST/SGST/IGST = massive advantage
- UPI is #1 payment method (14B transactions/month) → payment links are critical
- WhatsApp is the primary B2B communication tool → sharing invoices via WhatsApp
- 60M+ MSMEs mostly use Excel or WhatsApp screenshots today
- Tier 2/3 cities are underserved by existing apps

### Competition Landscape
| App | Weakness | How InvoiceAI Wins |
|---|---|---|
| Vyapar | No AI, desktop-first, offline only | AI-powered, cloud, NLP creation |
| Zoho Invoice | Complex, expensive ₹500+/mo | Simple, conversational, affordable |
| Tally | ₹18,000/yr, needs training | Free to start, zero training |
| myBillBook | Basic features, no AI | AI insights, payment links |
| ClearTax | GST filing focus, not invoicing | Full invoice lifecycle |

### Positioning
```
                    AI-POWERED
                        │
                        │  ← InvoiceAI (target zone)
                        │
SIMPLE ─────────────────┼───────────────── COMPLEX
                        │
   Vyapar ●             │              ● Tally
   myBillBook ●         │         ● Zoho Books
                        │    ● ClearTax
                        │
                   TRADITIONAL
```
**InvoiceAI owns: Simple + AI-powered — unoccupied blue ocean in India.**

---

## 10. 📁 FILE MAP (Every Important File)

```
backend/
├── server.js                          ← Express setup, middleware, all routes mounted
├── .env / .env.example               ← Environment config
├── config/db.js                      ← MySQL connection pool
├── controllers/
│   ├── auth.controller.js            ← register, login, googleAuth, refresh, getMe, logout
│   ├── customer.controller.js        ← CRUD + outstanding calc
│   ├── product.controller.js         ← CRUD
│   ├── invoice.controller.js         ← CRUD + GST calc + PDF + email + NLP flag
│   ├── payment.controller.js         ← recordPayment, getPayments, deletePayment (reverse)
│   └── dashboard.controller.js       ← stats + monthly revenue + top customers
├── routes/
│   ├── auth.routes.js
│   ├── customer.routes.js
│   ├── product.routes.js
│   ├── invoice.routes.js
│   ├── payment.routes.js
│   └── dashboard.routes.js
├── middleware/
│   ├── auth.js                       ← JWT verify middleware
│   └── errorHandler.js               ← asyncHandler + global error handler
├── services/
│   ├── pdf.service.js                ← Puppeteer PDF generator (professional Indian invoice template)
│   └── email.service.js              ← Nodemailer invoice email sender
├── validators/                       ← express-validator schemas
├── utils/                            ← helper utilities
├── uploads/                          ← uploaded files (e.g. logos)
└── generated-pdf/                    ← generated invoice PDFs (served at /generated-pdf/)

frontend/src/
├── main.jsx                          ← React entry point
├── App.jsx                           ← All routes (protected + guest)
├── context/
│   └── AuthContext.jsx               ← Global auth state (user, login, logout, googleLogin)
├── services/
│   └── api.js                        ← Axios instance with JWT + auto-refresh interceptor
├── components/
│   ├── Sidebar.jsx                   ← Collapsible left nav, dark/light
│   ├── TopNavbar.jsx                 ← Top bar with search, notifications
│   ├── SectionCard.jsx               ← Card wrapper (title + action slot)
│   ├── PageHeader.jsx                ← Page title + subtitle + action button
│   ├── AIWidget.jsx                  ← Static AI suggestions widget (not wired)
│   ├── InvoicePreview.jsx            ← Static invoice preview (not wired)
│   ├── PDFViewer.jsx                 ← PDF embed (shell)
│   └── StatCard.jsx                  ← KPI stat card
├── pages/
│   ├── DashboardPage.jsx             ← ⚠️ Uses dummyData — needs /api/dashboard wiring
│   ├── CreateInvoicePage.jsx         ← ❌ Static shell — needs full form
│   ├── InvoiceDetailPage.jsx         ← ❌ Static shell — needs real data fetch
│   ├── InvoicesPage.jsx              ← ⚠️ Needs API wiring
│   ├── CustomersPage.jsx             ← ⚠️ Needs API wiring
│   ├── ProductsPage.jsx              ← ⚠️ Needs API wiring
│   ├── PaymentsPage.jsx              ← ⚠️ Needs API wiring
│   ├── AIPage.jsx                    ← ❌ Fake chat UI — needs Gemini integration
│   ├── ReportsPage.jsx               ← ❌ Placeholder
│   ├── SettingsPage.jsx              ← ⚠️ Needs profile update wiring
│   ├── LoginPage.jsx                 ← ✅ Works
│   ├── RegisterPage.jsx              ← ✅ Works
│   ├── ForgotPasswordPage.jsx        ← ✅ Built (email reset flow)
│   └── NotFoundPage.jsx              ← ✅ Works
├── layouts/
│   └── MainLayout.jsx                ← Sidebar + TopNavbar + Outlet wrapper
├── constants/
│   ├── dummyData.js                  ← REMOVE THIS — replace with real API calls
│   └── navigation.js                 ← Sidebar nav items config
├── hooks/                            ← Custom React hooks
├── routes/                           ← Route guard components
├── styles/                           ← Global CSS
└── utils/                            ← Frontend utilities
```

---

## 11. 💡 QUICK GUIDE FOR AI ASSISTANTS

If you are an AI reading this to help the developer — here's the fastest way to orient:

### "What should I build next?"
→ See **Section 8** (Roadmap). Start with Sprint 1 gaps.

### "I need to add an API endpoint"
→ Follow the pattern in `backend/controllers/invoice.controller.js`
→ Use `asyncHandler` wrapper from `middleware/errorHandler.js`
→ All queries use `pool` from `config/db.js`
→ Register route in `backend/routes/` and mount in `server.js`

### "I need to build a frontend page"
→ Create in `frontend/src/pages/`
→ Use `SectionCard` and `PageHeader` components
→ Import `api` from `../services/api.js` for all API calls
→ Register route in `App.jsx`

### "How does auth work?"
→ Backend: JWT middleware in `middleware/auth.js` — reads `Authorization: Bearer <token>`
→ Frontend: `AuthContext.jsx` stores user, `api.js` auto-attaches token and refreshes on 401
→ Use `const { user } = useAuth()` in any component

### "What's the GST calculation logic?"
→ See `recalcTotals()` in `backend/controllers/invoice.controller.js` lines 35-70
→ `is_interstate=true` → full GST goes to IGST
→ `is_interstate=false` → GST split 50% CGST + 50% SGST

### "How do I add AI features?"
→ Use Google Gemini API (google-generative-ai package)
→ Create `/api/ai/` route group in backend
→ The `created_via_nlp` field on invoices is the DB hook for NLP invoice creation
→ See Section 8, Sprint 2 for detailed feature specs

### "What is fake/dummy that looks real?"
→ DashboardPage — all numbers are from `dummyData.js`, not the DB
→ AIPage — chat messages are hardcoded strings
→ CreateInvoicePage — "Northstar Labs" is hardcoded, no real form state
→ InvoiceDetailPage — all data is hardcoded, no API call

---

## 12. 🗓️ SPRINT NOTES

> See `docs/sprint-notes.md` for session-by-session progress.

### Session 1 (Oct 12, 2026)
- Completed full project audit
- Identified all gaps (Sections 7 above)
- Defined Indian market strategy and differentiation
- Created this master document
- **Decided next priority:** Wire DashboardPage to real API → Build CreateInvoicePage → Build NLP parser

---

*This document should be updated at the end of every development session.*
*When starting a new conversation with an AI, share this file first.*
