import { formatINR, amountToIndianWords, getStateFromGstin } from '../utils/indiaGst';

export default function InvoicePreview({ invoice, business }) {
  if (!invoice) {
    return (
      <div className="flex flex-col items-center justify-center rounded-lg border border-gray-200 bg-white p-8 text-center shadow-xs">
        <p className="text-xs font-medium text-gray-500">No invoice data to preview</p>
      </div>
    );
  }

  const items = invoice.items || [];
  const isInterstate = Boolean(invoice.is_interstate);
  const sellerState = getStateFromGstin(business?.gstin);
  const customerGstin = invoice.customer_gstin || invoice.customer?.gstin;
  const customerState = getStateFromGstin(customerGstin) || (invoice.place_of_supply ? { name: invoice.place_of_supply } : null);

  const subtotal = parseFloat(invoice.subtotal || 0);
  const cgst = parseFloat(invoice.cgst_amount || 0);
  const sgst = parseFloat(invoice.sgst_amount || 0);
  const igst = parseFloat(invoice.igst_amount || 0);
  const total = parseFloat(invoice.total_amount || 0);
  const paid = parseFloat(invoice.amount_paid || 0);
  const balanceDue = total - paid;

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-xs text-gray-800">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between border-b border-gray-200 pb-4 gap-4">
        <div>
          <span className="inline-block rounded bg-blue-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-blue-700">
            Tax Invoice
          </span>
          <h2 className="mt-2 text-base font-semibold tracking-tight text-gray-900">
            {business?.business_name || business?.name || 'Your Company Pvt Ltd'}
          </h2>
          {business?.gstin && (
            <p className="text-xs font-mono text-gray-600 mt-0.5">
              GSTIN: <span className="font-semibold text-gray-900">{business.gstin}</span>
              {sellerState && <span className="ml-1 text-gray-400">({sellerState.name})</span>}
            </p>
          )}
          {business?.address && (
            <p className="mt-0.5 max-w-sm text-xs text-gray-500 leading-relaxed">
              {business.address}
            </p>
          )}
          {business?.phone && (
            <p className="text-xs text-gray-500 mt-0.5">Phone: {business.phone}</p>
          )}
        </div>

        {/* Invoice Meta */}
        <div className="text-right space-y-0.5">
          <p className="text-[10px] font-medium uppercase tracking-wider text-gray-400">Invoice Number</p>
          <p className="text-base font-semibold font-mono text-blue-600">
            {invoice.invoice_number || 'INV-DRAFT'}
          </p>
          <div className="pt-2 text-xs text-gray-600 space-y-0.5">
            <p>
              Date: <span className="font-medium text-gray-900">{invoice.invoice_date || new Date().toISOString().slice(0, 10)}</span>
            </p>
            <p>
              Due: <span className="font-medium text-gray-900">{invoice.due_date || '—'}</span>
            </p>
            {invoice.po_number && (
              <p>
                PO/Ref: <span className="font-medium text-gray-900">{invoice.po_number}</span>
              </p>
            )}
            <p className="pt-0.5">
              Place of Supply:{' '}
              <span className="font-medium text-blue-600">
                {customerState?.name || (isInterstate ? 'Interstate' : 'Intrastate')}
              </span>
            </p>
          </div>
        </div>
      </div>

      {/* Bill To & Tax Nature Notice */}
      <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3 rounded-md bg-gray-50 p-3.5 border border-gray-100 text-xs">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">Billed To</p>
          <p className="mt-0.5 font-semibold text-gray-900">
            {invoice.customer_name || invoice.customer?.name || 'Customer Name'}
          </p>
          {invoice.customer_company && (
            <p className="text-gray-600">{invoice.customer_company}</p>
          )}
          {customerGstin && (
            <p className="font-mono text-[11px] text-gray-600 mt-0.5">
              GSTIN: {customerGstin}
            </p>
          )}
          {invoice.customer_address && (
            <p className="text-gray-500 mt-0.5">{invoice.customer_address}</p>
          )}
        </div>

        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">Tax Type</p>
          <p className="mt-0.5 font-medium text-gray-900">
            {isInterstate ? 'Interstate Supply (IGST)' : 'Intrastate Supply (CGST + SGST)'}
          </p>
          <p className="text-gray-500 mt-0.5 leading-relaxed">
            {isInterstate
              ? 'Interstate transaction billed with full Integrated Goods & Services Tax.'
              : 'Intrastate transaction split equally between Central and State GST.'}
          </p>
        </div>
      </div>

      {/* Items Table */}
      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-gray-200 text-gray-500 text-[11px] font-medium">
            <tr>
              <th className="py-2 px-2">#</th>
              <th className="py-2 px-2">Item Description</th>
              <th className="py-2 px-2">HSN/SAC</th>
              <th className="py-2 px-2 text-right">Qty</th>
              <th className="py-2 px-2 text-right">Rate</th>
              <th className="py-2 px-2 text-right">Tax Rate</th>
              <th className="py-2 px-2 text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {items.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-4 text-center text-gray-400 italic">
                  No line items added yet
                </td>
              </tr>
            ) : (
              items.map((item, idx) => {
                const qty = parseFloat(item.quantity || 1);
                const rate = parseFloat(item.unit_price || 0);
                const lineTotal = item.total_price ? parseFloat(item.total_price) : qty * rate * (1 + (parseFloat(item.gst_rate || 0) / 100));
                return (
                  <tr key={idx} className="hover:bg-gray-50/50">
                    <td className="py-2 px-2 text-gray-400">{idx + 1}</td>
                    <td className="py-2 px-2">
                      <p className="font-medium text-gray-900">{item.name || item.product_name || 'Untitled item'}</p>
                      {item.description && (
                        <p className="text-[11px] text-gray-500 leading-tight">{item.description}</p>
                      )}
                    </td>
                    <td className="py-2 px-2 font-mono text-gray-500 text-[11px]">{item.hsn_sac_code || '—'}</td>
                    <td className="py-2 px-2 text-right text-gray-800">
                      {qty} <span className="text-[10px] text-gray-500">{item.unit || 'unit'}</span>
                    </td>
                    <td className="py-2 px-2 text-right text-gray-800">{formatINR(rate)}</td>
                    <td className="py-2 px-2 text-right text-gray-600">{item.gst_rate || 0}%</td>
                    <td className="py-2 px-2 text-right font-medium text-gray-900">
                      {formatINR(lineTotal)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Tax Breakdown & Totals */}
      <div className="mt-4 border-t border-gray-200 pt-3 grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Left: Indian Amount in Words + Banking */}
        <div className="space-y-3 text-xs">
          <div>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
              Total in Words (Rule 46)
            </span>
            <p className="mt-0.5 font-medium text-gray-800 italic">
              {amountToIndianWords(total)}
            </p>
          </div>

          {(business?.bank_name || business?.upi_id) && (
            <div className="rounded-md border border-gray-100 bg-gray-50 p-2.5 text-[11px] text-gray-600">
              <span className="font-semibold text-gray-700 uppercase text-[10px] block mb-0.5">
                Bank Remittance Details
              </span>
              {business?.bank_name && <p>Bank: {business.bank_name}</p>}
              {business?.account_no && <p>A/C No: {business.account_no}</p>}
              {business?.ifsc && <p>IFSC: {business.ifsc}</p>}
              {business?.upi_id && <p className="font-mono text-blue-600">UPI: {business.upi_id}</p>}
            </div>
          )}

          {invoice.notes && (
            <div>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">Notes</span>
              <p className="mt-0.5 text-gray-500 leading-relaxed text-[11px]">{invoice.notes}</p>
            </div>
          )}
        </div>

        {/* Right: Calculations */}
        <div className="space-y-1.5 text-xs text-right">
          <div className="flex justify-between py-1 text-gray-600">
            <span>Subtotal (Taxable Value):</span>
            <span className="font-medium text-gray-900">{formatINR(subtotal)}</span>
          </div>

          {isInterstate ? (
            <div className="flex justify-between py-1 text-gray-600">
              <span>Integrated Tax (IGST):</span>
              <span className="font-medium text-gray-900">{formatINR(igst)}</span>
            </div>
          ) : (
            <>
              <div className="flex justify-between py-1 text-gray-600">
                <span>Central Tax (CGST):</span>
                <span className="font-medium text-gray-900">{formatINR(cgst)}</span>
              </div>
              <div className="flex justify-between py-1 text-gray-600">
                <span>State Tax (SGST):</span>
                <span className="font-medium text-gray-900">{formatINR(sgst)}</span>
              </div>
            </>
          )}

          <div className="flex justify-between border-t border-gray-200 pt-2 text-sm font-semibold text-gray-900">
            <span>Total Invoice Amount:</span>
            <span>{formatINR(total)}</span>
          </div>

          {paid > 0 && (
            <>
              <div className="flex justify-between text-emerald-600 pt-0.5">
                <span>Amount Paid:</span>
                <span>-{formatINR(paid)}</span>
              </div>
              <div className="flex justify-between text-xs font-semibold text-gray-900 border-t border-gray-100 pt-1">
                <span>Balance Due:</span>
                <span>{formatINR(balanceDue)}</span>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
