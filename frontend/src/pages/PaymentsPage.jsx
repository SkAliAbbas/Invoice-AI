import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Plus, CreditCard, AlertCircle, X } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import SectionCard from '../components/SectionCard';
import { paymentService, invoiceService } from '../services';

export default function PaymentsPage() {
  const [payments, setPayments] = useState([]);
  const [unpaidInvoices, setUnpaidInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalLoading, setModalLoading] = useState(false);
  const [modalError, setModalError] = useState('');

  const [selectedInvoiceId, setSelectedInvoiceId] = useState('');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('bank_transfer');
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [referenceNo, setReferenceNo] = useState('');
  const [paymentNotes, setPaymentNotes] = useState('');

  const fetchPayments = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const { data } = await paymentService.getAll();
      setPayments(data.data?.payments || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load payments ledger');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchUnpaidInvoices = useCallback(async () => {
    try {
      const { data } = await invoiceService.getAll();
      const all = data.data?.invoices || [];
      const pending = all.filter((inv) => inv.status !== 'paid' && inv.status !== 'cancelled');
      setUnpaidInvoices(pending);
      if (pending.length > 0 && !selectedInvoiceId) {
        setSelectedInvoiceId(pending[0].id);
        const due = parseFloat(pending[0].total_amount) - parseFloat(pending[0].amount_paid);
        setPaymentAmount(due > 0 ? due.toFixed(2) : '');
      }
    } catch {
      // Non-critical
    }
  }, [selectedInvoiceId]);

  useEffect(() => {
    fetchPayments();
    fetchUnpaidInvoices();
  }, [fetchPayments, fetchUnpaidInvoices]);

  const handleSelectInvoice = (id) => {
    setSelectedInvoiceId(id);
    const inv = unpaidInvoices.find((i) => String(i.id) === String(id));
    if (inv) {
      const due = parseFloat(inv.total_amount) - parseFloat(inv.amount_paid);
      setPaymentAmount(due > 0 ? due.toFixed(2) : '');
    }
  };

  const handleRecordPayment = async (e) => {
    e.preventDefault();
    if (!selectedInvoiceId || !paymentAmount || parseFloat(paymentAmount) <= 0) {
      setModalError('Please choose an invoice and valid payment amount.');
      return;
    }

    try {
      setModalLoading(true);
      setModalError('');
      await paymentService.record({
        invoice_id: selectedInvoiceId,
        amount: parseFloat(paymentAmount),
        payment_date: paymentDate,
        payment_method: paymentMethod,
        reference_no: referenceNo || null,
        notes: paymentNotes || null,
      });

      setIsModalOpen(false);
      fetchPayments();
      fetchUnpaidInvoices();
    } catch (err) {
      setModalError(err.response?.data?.message || 'Failed to record payment');
    } finally {
      setModalLoading(false);
    }
  };

  const fmt = (n) =>
    new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(n || 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payments Ledger"
        subtitle="Track incoming settlements, bank transfers, and payment receipts."
        action={
          <button
            onClick={() => setIsModalOpen(true)}
            disabled={unpaidInvoices.length === 0}
            className="flex items-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-2 text-xs font-medium text-white shadow-xs transition hover:bg-blue-700 disabled:opacity-50"
          >
            <Plus size={14} />
            <span>Record Payment</span>
          </button>
        }
      />

      <SectionCard title="Receipts">
        {error && (
          <div className="mb-4 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-700">
            {error}
          </div>
        )}

        <div className="overflow-x-auto">
          {loading ? (
            <div className="space-y-2 py-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-10 animate-pulse rounded bg-gray-100" />
              ))}
            </div>
          ) : payments.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-xs text-gray-500">
                No payment receipts recorded yet.
              </p>
              {unpaidInvoices.length > 0 && (
                <button
                  onClick={() => setIsModalOpen(true)}
                  className="mt-3 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-blue-700"
                >
                  Record First Payment
                </button>
              )}
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-gray-200 text-gray-500 text-[11px] font-medium">
                <tr>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Invoice Number</th>
                  <th className="py-2.5 px-3">Customer</th>
                  <th className="py-2.5 px-3">Method</th>
                  <th className="py-2.5 px-3">Reference / UTR</th>
                  <th className="py-2.5 px-3 text-right">Amount Received</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {payments.map((p) => (
                  <tr key={p.id} className="hover:bg-gray-50/60 transition">
                    <td className="py-3 px-3 text-gray-600">
                      {p.payment_date?.slice(0, 10)}
                    </td>
                    <td className="py-3 px-3 font-medium text-gray-900">
                      <Link
                        to={`/invoices/${p.invoice_id}`}
                        className="text-blue-600 hover:underline font-mono"
                      >
                        {p.invoice_number || `INV #${p.invoice_id}`}
                      </Link>
                    </td>
                    <td className="py-3 px-3 text-gray-800">
                      {p.customer_name}
                    </td>
                    <td className="py-3 px-3">
                      <span className="inline-block rounded border border-gray-200 bg-gray-50 px-2 py-0.5 text-[11px] font-medium capitalize text-gray-700">
                        {p.payment_method?.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] text-gray-500">
                      {p.reference_no || '—'}
                    </td>
                    <td className="py-3 px-3 text-right font-medium text-emerald-600">
                      {fmt(p.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </SectionCard>

      {/* Record Payment Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/40 p-4">
          <div className="w-full max-w-md rounded-lg border border-gray-200 bg-white p-6 shadow-md">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <h2 className="text-sm font-semibold text-gray-900">Record Payment</h2>
              <button
                onClick={() => setIsModalOpen(false)}
                className="rounded p-1 text-gray-400 hover:text-gray-600"
              >
                <X size={15} />
              </button>
            </div>

            {modalError && (
              <div className="mt-3 flex items-center gap-1.5 rounded-md border border-red-200 bg-red-50 p-2 text-xs text-red-700">
                <AlertCircle size={13} />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleRecordPayment} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block font-medium text-gray-700 mb-1">
                  Select Unpaid Invoice *
                </label>
                <select
                  value={selectedInvoiceId}
                  onChange={(e) => handleSelectInvoice(e.target.value)}
                  className="w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 outline-none focus:border-blue-500"
                  required
                >
                  {unpaidInvoices.map((inv) => {
                    const due = parseFloat(inv.total_amount) - parseFloat(inv.amount_paid);
                    return (
                      <option key={inv.id} value={inv.id}>
                        {inv.invoice_number} — {inv.customer_name} (Due: {fmt(due)})
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="block font-medium text-gray-700 mb-1">
                  Amount Received (₹) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={paymentAmount}
                  onChange={(e) => setPaymentAmount(e.target.value)}
                  className="w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 outline-none focus:border-blue-500"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-gray-700 mb-1">
                    Method
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 outline-none focus:border-blue-500"
                  >
                    <option value="bank_transfer">Bank Transfer (NEFT/RTGS)</option>
                    <option value="upi">UPI</option>
                    <option value="cheque">Cheque</option>
                    <option value="cash">Cash</option>
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-gray-700 mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    className="w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 outline-none focus:border-blue-500"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-gray-700 mb-1">
                  Transaction / UTR Reference
                </label>
                <input
                  type="text"
                  value={referenceNo}
                  onChange={(e) => setReferenceNo(e.target.value)}
                  placeholder="e.g. UTR12345678"
                  className="w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block font-medium text-gray-700 mb-1">
                  Notes
                </label>
                <input
                  type="text"
                  value={paymentNotes}
                  onChange={(e) => setPaymentNotes(e.target.value)}
                  placeholder="Optional notes"
                  className="w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={modalLoading}
                  className="rounded-md bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-blue-700 disabled:opacity-50"
                >
                  {modalLoading ? 'Saving...' : 'Record Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
