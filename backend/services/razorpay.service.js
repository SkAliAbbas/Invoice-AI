const crypto = require('crypto');

const getCredentials = () => {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) {
    const error = new Error('Razorpay is not configured. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to backend/.env.');
    error.status = 503;
    throw error;
  }
  return { keyId, keySecret };
};

const paymentLinkErrorMessage = (description, amountPaise) => {
  const providerMessage = String(description || '');
  if (/maximum amount|amount exceeds|amount.*limit|limit.*amount/i.test(providerMessage)) {
    const amount = Number(amountPaise) / 100;
    const formattedAmount = new Intl.NumberFormat('en-IN', {
      style: 'currency', currency: 'INR', maximumFractionDigits: 2,
    }).format(amount);
    return `Razorpay rejected ${formattedAmount} because it is above the current per-transaction limit for this account. Check Account & Settings > Transaction Limits in Razorpay, or contact Razorpay to request a higher limit. No payment link was created.`;
  }
  return providerMessage || 'Razorpay could not create the payment link. Check the test keys and invoice amount.';
};

const isPaymentLinkAmountLimitError = (error) => /amount exceeds maximum amount|above the current per-transaction limit|maximum amount allowed/i
  .test(String(error?.message || error || ''));

const reduceInstallmentLimit = (rejectedPaise) => {
  if (!Number.isSafeInteger(rejectedPaise) || rejectedPaise <= 100) return null;
  return Math.max(100, Math.floor(rejectedPaise / 2));
};

const parseRetryAfterMs = (headerValue, now = Date.now()) => {
  if (!headerValue) return null;
  const seconds = Number(headerValue);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.ceil(seconds * 1000);
  const date = Date.parse(headerValue);
  return Number.isNaN(date) ? null : Math.max(0, date - now);
};

const isRateLimitError = (error) => Number(error?.status) === 429
  || /too many requests|throttling error|rate limit exceeded/i.test(String(error?.message || error || ''));

const getPaymentLinkLimitPaise = () => {
  const hardLimitPaise = 9999899;
  const configuredAmount = process.env.RAZORPAY_MAX_PAYMENT_AMOUNT;
  const amountPaise = configuredAmount === undefined || configuredAmount.trim() === ''
    ? hardLimitPaise
    : decimalToPaise(configuredAmount);
  if (!Number.isSafeInteger(amountPaise) || amountPaise < 100) {
    const error = new Error('RAZORPAY_MAX_PAYMENT_AMOUNT must be at least 1 rupee and use a valid INR amount.');
    error.status = 500;
    throw error;
  }
  return Math.min(amountPaise, hardLimitPaise);
};

const getInstallmentAmountPaise = (balancePaise, limitPaise = getPaymentLinkLimitPaise()) => {
  if (!Number.isSafeInteger(balancePaise) || balancePaise <= 0
    || !Number.isSafeInteger(limitPaise) || limitPaise < 100) {
    throw new TypeError('Installment balance and limit must be valid positive INR paise amounts.');
  }
  return Math.min(balancePaise, limitPaise);
};

const createPaymentLink = async (payload) => {
  const { keyId, keySecret } = getCredentials();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch('https://api.razorpay.com/v1/payment_links', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(paymentLinkErrorMessage(result.error?.description, payload.amount));
      error.status = response.status === 429 ? 429 : response.status >= 500 ? 502 : 400;
      error.retryAfterMs = parseRetryAfterMs(response.headers.get('retry-after'));
      throw error;
    }
    return result;
  } catch (err) {
    if (err.status) throw err;
    const error = new Error(err.name === 'AbortError'
      ? 'Razorpay request timed out. Please retry.'
      : 'Could not connect to Razorpay. Check internet access and retry.');
    error.status = 502;
    throw error;
  } finally {
    clearTimeout(timeout);
  }
};

const verifyWebhookSignature = (rawBody, signature, secret = process.env.RAZORPAY_WEBHOOK_SECRET) => {
  if (!Buffer.isBuffer(rawBody) || !signature || !secret) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest();
  let provided;
  try {
    provided = Buffer.from(signature, 'hex');
  } catch {
    return false;
  }
  return provided.length === expected.length && crypto.timingSafeEqual(provided, expected);
};

const getCapturedPayment = (event) => {
  if (!['payment_link.paid', 'payment_link.partially_paid'].includes(event?.event)) return null;
  const payment = event.payload?.payment?.entity;
  if (!payment || (payment.captured !== true && payment.status !== 'captured')) return null;
  const amountPaise = Number(payment.amount);
  if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) {
    const error = new Error('Invalid captured payment amount.');
    error.status = 400;
    throw error;
  }
  if (payment.currency !== 'INR') {
    const error = new Error('Only INR payments can be reconciled to this invoice.');
    error.status = 400;
    throw error;
  }
  return { payment, amountPaise, amountRupees: amountPaise / 100 };
};

const decimalToPaise = (value) => {
  const text = String(value).trim();
  const match = text.match(/^(-?)(\d+)(?:\.(\d+))?$/);
  if (!match) throw new TypeError(`Invalid INR amount: ${text}`);
  const sign = match[1] === '-' ? -1 : 1;
  const fraction = match[3] || '';
  const cents = Number((fraction.slice(0, 2) || '').padEnd(2, '0'));
  const shouldRound = Number(fraction[2] || 0) >= 5;
  return sign * (Number(match[2]) * 100 + cents + (shouldRound ? 1 : 0));
};

const calculateInvoicePayment = (totalAmount, alreadyPaid, paymentAmountPaise) => {
  const totalPaise = decimalToPaise(totalAmount);
  const alreadyPaidPaise = decimalToPaise(alreadyPaid);
  if (!Number.isSafeInteger(paymentAmountPaise) || paymentAmountPaise <= 0) {
    throw new TypeError('Payment amount must be a positive integer number of paise.');
  }
  const receivedPaise = alreadyPaidPaise + paymentAmountPaise;
  const amountPaidPaise = Math.min(totalPaise, receivedPaise);
  const amountDuePaise = Math.max(0, totalPaise - receivedPaise);
  return {
    amountPaid: amountPaidPaise / 100,
    amountDue: amountDuePaise / 100,
    status: receivedPaise >= totalPaise - 1 ? 'paid' : 'partial',
    creditBalance: Math.max(0, receivedPaise - totalPaise) / 100,
  };
};

module.exports = {
  createPaymentLink,
  paymentLinkErrorMessage,
  isPaymentLinkAmountLimitError,
  reduceInstallmentLimit,
  parseRetryAfterMs,
  isRateLimitError,
  getPaymentLinkLimitPaise,
  getInstallmentAmountPaise,
  verifyWebhookSignature,
  getCapturedPayment,
  decimalToPaise,
  calculateInvoicePayment,
};
