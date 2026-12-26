# 📋 InvoiceAI — Sprint Notes

> Session-by-session progress log. Update this after every dev session.
> For the full project reference, see `PROJECT_MASTER.md`.

---

## Session 1 — October 12, 2026

### What Was Done
- Full codebase audit (all controllers, pages, services, components)
- Indian market research and competitor analysis
- Identified all critical gaps between current state and desired product
- Created `docs/PROJECT_MASTER.md` — the single source of truth

### Key Findings
- Backend is solid (auth, invoices, customers, payments, dashboard all work)
- Frontend is mostly shells — most pages show dummy/hardcoded data
- AI features are 100% fake — no Gemini integration exists yet
- `created_via_nlp` DB flag exists but is unused

### Decisions Made
1. Target market confirmed: Indian micro-SMEs, freelancers, small service firms
2. Core differentiator: NLP invoice creation ("say it → get an invoice")
3. India-specific moats: WhatsApp sharing + UPI payment links
4. Dashboard data must be real before any demo

### Next Session Goals
- [ ] Wire `DashboardPage.jsx` to call `GET /api/dashboard` — remove all dummyData
- [ ] Build `CreateInvoicePage.jsx` as a real functional form
- [ ] Add Gemini NLP parser endpoint `/api/ai/parse-invoice`
- [ ] Add WhatsApp share button to `InvoiceDetailPage.jsx`

---

## Session 2 — Codebase Cleanup (October 12, 2026)

### What Was Done
- **Deleted `dummyData.js`**: Removed static fake data file `frontend/src/constants/dummyData.js`.
- **Cleaned All Frontend Pages**:
  - `DashboardPage.jsx`: Replaced all dummy mock imports with live `dashboardService.get()` API integration, empty states, and SPA `Link` navigation.
  - `CustomersPage.jsx`: Removed hardcoded dummy customers; added clean empty state ready for `customerService.getAll()`.
  - `InvoicesPage.jsx`: Removed hardcoded invoices; added clean empty state and navigation to `/invoices/new`.
  - `ProductsPage.jsx`: Removed hardcoded products; clean shell ready for catalog API.
  - `PaymentsPage.jsx`: Removed fake payments list; clean payment ledger ready for API.
  - `ReportsPage.jsx`: Removed hardcoded chart data; honest Phase 4 roadmap placeholder.
  - `InvoiceDetailPage.jsx`: Removed hardcoded invoice details; wired to `useParams` for real invoice fetching.
  - `CreateInvoicePage.jsx`: Removed dummy placeholder form; prepared clean shell for Phase 1 form build.
  - `SettingsPage.jsx`: Removed hardcoded fake profile data (`Northstar Studio`, fake GSTIN).
  - `AIPage.jsx`: Removed hardcoded fake chat threads.
- **Cleaned Reusable Components**:
  - `InvoicePreview.jsx`: Replaced hardcoded dummy items (Laptop, Mouse, ₹45,800, fake companies) with dynamic props renderer and currency formatter.
  - `AIWidget.jsx`: Removed hardcoded dummy invoice notifications; added interactive prompt suggestions.
  - `TopNavbar.jsx`: Replaced hardcoded "Welcome back, Maya" with authenticated user context and wired "New Invoice" button.
  - `PDFViewer.jsx`: Removed dummy sample iframe; added clean fallback and external open/download actions.
- **Repository Hygiene**:
  - Added root `.gitignore` to prevent tracking `node_modules`, build outputs (`dist/`), and environment files.
  - Cleaned redundant `.gitkeep` files from non-empty directories.
  - Verified production build (`npm run build`) runs cleanly without errors.

---

## Session 3 — Phase 1 & Zoho GST Standards (October 12, 2026)

