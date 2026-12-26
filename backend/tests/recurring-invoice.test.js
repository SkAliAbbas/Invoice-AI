const test = require('node:test');
const assert = require('node:assert/strict');
const { addDays, nextOccurrence } = require('../services/recurring-date.service');
const { recalcTotals } = require('../services/invoice-calculation.service');

test('weekly recurring dates advance by seven calendar days', () => {
  assert.equal(nextOccurrence('2026-12-23', 'weekly', 23), '2026-12-30');
});

test('monthly schedules preserve their anchor day across short months', () => {
  assert.equal(nextOccurrence('2027-01-31', 'monthly', 31), '2027-02-28');
  assert.equal(nextOccurrence('2027-02-28', 'monthly', 31), '2027-03-31');
});

test('quarterly schedules and payment due dates advance correctly', () => {
  assert.equal(nextOccurrence('2026-11-30', 'quarterly', 30), '2027-02-28');
  assert.equal(addDays('2026-12-23', 15), '2027-01-07');
});

test('recurring invoice calculation preserves manual invoice GST calculations', () => {
  const totals = recalcTotals([
    { name: 'Service', quantity: 2, unit_price: 1000, gst_rate: 18 },
  ], false);
  assert.equal(totals.subtotal, 2000);
  assert.equal(totals.cgst_amount, 180);
  assert.equal(totals.sgst_amount, 180);
  assert.equal(totals.igst_amount, 0);
  assert.equal(totals.total_amount, 2360);
});
