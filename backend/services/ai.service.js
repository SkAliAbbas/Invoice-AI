const { GoogleGenAI } = require('@google/genai');

let genAIClient = null;
const getClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  if (!genAIClient) {
    genAIClient = new GoogleGenAI({ apiKey });
  }
  return genAIClient;
};

// ─── Smart Heuristic Parser (Fallback & High-Accuracy NLP Engine) ───
const heuristicParseInvoiceText = (text, userCustomers = []) => {
  const clean = text.trim();
  const lower = clean.toLowerCase();

  // 1. Identify GST Rate first
  let gstRate = 18;
  const gstMatch = clean.match(/(\d{1,2}(?:\.\d+)?)\s*(?:%|percent)\s*(?:gst|tax)?/i) || clean.match(/gst\s*(?:rate|@|at)?\s*(\d{1,2}(?:\.\d+)?)\s*(?:%|percent)/i);
  if (gstMatch && [0, 5, 12, 18, 28].includes(parseFloat(gstMatch[1]))) {
    gstRate = parseFloat(gstMatch[1]);
  }

  // 2. Identify Due Days
  let dueDays = 15;
  const dueMatch = clean.match(/due\s+(?:in|after)?\s*(\d+)\s*days?/i) || clean.match(/net\s*(\d+)/i);
  if (dueMatch && dueMatch[1]) {
    dueDays = parseInt(dueMatch[1], 10);
  }

  // 3. Customer Identification
  let matchedCustomer = null;
  let customerName = '';
  let matchedTokenInText = '';

  // Priority A: Check user recorded customers (match full name or first/last names/tokens)
  if (Array.isArray(userCustomers) && userCustomers.length) {
    for (const c of userCustomers) {
      const cNameLower = (c.name || '').toLowerCase();
      const tokens = cNameLower.split(/\s+/).filter(t => t.length >= 2);

      // Direct full name substring
      if (lower.includes(cNameLower)) {
        matchedCustomer = c;
        customerName = c.name;
        matchedTokenInText = c.name;
        break;
      }

      // Word boundary token check (e.g. 'ali', 'rahul', 'priya', 'amit')
      for (const token of tokens) {
        const tokenRegex = new RegExp('\\b' + token + '\\b', 'i');
        if (tokenRegex.test(clean)) {
          matchedCustomer = c;
          customerName = c.name;
          matchedTokenInText = token;
          break;
        }
      }
      if (matchedCustomer) break;
    }
  }

  // Priority B: Regex pattern extraction for new customer name
  if (!customerName) {
    const custPatterns = [
      /(?:create\s+(?:an?\s+)?(?:invoice|bill)\s+(?:for|to)|invoice\s+(?:to|for)|bill\s+(?:to|for)|client(?:\s*:\s*|\s+is\s+)|customer(?:\s*:\s*|\s+is\s+)|to\s+)([a-zA-Z0-9\s&.,'-]+?)(?:\s+(?:for|with|dated|items?)\b|\s*,|\s*\.|\s*(?=\d+\s+[a-zA-Z])|$)/i,
      /^([a-zA-Z0-9\s&.,'-]{3,35})\s*,\s*\d+/i,
    ];

    for (const regex of custPatterns) {
      const m = clean.match(regex);
      if (m && m[1]) {
        const candidate = m[1].trim()
          .replace(/^(create\s+(?:an?\s+)?(?:invoice|bill)\s+(?:for|to)|invoice\s+(?:to|for)|bill\s+(?:to|for)|to)\s+/i, '')
          .replace(/^(mr\.|ms\.|shri|dr\.)\s*/i, '');
        if (candidate.length >= 2 && !/^(invoice|bill|client|customer|cash|total|due|the|a|an)$/i.test(candidate)) {
          customerName = candidate.charAt(0).toUpperCase() + candidate.slice(1);
          matchedTokenInText = candidate;
          break;
        }
      }
    }
  }

  // Priority C: If no specific customer was spoken but user has recorded customers, default to the first recorded customer instead of "Cash Client"
  if (!customerName && Array.isArray(userCustomers) && userCustomers.length > 0) {
    matchedCustomer = userCustomers[0];
    customerName = userCustomers[0].name;
  }

  // 4. Line Items Extraction
  // Strip out customer prefix and tax clauses to leave clean item expressions
  let workingText = clean;
  if (matchedTokenInText) {
    const tokenEscaped = matchedTokenInText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    workingText = workingText.replace(new RegExp('(?:(?:create\\s+(?:an?\\s+)?(?:invoice|bill)|invoice|bill)\\s+(?:for|to)|customer|client|to)?\\s*' + tokenEscaped, 'i'), '');
  }
  workingText = workingText
    .replace(/^(?:create\s+(?:an?\s+)?(?:invoice|bill)\s+(?:for|to)|invoice\s+(?:to|for)|bill\s+(?:to|for))\s*/i, '')
    .replace(/(?:due\s+(?:in|after)?\s*\d+\s*days?|net\s*\d+)/gi, '')
    .replace(/\b\d{1,2}(?:\.\d+)?\s*(?:%|percent)\s*(?:gst|tax)?/gi, '')
    .trim();

  const items = [];

  // Match items: e.g. "5 laptops at 40000", "10 keyboards at 500", "3 days consulting at 25000", "2 tables for 4000", "500 liters diesel at 92"
  const itemPattern = /(\d+(?:\.\d+)?)\s+([a-zA-Z0-9\s/'-]+?)\s+(?:at|@|for|rate|price|rs\.?|₹|inr|costs?)\s*(?:₹|rs\.?|inr\s*)?(\d+(?:,\d+)*(?:\.\d+)?)(?:\s*(?:rupees|rs|inr|per\s+[a-z]+|\/[a-z]+|each))?/gi;

  let match;
  while ((match = itemPattern.exec(workingText)) !== null) {
    const qty = parseFloat(match[1]);
    let rawName = match[2].trim().replace(/^(and|plus|also|,)\s+/i, '').trim();
    const price = parseFloat(match[3].replace(/,/g, ''));
    let unit = 'pcs';

    // Check if unit is part of rawName (e.g. "days consulting", "liters diesel delivery", "kg sugar", "loaves of bread")
    const unitMatch = rawName.match(/^(days?|hours?|hrs|kg|kgs|liters?|litres?|ltrs?|boxes?|packets?|pkts?|meters?|mtrs?|bags?|loaves|units?|pcs|pieces?)\s+(?:of\s+)?(.+)$/i);
    if (unitMatch) {
      const u = unitMatch[1].toLowerCase();
      if (u.includes('day')) unit = 'days';
      else if (u.includes('hr') || u.includes('hour')) unit = 'hrs';
      else if (u.includes('kg')) unit = 'kgs';
      else if (u.includes('liter') || u.includes('ltr')) unit = 'ltr';
      else if (u.includes('box')) unit = 'box';
      else if (u.includes('pkt') || u.includes('packet')) unit = 'pkt';
      else if (u.includes('meter') || u.includes('mtr')) unit = 'mtr';
      else if (u.includes('bag')) unit = 'bag';
      else if (u.includes('loav') || u.includes('unit')) unit = 'unit';
      rawName = unitMatch[2].trim();
    }

    if (price > 0 && rawName.length > 0) {
      items.push({
        name: rawName.charAt(0).toUpperCase() + rawName.slice(1),
        description: `${qty} ${unit} @ ₹${price}`,
        hsn_code: '9983',
        quantity: qty,
        unit,
        unit_price: price,
        gst_rate: gstRate,
      });
    }
  }

  // Fallback for simple single item e.g. "laptop repair 5000" or "consulting 25000"
  if (!items.length) {
    const simpleMatch = workingText.match(/([a-zA-Z\s/'-]{3,40}?)\s+(?:at|@|for)?\s*(?:₹|rs\.?|inr\s*)?(\d+(?:,\d+)*(?:\.\d+)?)(?:\s*(?:rupees|rs|inr))?$/i);
    if (simpleMatch) {
      const rawName = simpleMatch[1].trim().replace(/^(for|with)\s+/i, '');
      const price = parseFloat(simpleMatch[2].replace(/,/g, ''));
      if (price > 0 && rawName.length >= 2) {
        items.push({
          name: rawName.charAt(0).toUpperCase() + rawName.slice(1),
          description: `Standard supply @ ₹${price}`,
          hsn_code: '9983',
          quantity: 1,
          unit: 'unit',
          unit_price: price,
          gst_rate: gstRate,
        });
      }
    }
  }

  const customerGstin = matchedCustomer?.gstin || (clean.match(/\b\d{2}[A-Z]{5}\d{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}\b/)?.[0] || '');
  const customerPhone = matchedCustomer?.phone || '';
  const customerAddress = matchedCustomer?.address || '';
  const customerState = matchedCustomer?.state || '';

  return {
    customer_name: customerName,
    customer_gstin: customerGstin,
    customer_phone: customerPhone,
    customer_address: customerAddress,
    customer_state: customerState,
    matched_customer_id: matchedCustomer ? matchedCustomer.id : null,
    matched_customer: matchedCustomer || null,
    due_days: dueDays,
    items,
    review_notes: items.length ? '' : 'No clear item name and price could be extracted. Add the invoice item and amount manually.',
    gst_rate: gstRate,
    notes: `Voice/NLP details: "${clean.slice(0, 100)}${clean.length > 100 ? '...' : ''}"`,
    is_interstate: false,
  };
};

// ─── Gemini Structured NLP Invoice Parser ───
const parseInvoiceTextWithGemini = async (text, userCustomers = []) => {
  const client = getClient();
  if (!client) {
    if (process.env.GROQ_API_KEY) {
      const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: process.env.GROQ_TEXT_MODEL || 'openai/gpt-oss-120b',
          temperature: 0,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: 'You extract invoice details for Indian MSMEs. Understand English and Indian languages including Hindi, Tamil, Telugu, Kannada, Malayalam, Marathi, Bengali, Gujarati, Punjabi, and code-mixed speech. Preserve customer and item names as spoken. Convert spoken quantities, currency amounts, and GST percentages to numbers. Never invent a customer, item, quantity, price, GSTIN, or phone; use empty strings/defaults when absent. Return JSON with customer_name, customer_phone, customer_gstin, customer_address, due_days (default 15), is_interstate (default false), notes, review_notes (short list of uncertain or inferred fields, empty string if none), and items array of {name, description, hsn_code, quantity, unit, unit_price, gst_rate}. Use GST rates only 0, 5, 12, 18, or 28; default to 18 only when no rate is stated.' },
            { role: 'user', content: `Extract this invoice description. Existing customers (match only if clearly the same person/company): ${JSON.stringify(userCustomers.map(({ id, name, email, phone, company, gstin, address, state }) => ({ id, name, email, phone, company, gstin, address, state })))}\n\nDescription:\n${text}` },
          ],
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        const error = new Error(result.error?.message || `Groq invoice extraction failed (HTTP ${response.status}).`);
        error.status = response.status === 429 ? 429 : (response.status >= 500 ? 502 : 400);
        throw error;
      }
      try {
        const parsed = JSON.parse(result.choices?.[0]?.message?.content || '{}');
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || !Array.isArray(parsed.items)) throw new Error('Invalid invoice shape');
        return parsed;
      } catch {
        const error = new Error('Groq returned an invalid invoice draft. Please retry or edit the fields manually.');
        error.status = 502;
        throw error;
      }
    }
    return heuristicParseInvoiceText(text, userCustomers);
  }

  const systemInstruction = `
You are an expert Indian GST billing and invoice assistant for MSMEs and SMEs.
Given an informal sentence, voice transcription, or note describing an invoice, extract the structured details strictly as JSON.

Schema requirements:
{
  "customer_name": "string (name of company or client)",
  "customer_phone": "string (optional phone number or empty)",
  "customer_gstin": "string (15 character Indian GSTIN or empty)",
  "customer_address": "string (optional address or empty)",
  "due_days": "number (default 15 if unspecified)",
  "is_interstate": "boolean (false if within same state, true if outside)",
  "notes": "string (any specific terms, PO number, or note)",
  "review_notes": "string (uncertain or inferred customer, amount, quantity, or GST details; empty if none)",
  "items": [
    {
      "name": "string (item/service title)",
      "description": "string (short description)",
      "hsn_code": "string (4-8 digit HSN/SAC code, default 9983 for services)",
      "quantity": "number",
      "unit": "string (e.g. days, kg, pcs, units, hrs, boxes)",
      "unit_price": "number (base price without GST)",
      "gst_rate": "number (must be one of 0, 5, 12, 18, 28. Default 18 if unspecified)"
    }
  ]
}

Only return pure JSON without markdown backticks or extra commentary.
`;

  try {
    const response = await client.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: [
        {
          role: 'user',
          parts: [{ text: `System Instruction:\n${systemInstruction}\n\nInvoice text description:\n"${text}"` }],
        },
      ],
      config: {
        responseMimeType: 'application/json',
      },
    });

    const outputText = response.text || (response.candidates && response.candidates[0]?.content?.parts?.[0]?.text);
    if (!outputText) throw new Error('Empty response from Gemini');

    const parsed = JSON.parse(outputText.trim().replace(/^```json/i, '').replace(/```$/i, '').trim());
    return parsed;
  } catch (err) {
    console.warn('Gemini NLP parse failed, falling back to heuristic parser:', err.message);
    return heuristicParseInvoiceText(text, userCustomers);
  }
};

// ─── Gemini Multimodal OCR Image / Document Extractor ───
const extractInvoiceFromImage = async (fileBuffer, mimeType = 'image/jpeg', userCustomers = []) => {
  const client = getClient();
  if (!client) {
    const groqKey = process.env.GROQ_API_KEY;
    if (!groqKey) {
      const error = new Error('Invoice image scanning is not configured. Add GEMINI_API_KEY or GROQ_API_KEY to backend/.env.');
      error.status = 503;
      throw error;
    }
    if (!Buffer.isBuffer(fileBuffer) || fileBuffer.length === 0) {
      const error = new Error('The selected image is empty. Choose another image and retry.');
      error.status = 400;
      throw error;
    }
    const normalizedImageType = String(mimeType || '').toLowerCase();
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(normalizedImageType)) {
      const error = new Error('Groq image scanning currently accepts JPG, PNG, and WEBP images.');
      error.status = 415;
      throw error;
    }
    const prompt = `Read this Indian invoice image carefully. It may be handwritten, unevenly written, tilted, or lightly noisy. Return ONLY a JSON object with customer_name, customer_phone, customer_gstin, customer_address, invoice_number, invoice_date (YYYY-MM-DD or empty), due_days (default 15), is_interstate (boolean), notes, items array containing name, description, hsn_code, quantity, unit, unit_price, gst_rate. Never invent unreadable values: use empty string for missing text and null for uncertain numeric values. Preserve the visible language and names. Amounts are INR. GST rates must be one of 0,5,12,18,28 if visible; otherwise null. Existing possible customers: ${JSON.stringify(userCustomers.map(({ id, name, company }) => ({ id, name, company })))}. Include an _review_notes string naming any field that is unclear or uncertain.`;
    try {
      const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${groqKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: process.env.GROQ_VISION_MODEL || 'qwen/qwen3.8-27b',
          temperature: 0,
          response_format: { type: 'json_object' },
          messages: [{ role: 'user', content: [
            { type: 'text', text: prompt },
            { type: 'image_url', image_url: { url: `data:${normalizedImageType};base64,${fileBuffer.toString('base64')}` } },
          ] }],
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        const error = new Error(result.error?.message || `Groq image extraction failed (HTTP ${response.status}).`);
        error.status = response.status === 429 ? 429 : (response.status >= 500 ? 502 : 400);
        throw error;
      }
      const parsed = JSON.parse(result.choices?.[0]?.message?.content || '{}');
      if (!Array.isArray(parsed.items)) throw new Error('Vision model returned no items array.');
      return parsed;
    } catch (err) {
      if (err.status) throw err;
      const error = new Error(`Could not read this invoice image: ${err.message}`);
      error.status = 502;
      throw error;
    }
  }

  const base64Data = fileBuffer.toString('base64');

  const prompt = `
You are a state-of-the-art Indian GST Invoice and Bill OCR Extraction Engine.
Analyze the attached invoice/bill image or document. Extract every detail into structured JSON matching this schema:

{
  "customer_name": "string (billed to customer/client name)",
  "customer_phone": "string (phone/mobile or empty)",
  "customer_gstin": "string (15 character GSTIN of buyer/customer if present, or empty)",
  "customer_address": "string (address of customer/buyer or empty)",
  "invoice_number": "string (e.g. INV-2026-0042, or empty)",
  "invoice_date": "string (YYYY-MM-DD if found, or empty)",
  "due_days": "number (default 15 if not specified)",
  "is_interstate": "boolean (true if IGST is charged, false if CGST+SGST)",
  "notes": "string (bank remittance info, terms, or reference notes)",
  "items": [
    {
      "name": "string (product or service name)",
      "description": "string (details/specifications)",
      "hsn_code": "string (HSN/SAC code if found, default 9983)",
      "quantity": "number (default 1)",
      "unit": "string (e.g. pcs, kg, units, days, mtr, box)",
      "unit_price": "number (rate per unit before tax)",
      "gst_rate": "number (applicable GST %: 0, 5, 12, 18, 28)"
    }
  ]
}

Return ONLY valid JSON without extra text or markdown formatting.
`;

  try {
    const response = await client.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: [
        {
          role: 'user',
          parts: [
            {
              inlineData: {
                data: base64Data,
                mimeType: mimeType || 'image/jpeg',
              },
            },
            { text: prompt },
          ],
        },
      ],
      config: {
        responseMimeType: 'application/json',
      },
    });

    const outputText = response.text || (response.candidates && response.candidates[0]?.content?.parts?.[0]?.text);
    if (!outputText) throw new Error('Empty response from Gemini Vision');

    const parsed = JSON.parse(outputText.trim().replace(/^```json/i, '').replace(/```$/i, '').trim());
    return parsed;
  } catch (err) {
    console.error('Gemini Multimodal extraction error:', err);
    throw err;
  }
};

