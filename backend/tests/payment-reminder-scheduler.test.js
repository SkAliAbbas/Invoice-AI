const test = require('node:test');
const assert = require('node:assert/strict');
const { CADENCE_DAYS, selectCadenceDay } = require('../services/payment-reminder-scheduler.service');

test('automatic reminders use the day 1, 7, and 14 cadence', () => {
  assert.deepEqual(CADENCE_DAYS, [1, 7, 14]);
  assert.equal(selectCadenceDay(0), null);
  assert.equal(selectCadenceDay(1), 1);
  assert.equal(selectCadenceDay(6), 1);
  assert.equal(selectCadenceDay(7, [1]), 7);
  assert.equal(selectCadenceDay(14, [1, 7]), 14);
});

test('a delayed scheduler sends only the latest eligible cadence reminder', () => {
  assert.equal(selectCadenceDay(10), 7);
  assert.equal(selectCadenceDay(20, [1]), 14);
});

test('sent cadence slots are not selected again', () => {
  assert.equal(selectCadenceDay(6, [1]), null);
  assert.equal(selectCadenceDay(14, [1, 7, 14]), null);
});
