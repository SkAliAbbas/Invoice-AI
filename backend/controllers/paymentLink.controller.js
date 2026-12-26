const crypto = require('crypto');
const pool = require('../config/db');
const { asyncHandler } = require('../middleware/errorHandler');
const razorpay = require('../services/razorpay.service');

const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

const createPaymentLinkWithRetry = async (payload) => {
  let retries = 0;
  while (true) {
    try {
      return await razorpay.createPaymentLink(payload);
    } catch (error) {
      if (!razorpay.isRateLimitError(error) || retries >= 5) throw error;
      const requestedWait = Number.isFinite(error.retryAfterMs)
        ? error.retryAfterMs : Math.min(1000 * (2 ** retries), 15000);
      if (requestedWait > 30000) throw error;
      await wait(Math.max(500, requestedWait) + Math.floor(Math.random() * 300));
      retries += 1;
    }
  }
};

const getPaymentLink = asyncHandler(async (req, res) => {
  const [invoiceRows] = await pool.query(
    'SELECT id, total_amount, amount_paid FROM invoices WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]
  );
  if (!invoiceRows.length) return res.status(404).json({ success: false, message: 'Invoice not found' });

  const [rows] = await pool.query(
    `SELECT id, provider_link_id, reference_id, short_url, amount, amount_paid, status, created_at
       FROM invoice_payment_links
      WHERE invoice_id = ? AND user_id = ? AND provider = 'razorpay'
      ORDER BY id ASC`,
    [req.params.id, req.user.id]
  );
  const amountDue = Math.max(0, Number(invoiceRows[0].total_amount) - Number(invoiceRows[0].amount_paid || 0));
  const activeLinks = rows.filter((row) => ['created', 'issued', 'partially_paid', 'pending'].includes(String(row.status).toLowerCase()));
  const latestLink = rows[rows.length - 1] || null;
  const acceptedLinkCap = activeLinks.reduce((maximum, row) => Math.max(maximum, Number(row.amount || 0)), 0);
  const maxPaymentAmount = acceptedLinkCap || razorpay.getPaymentLinkLimitPaise() / 100;
  const activeLinkAmount = activeLinks.reduce((sum, row) => sum
    + Math.max(0, Number(row.amount) - Number(row.amount_paid || 0)), 0);
  res.json({ success: true, data: {
    payment_links: rows,
    payment_link: latestLink,
    amount_due: amountDue,
    max_payment_amount: maxPaymentAmount,
    unallocated_balance: Math.max(0, amountDue - activeLinkAmount),
    overallocated_balance: Math.max(0, activeLinkAmount - amountDue),
    installment: latestLink ? {
      amount: Number(latestLink.amount),
      amount_paid: Number(latestLink.amount_paid || 0),
      balance_due: amountDue,
      max_payment_amount: maxPaymentAmount,
    } : null,
  } });
});

