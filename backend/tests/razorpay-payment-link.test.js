const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const razorpay = require('../services/razorpay.service');

test('Razorpay webhook signature accepts the exact raw body', () => {
  const body = Buffer.from('{"event":"payment_link.paid"}');
  const secret = 'test-webhook-secret';
  const signature = crypto.createHmac('sha256', secret).update(body).digest('hex');
  assert.equal(razorpay.verifyWebhookSignature(body, signature, secret), true);
});

test('Razorpay webhook signature rejects modified body, malformed signature, and missing secret', () => {
  const body = Buffer.from('{"event":"payment_link.paid"}');
  const secret = 'test-webhook-secret';
  const signature = crypto.createHmac('sha256', secret).update(body).digest('hex');
  assert.equal(razorpay.verifyWebhookSignature(Buffer.from(`${body} `), signature, secret), false);
  assert.equal(razorpay.verifyWebhookSignature(body, 'not-a-signature', secret), false);
  assert.equal(razorpay.verifyWebhookSignature(body, signature, ''), false);
});

test('captured payment webhook converts Razorpay paise to INR and rejects uncaptured events', () => {
  const event = {
    event: 'payment_link.partially_paid',
    payload: { payment: { entity: { id: 'pay_test_1', amount: 12345, currency: 'INR', captured: true } } },
  };
  const captured = razorpay.getCapturedPayment(event);
  assert.equal(captured.payment.id, 'pay_test_1');
  assert.equal(captured.amountRupees, 123.45);
  assert.equal(razorpay.getCapturedPayment({ ...event, event: 'payment_link.paid', payload: { payment: { entity: { ...event.payload.payment.entity, captured: false, status: 'authorized' } } } }), null);
});

test('captured payment webhook rejects a missing or non-INR currency', () => {
  const event = {
    event: 'payment_link.paid',
    payload: { payment: { entity: { id: 'pay_test_2', amount: 25000, captured: true } } },
  };
  assert.throws(() => razorpay.getCapturedPayment(event), { status: 400, message: /Only INR/ });
  assert.throws(() => razorpay.getCapturedPayment({
    ...event,
    payload: { payment: { entity: { ...event.payload.payment.entity, currency: 'USD' } } },
  }), { status: 400, message: /Only INR/ });
});

test('decimal conversion keeps currency arithmetic in integer paise', () => {
  assert.equal(razorpay.decimalToPaise('12345.67'), 1234567);
  assert.equal(razorpay.decimalToPaise('0.005'), 1);
  assert.equal(razorpay.decimalToPaise('0.004'), 0);
});

test('payment-link limit failures explain the account limit and include the rejected INR amount', () => {
  const message = razorpay.paymentLinkErrorMessage('amount exceeds maximum amount allowed.', 22400000);
  assert.match(message, /₹2,24,000/);
  assert.match(message, /per-transaction limit/);
  assert.match(message, /No payment link was created/);
});

test('payment-link errors without a limit description preserve the provider message', () => {
  assert.equal(razorpay.paymentLinkErrorMessage('Invalid API key', 10000), 'Invalid API key');
});

test('amount-limit failures are detected and trigger a smaller retry amount', () => {
  const error = new Error('Razorpay rejected ₹99,998.99 because it is above the current per-transaction limit for this account.');
  assert.equal(razorpay.isPaymentLinkAmountLimitError(error), true);
  assert.equal(razorpay.reduceInstallmentLimit(9999899), 4999949);
  assert.equal(razorpay.reduceInstallmentLimit(100), null);
  assert.equal(razorpay.isPaymentLinkAmountLimitError(new Error('Invalid API key')), false);
});

test('Razorpay rate-limit responses are detected and Retry-After is parsed', () => {
  assert.equal(razorpay.isRateLimitError({ status: 429 }), true);
  assert.equal(razorpay.isRateLimitError(new Error('Too many requests')), true);
  assert.equal(razorpay.isRateLimitError(new Error('Invalid API key')), false);
  assert.equal(razorpay.parseRetryAfterMs('2'), 2000);
  assert.equal(razorpay.parseRetryAfterMs('Wed, 21 Oct 2015 07:28:00 GMT', Date.parse('Wed, 21 Oct 2015 07:27:58 GMT')), 2000);
  assert.equal(razorpay.parseRetryAfterMs(null), null);
});

test('payment links default below ₹99,999 and accept a lower configured cap', () => {
  const original = process.env.RAZORPAY_MAX_PAYMENT_AMOUNT;
  try {
    delete process.env.RAZORPAY_MAX_PAYMENT_AMOUNT;
    assert.equal(razorpay.getPaymentLinkLimitPaise(), 9999899);
    process.env.RAZORPAY_MAX_PAYMENT_AMOUNT = '75000';
    assert.equal(razorpay.getPaymentLinkLimitPaise(), 7500000);
    process.env.RAZORPAY_MAX_PAYMENT_AMOUNT = '100000';
    assert.equal(razorpay.getPaymentLinkLimitPaise(), 9999899);
    process.env.RAZORPAY_MAX_PAYMENT_AMOUNT = '0';
    assert.throws(() => razorpay.getPaymentLinkLimitPaise(), { status: 500 });
  } finally {
    if (original === undefined) delete process.env.RAZORPAY_MAX_PAYMENT_AMOUNT;
    else process.env.RAZORPAY_MAX_PAYMENT_AMOUNT = original;
  }
});

test('₹2,24,000 balance is divided into links each below ₹99,999', () => {
  const cap = 9999899;
  let balance = 22400000;
  const installments = [];
  while (balance > 0) {
    const amount = razorpay.getInstallmentAmountPaise(balance, cap);
    installments.push(amount);
    balance -= amount;
  }
  assert.deepEqual(installments, [9999899, 9999899, 2400202]);
  assert.ok(installments.every((amount) => amount < 9999900));
});

test('invoice payment reconciliation handles partial, paid, and overpayment balances', () => {
  assert.deepEqual(razorpay.calculateInvoicePayment('1000.00', '250.00', 25000), {
    amountPaid: 500, amountDue: 500, status: 'partial', creditBalance: 0,
  });
  assert.deepEqual(razorpay.calculateInvoicePayment('1000.00', '750.00', 25000), {
    amountPaid: 1000, amountDue: 0, status: 'paid', creditBalance: 0,
  });
  assert.deepEqual(razorpay.calculateInvoicePayment('1000.00', '900.00', 15000), {
    amountPaid: 1000, amountDue: 0, status: 'paid', creditBalance: 50,
  });
});

test('database schema enforces webhook-event and captured-payment idempotency keys', () => {
  const schema = fs.readFileSync(path.resolve(__dirname, '../../database/schema/schema.sql'), 'utf8');
  assert.match(schema, /UNIQUE KEY uq_provider_event_id \(provider, provider_event_id\)/);
  assert.match(schema, /UNIQUE KEY uq_provider_payment_id \(provider, provider_payment_id\)/);
});
