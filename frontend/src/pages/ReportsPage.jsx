import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Download, RefreshCw } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import SectionCard from '../components/SectionCard';
import { reportsService } from '../services';

const money = (value) => new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', maximumFractionDigits: 2,
}).format(Number(value) || 0);

function ReportsPage() {
  const [year, setYear] = useState(new Date().getFullYear());
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const { data } = await reportsService.getSummary(year);
      setReport(data.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load reports. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [year]);

  useEffect(() => { load(); }, [load]);

  const chartData = useMemo(() => (report?.months || []).map((row) => ({
    ...row,
    tax_total: Number(row.cgst_amount) + Number(row.sgst_amount) + Number(row.igst_amount),
    label: new Date(year, row.month - 1, 1).toLocaleString('en-IN', { month: 'short' }),
  })), [report, year]);

  const exportCsv = () => {
    if (!report) return;
    const rows = [
      ['Month', 'Invoice count', 'Taxable amount', 'CGST', 'SGST', 'IGST', 'Invoiced amount'],
      ...report.months.map((row) => [
        new Date(year, row.month - 1, 1).toLocaleString('en-IN', { month: 'long' }),
        row.invoice_count, row.taxable_amount, row.cgst_amount, row.sgst_amount,
        row.igst_amount, row.invoiced_amount,
      ]),
      [],
      ['Receivables aging', 'Invoice count', 'Amount due'],
      ...report.aging.map((row) => [row.bucket, row.invoice_count, row.amount_due]),
    ];
    const csv = rows.map((row) => row.map((value) => {
      const safe = String(value ?? '').replaceAll('"', '""');
      return `"${safe}"`;
    }).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `invoiceai-report-${year}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  const totalOver30 = (report?.aging || []).filter((row) => row.bucket !== 'current')
    .reduce((sum, row) => sum + Number(row.amount_due || 0), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & Analytics"
        subtitle="Review invoice activity, GST totals, and unpaid balances by age."
        action={<div className="flex items-center gap-2">
          <label htmlFor="report-year" className="sr-only">Report year</label>
          <select id="report-year" value={year} onChange={(event) => setYear(Number(event.target.value))}
            className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700">
            {Array.from({ length: 8 }, (_, index) => new Date().getFullYear() - index)
              .map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
          <button onClick={exportCsv} disabled={!report || loading}
            className="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50">
            <Download size={13} /> Export CSV
          </button>
        </div>}
      />

      {error && <div role="alert" className="flex items-center justify-between rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
        <span>{error}</span><button onClick={load} className="inline-flex items-center gap-1 font-medium"><RefreshCw size={13} /> Retry</button>
      </div>}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {[
          ['Invoices issued', report?.totals.invoice_count ?? '—', `${year} · excludes cancelled`],
          ['GST recorded', report ? money(report.totals.tax_total) : '—', 'CGST + SGST + IGST'],
          ['B2B invoices', report?.totals.b2b_count ?? '—', 'Invoices with customer GSTIN'],
          ['Over 30 days due', report ? money(totalOver30) : '—', 'Outstanding balance aged over 30 days'],
        ].map(([label, value, hint]) => <div key={label} className="rounded-lg border border-gray-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-gray-500">{label}</p>
          <p className="mt-1 text-lg font-semibold text-gray-900">{loading ? 'Loading…' : value}</p>
          <p className="mt-0.5 text-[11px] text-gray-400">{hint}</p>
        </div>)}
      </div>

      <SectionCard title="Monthly invoiced amount and GST">
        {loading ? <div className="py-16 text-center text-sm text-gray-500">Loading report…</div> : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 12, right: 12, left: 12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" tickLine={false} />
                <YAxis tickFormatter={(value) => value >= 100000 ? `₹${(value / 100000).toFixed(1)}L` : `₹${value}`} width={70} />
                <Tooltip formatter={(value, name) => [money(value), name === 'invoiced_amount' ? 'Invoiced' : 'GST']} />
                <Bar dataKey="invoiced_amount" name="invoiced_amount" fill="#2563eb" radius={[3, 3, 0, 0]} />
                <Bar dataKey="tax_total" name="tax_total" fill="#14b8a6" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </SectionCard>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <SectionCard title="Monthly GST summary">
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-xs">
              <thead className="border-b text-gray-500"><tr>{['Month', 'Invoices', 'Taxable', 'CGST', 'SGST', 'IGST', 'Total GST'].map((x) => <th key={x} className="px-2 py-2 font-medium">{x}</th>)}</tr></thead>
              <tbody>{chartData.map((row) => <tr key={row.month} className="border-b last:border-0">
                <td className="px-2 py-2 font-medium">{row.label}</td><td className="px-2 py-2">{row.invoice_count}</td>
                <td className="px-2 py-2">{money(row.taxable_amount)}</td><td className="px-2 py-2">{money(row.cgst_amount)}</td>
                <td className="px-2 py-2">{money(row.sgst_amount)}</td><td className="px-2 py-2">{money(row.igst_amount)}</td>
                <td className="px-2 py-2">{money(Number(row.cgst_amount) + Number(row.sgst_amount) + Number(row.igst_amount))}</td>
              </tr>)}</tbody>
            </table>
          </div>
        </SectionCard>
        <SectionCard title="Outstanding invoice aging">
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b text-xs text-gray-500"><tr><th className="px-2 py-2 font-medium">Due age</th><th className="px-2 py-2 font-medium">Invoices</th><th className="px-2 py-2 font-medium">Balance due</th></tr></thead>
              <tbody>{(report?.aging || []).map((row) => <tr key={row.bucket} className="border-b last:border-0">
                <td className="px-2 py-3">{row.bucket === 'current' ? 'Not overdue' : `${row.bucket} days overdue`}</td>
                <td className="px-2 py-3">{row.invoice_count}</td><td className="px-2 py-3 font-medium">{money(row.amount_due)}</td>
              </tr>)}</tbody>
            </table>
          </div>
          {report && <p className="mt-3 text-xs text-gray-500">Total outstanding: {money(report.totals.outstanding_total)}</p>}
        </SectionCard>
      </div>
    </div>
  );
}

export default ReportsPage;