// ─── AI Proactive Dashboard Insights Generator ───
const generateDashboardInsights = async (dashboardStats, user) => {
  const { total_revenue = 0, total_invoices = 0, pending_count = 0, overdue_amount = 0, recent_invoices = [] } = dashboardStats;

  // Base algorithmic business insights
  const algorithmicInsights = [];

  if (overdue_amount > 0) {
    algorithmicInsights.push(
      `You have ₹${parseFloat(overdue_amount).toLocaleString('en-IN')} in overdue receivables. Consider sending a 1-tap WhatsApp payment reminder to expedite settlement.`
    );
  } else if (pending_count > 0) {
    algorithmicInsights.push(
      `${pending_count} pending invoices are currently awaiting payment settlement. All receivables are within healthy credit limits.`
    );
  } else {
    algorithmicInsights.push(
      `All customer accounts are currently fully reconciled with zero overdue balances.`
    );
  }

  if (total_revenue > 0) {
    algorithmicInsights.push(
      `Total invoiced volume stands at ₹${parseFloat(total_revenue).toLocaleString('en-IN')} across ${total_invoices} tax invoices. Ensure GSTR-1 outward supply reconciliation.`
    );
  } else {
    algorithmicInsights.push(
      `Create your first GST invoice using voice, text prompt, or bill drag-and-drop to start tracking automated cash flow.`
    );
  }

  const client = getClient();
  if (!client) {
    return algorithmicInsights;
  }

  try {
    const prompt = `
Given this MSME business metrics:
- Business: ${user?.business_name || 'Indian Micro-Enterprise'}
- Total Revenue: ₹${total_revenue}
- Total Invoices: ${total_invoices}
- Overdue Receivables: ₹${overdue_amount}
- Pending Invoices: ${pending_count}

Generate 2 to 3 sharp, highly practical, 1-2 sentence financial insights and suggestions in clean English tailored for an Indian business owner.
Return strictly a JSON array of strings: ["insight 1", "insight 2", "insight 3"].
`;

    const response = await client.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      config: { responseMimeType: 'application/json' },
    });

    const outputText = response.text || (response.candidates && response.candidates[0]?.content?.parts?.[0]?.text);
    if (outputText) {
      const parsed = JSON.parse(outputText.trim());
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch (err) {
    console.warn('Gemini insights generation fallback:', err.message);
  }

  return algorithmicInsights;
};

