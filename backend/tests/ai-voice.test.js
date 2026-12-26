const test = require('node:test');
const assert = require('node:assert/strict');
const aiService = require('../services/ai.service');

const originalGroqKey = process.env.GROQ_API_KEY;

test('voice transcription reports missing Groq configuration instead of inventing invoice data', async () => {
  delete process.env.GROQ_API_KEY;

  await assert.rejects(
    aiService.transcribeAndExtractVoice(Buffer.from('recorded audio'), 'audio/webm', []),
    (error) => {
      assert.equal(error.status, 503);
      assert.match(error.message, /GROQ_API_KEY/);
      return true;
    }
  );
});

test('voice text fallback parses a real spoken invoice phrase', () => {
  const parsed = aiService.heuristicParseInvoiceText(
    'Invoice to Rahul Sharma for 3 days consulting at 25000 per day, 18% GST',
    [{ id: 42, name: 'Rahul Sharma', state: 'Karnataka' }]
  );

  assert.equal(parsed.matched_customer_id, 42);
  assert.equal(parsed.items.length, 1);
  assert.equal(parsed.items[0].quantity, 3);
  assert.equal(parsed.items[0].unit_price, 25000);
  assert.equal(parsed.gst_rate, 18);
});

test.after(() => {
  if (originalGroqKey === undefined) delete process.env.GROQ_API_KEY;
  else process.env.GROQ_API_KEY = originalGroqKey;
});
