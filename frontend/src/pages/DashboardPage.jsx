import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Users, FileText, CreditCard, BarChart2 } from 'lucide-react';
import { AreaChart, Area, CartesianGrid, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import SectionCard from '../components/SectionCard';
import AIWidget from '../components/AIWidget';
import { dashboardService } from '../services';

// ─── Clean SaaS KPI Card ───────────────────────────────────────
const KPI = ({ title, value, change, icon: Icon }) => (
  <div className="rounded-lg border border-gray-200 bg-white p-5 shadow-xs">
    <div className="flex items-start justify-between">
      <div>
        <p className="text-xs font-medium text-gray-500">{title}</p>
        <p className="mt-1.5 text-2xl font-semibold text-gray-900 tracking-tight">{value ?? '—'}</p>
      </div>
      {Icon && (
        <div className="rounded-md bg-blue-50 p-2 text-blue-600">
          <Icon size={16} />
        </div>
      )}
    </div>
    {change && (
      <div
        className={`mt-3 text-xs font-medium ${
          change.startsWith('+') ? 'text-emerald-600' : 'text-rose-600'
        }`}
      >
        {change}
      </div>
    )}
  </div>
);

// ─── Subtle Status Badge ───────────────────────────────────────
const StatusBadge = ({ status }) => {
  const styles = {
    paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    partial: 'bg-amber-50 text-amber-700 border-amber-200',
    overdue: 'bg-rose-50 text-rose-700 border-rose-200',
    sent: 'bg-blue-50 text-blue-700 border-blue-200',
    draft: 'bg-gray-50 text-gray-600 border-gray-200',
  };
  return (
    <span className={`inline-block px-2 py-0.5 rounded text-[11px] font-medium border capitalize ${styles[status] || styles.draft}`}>
      {status}
    </span>
  );
};

// ─── Skeleton Loading ──────────────────────────────────────────
const Skeleton = ({ className = '' }) => (
  <div className={`animate-pulse rounded-md bg-gray-200/70 ${className}`} />
);

export default function DashboardPage() {
  const [stats, setStats]           = useState(null);
  const [monthlyRevenue, setMonthly] = useState([]);
  const [recentInvoices, setRecent]  = useState([]);
  const [topCustomers, setTopCust]   = useState([]);
  const [loading, setLoading]        = useState(true);
  const [error, setError]            = useState(null);

  useEffect(() => {
    dashboardService.get()
      .then(({ data }) => {
        const payload = data.data || data;
        setStats(payload.stats || null);
        setMonthly(payload.monthly_revenue || []);
        setRecent(payload.recent_invoices || []);
        setTopCust(payload.top_customers || []);
      })
      .catch((err) => {
        setError(err.response?.data?.message || 'Connect to backend to view live metrics');
      })
      .finally(() => setLoading(false));
  }, []);

  const fmt = (n) =>
    new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n || 0);

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          Note: {error}
        </div>
      )}

      {/* ── KPI Cards ── */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24" />)
        ) : (
          <>
            <KPI title="Today's Revenue" value={fmt(stats?.today_revenue)} icon={BarChart2} />
            <KPI title="Total Revenue" value={fmt(stats?.total_revenue)} icon={BarChart2} />
            <KPI title="Outstanding Balance" value={fmt(stats?.total_outstanding)} icon={CreditCard} />
            <KPI title="Total Invoices" value={stats?.total_invoices ?? 0} icon={FileText} />
          </>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* ── Left Column: Revenue Trend + Recent Invoices ── */}
        <div className="lg:col-span-2 space-y-6">
          {/* Revenue Trend */}
          <SectionCard title="Revenue Trend" action={<span className="text-xs text-gray-500">Last 6 months</span>}>
            <div className="h-64 w-full pt-2">
              {loading ? (
                <Skeleton className="h-full w-full" />
              ) : monthlyRevenue.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <p className="text-xs text-gray-500">No revenue data recorded yet.</p>
                  <p className="mt-1 text-[11px] text-gray-400">Revenue figures will graph automatically as invoices are issued.</p>
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={monthlyRevenue}>
                    <defs>
                      <linearGradient id="chartGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#2563eb" stopOpacity={0.2} />
                        <stop offset="95%" stopColor="#2563eb" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                    <XAxis
                      dataKey="month"
                      stroke="#9ca3af"
                      fontSize={11}
                      tickLine={false}
                      axisLine={{ stroke: '#e5e7eb' }}
                    />
                    <YAxis
                      stroke="#9ca3af"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}k`}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#ffffff',
                        borderColor: '#e5e7eb',
                        borderRadius: '0.375rem',
                        fontSize: '12px',
                        boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
                      }}
                      itemStyle={{ color: '#2563eb' }}
                      formatter={(v) => fmt(v)}
                    />
                    <Area type="monotone" dataKey="revenue" stroke="#2563eb" strokeWidth={2} fill="url(#chartGradient)" />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </SectionCard>

          {/* Recent Invoices */}
          <SectionCard
            title="Recent Invoices"
            action={
              <Link to="/invoices" className="text-xs font-medium text-blue-600 hover:underline">
                View All
              </Link>
            }
          >
            <div className="overflow-x-auto">
              {loading ? (
                <div className="space-y-2 py-2">
                  {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-10" />)}
                </div>
              ) : recentInvoices.length === 0 ? (
                <div className="py-8 text-center">
                  <p className="text-xs text-gray-500">No invoices generated yet.</p>
                  <Link to="/invoices/new" className="mt-1.5 inline-block text-xs font-medium text-blue-600 hover:underline">
                    Create first invoice
                  </Link>
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-gray-200 text-gray-500 text-[11px] font-medium">
                    <tr>
                      <th className="py-2.5 px-3">Invoice</th>
                      <th className="py-2.5 px-3">Customer</th>
                      <th className="py-2.5 px-3">Amount</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Due Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {recentInvoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-gray-50/60 transition">
                        <td className="py-2.5 px-3 font-medium text-gray-900">
                          <Link to={`/invoices/${inv.id}`} className="hover:text-blue-600">
                            {inv.invoice_number}
                          </Link>
                        </td>
                        <td className="py-2.5 px-3 text-gray-700">{inv.customer_name}</td>
                        <td className="py-2.5 px-3 font-medium text-gray-900">{fmt(inv.total_amount)}</td>
                        <td className="py-2.5 px-3"><StatusBadge status={inv.status} /></td>
                        <td className="py-2.5 px-3 text-gray-500">{inv.due_date?.slice(0, 10)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </SectionCard>
        </div>

        {/* ── Right Column: AI Insights + Quick Actions + Top Customers ── */}
        <div className="space-y-6">
          <AIWidget />

          {/* Quick Actions */}
          <SectionCard title="Quick Actions">
            <div className="grid grid-cols-1 gap-2">
              {[
                { label: 'Create Invoice', to: '/invoices/new', icon: FileText },
                { label: 'Manage Customers', to: '/customers', icon: Users },
                { label: 'Record Payment', to: '/payments', icon: CreditCard },
                { label: 'Catalog & Items', to: '/products', icon: BarChart2 },
              ].map(({ label, to, icon: Icon }) => (
                <Link
                  key={label}
                  to={to}
                  className="flex items-center gap-2.5 rounded-md border border-gray-200 bg-white p-2.5 text-xs font-medium text-gray-700 transition hover:border-gray-300 hover:bg-gray-50"
                >
                  <div className="rounded p-1.5 bg-gray-50 text-gray-600">
                    <Icon size={14} />
                  </div>
                  <span>{label}</span>
                </Link>
              ))}
            </div>
          </SectionCard>

          {/* Top Customers */}
          <SectionCard
            title="Top Customers"
            action={
              <Link to="/customers" className="text-xs font-medium text-blue-600 hover:underline">
                View All
              </Link>
            }
          >
            {loading ? (
              <div className="space-y-2 py-2">
                {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-10" />)}
              </div>
            ) : topCustomers.length === 0 ? (
              <p className="py-4 text-center text-xs text-gray-500">No customer history recorded yet.</p>
            ) : (
              <div className="divide-y divide-gray-100">
                {topCustomers.map((c, i) => (
                  <div key={i} className="flex items-center justify-between py-2 text-xs">
                    <div>
                      <p className="font-medium text-gray-900">{c.name}</p>
                      <p className="text-[10px] text-gray-400">{c.total_invoices || 0} invoices</p>
                    </div>
                    <span className="font-medium text-gray-900">{fmt(c.total_billed)}</span>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