// ─── Real AI Chat with Business Context ───
const chatWithBusinessContext = async (message, history = [], businessContext = {}) => {
  const client = getClient();

  const contextPrompt = `
You are InvoiceAI Copilot, an expert financial adviser and billing assistant for Indian businesses.
The user's current business profile:
- Business Name: ${businessContext.user?.business_name || 'My Enterprise'}
- GSTIN: ${businessContext.user?.gstin || 'Unregistered / Composition'}
- Total Revenue: ₹${businessContext.total_revenue || 0}
- Total Invoices: ${businessContext.total_invoices || 0}
- Overdue Balance: ₹${businessContext.overdue_amount || 0}
- Customer Count: ${businessContext.customer_count || 0}

Answer the user's question with concise, actionable, and courteous guidance.
Always format currency in INR (₹) with Indian number format. Reference CGST/SGST/IGST and Indian compliance where appropriate.
`;

  if (!client) {
    if (process.env.GROQ_API_KEY) {
      const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: process.env.GROQ_TEXT_MODEL || 'openai/gpt-oss-120b',
          temperature: 0.2,
          messages: [
            { role: 'system', content: `${contextPrompt}\nUse only the supplied business metrics as facts. If asked for row-level invoice/customer data that is not included, say you do not have that detail and direct the user to the invoice/customer pages. Never claim to send messages, create invoices, or change records.` },
            ...(history || []).slice(-10).map((entry) => ({ role: entry.role === 'user' ? 'user' : 'assistant', content: String(entry.content || entry.message || '').slice(0, 4000) })),
            { role: 'user', content: message },
          ],
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        const error = new Error(result.error?.message || `Groq chat failed (HTTP ${response.status}).`);
        error.status = response.status === 429 ? 429 : (response.status >= 500 ? 502 : 400);
        throw error;
      }
      return result.choices?.[0]?.message?.content || 'I could not generate a response. Please try again.';
    }
    // Contextual local assistant fallback
    const lower = message.toLowerCase();
    if (lower.includes('overdue') || lower.includes('pending') || lower.includes('owe')) {
      return `According to your current ledger, you have ₹${(businessContext.overdue_amount || 0).toLocaleString('en-IN')} in overdue receivables. You can open any invoice under the "Invoices" tab and click "Share on WhatsApp" to send payment reminders with bank remittance details.`;
    }
    if (lower.includes('revenue') || lower.includes('sales') || lower.includes('turnover')) {
      return `Your total recorded turnover stands at ₹${(businessContext.total_revenue || 0).toLocaleString('en-IN')} across ${businessContext.total_invoices || 0} issued invoices.`;
    }
    if (lower.includes('gst') || lower.includes('tax')) {
      return `Your business is registered with GSTIN ${businessContext.user?.gstin || 'Not Configured'}. Standard rates of 0%, 5%, 12%, 18%, and 28% are configured for auto-calculation (CGST+SGST intra-state or IGST inter-state).`;
    }
    return `Hello! I am your InvoiceAI Financial Copilot. You can ask me to analyze overdue receivables, calculate GST liabilities, or guide invoice creation via voice and text prompts.`;
  }

  try {
    const formattedHistory = (history || []).map(h => ({
      role: h.role === 'user' ? 'user' : 'model',
      parts: [{ text: h.content || h.message || '' }],
    }));

    const contents = [
      ...formattedHistory,
      {
        role: 'user',
        parts: [{ text: `${contextPrompt}\n\nUser Question: ${message}` }],
      },
    ];

    const response = await client.models.generateContent({
      model: 'gemini-2.5-flash',
      contents,
    });

    return response.text || response.candidates?.[0]?.content?.parts?.[0]?.text || 'No response generated.';
  } catch (err) {
    console.error('Gemini chat error:', err.message);
    return `I am currently analyzing your ledger locally. Your business has ₹${(businessContext.total_revenue || 0).toLocaleString('en-IN')} in revenue and ₹${(businessContext.overdue_amount || 0).toLocaleString('en-IN')} in pending receivables.`;
  }
};