### What Was Done
- **Theme Engine Fix**: Resolved Tailwind v3 dark mode conflict with OS media queries by adding `darkMode: 'class'` to `tailwind.config.js`, enabling crisp Light and Dark themes.
- **Zoho Indian Invoicing Benchmark Integrated**:
  - Created [`indiaGst.js`](file:///c:/Users/hp/Desktop/InvoiceAI/frontend/src/utils/indiaGst.js) with master list of all 37 Indian States/UTs & GST State Codes, GST tax slabs (0%, 5%, 12%, 18%, 28%), standard Indian units (`PCS`, `NOS`, `KGS`, `HRS`, `DAYS`, `BOX`, etc.), and pure-JS Indian Number-to-Words converter (`amountToIndianWords`) for CGST Rule 46 compliance.
  - **Auto Place of Supply & Tax Determination**: Automatically compares Seller State and Buyer State. If matching -> Intrastate (CGST 50% + SGST 50%); if differing -> Interstate (IGST 100%), with manual override switch.
  - **HSN/SAC Code Support**: Added `hsn_sac_code` column to `invoice_items` in MySQL database, supported across line item builders, invoice detail views, and PDF generation.
  - **Payment Terms & Due Date Presets**: Added Zoho-style terms selector (`Due on Receipt`, `Net 15`, `Net 30`, `Net 45`, `Net 60`, `Custom`) with dynamic date calculations.
  - **Bank Remittance & UPI Profile**: Added `bank_name`, `account_no`, `ifsc`, and `upi_id` to `users` table and `SettingsPage.jsx`. Details print automatically at the footer of invoices and generated PDFs for direct client payments.
  - **Zoho-Grade Tax Invoice Layout**: Updated both [`InvoicePreview.jsx`](file:///c:/Users/hp/Desktop/InvoiceAI/frontend/src/components/InvoicePreview.jsx) and Puppeteer [`pdf.service.js`](file:///c:/Users/hp/Desktop/InvoiceAI/backend/services/pdf.service.js) to produce formal GST Tax Invoices with "TAX INVOICE" header, Original for Recipient, Place of Supply, itemized HSN/SAC table, amount in words, bank remittance, and authorized signatory blocks.
- **Zero Dummy Data Across All Pages**:
  - Dashboard, Customers, Products, Invoices, Invoice Builder, Invoice Details, Payments Ledger, and Settings all fetch live from MySQL through Express APIs.
  - Verified compilation with `vite build` exiting with 0 errors.

---

## Session 4 — Landing Page & Global Auth Controls (October 12, 2026)

### What Was Done
- **High-Converting Landing Page (`LandingPage.jsx`)**:
  - Built comprehensive public landing page at route `/` highlighting the Indian MSME value proposition.
  - **Hero & Live Visual**: Glassmorphic preview of a genuine Indian Tax Invoice (Place of Supply, HSN codes, IGST/CGST/SGST, amount in words, bank details).
  - **Feature Grid**: Smart Place of Supply, HSN/SAC code catalog, direct UPI/Bank remittance, Lakhs/Crores words converter, 1-click Puppeteer PDF engine, and audit-ready ledger.
  - **3-Step Workflow & Pricing Tiers**: Transparent "Starter Free" and "Growth Pro" plans.
  - **Interactive 1-Click Demo Login**: Allows prospective clients to test-drive the live workspace immediately.
- **Login & Logout Options Implemented Globally**:
  - **Landing Page Header**: Displays "Log In" & "Get Started Free" buttons for guests; dynamically switches to "Dashboard" & "Logout" buttons when authenticated.
  - **Top Navbar (`TopNavbar.jsx`)**: Added user profile pill and dedicated Logout button (`LogOut` icon) in top header and mobile navigation drawer.
  - **Sidebar (`Sidebar.jsx`)**: Added user account footer card displaying user name, business/email, and a one-click Sign Out button.
  - **Auth Navigation**: Added "← Home" links in [`LoginPage.jsx`](file:///c:/Users/hp/Desktop/InvoiceAI/frontend/src/pages/LoginPage.jsx) and [`RegisterPage.jsx`](file:///c:/Users/hp/Desktop/InvoiceAI/frontend/src/pages/RegisterPage.jsx).
- **Verified Bundle**: `vite build` passes with 0 errors.



