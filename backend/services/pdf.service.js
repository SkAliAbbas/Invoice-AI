const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

const toINR = (amount) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(amount || 0);

// Indian numbering system converter to words (Rupees X and Y Paise Only)
function amountToIndianWords(amount) {
  const num = Math.round(Number(amount) * 100) / 100;
  if (isNaN(num) || num === 0) return 'Rupees Zero Only';

  const [rupeesStr, paiseStr] = num.toFixed(2).split('.');
  const rupees = parseInt(rupeesStr, 10);
  const paise = parseInt(paiseStr, 10);

  const units = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
  const teens = ['Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  function convertTwoDigits(n) {
    if (n === 0) return '';
    if (n < 10) return units[n];
    if (n < 20) return teens[n - 10];
    const unitPart = units[n % 10];
    return tens[Math.floor(n / 10)] + (unitPart ? ' ' + unitPart : '');
  }

  function convertThreeDigits(n) {
    let str = '';
    if (Math.floor(n / 100) > 0) {
      str += units[Math.floor(n / 100)] + ' Hundred ';
    }
    const rem = n % 100;
    if (rem > 0) str += convertTwoDigits(rem);
    return str.trim();
  }

  function convertRupees(n) {
    if (n === 0) return '';
    let result = '';

    const crores = Math.floor(n / 10000000);
    n %= 10000000;
    if (crores > 0) result += convertThreeDigits(crores) + ' Crore ';

    const lakhs = Math.floor(n / 100000);
    n %= 100000;
    if (lakhs > 0) result += convertThreeDigits(lakhs) + ' Lakh ';

    const thousands = Math.floor(n / 1000);
    n %= 1000;
    if (thousands > 0) result += convertThreeDigits(thousands) + ' Thousand ';

    if (n > 0) result += convertThreeDigits(n);
    return result.trim();
  }

  let words = 'Rupees ' + convertRupees(rupees);
  if (paise > 0) words += ' and ' + convertTwoDigits(paise) + ' Paise';
  words += ' Only';
  return words;
}

