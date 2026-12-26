import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Download, Send, CreditCard, AlertCircle, Check, X, MessageSquare, Link2, Copy, RefreshCw, ExternalLink, CalendarClock } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import SectionCard from '../components/SectionCard';
import { invoiceService, paymentService, recurringService } from '../services';
import { amountToIndianWords } from '../utils/indiaGst';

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

export default function InvoiceDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [invoice, setInvoice] = useState(null);
  const [paymentLinks, setPaymentLinks] = useState([]);
  const [paymentLimit, setPaymentLimit] = useState(99998.99);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [paymentLinkLoading, setPaymentLinkLoading] = useState(false);
  const [message, setMessage] = useState({ text: '', type: '' });
  const [isRecurringModalOpen, setIsRecurringModalOpen] = useState(false);
  const [recurringLoading, setRecurringLoading] = useState(false);
  const [recurringFrequency, setRecurringFrequency] = useState('monthly');
  const [recurringNextDate, setRecurringNextDate] = useState(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return tomorrow.toISOString().slice(0, 10);
  });

  // Record payment modal
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('bank_transfer');
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [referenceNo, setReferenceNo] = useState('');
  const [paymentNotes, setPaymentNotes] = useState('');

  const fetchInvoice = useCallback(async (showLoading = true) => {
    try {
      if (showLoading) setLoading(true);
      const [invoiceResult, paymentLinkResult] = await Promise.allSettled([
        invoiceService.getById(id),
        invoiceService.getPaymentLink(id),
      ]);
      if (invoiceResult.status === 'rejected') throw invoiceResult.reason;
      const { data } = invoiceResult.value;
      const inv = data.data?.invoice;
      setInvoice(inv);
      setMessage((current) => current.text === 'Invoice not found'
        ? { text: '', type: '' }
        : current);
      const linkData = paymentLinkResult.status === 'fulfilled' ? paymentLinkResult.value.data?.data : null;
      const links = linkData?.payment_links || (linkData?.payment_link ? [linkData.payment_link] : []);
      setPaymentLinks(links);
      if (Number(linkData?.max_payment_amount) > 0) setPaymentLimit(Number(linkData.max_payment_amount));
      if (inv) {
        const remaining = (parseFloat(inv.total_amount) - parseFloat(inv.amount_paid)).toFixed(2);
        setPaymentAmount(remaining > 0 ? remaining : '');
      }
      return inv || null;
    } catch (err) {
      setMessage({ text: err.response?.data?.message || 'Invoice not found', type: 'error' });
      return null;
    } finally {
      if (showLoading) setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchInvoice();

    if (searchParams.get('payment') !== 'success') return;

    setMessage({ text: 'Payment completed. Checking invoice status...', type: 'success' });
    let attempts = 0;
    let interval;

    const stopPolling = () => {
      if (interval) window.clearInterval(interval);
      interval = null;
      setMessage({ text: 'Payment status updated.', type: 'success' });
      searchParams.delete('payment');
      navigate({ pathname: `/invoices/${id}`, search: searchParams.toString() }, { replace: true });
    };

    interval = window.setInterval(async () => {
      attempts += 1;
      const inv = await fetchInvoice(false);
      const status = String(inv?.status || '').toLowerCase();

      if (status === 'paid' || status === 'partial') {
        stopPolling();
      } else if (attempts >= 20) {
        window.clearInterval(interval);
        interval = null;
        setMessage({ text: 'Payment is processing. Refresh this page shortly.', type: 'success' });
        searchParams.delete('payment');
        navigate({ pathname: `/invoices/${id}`, search: searchParams.toString() }, { replace: true });
      }
    }, 3000);

    return () => {
      if (interval) window.clearInterval(interval);
    };
  }, [fetchInvoice, searchParams]);

  const handleDownloadPDF = async () => {
    try {
      setActionLoading(true);
      const { data } = await invoiceService.generatePDF(id);
      if (data.data?.pdf_url) {
        const pdfUrl = data.data.pdf_url.startsWith('http')
          ? data.data.pdf_url
          : data.data.pdf_url;
        window.open(pdfUrl, '_blank');
      } else {
        setMessage({ text: 'PDF generated successfully', type: 'success' });
      }
    } catch (err) {
      setMessage({ text: err.response?.data?.message || 'Failed to generate PDF', type: 'error' });
    } finally {
      setActionLoading(false);
    }
  };

  const handleSendEmail = async () => {
    try {
      setActionLoading(true);
      await invoiceService.sendEmail(id);
      setMessage({ text: `Invoice email sent to ${invoice.customer_email || 'client'}`, type: 'success' });
      fetchInvoice();
    } catch (err) {
      setMessage({ text: err.response?.data?.message || 'Failed to dispatch email (check SMTP credentials in .env)', type: 'error' });
    } finally {
      setActionLoading(false);
    }
  };

  const handleSendReminder = async () => {
    try {
      setActionLoading(true);
      const { data } = await invoiceService.sendReminder(id);
      setMessage({ text: data.message || 'Payment reminder sent.', type: 'success' });
    } catch (err) {
      setMessage({ text: err.response?.data?.message || 'Could not send the payment reminder.', type: 'error' });
    } finally {
      setActionLoading(false);
    }
  };

  const handleCreateRecurring = async (event) => {
    event.preventDefault();
    try {
      setRecurringLoading(true);
      await recurringService.create({
        name: `From ${invoice.invoice_number}`,
        customer_id: invoice.customer_id,
        items: invoice.items.map(({ product_id, name, description, quantity, unit, hsn_sac_code, unit_price, gst_rate }) => ({
          product_id, name, description, quantity, unit, hsn_sac_code, unit_price, gst_rate,
        })),
        frequency: recurringFrequency,
        next_date: recurringNextDate,
        due_days: Math.max(0, Math.min(365, Math.round((new Date(`${invoice.due_date?.slice(0, 10)}T00:00:00Z`) - new Date(`${invoice.invoice_date?.slice(0, 10)}T00:00:00Z`)) / 86400000) || 15)),
        is_interstate: Boolean(invoice.is_interstate),
        notes: invoice.notes,
        terms: invoice.terms,
      });
      setIsRecurringModalOpen(false);
      setMessage({ text: 'Recurring invoice schedule created.', type: 'success' });
    } catch (err) {
      setMessage({ text: err.response?.data?.message || 'Could not create recurring schedule.', type: 'error' });
    } finally {
      setRecurringLoading(false);
    }
  };

  const handleShareWhatsApp = () => {
    const custName = invoice.customer_name || 'Valued Customer';
    const invNum = invoice.invoice_number || `INV-${invoice.id}`;
    const amountStr = fmt(invoice.total_amount);
    const dueDateStr = invoice.due_date ? new Date(invoice.due_date).toLocaleDateString('en-IN') : 'Due on receipt';
    const pdfLink = `${window.location.origin}/invoices/${invoice.id}`;

    const msg = `Namaste ${custName},\n\nPlease find your Tax Invoice *#${invNum}* for *${amountStr}*.\nDue Date: ${dueDateStr}.\n\nYou can view and download the invoice details here:\n${pdfLink}\n\nPayment links for the invoice installments are listed separately. Thank you for your business!`;

    const url = `https://wa.me/?text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank');
  };

  const handleCreatePaymentLink = async () => {
    if (remainingDue <= 0) return;
    try {
      setPaymentLinkLoading(true);
      setMessage({ text: '', type: '' });
      const { data } = await invoiceService.createPaymentLink(id);
      const links = data.data?.payment_links || [];
      setPaymentLinks(links);
      if (Number(data.data?.max_payment_amount) > 0) setPaymentLimit(Number(data.data.max_payment_amount));
      await fetchInvoice(false);
      const adjustedCapMessage = data.data?.installment_cap_adjusted
        ? ` Razorpay required a lower amount per link, so links were created up to ${fmt(data.data.max_payment_amount)} each.` : '';
      setMessage({
        text: `${data.data?.created_count || 0} installment link(s) created. Paid installment amounts are combined on this invoice automatically.${adjustedCapMessage}${data.data?.warning ? ` ${data.data.warning}` : ''}`,
        type: data.data?.warning ? 'error' : 'success',
      });
    } catch (err) {
      const status = err.response?.status;
      const fallback = status === 404
        ? 'Payment links are not available in this backend build.'
        : status === 503
          ? 'Payment links are not configured. Add Razorpay test credentials to the backend environment.'
          : 'Could not create the payment link. Check Razorpay test credentials and try again.';
      setMessage({ text: err.response?.data?.message || fallback, type: 'error' });
    } finally {
      setPaymentLinkLoading(false);
    }
  };

  const handleCopyPaymentLink = async (link) => {
    if (!link?.short_url) return;
    try {
      await navigator.clipboard.writeText(link.short_url);
      setMessage({ text: `Payment link for ${fmt(link.amount)} copied to clipboard.`, type: 'success' });
    } catch {
      setMessage({ text: `Copy this payment link: ${link.short_url}`, type: 'success' });
    }
  };

  const handleSharePaymentLink = (link) => {
    if (!link?.short_url) return;
    const customerName = invoice.customer_name || 'Valued Customer';
    const amountToPay = Math.max(0, Number(link.amount || 0) - Number(link.amount_paid || 0));
    const messageText = `Namaste ${customerName}, please pay up to ${fmt(amountToPay)} using this installment link for invoice ${invoice.invoice_number}: ${link.short_url}. Your invoice balance will update after payment confirmation.`;
    window.open(`https://wa.me/?text=${encodeURIComponent(messageText)}`, '_blank', 'noopener,noreferrer');
  };

  const handleStatusChange = async (newStatus) => {
    try {
      await invoiceService.updateStatus(id, newStatus);
      fetchInvoice();
      setMessage({ text: `Status updated to ${newStatus}`, type: 'success' });
    } catch (err) {
      setMessage({ text: err.response?.data?.message || 'Failed to update status', type: 'error' });
    }
  };

  const handleRecordPayment = async (e) => {
    e.preventDefault();
    if (!paymentAmount || parseFloat(paymentAmount) <= 0) {
      alert('Please enter a valid payment amount.');
      return;
    }

    try {
      setActionLoading(true);
      await paymentService.record({
        invoice_id: id,
        amount: parseFloat(paymentAmount),
        payment_method: paymentMethod,
        payment_date: paymentDate,
        reference_no: referenceNo || null,
        notes: paymentNotes || null,
      });

      setIsPaymentModalOpen(false);
      setMessage({ text: 'Payment recorded successfully', type: 'success' });
      fetchInvoice();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to record payment');
    } finally {
      setActionLoading(false);
    }
  };

  const fmt = (n) =>
    new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(n || 0);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-48 animate-pulse rounded bg-gray-200" />
        <div className="h-64 animate-pulse rounded-lg bg-gray-100" />
      </div>
    );
  }

  if (!invoice) {
    return (
      <div className="rounded-lg border border-gray-200 bg-white p-12 text-center">
        <p className="text-xs text-gray-500">Invoice not found or removed.</p>
        <button
          onClick={() => navigate('/invoices')}
          className="mt-3 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-blue-700"
        >
          Back to Invoices
        </button>
      </div>
    );
  }

  const remainingDue = parseFloat(invoice.total_amount) - parseFloat(invoice.amount_paid);
  const activePaymentLinks = paymentLinks.filter((link) => ['created', 'issued', 'partially_paid', 'pending'].includes(String(link.status).toLowerCase()));
  const reservedPaymentAmount = activePaymentLinks.reduce((sum, link) => sum
    + Math.max(0, Number(link.amount || 0) - Number(link.amount_paid || 0)), 0);
  const unallocatedPaymentBalance = Math.max(0, remainingDue - reservedPaymentAmount);
  const overallocatedPaymentAmount = Math.max(0, reservedPaymentAmount - remainingDue);

  return (
    <div className="space-y-6">
      <PageHeader
        title={invoice.invoice_number || `Invoice #${invoice.id}`}
        subtitle={`Issued on ${invoice.invoice_date?.slice(0, 10)} • Due ${invoice.due_date?.slice(0, 10)}`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => navigate('/invoices')}
              className="flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 shadow-xs hover:bg-gray-50 transition"
            >
              <ArrowLeft size={13} />
              <span>Back</span>
            </button>
            <button
              onClick={handleDownloadPDF}
              disabled={actionLoading}
              className="flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 shadow-xs hover:bg-gray-50 transition disabled:opacity-50"
            >
              <Download size={13} />
              <span>PDF</span>
            </button>
            <button
              onClick={handleSendEmail}
              disabled={actionLoading}
              className="flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 shadow-xs hover:bg-gray-50 transition disabled:opacity-50"
            >
              <Send size={13} />
              <span>Send Email</span>
            </button>
            <button
              onClick={() => setIsRecurringModalOpen(true)}
              className="flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 shadow-xs hover:bg-blue-100 transition"
            >
              <CalendarClock size={13} />
              <span>Make recurring</span>
            </button>
            {remainingDue > 0 && invoice.status !== 'draft' && invoice.status !== 'cancelled' && (
              <button
                onClick={handleSendReminder}
                disabled={actionLoading || !invoice.customer_email}
                title={!invoice.customer_email ? 'Add an email address to this customer first' : 'Email a payment reminder'}
                className="flex items-center gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 shadow-xs hover:bg-amber-100 transition disabled:opacity-50"
              >
                <Send size={13} />
                <span>Send Reminder</span>
              </button>
            )}
            <button
              onClick={handleShareWhatsApp}
              className="flex items-center gap-1.5 rounded-md border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 shadow-xs hover:bg-emerald-100 transition"
              title="Share invoice directly via WhatsApp"
            >
              <MessageSquare size={13} className="text-emerald-700" />
              <span>WhatsApp</span>
            </button>
            {remainingDue > 0 && (
              <button
                onClick={() => setIsPaymentModalOpen(true)}
                className="flex items-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-blue-700 transition"
              >
                <CreditCard size={13} />
                <span>Record Payment</span>
              </button>
            )}
          </div>
        }
      />

      {message.text && (
        <div
          className={`flex items-center justify-between rounded-md p-3 text-xs border ${
            message.type === 'error'
              ? 'border-red-200 bg-red-50 text-red-800'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          <span>{message.text}</span>
          <button onClick={() => setMessage({ text: '', type: '' })}>
            <X size={13} />
          </button>
        </div>
      )}

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="rounded-lg border border-gray-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-medium text-gray-500">Status</p>
          <div className="mt-1.5 flex items-center gap-2">
            <StatusBadge status={invoice.status} />
            <select
              value={invoice.status}
              onChange={(e) => handleStatusChange(e.target.value)}
              className="rounded border border-gray-200 bg-white text-[11px] text-gray-600 outline-none"
            >
              <option value="draft">draft</option>
              <option value="sent">sent</option>
              <option value="partial">partial</option>
              <option value="paid">paid</option>
              <option value="overdue">overdue</option>
              <option value="cancelled">cancelled</option>
            </select>
          </div>
        </div>

        <div className="rounded-lg border border-gray-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-medium text-gray-500">Total Amount</p>
          <p className="mt-1 text-xl font-semibold text-gray-900">{fmt(invoice.total_amount)}</p>
        </div>

        <div className="rounded-lg border border-gray-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-medium text-gray-500">Amount Paid</p>
          <p className="mt-1 text-xl font-semibold text-emerald-600">{fmt(invoice.amount_paid)}</p>
        </div>

        <div className="rounded-lg border border-gray-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-medium text-gray-500">Balance Due</p>
          <p className={`mt-1 text-xl font-semibold ${remainingDue > 0 ? 'text-red-600' : 'text-gray-400'}`}>
            {fmt(remainingDue > 0 ? remainingDue : 0)}
          </p>
        </div>
      </div>

      {remainingDue > 0 && (
        <SectionCard title="Collect Payment">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-600">
            <span>Payments across these links are combined on this invoice.</span>
            <span>Paid {fmt(invoice.amount_paid)} · Due {fmt(remainingDue)} · Per-link cap {fmt(paymentLimit)}</span>
          </div>
          {overallocatedPaymentAmount > 0.01 && <p role="alert" className="mb-3 rounded border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800">
            Active payment links exceed the current invoice balance by {fmt(overallocatedPaymentAmount)}. Do not share those links; cancel the excess link(s) in Razorpay before accepting more payments.
          </p>}
          {paymentLinks.length > 0 && <div className="mb-4 space-y-2">
            {paymentLinks.map((link, index) => {
              const status = String(link.status || 'issued').toLowerCase();
              const openAmount = Math.max(0, Number(link.amount || 0) - Number(link.amount_paid || 0));
              const active = ['created', 'issued', 'partially_paid', 'pending'].includes(status);
              return <div key={link.id || link.provider_link_id} className="flex flex-col gap-2 rounded-md border border-gray-200 p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-gray-800">Installment {index + 1}: {fmt(link.amount)}
                    <span className={`ml-2 rounded px-1.5 py-0.5 text-[10px] capitalize ${status === 'paid' ? 'bg-emerald-50 text-emerald-700' : active ? 'bg-blue-50 text-blue-700' : 'bg-gray-100 text-gray-600'}`}>{status}</span>
                  </p>
                  <a href={link.short_url} target="_blank" rel="noreferrer" className="mt-1 inline-flex max-w-full items-center gap-1 break-all text-xs text-blue-700 underline">
                    {link.short_url}<ExternalLink size={12} className="shrink-0" />
                  </a>
                  <p className="mt-1 text-[11px] text-gray-500">Paid {fmt(link.amount_paid || 0)}{active ? ` · Remaining on link ${fmt(openAmount)}` : ''}</p>
                </div>
                {active && <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => handleCopyPaymentLink(link)} className="inline-flex items-center gap-1.5 rounded border border-gray-300 px-2.5 py-1.5 text-xs text-gray-700 hover:bg-gray-50"><Copy size={13} /> Copy</button>
                  <button type="button" onClick={() => handleSharePaymentLink(link)} className="inline-flex items-center gap-1.5 rounded border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-xs text-emerald-800 hover:bg-emerald-100"><MessageSquare size={13} /> Share</button>
                </div>}
              </div>;
            })}
          </div>}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-gray-600">{unallocatedPaymentBalance >= 1
              ? `Create links for the unallocated balance of ${fmt(unallocatedPaymentBalance)}. Each link stays below ₹99,999.`
              : unallocatedPaymentBalance > 0
                ? `The remaining unallocated ${fmt(unallocatedPaymentBalance)} is below Razorpay's ₹1 minimum payment-link amount.`
                : 'All of the current invoice balance is covered by the payment links above.'}</p>
            {unallocatedPaymentBalance >= 1 && (
              <button
                type="button"
                onClick={handleCreatePaymentLink}
                disabled={paymentLinkLoading}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {paymentLinkLoading ? <RefreshCw size={13} className="animate-spin" /> : <Link2 size={13} />}
                {paymentLinkLoading ? 'Creating links…' : 'Generate installment links'}
              </button>
            )}
            <button type="button" onClick={fetchInvoice} disabled={paymentLinkLoading || loading} className="inline-flex items-center gap-1.5 rounded border border-gray-300 px-2.5 py-1.5 text-xs text-gray-700 hover:bg-gray-50 disabled:opacity-50"><RefreshCw size={13} /> Refresh payments</button>
          </div>
        </SectionCard>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Line Items & Calculations */}
        <div className="lg:col-span-2 space-y-6">
          <SectionCard title="Invoice Line Items">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-gray-200 text-gray-500 text-[11px] font-medium">
                  <tr>
                    <th className="py-2.5 px-3">#</th>
                    <th className="py-2.5 px-3">Description</th>
                    <th className="py-2.5 px-3 text-center">HSN/SAC</th>
                    <th className="py-2.5 px-3 text-right">Qty</th>
                    <th className="py-2.5 px-3 text-right">Rate</th>
                    <th className="py-2.5 px-3 text-right">GST %</th>
                    <th className="py-2.5 px-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {(invoice.items || []).map((it, idx) => (
                    <tr key={it.id || idx}>
                      <td className="py-2.5 px-3 text-gray-400">{idx + 1}</td>
                      <td className="py-2.5 px-3">
                        <p className="font-medium text-gray-900">{it.name}</p>
                        {it.description && <p className="text-[11px] text-gray-500">{it.description}</p>}
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono text-gray-500 text-[11px]">
                        {it.hsn_sac_code || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right text-gray-800">
                        {it.quantity} <span className="text-[10px] text-gray-500">{it.unit || 'unit'}</span>
                      </td>
                      <td className="py-2.5 px-3 text-right text-gray-800">{fmt(it.unit_price)}</td>
                      <td className="py-2.5 px-3 text-right text-gray-600">{it.gst_rate}%</td>
                      <td className="py-2.5 px-3 text-right font-medium text-gray-900">{fmt(it.total_price)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 border-t border-gray-200 pt-3 flex flex-col items-end space-y-1 text-xs">
              <div className="flex justify-between w-64 text-gray-600">
                <span>Taxable Value (Subtotal):</span>
                <span className="font-medium text-gray-900">{fmt(invoice.subtotal)}</span>
              </div>
              {Boolean(invoice.is_interstate) ? (
                <div className="flex justify-between w-64 text-gray-600">
                  <span>Integrated Tax (IGST):</span>
                  <span className="font-medium text-gray-900">{fmt(invoice.igst_amount)}</span>
                </div>
              ) : (
                <>
                  <div className="flex justify-between w-64 text-gray-600">
                    <span>Central Tax (CGST):</span>
                    <span className="font-medium text-gray-900">{fmt(invoice.cgst_amount)}</span>
                  </div>
                  <div className="flex justify-between w-64 text-gray-600">
                    <span>State Tax (SGST):</span>
                    <span className="font-medium text-gray-900">{fmt(invoice.sgst_amount)}</span>
                  </div>
                </>
              )}
              <div className="flex justify-between w-64 border-t border-gray-200 pt-1.5 text-sm font-semibold text-gray-900">
                <span>Grand Total:</span>
                <span>{fmt(invoice.total_amount)}</span>
              </div>
            </div>

            <div className="mt-3 rounded border border-gray-100 bg-gray-50 p-2.5 text-xs text-gray-600">
              <span className="text-[10px] font-semibold uppercase text-gray-400 block mb-0.5">Amount in Words</span>
              <p className="italic font-medium text-gray-800">{amountToIndianWords(invoice.total_amount)}</p>
            </div>
          </SectionCard>

          {/* Payment History Table */}
          <SectionCard title="Payment Records">
            {(!invoice.payments || invoice.payments.length === 0) ? (
              <p className="py-4 text-center text-xs text-gray-500">No payment receipts recorded yet.</p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="border-b border-gray-200 text-gray-500 text-[11px] font-medium">
                  <tr>
                    <th className="py-2 px-3">Date</th>
                    <th className="py-2 px-3">Method</th>
                    <th className="py-2 px-3">Reference / UTR</th>
                    <th className="py-2 px-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {invoice.payments.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 px-3">{p.payment_date?.slice(0, 10)}</td>
                      <td className="py-2.5 px-3 capitalize">{p.payment_method?.replace('_', ' ')}</td>
                      <td className="py-2.5 px-3 font-mono text-gray-600 text-[11px]">{p.reference_no || '—'}</td>
                      <td className="py-2.5 px-3 text-right font-medium text-emerald-600">{fmt(p.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </SectionCard>
        </div>

        {/* Client & Metadata Sidebar */}
        <div className="space-y-6">
          <SectionCard title="Client Information">
            <div className="space-y-2 text-xs">
              <p className="font-semibold text-gray-900">{invoice.customer_name}</p>
              {invoice.customer_company && <p className="text-gray-600">{invoice.customer_company}</p>}
              {invoice.customer_email && <p className="text-gray-600">{invoice.customer_email}</p>}
              {invoice.customer_phone && <p className="text-gray-600">{invoice.customer_phone}</p>}
              {invoice.customer_gstin && (
                <p className="font-mono text-[11px] text-gray-700 pt-1">
                  GSTIN: <span className="font-semibold">{invoice.customer_gstin}</span>
                </p>
              )}
              {invoice.customer_address && (
                <p className="text-gray-500 pt-1 border-t border-gray-100">{invoice.customer_address}</p>
              )}
            </div>
          </SectionCard>

          <SectionCard title="Supply Details">
            <div className="space-y-2 text-xs text-gray-600">
              <div className="flex justify-between">
                <span>Supply Classification:</span>
                <span className="font-medium text-gray-900">{invoice.is_interstate ? 'Interstate (IGST)' : 'Intrastate (CGST+SGST)'}</span>
              </div>
              <div className="flex justify-between">
                <span>Place of Supply:</span>
                <span className="font-medium text-gray-900">{invoice.place_of_supply || 'Same State'}</span>
              </div>
              {invoice.po_number && (
                <div className="flex justify-between">
                  <span>PO Reference:</span>
                  <span className="font-medium text-gray-900">{invoice.po_number}</span>
                </div>
              )}
            </div>
          </SectionCard>
        </div>
      </div>

      {isRecurringModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form onSubmit={handleCreateRecurring} className="w-full max-w-md space-y-4 rounded-xl bg-white p-5 shadow-xl">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Make this invoice recurring</h2>
              <p className="mt-1 text-xs text-gray-500">The customer and line items will be copied into a reusable schedule.</p>
            </div>
            <label className="block text-xs font-medium text-gray-700">Frequency
              <select value={recurringFrequency} onChange={(event) => setRecurringFrequency(event.target.value)} className="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm">
                <option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="quarterly">Quarterly</option>
              </select>
            </label>
            <label className="block text-xs font-medium text-gray-700">First scheduled invoice date
              <input type="date" min={new Date().toISOString().slice(0, 10)} required value={recurringNextDate} onChange={(event) => setRecurringNextDate(event.target.value)} className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm" />
            </label>
            <div className="flex justify-end gap-2 border-t pt-4">
              <button type="button" onClick={() => setIsRecurringModalOpen(false)} className="rounded-md border border-gray-300 px-3 py-2 text-xs font-medium text-gray-700">Cancel</button>
              <button type="submit" disabled={recurringLoading} className="rounded-md bg-blue-600 px-3 py-2 text-xs font-medium text-white disabled:opacity-50">{recurringLoading ? 'Saving…' : 'Create schedule'}</button>
            </div>
          </form>
        </div>
      )}

      {/* Record Payment Modal */}
      {isPaymentModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/40 p-4">
          <div className="w-full max-w-md rounded-lg border border-gray-200 bg-white p-6 shadow-md">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <h3 className="text-sm font-semibold text-gray-900">Record Payment</h3>
              <button onClick={() => setIsPaymentModalOpen(false)} className="rounded p-1 text-gray-400 hover:text-gray-600">
                <X size={15} />
              </button>
            </div>

            <form onSubmit={handleRecordPayment} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block font-medium text-gray-700 mb-1">Amount (₹) *</label>
                <input
                  type="number"
                  step="0.01"
                  max={remainingDue}
                  value={paymentAmount}
                  onChange={(e) => setPaymentAmount(e.target.value)}
                  className="w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 outline-none focus:border-blue-500"
                  required
                />
              </div>

              <div>
                <label className="block font-medium text-gray-700 mb-1">Payment Method</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 outline-none focus:border-blue-500"
                >
                  <option value="bank_transfer">Bank Transfer (NEFT/RTGS/IMPS)</option>
                  <option value="upi">UPI</option>
                  <option value="cheque">Cheque</option>
                  <option value="cash">Cash</option>
                </select>
              </div>

              <div>
                <label className="block font-medium text-gray-700 mb-1">Payment Date</label>
                <input
                  type="date"
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  className="w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 outline-none focus:border-blue-500"
                  required
                />
              </div>

              <div>
                <label className="block font-medium text-gray-700 mb-1">UTR / Cheque / Transaction Ref</label>
                <input
                  type="text"
                  value={referenceNo}
                  onChange={(e) => setReferenceNo(e.target.value)}
                  placeholder="e.g. UTR190283120"
                  className="w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsPaymentModalOpen(false)}
                  className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="rounded-md bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-blue-700 disabled:opacity-50"
                >
                  {actionLoading ? 'Saving...' : 'Record Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