// ─── Groq Whisper Audio Transcription + Invoice Extraction ───
const transcribeAndExtractVoice = async (audioBuffer, mimeType = 'audio/webm', userCustomers = []) => {
  const groqApiKey = process.env.GROQ_API_KEY;
  if (!groqApiKey) {
    const error = new Error('Voice transcription is not configured. Add GROQ_API_KEY to backend/.env and restart the server.');
    error.status = 503;
    throw error;
  }

  if (!Buffer.isBuffer(audioBuffer) || audioBuffer.length === 0) {
    const error = new Error('The audio recording is empty. Please record again.');
    error.status = 400;
    throw error;
  }

  const normalizedMimeType = String(mimeType || 'audio/webm').split(';')[0].trim().toLowerCase();
  const supportedAudioTypes = new Set([
    'audio/webm', 'audio/wav', 'audio/x-wav', 'audio/mpeg', 'audio/mp3',
    'audio/mp4', 'audio/aac', 'audio/ogg', 'audio/flac', 'audio/aiff',
    'audio/x-m4a', 'video/webm',
  ]);
  if (!supportedAudioTypes.has(normalizedMimeType)) {
    const error = new Error('This audio format is not supported. Record in the browser or upload WebM, WAV, MP3, M4A, OGG, or FLAC audio.');
    error.status = 415;
    throw error;
  }

  try {
    const extensionByType = {
      'audio/webm': 'webm', 'video/webm': 'webm', 'audio/wav': 'wav', 'audio/x-wav': 'wav',
      'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/mp4': 'mp4', 'audio/aac': 'aac',
      'audio/ogg': 'ogg', 'audio/flac': 'flac', 'audio/aiff': 'aiff', 'audio/x-m4a': 'm4a',
    };
    const form = new FormData();
    form.append('file', new Blob([audioBuffer], { type: normalizedMimeType }), `invoice-voice.${extensionByType[normalizedMimeType] || 'webm'}`);
    form.append('model', process.env.GROQ_TRANSCRIPTION_MODEL || 'whisper-large-v3');
    form.append('response_format', 'json');
    const response = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${groqApiKey}` },
      body: form,
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(result.error?.message || `Groq transcription failed (HTTP ${response.status}).`);
      error.status = response.status === 429 ? 429 : (response.status >= 500 ? 502 : 400);
      throw error;
    }
    const transcription = String(result.text || '').trim();
    if (!transcription) {
      const error = new Error('No speech could be recognized. Please record again in a quieter place.');
      error.status = 422;
      throw error;
    }
    const parsed = await parseInvoiceTextWithGemini(transcription, userCustomers);
    const items = Array.isArray(parsed.items) ? parsed.items.filter((item) =>
      item && typeof item.name === 'string' && item.name.trim() &&
      Number.isFinite(Number(item.quantity)) && Number(item.quantity) > 0 &&
      Number.isFinite(Number(item.unit_price)) && Number(item.unit_price) >= 0
    ) : [];
    if (!transcription) {
      const error = new Error('No speech could be recognized. Please record again in a quieter place.');
      error.status = 422;
      throw error;
    }
    if (!items.length) {
      const error = new Error('Speech was transcribed, but invoice items were unclear. Review the transcript and add item details manually.');
      error.status = 422;
      throw error;
    }

    return { ...parsed, transcription, items, transcription_provider: 'groq-whisper' };
  } catch (err) {
    if (err.status) throw err;
    console.error('Groq voice transcription failed:', err.message);
    const error = new Error('Voice transcription is temporarily unavailable. Please retry or use the text input.');
    error.status = 502;
    throw error;
  }
};

module.exports = {
  parseInvoiceTextWithGemini,
  extractInvoiceFromImage,
  transcribeAndExtractVoice,
  generateDashboardInsights,
  chatWithBusinessContext,
  heuristicParseInvoiceText,
};