const generateInvoicePDF = async (invoiceData) => {
  const {
    invoice_number, invoice_date, due_date, status,
    subtotal, cgst_amount, sgst_amount, igst_amount, total_amount, amount_paid,
    notes, terms, items = [],
    // Customer
    customer_name, customer_email, customer_address, customer_gstin, city, state, pincode,
    // Business (user)
    business_name, business_gstin, business_address, business_phone, business_email,
    bank_name, account_no, ifsc, upi_id,
    is_interstate,
  } = invoiceData;

  const amount_due = parseFloat(total_amount) - parseFloat(amount_paid || 0);

  const itemsHtml = items.map((item, i) => `
    <tr class="${i % 2 === 0 ? 'even' : ''}">
      <td style="text-align:center">${i + 1}</td>
      <td><strong>${item.name}</strong>${item.description ? `<br><small>${item.description}</small>` : ''}</td>
      <td class="center font-mono">${item.hsn_sac_code || '—'}</td>
      <td class="right">${parseFloat(item.quantity)} <small>${item.unit || 'unit'}</small></td>
      <td class="right">${toINR(item.unit_price)}</td>
      <td class="center">${item.gst_rate}%</td>
      <td class="right">${toINR(item.gst_amount)}</td>
      <td class="right"><strong>${toINR(item.total_price)}</strong></td>
    </tr>
  `).join('');

  const taxRows = is_interstate
    ? `<tr><td>Integrated GST (IGST)</td><td style="text-align:right">${toINR(igst_amount)}</td></tr>`
    : `<tr><td>Central GST (CGST)</td><td style="text-align:right">${toINR(cgst_amount)}</td></tr>
       <tr><td>State GST (SGST)</td><td style="text-align:right">${toINR(sgst_amount)}</td></tr>`;

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 12px; color: #1e1e2e; background: #fff; padding: 36px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 24px; }
    .logo-block h1 { font-size: 24px; font-weight: 800; color: #6d28d9; letter-spacing: -0.5px; }
    .logo-block .biz-name { font-size: 16px; font-weight: 700; color: #111; margin-top: 4px; }
    .logo-block p { font-size: 11px; color: #4b5563; margin-top: 2px; }
    .invoice-meta { text-align: right; }
    .invoice-meta h2 { font-size: 20px; font-weight: 800; color: #111; letter-spacing: 0.5px; }
    .invoice-meta .sub { font-size: 10px; text-transform: uppercase; color: #6b7280; letter-spacing: 0.08em; }
    .invoice-meta .number { font-size: 14px; color: #6d28d9; font-weight: 700; margin-top: 4px; font-family: monospace; }
    .badge { display: inline-block; padding: 3px 10px; border-radius: 12px; font-size: 10px; font-weight: 700;
      background: ${status === 'paid' ? '#d1fae5' : status === 'overdue' ? '#fee2e2' : '#e0e7ff'};
      color: ${status === 'paid' ? '#065f46' : status === 'overdue' ? '#991b1b' : '#3730a3'}; }
    .divider { border: none; border-top: 1.5px solid #e5e7eb; margin: 18px 0; }
    .parties { display: flex; gap: 32px; margin-bottom: 20px; }
    .party { flex: 1; background: #f9fafb; padding: 14px 16px; border-radius: 10px; border: 1px solid #f3f4f6; }
    .party h3 { font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em; color: #9ca3af; margin-bottom: 6px; font-weight: 700; }
    .party p { font-size: 12px; line-height: 1.5; color: #374151; }
    .party .name { font-weight: 700; font-size: 14px; color: #111; }
    .dates { display: flex; gap: 24px; margin-bottom: 22px; background: #faf5ff; border: 1px solid #f3e8ff; border-radius: 10px; padding: 12px 16px; }
    .date-item label { font-size: 10px; color: #7c3aed; text-transform: uppercase; letter-spacing: 0.05em; font-weight: 700; }
    .date-item p { font-size: 13px; font-weight: 600; color: #1e1b4b; margin-top: 2px; }
    table.items { width: 100%; border-collapse: collapse; margin-bottom: 20px; border: 1px solid #e5e7eb; }
    table.items thead tr { background: #6d28d9; color: white; }
    table.items thead th { padding: 9px 10px; text-align: left; font-size: 11px; font-weight: 600; }
    table.items tbody tr { border-bottom: 1px solid #f3f4f6; }
    table.items tbody tr.even { background: #fdfdfd; }
    table.items td { padding: 9px 10px; vertical-align: top; font-size: 11.5px; }
    td.center, th.center { text-align: center; }
    td.right, th.right { text-align: right; }
    .font-mono { font-family: monospace; }
    
    .bottom-layout { display: flex; justify-content: space-between; align-items: flex-start; gap: 24px; margin-top: 10px; }
    .left-side { flex: 1.2; }
    .words-box { background: #f9fafb; border: 1px solid #f3f4f6; padding: 10px 14px; border-radius: 8px; margin-bottom: 14px; }
    .words-box h4 { font-size: 10px; text-transform: uppercase; color: #9ca3af; font-weight: 700; letter-spacing: 0.05em; }
    .words-box p { font-size: 11px; font-weight: 600; color: #374151; font-style: italic; margin-top: 2px; }
    
    .bank-box { background: #f5f3ff; border: 1px solid #ede9fe; padding: 10px 14px; border-radius: 8px; }
    .bank-box h4 { font-size: 10px; text-transform: uppercase; color: #7c3aed; font-weight: 700; margin-bottom: 4px; }
    .bank-box p { font-size: 11px; color: #374151; line-height: 1.4; }
    
    .summary-box { flex: 1; border: 1px solid #e5e7eb; border-radius: 10px; overflow: hidden; background: #fafafa; }
    .summary-box table { width: 100%; border-collapse: collapse; }
    .summary-box td { padding: 7px 14px; font-size: 11.5px; }
    .summary-box .subtotal-row td { color: #4b5563; }
    .summary-box .total-row td { font-size: 14px; font-weight: 800; background: #f3e8ff; color: #581c87; border-top: 1px solid #e9d5ff; }
    .summary-box .due-row td { font-size: 14px; font-weight: 800; color: #6d28d9; border-top: 1px dashed #d8b4fe; }

    .notes { margin-top: 20px; background: #f9fafb; border-radius: 8px; padding: 12px 14px; border: 1px solid #f3f4f6; }
    .notes h4 { font-size: 10px; text-transform: uppercase; letter-spacing: 0.05em; color: #9ca3af; margin-bottom: 4px; font-weight: 700; }
    .notes p { color: #4b5563; line-height: 1.4; font-size: 11px; }

    .signatory { margin-top: 32px; display: flex; justify-content: flex-end; text-align: right; }
    .signatory-box { border-top: 1px solid #111; padding-top: 6px; display: inline-block; min-width: 180px; }
    .signatory-box p { font-size: 11px; font-weight: 700; color: #111; }
    .signatory-box small { font-size: 9.5px; color: #6b7280; }

    .footer { margin-top: 30px; text-align: center; color: #9ca3af; font-size: 10px; border-top: 1px solid #f3f4f6; padding-top: 12px; }
    small { color: #6b7280; font-size: 10px; }
  </style>
</head>
<body>
  <div class="header">
    <div class="logo-block">
      <h1>InvoiceAI</h1>
      <div class="biz-name">${business_name || 'Your Company Pvt Ltd'}</div>
      ${business_gstin ? `<p><strong>GSTIN:</strong> ${business_gstin}</p>` : ''}
      ${business_address ? `<p>${business_address}</p>` : ''}
      ${business_phone ? `<p>Phone: ${business_phone}</p>` : ''}
      ${business_email ? `<p>Email: ${business_email}</p>` : ''}
    </div>
    <div class="invoice-meta">
      <h2>TAX INVOICE</h2>
      <p class="sub">Original for Recipient</p>
      <p class="number">#${invoice_number}</p>
      <p style="margin-top: 6px;"><span class="badge">${status.toUpperCase()}</span></p>
    </div>
  </div>

  <hr class="divider" />

  <div class="parties">
    <div class="party">
      <h3>Billed To (Client)</h3>
      <p class="name">${customer_name}</p>
      ${customer_gstin ? `<p><strong>GSTIN:</strong> ${customer_gstin}</p>` : '<p style="color:#b45309">Consumer (B2C)</p>'}
      ${customer_address ? `<p>${customer_address}</p>` : ''}
      ${city || state ? `<p>${[city, state, pincode].filter(Boolean).join(', ')}</p>` : ''}
      ${customer_email ? `<p>${customer_email}</p>` : ''}
    </div>
    <div class="party">
      <h3>Place of Supply / Details</h3>
      <p><strong>Place of Supply:</strong> ${state || (is_interstate ? 'Interstate' : 'Intrastate')}</p>
      <p><strong>Tax Type:</strong> ${is_interstate ? 'Inter-State (IGST 100%)' : 'Intra-State (CGST 50% + SGST 50%)'}</p>
      <p><strong>Currency:</strong> INR (₹)</p>
    </div>
  </div>

  <div class="dates">
    <div class="date-item">
      <label>Invoice Date</label>
      <p>${new Date(invoice_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
    </div>
    <div class="date-item">
      <label>Due Date</label>
      <p>${new Date(due_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
    </div>
    <div class="date-item">
      <label>Supply Nature</label>
      <p>${is_interstate ? 'Interstate' : 'Intrastate'}</p>
    </div>
  </div>

  <table class="items">
    <thead>
      <tr>
        <th style="width:28px; text-align:center">#</th>
        <th>Description</th>
        <th class="center">HSN/SAC</th>
        <th class="right">Qty</th>
        <th class="right">Rate</th>
        <th class="center">GST%</th>
        <th class="right">Tax</th>
        <th class="right">Total (₹)</th>
      </tr>
    </thead>
    <tbody>${itemsHtml}</tbody>
  </table>

  <div class="bottom-layout">
    <div class="left-side">
      <div class="words-box">
        <h4>Total Amount in Words</h4>
        <p>${amountToIndianWords(total_amount)}</p>
      </div>

      ${(bank_name || account_no || upi_id) ? `
      <div class="bank-box">
        <h4>Bank Remittance & UPI Details</h4>
        ${bank_name ? `<p>Bank Name: <strong>${bank_name}</strong></p>` : ''}
        ${account_no ? `<p>A/C Number: <strong class="font-mono">${account_no}</strong></p>` : ''}
        ${ifsc ? `<p>IFSC Code: <strong class="font-mono">${ifsc}</strong></p>` : ''}
        ${upi_id ? `<p>UPI ID: <strong class="font-mono" style="color:#059669">${upi_id}</strong></p>` : ''}
      </div>` : ''}
    </div>

    <div class="summary-box">
      <table>
        <tr class="subtotal-row"><td>Taxable Subtotal</td><td style="text-align:right">${toINR(subtotal)}</td></tr>
        ${taxRows}
        <tr class="total-row"><td>Invoice Total</td><td style="text-align:right">${toINR(total_amount)}</td></tr>
        ${parseFloat(amount_paid || 0) > 0 ? `<tr><td>Amount Paid</td><td style="text-align:right">- ${toINR(amount_paid)}</td></tr>` : ''}
        <tr class="due-row"><td>Balance Due</td><td style="text-align:right">${toINR(amount_due)}</td></tr>
      </table>
    </div>
  </div>

  ${notes ? `<div class="notes"><h4>Notes</h4><p>${notes}</p></div>` : ''}
  ${terms ? `<div class="notes" style="margin-top:8px"><h4>Terms & Conditions</h4><p>${terms}</p></div>` : ''}

  <div class="signatory">
    <div class="signatory-box">
      <p>For ${business_name || 'Your Company Pvt Ltd'}</p>
      <small>Authorized Signatory</small>
    </div>
  </div>

  <div class="footer">
    <p>Generated by InvoiceAI &bull; GST Compliant Computer Generated Invoice</p>
  </div>
</body>
</html>`;

  const outputDir = path.join(__dirname, '../generated-pdf');
  if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });

  const filename = `${invoice_number.replace(/[^a-z0-9]/gi, '-')}-${Date.now()}.pdf`;
  const outputPath = path.join(outputDir, filename);

  const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setContent(html, { waitUntil: 'networkidle0' });
  await page.pdf({ path: outputPath, format: 'A4', printBackground: true, margin: { top: '0', bottom: '0' } });
  await browser.close();

  return outputPath;
};

module.exports = { generateInvoicePDF };
