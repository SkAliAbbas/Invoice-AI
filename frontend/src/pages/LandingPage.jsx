import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  ArrowRight,
  CheckCircle2,
  ReceiptText,
  Shield,
  Zap,
  Percent,
  FileText,
  CreditCard,
  Building2,
  LogIn,
  LogOut,
  ChevronRight,
} from 'lucide-react';
import { MICRO_UNITS } from '../utils/microUnitsData';

export default function LandingPage() {
  const { user, logout } = useAuth();

  return (
    <div className="min-h-screen bg-white text-gray-900 font-sans">
      {/* ── Top Navigation Bar ── */}
      <header className="sticky top-0 z-30 border-b border-gray-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
          {/* Brand */}
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white shadow-xs">
              <ReceiptText size={16} />
            </div>
            <div>
              <span className="text-base font-semibold tracking-tight text-gray-900">InvoiceAI</span>
            </div>
          </Link>

          {/* Links */}
          <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-gray-600">
            <a href="#features" className="hover:text-gray-900 transition">Features</a>
            <a href="#micro-units" className="hover:text-gray-900 transition">Manufacturing & MSME</a>
            <a href="#how-it-works" className="hover:text-gray-900 transition">How it Works</a>
            <a href="#pricing" className="hover:text-gray-900 transition">Pricing</a>
          </nav>

          {/* Actions */}
          <div className="flex items-center gap-3">
            {user ? (
              <div className="flex items-center gap-2.5">
                <Link
                  to="/dashboard"
                  className="rounded-md bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-blue-700 transition"
                >
                  Dashboard
                </Link>
                <button
                  onClick={logout}
                  className="flex items-center gap-1 rounded-md border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-50 transition"
                >
                  <LogOut size={13} />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  to="/auth/login"
                  className="rounded-md border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 transition"
                >
                  Sign In
                </Link>
                <Link
                  to="/auth/register"
                  className="flex items-center gap-1 rounded-md bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-blue-700 transition"
                >
                  <span>Get Started</span>
                  <ArrowRight size={13} />
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* ── Hero Section ── */}
      <section className="relative pt-16 pb-20 md:pt-24 md:pb-28 border-b border-gray-100">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 text-center">
          {/* Badge */}
          <div className="inline-flex items-center gap-2 rounded-full border border-gray-200 bg-gray-50 px-3 py-1 text-xs font-medium text-gray-700 mb-6">
            <span className="h-1.5 w-1.5 rounded-full bg-blue-600" />
            <span>Built for Indian MSMEs, Manufacturers & Independent Businesses</span>
          </div>

          {/* Heading */}
          <h1 className="text-3xl font-semibold tracking-tight text-gray-900 sm:text-5xl sm:leading-[1.15]">
            Simple, professional GST invoicing for growing Indian enterprises
          </h1>

          {/* Subheading */}
          <p className="mt-4 max-w-2xl mx-auto text-sm sm:text-base text-gray-600 leading-relaxed">
            Automate Place of Supply determination, CGST, SGST, IGST calculations, HSN/SAC code tracking, and bank remittance details in seconds.
          </p>

          {/* CTA Buttons */}
          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              to="/auth/register"
              className="w-full sm:w-auto flex items-center justify-center gap-2 rounded-md bg-blue-600 px-5 py-2.5 text-sm font-medium text-white shadow-xs hover:bg-blue-700 transition"
            >
              <span>Create Free Account</span>
              <ArrowRight size={15} />
            </Link>
            <Link
              to="/auth/login"
              className="w-full sm:w-auto rounded-md border border-gray-300 bg-white px-5 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 transition"
            >
              Live Demo Sign In
            </Link>
          </div>

          <p className="mt-3 text-xs text-gray-500">
            No credit card required. Free starter tier included.
          </p>

          {/* Preview Card Mockup */}
          <div className="mt-12 rounded-xl border border-gray-200 bg-gray-50/50 p-4 sm:p-6 text-left shadow-xs">
            <div className="rounded-lg border border-gray-200 bg-white p-5 sm:p-6 shadow-xs">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-gray-200 pb-4">
                <div>
                  <span className="text-[11px] font-semibold text-blue-600 tracking-wider uppercase">Tax Invoice</span>
                  <h3 className="text-base font-semibold text-gray-900 mt-0.5">INV-2026-0042</h3>
                  <p className="text-xs text-gray-500 mt-0.5">Issue Date: 12 Oct 2026 • Due: 26 Oct 2026</p>
                </div>
                <div className="text-left sm:text-right">
                  <span className="inline-block rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 border border-emerald-200">
                    Paid
                  </span>
                  <p className="text-lg font-semibold text-gray-900 mt-1">₹1,18,000</p>
                  <p className="text-xs text-gray-500">GST Included</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-4 text-xs border-b border-gray-200">
                <div>
                  <span className="font-semibold text-gray-500 uppercase text-[10px]">Billed By</span>
                  <p className="font-medium text-gray-900 mt-1">TechCraft Solutions Pvt Ltd</p>
                  <p className="text-gray-500 mt-0.5">GSTIN: 27AABCT8819F1Z4 (Maharashtra)</p>
                </div>
                <div>
                  <span className="font-semibold text-gray-500 uppercase text-[10px]">Billed To</span>
                  <p className="font-medium text-gray-900 mt-1">Acme Global Infotech</p>
                  <p className="text-gray-500 mt-0.5">GSTIN: 27AABCA1234F1Z8 • Place of Supply: 27-Maharashtra</p>
                </div>
              </div>

              <div className="py-3 overflow-x-auto text-xs">
                <table className="w-full text-left">
                  <thead className="text-gray-500 border-b border-gray-200 text-[11px]">
                    <tr>
                      <th className="py-2">Item Description</th>
                      <th className="py-2">HSN/SAC</th>
                      <th className="py-2 text-right">Qty</th>
                      <th className="py-2 text-right">Rate</th>
                      <th className="py-2 text-right">Tax (CGST+SGST)</th>
                      <th className="py-2 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 text-gray-800">
                    <tr>
                      <td className="py-2.5 font-medium">Cloud Architecture & ERP Automation</td>
                      <td className="py-2.5 font-mono text-[11px] text-gray-500">998314</td>
                      <td className="py-2.5 text-right">1</td>
                      <td className="py-2.5 text-right">₹1,00,000</td>
                      <td className="py-2.5 text-right text-gray-600">9% + 9% (₹18,000)</td>
                      <td className="py-2.5 text-right font-medium">₹1,18,000</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="mt-2 pt-3 border-t border-gray-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-gray-500">
                <span className="italic">Rupees One Lakh Eighteen Thousand Only</span>
                <span className="text-[11px] text-gray-400">Intrastate Supply (CGST 9% + SGST 9%)</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Specialized MSME Micro-Units Section ── */}
      <section id="micro-units" className="py-16 bg-gray-50/60 border-b border-gray-200">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto">
            <span className="text-xs font-semibold uppercase tracking-wider text-blue-600">
              Industry Workflows
            </span>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-gray-900 sm:text-3xl">
              Manufacturing & Production Micro-Units
            </h2>
            <p className="mt-2 text-xs sm:text-sm text-gray-600">
              Standardized catalogs with verified Indian HSN/SAC codes, UOM, and GST brackets.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {MICRO_UNITS.map((unit) => (
              <div
                key={unit.id}
                className="rounded-lg border border-gray-200 bg-white p-5 shadow-xs transition hover:border-gray-300"
              >
                <div className="flex items-center justify-between">
                  <span className="inline-block rounded bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                    {unit.industryTag}
                  </span>
                  <span className="text-[11px] text-gray-400">{unit.defaultState}</span>
                </div>
                <h3 className="mt-3 text-sm font-semibold text-gray-900">
                  {unit.name}
                </h3>
                <p className="mt-1.5 text-xs text-gray-500 leading-relaxed line-clamp-2">
                  {unit.description}
                </p>
                <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
                  <span className="font-mono text-[11px]">GSTIN: {unit.defaultGstin}</span>
                  <span className="font-medium text-gray-700">{unit.products.length} Products</span>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-8 text-center">
            <Link
              to="/auth/register"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:text-blue-700"
            >
              <span>Test Indian Micro-Unit Account Creation</span>
              <ChevronRight size={14} />
            </Link>
          </div>
        </div>
      </section>

      {/* ── Features Section ── */}
      <section id="features" className="py-16 border-b border-gray-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto">
            <span className="text-xs font-semibold uppercase tracking-wider text-blue-600">
              Core Capabilities
            </span>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-gray-900 sm:text-3xl">
              Everything needed to bill, track, and reconcile
            </h2>
            <p className="mt-2 text-xs sm:text-sm text-gray-600">
              Engineered specifically for Indian regulatory standards under Section 31 and Rule 46 of the CGST Rules.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="rounded-lg border border-gray-200 bg-white p-5 shadow-xs">
              <div className="rounded-md bg-blue-50 p-2 text-blue-600 w-fit">
                <Percent size={18} />
              </div>
              <h3 className="mt-3 text-sm font-semibold text-gray-900">
                Automated Place of Supply
              </h3>
              <p className="mt-1.5 text-xs text-gray-600 leading-relaxed">
                Determines whether supply is Intrastate (CGST + SGST split) or Interstate (IGST 100%) by comparing your state with your client's GSTIN.
              </p>
            </div>

            <div className="rounded-lg border border-gray-200 bg-white p-5 shadow-xs">
              <div className="rounded-md bg-blue-50 p-2 text-blue-600 w-fit">
                <FileText size={18} />
              </div>
              <h3 className="mt-3 text-sm font-semibold text-gray-900">
                HSN / SAC Code Catalog
              </h3>
              <p className="mt-1.5 text-xs text-gray-600 leading-relaxed">
                Maintain standard rates, units of measurement, and official tax brackets (0%, 5%, 12%, 18%, 28%) for instant auto-complete on line items.
              </p>
            </div>

            <div className="rounded-lg border border-gray-200 bg-white p-5 shadow-xs">
              <div className="rounded-md bg-blue-50 p-2 text-blue-600 w-fit">
                <CreditCard size={18} />
              </div>
              <h3 className="mt-3 text-sm font-semibold text-gray-900">
                Bank Remittance & UPI VPA
              </h3>
              <p className="mt-1.5 text-xs text-gray-600 leading-relaxed">
                Print Bank Name, Account Number, IFSC Code, and UPI IDs directly on invoices so clients can pay seamlessly.
              </p>
            </div>

            <div className="rounded-lg border border-gray-200 bg-white p-5 shadow-xs">
              <div className="rounded-md bg-blue-50 p-2 text-blue-600 w-fit">
                <Zap size={18} />
              </div>
              <h3 className="mt-3 text-sm font-semibold text-gray-900">
                Indian Amount to Words
              </h3>
              <p className="mt-1.5 text-xs text-gray-600 leading-relaxed">
                Automatic Lakhs and Crores word translation formatted per legal statutory accounting standards.
              </p>
            </div>

            <div className="rounded-lg border border-gray-200 bg-white p-5 shadow-xs">
              <div className="rounded-md bg-blue-50 p-2 text-blue-600 w-fit">
                <Building2 size={18} />
              </div>
              <h3 className="mt-3 text-sm font-semibold text-gray-900">
                Bulk Excel / CSV Management
              </h3>
              <p className="mt-1.5 text-xs text-gray-600 leading-relaxed">
                Import large inventories and customer lists using standard spreadsheets with automatic column mapping and validation.
              </p>
            </div>

            <div className="rounded-lg border border-gray-200 bg-white p-5 shadow-xs">
              <div className="rounded-md bg-blue-50 p-2 text-blue-600 w-fit">
                <Shield size={18} />
              </div>
              <h3 className="mt-3 text-sm font-semibold text-gray-900">
                Complete Payment Ledger
              </h3>
              <p className="mt-1.5 text-xs text-gray-600 leading-relaxed">
                Record settlements, partial receipts, UTR numbers, and view total outstanding balances in one clean ledger.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── How It Works ── */}
      <section id="how-it-works" className="py-16 border-b border-gray-200 bg-gray-50/60">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto">
            <span className="text-xs font-semibold uppercase tracking-wider text-blue-600">
              Workflow
            </span>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-gray-900 sm:text-3xl">
              Three steps to a compliant invoice
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-xs">
              <span className="font-mono text-xs font-semibold text-blue-600">01</span>
              <h3 className="mt-2 text-sm font-semibold text-gray-900">Select Customer</h3>
              <p className="mt-1 text-xs text-gray-600 leading-relaxed">
                Select your client or input their GSTIN. The system identifies their State and Place of Supply automatically.
              </p>
            </div>

            <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-xs">
              <span className="font-mono text-xs font-semibold text-blue-600">02</span>
              <h3 className="mt-2 text-sm font-semibold text-gray-900">Add Line Items</h3>
              <p className="mt-1 text-xs text-gray-600 leading-relaxed">
                Pick products from your catalog or enter custom line items. Taxes, rates, and totals compute in real-time.
              </p>
            </div>

            <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-xs">
              <span className="font-mono text-xs font-semibold text-blue-600">03</span>
              <h3 className="mt-2 text-sm font-semibold text-gray-900">Issue & Collect</h3>
              <p className="mt-1 text-xs text-gray-600 leading-relaxed">
                Download a clean A4 PDF or send directly. Record customer payments with transaction reference numbers.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── Pricing Section ── */}
      <section id="pricing" className="py-16 bg-white border-b border-gray-200">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto">
            <span className="text-xs font-semibold uppercase tracking-wider text-blue-600">
              Pricing Plans
            </span>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-gray-900 sm:text-3xl">
              Straightforward pricing for every business stage
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-6 max-w-2xl mx-auto">
            {/* Free Tier */}
            <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-xs">
              <h3 className="text-base font-semibold text-gray-900">Starter Free</h3>
              <p className="mt-1 text-xs text-gray-500">For micro-enterprises and single operators</p>
              <div className="mt-4 flex items-baseline gap-1">
                <span className="text-3xl font-semibold text-gray-900">₹0</span>
                <span className="text-xs text-gray-500">/ forever</span>
              </div>
              <ul className="mt-6 space-y-2 text-xs text-gray-600">
                <li className="flex items-center gap-2">
                  <CheckCircle2 size={14} className="text-blue-600 shrink-0" />
                  <span>Up to 50 invoices per month</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 size={14} className="text-blue-600 shrink-0" />
                  <span>GST Place of Supply calculation</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 size={14} className="text-blue-600 shrink-0" />
                  <span>HSN/SAC product catalog</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 size={14} className="text-blue-600 shrink-0" />
                  <span>Excel sheet bulk import</span>
                </li>
              </ul>
              <Link
                to="/auth/register"
                className="mt-6 block w-full rounded-md border border-gray-300 bg-white py-2 text-center text-xs font-medium text-gray-700 hover:bg-gray-50 transition"
              >
                Get Started
              </Link>
            </div>

            {/* Pro Tier */}
            <div className="rounded-lg border-2 border-blue-600 bg-white p-6 shadow-xs relative">
              <span className="absolute -top-2.5 right-4 rounded-full bg-blue-600 px-2.5 py-0.5 text-[10px] font-semibold text-white">
                Recommended
              </span>
              <h3 className="text-base font-semibold text-gray-900">Professional</h3>
              <p className="mt-1 text-xs text-gray-500">For established MSMEs and high-volume billing</p>
              <div className="mt-4 flex items-baseline gap-1">
                <span className="text-3xl font-semibold text-gray-900">₹499</span>
                <span className="text-xs text-gray-500">/ month</span>
              </div>
              <ul className="mt-6 space-y-2 text-xs text-gray-600">
                <li className="flex items-center gap-2">
                  <CheckCircle2 size={14} className="text-blue-600 shrink-0" />
                  <span>Unlimited tax invoices</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 size={14} className="text-blue-600 shrink-0" />
                  <span>Custom invoice templates & logos</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 size={14} className="text-blue-600 shrink-0" />
                  <span>Automated payment reminders via email</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 size={14} className="text-blue-600 shrink-0" />
                  <span>Multi-user access & accountant export</span>
                </li>
              </ul>
              <Link
                to="/auth/register"
                className="mt-6 block w-full rounded-md bg-blue-600 py-2 text-center text-xs font-medium text-white hover:bg-blue-700 shadow-xs transition"
              >
                Start 14-Day Trial
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── Footer ── */}
      <footer className="py-8 bg-gray-50 text-xs text-gray-500">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-gray-700">InvoiceAI</span>
            <span>•</span>
            <span>GST-Compliant Invoicing for Indian Businesses</span>
          </div>
          <div className="flex items-center gap-4">
            <Link to="/auth/login" className="hover:text-gray-700 transition">Sign In</Link>
            <Link to="/auth/register" className="hover:text-gray-700 transition">Create Account</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