const createInvoicePaymentLink = asyncHandler(async (req, res) => {
  const conn = await pool.getConnection();
  let transactionStarted = false;
  try {
    await conn.beginTransaction();
    transactionStarted = true;
    const [rows] = await conn.query(
      `SELECT i.id, i.invoice_number, i.status, i.total_amount, i.amount_paid,
              c.name AS customer_name, c.email AS customer_email, c.phone AS customer_phone
         FROM invoices i JOIN customers c ON c.id = i.customer_id
        WHERE i.id = ? AND i.user_id = ? FOR UPDATE`,
      [req.params.id, req.user.id]
    );
    if (!rows.length) {
      await conn.rollback();
      transactionStarted = false;
      return res.status(404).json({ success: false, message: 'Invoice not found' });
    }
    const invoice = rows[0];
    if (invoice.status === 'cancelled') {
      await conn.rollback();
      transactionStarted = false;
      return res.status(400).json({ success: false, message: 'A cancelled invoice cannot receive payments.' });
    }

    const amountDuePaise = razorpay.decimalToPaise(invoice.total_amount) - razorpay.decimalToPaise(invoice.amount_paid);
    if (!Number.isSafeInteger(amountDuePaise) || amountDuePaise < 1) {
      await conn.rollback();
      transactionStarted = false;
      return res.status(400).json({ success: false, message: 'Invoice has no outstanding balance.' });
    }

    const configuredInstallmentPaise = razorpay.getPaymentLinkLimitPaise();
    let maxInstallmentPaise = configuredInstallmentPaise;
    let limitRetryCount = 0;

    // Existing active links already reserve part of the balance; only create links for the unallocated remainder.
    const [existingLinks] = await conn.query(
      `SELECT id, provider_link_id, reference_id, short_url, amount, amount_paid, status, created_at
         FROM invoice_payment_links
        WHERE invoice_id = ? AND user_id = ? AND provider = 'razorpay'
          AND status IN ('created', 'issued', 'partially_paid', 'pending')
        ORDER BY id ASC`,
      [invoice.id, req.user.id]
    );
    const reservedPaise = existingLinks.reduce((sum, link) => sum + Math.max(0,
      razorpay.decimalToPaise(link.amount) - razorpay.decimalToPaise(link.amount_paid || 0)), 0);
    if (reservedPaise > amountDuePaise) {
      await conn.rollback();
      transactionStarted = false;
      return res.status(409).json({
        success: false,
        message: 'Existing unpaid Razorpay links exceed the current invoice balance. Cancel or settle those links before creating more links.',
      });
    }

    let remainingToLinkPaise = amountDuePaise - reservedPaise;
    const createdLinks = [];
    let providerFailure = null;
    let referenceIndex = 0;
    while (remainingToLinkPaise >= 100 && referenceIndex < 50) {
      const installmentPaise = razorpay.getInstallmentAmountPaise(remainingToLinkPaise, maxInstallmentPaise);
      const referenceId = `IA${invoice.id}${Date.now()}${crypto.randomBytes(3).toString('hex')}${referenceIndex}`;
      let paymentLink;
      try {
        paymentLink = await createPaymentLinkWithRetry({
          amount: installmentPaise,
          currency: 'INR',
          accept_partial: true,
          first_min_partial_amount: 100,
          reference_id: referenceId,
          description: `Invoice ${invoice.invoice_number}`,
          customer: {
            name: invoice.customer_name,
            ...(invoice.customer_email ? { email: invoice.customer_email } : {}),
            ...(invoice.customer_phone ? { contact: invoice.customer_phone } : {}),
          },
          notify: { sms: false, email: false },
          reminder_enable: false,
          callback_url: `${process.env.RAZORPAY_CALLBACK_URL || process.env.CLIENT_URL || 'http://localhost:3001'}/invoices/${invoice.id}?payment=success`,
          callback_method: 'get',
          notes: { invoice_id: String(invoice.id), user_id: String(req.user.id), installment: String(referenceIndex + 1) },
        });
      } catch (error) {
        const reducedLimit = razorpay.isPaymentLinkAmountLimitError(error)
          ? razorpay.reduceInstallmentLimit(installmentPaise) : null;
        if (reducedLimit && limitRetryCount < 24) {
          maxInstallmentPaise = reducedLimit;
          limitRetryCount += 1;
          continue;
        }
        providerFailure = error;
        break;
      }
      if (!paymentLink.id || !paymentLink.short_url) {
        providerFailure = Object.assign(new Error('Razorpay returned an incomplete payment link response. Please retry.'), { status: 502 });
        break;
      }
      await conn.query(
        `INSERT INTO invoice_payment_links
           (invoice_id, user_id, provider, provider_link_id, reference_id, short_url, amount, amount_paid, status)
         VALUES (?, ?, 'razorpay', ?, ?, ?, ?, 0, ?)`,
        [invoice.id, req.user.id, paymentLink.id, referenceId, paymentLink.short_url,
          installmentPaise / 100, paymentLink.status || 'issued']
      );
      createdLinks.push({
        provider_link_id: paymentLink.id,
        short_url: paymentLink.short_url,
        amount: installmentPaise / 100,
        amount_paid: 0,
        status: paymentLink.status || 'issued',
      });
      remainingToLinkPaise -= installmentPaise;
      referenceIndex += 1;
      limitRetryCount = 0;
      if (remainingToLinkPaise >= 100) await wait(350);
    }

    if (providerFailure && createdLinks.length === 0) {
      await conn.rollback();
      transactionStarted = false;
      throw providerFailure;
    }
    const [allLinks] = await conn.query(
      `SELECT id, provider_link_id, reference_id, short_url, amount, amount_paid, status, created_at
         FROM invoice_payment_links WHERE invoice_id = ? AND user_id = ? AND provider = 'razorpay'
        ORDER BY id ASC`, [invoice.id, req.user.id]
    );
    if (allLinks.length) {
      await conn.query("UPDATE invoices SET status = 'sent' WHERE id = ? AND status = 'draft'", [invoice.id]);
    }
    await conn.commit();
    transactionStarted = false;
    res.status(createdLinks.length ? 201 : 200).json({ success: true, data: {
      payment_links: allLinks,
      created_count: createdLinks.length,
      amount_due: amountDuePaise / 100,
      max_payment_amount: maxInstallmentPaise / 100,
      installment_cap_adjusted: maxInstallmentPaise < configuredInstallmentPaise,
      unallocated_balance: Math.max(0, remainingToLinkPaise) / 100,
      warning: providerFailure?.message || (remainingToLinkPaise > 0 ? 'Some balance remains without a payment link. Try again after checking the account limit.' : null),
    } });
  } catch (err) {
    if (transactionStarted) await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
});

const recordWebhook = asyncHandler(async (req, res) => {
  if (!process.env.RAZORPAY_WEBHOOK_SECRET) {
    return res.status(503).json({ success: false, message: 'Razorpay webhook secret is not configured.' });
  }
  const signature = req.get('x-razorpay-signature');
  if (!razorpay.verifyWebhookSignature(req.rawBody, signature)) {
    return res.status(400).json({ success: false, message: 'Invalid Razorpay webhook signature.' });
  }

  let event;
  try {
    event = JSON.parse(req.rawBody.toString('utf8'));
  } catch {
    return res.status(400).json({ success: false, message: 'Invalid Razorpay webhook payload.' });
  }
  const eventId = req.get('x-razorpay-event-id');
  if (!eventId) return res.status(400).json({ success: false, message: 'Missing Razorpay event ID.' });

  const supportedEvents = new Set([
    'payment_link.paid', 'payment_link.partially_paid',
    'payment_link.cancelled', 'payment_link.expired',
  ]);
  if (!supportedEvents.has(event.event)) return res.json({ success: true, message: 'Event ignored.' });

  const linkEntity = event.payload?.payment_link?.entity;
  if (!linkEntity?.id) return res.status(400).json({ success: false, message: 'Payment link ID is missing.' });

  const [linkRows] = await pool.query(
    `SELECT id, invoice_id, user_id FROM invoice_payment_links
      WHERE provider = 'razorpay' AND provider_link_id = ? LIMIT 1`,
    [linkEntity.id]
  );
  if (!linkRows.length) {
    console.warn('Ignoring Razorpay event for unknown payment link:', linkEntity.id);
    return res.json({ success: true, message: 'Unknown payment link ignored.' });
  }
  const link = linkRows[0];

  if (event.event === 'payment_link.cancelled' || event.event === 'payment_link.expired') {
    await pool.query(
      'UPDATE invoice_payment_links SET status = ? WHERE id = ?', [linkEntity.status || event.event.split('.')[1], link.id]
    );
    return res.json({ success: true, message: 'Payment link status updated.' });
  }

  const captured = razorpay.getCapturedPayment(event);
  if (!captured) {
    return res.json({ success: true, message: 'Uncaptured payment ignored.' });
  }
  const { payment, amountRupees } = captured;
  if (!payment.id) return res.status(400).json({ success: false, message: 'Captured payment ID is missing.' });
  const timestamp = Number(payment.created_at);
  const paymentDate = Number.isFinite(timestamp) && timestamp > 0
    ? new Date(timestamp * 1000).toISOString().slice(0, 10)
    : new Date().toISOString().slice(0, 10);
  const method = ['cash', 'bank_transfer', 'upi', 'cheque', 'card'].includes(payment.method)
    ? payment.method : 'other';

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [lockedLinks] = await conn.query(
      `SELECT id, invoice_id, user_id FROM invoice_payment_links
        WHERE id = ? FOR UPDATE`, [link.id]
    );
    const lockedLink = lockedLinks[0];
    if (!lockedLink) {
      await conn.rollback();
      return res.json({ success: true, message: 'Payment link was removed; event ignored.' });
    }

    try {
      await conn.query(
        `INSERT INTO payment_provider_events
           (provider, provider_event_id, provider_payment_id, payment_link_id, invoice_id, user_id, event_type, amount)
         VALUES ('razorpay', ?, ?, ?, ?, ?, ?, ?)`,
        [eventId, payment.id, lockedLink.id, lockedLink.invoice_id, lockedLink.user_id, event.event, amountRupees]
      );
    } catch (err) {
      if (err.code === 'ER_DUP_ENTRY') {
        await conn.rollback();
        return res.json({ success: true, message: 'Duplicate payment event ignored.' });
      }
      throw err;
    }

    const [invoiceRows] = await conn.query(
      'SELECT total_amount, amount_paid FROM invoices WHERE id = ? AND user_id = ? FOR UPDATE',
      [lockedLink.invoice_id, lockedLink.user_id]
    );
    if (!invoiceRows.length) throw new Error('Invoice linked to this payment no longer exists.');
    const invoice = invoiceRows[0];
    const balance = razorpay.calculateInvoicePayment(invoice.total_amount, invoice.amount_paid, captured.amountPaise);
    const note = balance.creditBalance > 0.01
      ? `Razorpay payment link ${linkEntity.id}; credit balance ₹${balance.creditBalance.toFixed(2)} needs review.`
      : `Razorpay payment link ${linkEntity.id}`;
    if (balance.creditBalance > 0.01) {
      console.error(`[PAYMENT RECONCILIATION] Invoice ${lockedLink.invoice_id} received ₹${balance.creditBalance.toFixed(2)} above its total; payment recorded for review.`);
    }

    await conn.query(
      `INSERT INTO payments (invoice_id, user_id, amount, payment_date, payment_method, reference_no, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [lockedLink.invoice_id, lockedLink.user_id, amountRupees, paymentDate, method,
        payment.id, note]
    );
    await conn.query(
      'UPDATE invoices SET amount_paid = ?, status = ? WHERE id = ?',
      [balance.amountPaid.toFixed(2), balance.status, lockedLink.invoice_id]
    );
    await conn.query(
      `UPDATE invoice_payment_links
          SET amount_paid = GREATEST(amount_paid, ?),
              status = IF(status = 'paid', status, ?)
        WHERE id = ?`,
      [Number(linkEntity.amount_paid || 0) / 100,
        event.event === 'payment_link.paid' ? 'paid' : (linkEntity.status || 'partially_paid'), lockedLink.id]
    );
    await conn.commit();
    return res.json({
      success: true,
      message: balance.creditBalance > 0.01
        ? `Payment recorded; invoice has a ₹${balance.creditBalance.toFixed(2)} credit balance to review.`
        : 'Razorpay payment reconciled.',
    });
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
});

module.exports = { getPaymentLink, createInvoicePaymentLink, recordWebhook };
