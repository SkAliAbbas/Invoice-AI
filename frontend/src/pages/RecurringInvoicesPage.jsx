import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, Play, Pause, Trash2 } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import SectionCard from '../components/SectionCard';
import { recurringService } from '../services';

const formatMoney = (value) => new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', maximumFractionDigits: 2,
}).format(Number(value) || 0);

export default function RecurringInvoicesPage() {
  const [schedules, setSchedules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const { data } = await recurringService.getAll();
      setSchedules(data.data?.schedules || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load recurring schedules.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const toggle = async (schedule) => {
    try {
      setBusyId(schedule.id);
      await recurringService.update(schedule.id, { is_active: !schedule.is_active });
      setNotice(schedule.is_active ? 'Schedule paused.' : 'Schedule resumed.');
      await load();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not update this schedule.');
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (schedule) => {
    if (!window.confirm(`Delete the recurring schedule “${schedule.name}”? Existing invoices will remain.`)) return;
    try {
      setBusyId(schedule.id);
      await recurringService.delete(schedule.id);
      setNotice('Recurring schedule deleted. Existing invoices were kept.');
      await load();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not delete this schedule.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Recurring invoices" subtitle="Manage scheduled invoices created from an existing invoice." />
      {notice && <div role="status" className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}
      {error && <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      <SectionCard>
        {loading ? <div className="py-12 text-center text-sm text-gray-500">Loading schedules…</div>
          : schedules.length === 0 ? <div className="py-12 text-center">
            <CalendarClock className="mx-auto mb-3 text-blue-600" size={28} />
            <p className="text-sm font-medium text-gray-800">No recurring invoices yet</p>
            <p className="mt-1 text-xs text-gray-500">Open an invoice and choose “Make recurring” to create a schedule.</p>
            <Link to="/invoices" className="mt-3 inline-block text-xs font-medium text-blue-600 hover:text-blue-700">Go to invoices</Link>
          </div> : <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b text-xs text-gray-500"><tr>
                <th className="px-3 py-2 font-medium">Schedule</th><th className="px-3 py-2 font-medium">Customer</th>
                <th className="px-3 py-2 font-medium">Frequency</th><th className="px-3 py-2 font-medium">Next invoice</th>
                <th className="px-3 py-2 font-medium">Template total</th><th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2 text-right font-medium">Actions</th>
              </tr></thead>
              <tbody className="divide-y divide-gray-100">{schedules.map((schedule) => {
                const items = Array.isArray(schedule.template_items) ? schedule.template_items : [];
                const subtotal = items.reduce((sum, item) => sum + Number(item.quantity) * Number(item.unit_price)
                  * (1 + Number(item.gst_rate || 0) / 100), 0);
                return <tr key={schedule.id} className="align-top">
                  <td className="px-3 py-3"><p className="font-medium text-gray-900">{schedule.name}</p>
                    {schedule.last_error && <p className="mt-1 max-w-xs text-xs text-amber-700">{schedule.last_error}</p>}
                    {schedule.last_generated_invoice_id && <Link to={`/invoices/${schedule.last_generated_invoice_id}`} className="mt-1 inline-block text-xs text-blue-600">View last generated invoice</Link>}
                  </td>
                  <td className="px-3 py-3 text-gray-700">{schedule.customer_name}</td>
                  <td className="px-3 py-3 capitalize text-gray-700">{schedule.frequency}</td>
                  <td className="px-3 py-3 text-gray-700">{schedule.next_date}</td>
                  <td className="px-3 py-3 text-gray-900">{formatMoney(subtotal)}</td>
                  <td className="px-3 py-3"><span className={`rounded-full px-2 py-1 text-xs ${schedule.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-600'}`}>{schedule.is_active ? 'Active' : 'Paused'}</span></td>
                  <td className="px-3 py-3"><div className="flex justify-end gap-2">
                    <button disabled={busyId === schedule.id} onClick={() => toggle(schedule)} title={schedule.is_active ? 'Pause schedule' : 'Resume schedule'}
                      className="rounded border border-gray-300 p-2 text-gray-600 hover:bg-gray-50 disabled:opacity-50">
                      {schedule.is_active ? <Pause size={14} /> : <Play size={14} />}
                    </button>
                    <button disabled={busyId === schedule.id} onClick={() => remove(schedule)} title="Delete schedule"
                      className="rounded border border-red-200 p-2 text-red-600 hover:bg-red-50 disabled:opacity-50"><Trash2 size={14} /></button>
                  </div></td>
                </tr>;
              })}</tbody>
            </table>
          </div>}
      </SectionCard>
      <p className="text-xs text-gray-500">A due schedule creates an invoice once per due cycle. Email is sent when SMTP is configured; otherwise the generated invoice remains a draft for review. Missed cycles are skipped to avoid creating a burst of backdated invoices.</p>
    </div>
  );
}
