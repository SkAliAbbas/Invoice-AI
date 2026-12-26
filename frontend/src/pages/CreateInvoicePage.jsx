import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus, Trash2, ArrowLeft, AlertCircle, Check
} from 'lucide-react';
import PageHeader from '../components/PageHeader';
import SectionCard from '../components/SectionCard';
import InvoicePreview from '../components/InvoicePreview';
import AIInvoiceExtractor from '../components/AIInvoiceExtractor';
import { invoiceService, customerService, productService } from '../services';
import { useAuth } from '../context/AuthContext';
import {
  INDIAN_STATES, GST_SLABS, STANDARD_UNITS, PAYMENT_TERMS,
  getStateFromGstin, formatINR
} from '../utils/indiaGst';

export default function CreateInvoicePage() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [customers, setCustomers] = useState([]);
  const [products, setProducts] = useState([]);
  const [loadingData, setLoadingData] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [createdViaNlp, setCreatedViaNlp] = useState(false);
  const [extractionNotice, setExtractionNotice] = useState('');

  // Form Fields
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [placeOfSupply, setPlaceOfSupply] = useState('27');
  const [invoiceDate, setInvoiceDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [paymentTerms, setPaymentTerms] = useState('net_15');
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 15);
    return d.toISOString().slice(0, 10);
  });
  const [poNumber, setPoNumber] = useState('');
  const [isInterstate, setIsInterstate] = useState(false);
  const [notes, setNotes] = useState('Thank you for your business. Please remit payments directly to our registered bank account.');
  const [terms, setTerms] = useState('1. Payment is due within agreed terms.\n2. Interest @ 18% p.a. will be charged on overdue payments.\n3. Goods once sold will not be taken back.');

  // Line Items
  const [items, setItems] = useState([
    {
      product_id: '',
      name: '',
      description: '',
      hsn_sac_code: '',
      quantity: 1,
      unit: 'pcs',
      unit_price: '',
      gst_rate: 18,
    },
  ]);

  const sellerState = useMemo(() => {
    return getStateFromGstin(user?.gstin) || { code: '27', name: 'Maharashtra' };
  }, [user]);

  useEffect(() => {
    Promise.all([
      customerService.getAll({ limit: 100 }),
      productService.getAll({ limit: 100 }),
    ])
      .then(([custRes, prodRes]) => {
        const custList = custRes.data?.data?.customers || [];
        setCustomers(custList);
        if (custList.length > 0) {
          setSelectedCustomerId(custList[0].id);
        }
        setProducts(prodRes.data?.data?.products || []);
      })
      .catch(() => {
        setErrorMsg('Failed to load customers and product catalog.');
      })
      .finally(() => setLoadingData(false));
  }, []);

  const selectedCustomer = useMemo(() => {
    return customers.find((c) => String(c.id) === String(selectedCustomerId)) || null;
  }, [customers, selectedCustomerId]);

  useEffect(() => {
    if (selectedCustomer) {
      let customerStateCode = '27';
      if (selectedCustomer.gstin) {
        const inferred = getStateFromGstin(selectedCustomer.gstin);
        if (inferred) customerStateCode = inferred.code;
      } else if (selectedCustomer.state) {
        const found = INDIAN_STATES.find(
          (s) => s.name.toLowerCase() === selectedCustomer.state.toLowerCase()
        );
        if (found) customerStateCode = found.code;
      }

      setPlaceOfSupply(customerStateCode);

      const sellerCode = sellerState.code;
      setIsInterstate(customerStateCode !== sellerCode);
    }
  }, [selectedCustomer, sellerState]);

  const handlePlaceOfSupplyChange = (code) => {
    setPlaceOfSupply(code);
    setIsInterstate(code !== sellerState.code);
  };

  const handleInvoiceDateChange = (val) => {
    setInvoiceDate(val);
    const days = PAYMENT_TERMS.find((t) => t.id === paymentTerms)?.days || 15;
    const d = new Date(val);
    d.setDate(d.getDate() + days);
    setDueDate(d.toISOString().slice(0, 10));
  };

  const handlePaymentTermsChange = (termId) => {
    setPaymentTerms(termId);
    const days = PAYMENT_TERMS.find((t) => t.id === termId)?.days || 0;
    const d = new Date(invoiceDate);
    d.setDate(d.getDate() + days);
    setDueDate(d.toISOString().slice(0, 10));
  };

  const handleAddItem = () => {
    setItems([
      ...items,
      {
        product_id: '',
        name: '',
        description: '',
        hsn_sac_code: '',
        quantity: 1,
        unit: 'pcs',
        unit_price: '',
        gst_rate: 18,
      },
    ]);
  };

  const handleRemoveItem = (idx) => {
    if (items.length <= 1) return;
    setItems(items.filter((_, i) => i !== idx));
  };

  const handleItemChange = (idx, field, value) => {
    const updated = [...items];
    updated[idx][field] = value;
    setItems(updated);
  };

  const handleSelectProduct = (idx, productId) => {
    const prod = products.find((p) => String(p.id) === String(productId));
    const updated = [...items];
    if (prod) {
      updated[idx].product_id = prod.id;
      updated[idx].name = prod.name;
      updated[idx].description = prod.description || '';
      updated[idx].hsn_sac_code = prod.hsn_sac_code || '';
      updated[idx].unit_price = prod.price;
      updated[idx].unit = prod.unit || 'pcs';
      updated[idx].gst_rate = prod.gst_rate ?? 18;
    } else {
      updated[idx].product_id = '';
    }
    setItems(updated);
  };

  const calculatedTotals = useMemo(() => {
    let subtotal = 0;
    let cgst = 0;
    let sgst = 0;
    let igst = 0;

    const processed = items.map((item) => {
      const qty = parseFloat(item.quantity) || 0;
      const rate = parseFloat(item.unit_price) || 0;
      const lineSubtotal = qty * rate;
      const gstRate = parseFloat(item.gst_rate) || 0;
      const gstAmount = (lineSubtotal * gstRate) / 100;
      const lineTotal = lineSubtotal + gstAmount;

      subtotal += lineSubtotal;

      if (isInterstate) {
        igst += gstAmount;
      } else {
        cgst += gstAmount / 2;
        sgst += gstAmount / 2;
      }

      return {
        ...item,
        subtotal: lineSubtotal,
        gst_amount: gstAmount,
        total_price: lineTotal,
      };
    });

    const grandTotal = subtotal + cgst + sgst + igst;

    return {
      subtotal,
      cgst,
      sgst,
      igst,
      total: grandTotal,
      items: processed,
    };
  }, [items, isInterstate]);

  const handleAIExtracted = async (extracted) => {
    setErrorMsg('');
    setCreatedViaNlp(true);

    if (!extracted) return;

    // 1. Customer mapping (prioritize matched customer ID from database, then name/token match)
    let matchedId = extracted.matched_customer_id;
    const custName = (extracted.customer_name || '').trim();

    if (matchedId) {
      const match = customers.find((c) => String(c.id) === String(matchedId));
      if (match) {
        setSelectedCustomerId(String(match.id));
      } else if (extracted.matched_customer) {
        setCustomers((prev) => [extracted.matched_customer, ...prev]);
        setSelectedCustomerId(String(matchedId));
      } else {
        setSelectedCustomerId(String(matchedId));
      }
    } else if (custName) {
      const match = customers.find((c) => {
        const cLower = c.name.toLowerCase();
        const target = custName.toLowerCase();
        return (
          cLower === target ||
          cLower.includes(target) ||
          target.includes(cLower) ||
          (c.company && c.company.toLowerCase().includes(target)) ||
          target.split(/\s+/).some((t) => t.length >= 3 && cLower.includes(t)) ||
          cLower.split(/\s+/).some((t) => t.length >= 3 && target.includes(t))
        );
      });

      if (match) {
        matchedId = match.id;
        setSelectedCustomerId(String(match.id));
      } else {
        try {
          const stateName = extracted.customer_gstin
            ? (getStateFromGstin(extracted.customer_gstin)?.name || 'Maharashtra')
            : (extracted.customer_state || 'Maharashtra');

          const createRes = await customerService.create({
            name: custName,
            phone: extracted.customer_phone || '',
            gstin: extracted.customer_gstin || '',
            address: extracted.customer_address || '',
            state: stateName,
          });

          const newId = createRes.data?.data?.id || createRes.data?.data?.customer?.id || `temp_${Date.now()}`;
          const newCust = {
            id: newId,
            name: custName,
            phone: extracted.customer_phone || '',
            gstin: extracted.customer_gstin || '',
            address: extracted.customer_address || '',
            state: stateName,
          };
          setCustomers((prev) => [newCust, ...prev]);
          matchedId = newId;
          setSelectedCustomerId(String(newId));
        } catch (err) {
          console.warn('Could not auto-create customer in DB:', err);
          const fallbackId = `temp_${Date.now()}`;
          const fallbackCust = {
            id: fallbackId,
            name: custName,
            phone: extracted.customer_phone || '',
            gstin: extracted.customer_gstin || '',
            address: extracted.customer_address || '',
            state: 'Maharashtra',
          };
          setCustomers((prev) => [fallbackCust, ...prev]);
          matchedId = fallbackId;
          setSelectedCustomerId(String(fallbackId));
        }
      }
    } else {
      // If customer name wasn't explicitly mentioned in speech, auto-select first existing customer
      if (customers.length > 0) {
        matchedId = customers[0].id;
        setSelectedCustomerId(String(customers[0].id));
      }
    }

    // 2. Invoice Date & Due Date
    if (extracted.invoice_date) {
      setInvoiceDate(extracted.invoice_date);
    }
    if (extracted.due_date) {
      setDueDate(extracted.due_date);
    } else if (extracted.due_days !== undefined && extracted.due_days !== null) {
      const days = parseInt(extracted.due_days, 10) || 15;
      const baseDate = extracted.invoice_date ? new Date(extracted.invoice_date) : new Date();
      baseDate.setDate(baseDate.getDate() + days);
      setDueDate(baseDate.toISOString().slice(0, 10));
      if (days === 0) setPaymentTerms('due_on_receipt');
      else if (days <= 15) setPaymentTerms('net_15');
      else if (days <= 30) setPaymentTerms('net_30');
      else setPaymentTerms('custom');
    }

    // 3. Tax, State & Interstate
    if (extracted.customer_gstin) {
      const inferred = getStateFromGstin(extracted.customer_gstin);
      if (inferred) {
        setPlaceOfSupply(inferred.code);
        setIsInterstate(inferred.code !== sellerState.code);
      }
    } else if (extracted.place_of_supply) {
      const st = INDIAN_STATES.find(
        (s) => s.code === extracted.place_of_supply || s.name.toLowerCase() === extracted.place_of_supply.toLowerCase()
      );
      if (st) {
        setPlaceOfSupply(st.code);
        setIsInterstate(st.code !== sellerState.code);
      }
    } else if (typeof extracted.is_interstate === 'boolean') {
      setIsInterstate(extracted.is_interstate);
    }

    // 4. PO / Reference Number
    if (extracted.invoice_number || extracted.po_number || extracted.reference_number) {
      setPoNumber(extracted.invoice_number || extracted.po_number || extracted.reference_number || '');
    }

    // 5. Notes & Terms
    if (extracted.notes) {
      setNotes(extracted.notes);
    }
    if (extracted.terms) {
      setTerms(extracted.terms);
    }

    // 6. Line items mapping
    if (Array.isArray(extracted.items) && extracted.items.length > 0) {
      const mappedItems = extracted.items.map((it) => {
        const rawUnit = (it.unit || 'pcs').toLowerCase();
        let unit = 'pcs';
        if (rawUnit.includes('day')) unit = 'days';
        else if (rawUnit.includes('kg')) unit = 'kgs';
        else if (rawUnit.includes('hour') || rawUnit.includes('hr')) unit = 'hrs';
        else if (rawUnit.includes('meter') || rawUnit.includes('mtr')) unit = 'mtr';
        else if (rawUnit.includes('box')) unit = 'box';
        else if (rawUnit.includes('pkt') || rawUnit.includes('pack')) unit = 'pkt';
        else if (rawUnit.includes('liter') || rawUnit.includes('litre') || rawUnit.includes('ltr')) unit = 'ltr';
        else if (rawUnit.includes('set')) unit = 'set';
        else if (rawUnit.includes('bag')) unit = 'bag';
        else if (rawUnit.includes('month')) unit = 'month';
        else if (rawUnit.includes('no')) unit = 'nos';
        else if (rawUnit.includes('unit') || rawUnit.includes('loav')) unit = 'unit';
        else if (rawUnit.includes('pc') || rawUnit.includes('piece')) unit = 'pcs';

        const qty = parseFloat(it.quantity ?? it.qty ?? 1) || 1;
        const price = parseFloat(it.unit_price ?? it.price ?? it.rate ?? it.amount ?? 0) || 0;
        const rawGst = Number(it.gst_rate ?? it.tax_rate ?? it.gst ?? 18);
        const gstRate = [0, 5, 12, 18, 28].includes(rawGst) ? rawGst : 18;

        return {
          product_id: '',
          name: it.name || it.item_name || it.title || 'Extracted Item',
          description: it.description || '',
          hsn_sac_code: it.hsn_code || it.hsn_sac_code || it.hsn || '9983',
          quantity: qty,
          unit: unit,
          unit_price: price,
          gst_rate: gstRate,
        };
      });
      setItems(mappedItems);
    }

    const itemsCount = extracted.items?.length || 0;
    const finalCustName = custName || (matchedId && customers.find(c => String(c.id) === String(matchedId))?.name) || 'Selected Customer';

    setExtractionNotice(
      `Voice/OCR draft prepared for "${finalCustName}" with ${itemsCount} line item(s). Confirm customer, quantity, unit price, and GST against what you said or wrote before generating the invoice.${extracted.review_notes ? ` Model flagged: ${extracted.review_notes}` : ''}`
    );

    setTimeout(() => {
      const formEl = document.getElementById('invoice-form-section');
      if (formEl) {
        formEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 120);
  };

  const handleSubmitInvoice = async (e) => {
    e.preventDefault();
    if (!selectedCustomerId) {
      setErrorMsg('Please select a customer for this invoice.');
      return;
    }

    const invalidItem = items.find((it) => !it.name.trim() || !it.unit_price || parseFloat(it.unit_price) <= 0);
    if (invalidItem) {
      setErrorMsg('Please provide a valid item description and price for all line items.');
      return;
    }

    try {
      setSubmitting(true);
      setErrorMsg('');

      const payload = {
        customer_id: selectedCustomerId,
        invoice_date: invoiceDate,
        due_date: dueDate,
        is_interstate: isInterstate ? 1 : 0,
        notes,
        terms,
        created_via_nlp: createdViaNlp ? 1 : 0,
        items: items.map((it) => ({
          product_id: it.product_id || null,
          name: it.name,
          description: it.description || null,
          hsn_sac_code: it.hsn_sac_code || null,
          quantity: parseFloat(it.quantity) || 1,
          unit: it.unit || 'pcs',
          unit_price: parseFloat(it.unit_price),
          gst_rate: parseFloat(it.gst_rate) || 0,
        })),
      };

      const { data } = await invoiceService.create(payload);
      const invoiceId = data.data?.id;
      navigate(`/invoices/${invoiceId}`);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to generate invoice.');
    } finally {
      setSubmitting(false);
    }
  };

  const previewInvoiceData = {
    invoice_number: 'INV-DRAFT',
    invoice_date: invoiceDate,
    due_date: dueDate,
    po_number: poNumber,
    is_interstate: isInterstate,
    customer_name: selectedCustomer?.name,
    customer_company: selectedCustomer?.company,
    customer_gstin: selectedCustomer?.gstin,
    customer_address: selectedCustomer?.address,
    place_of_supply: INDIAN_STATES.find((s) => s.code === placeOfSupply)?.name,
    subtotal: calculatedTotals.subtotal,
    cgst_amount: calculatedTotals.cgst,
    sgst_amount: calculatedTotals.sgst,
    igst_amount: calculatedTotals.igst,
    total_amount: calculatedTotals.total,
    amount_paid: 0,
    items: calculatedTotals.items,
    notes,
    terms,
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Create Tax Invoice"
        subtitle="Automated Place of Supply tax determination per Indian CGST Rules."
        action={
          <button
            onClick={() => navigate('/invoices')}
            className="flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 shadow-xs hover:bg-gray-50 transition"
          >
            <ArrowLeft size={13} />
            <span>Cancel</span>
          </button>
        }
      />

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-700">
          <AlertCircle size={14} />
          <span>{errorMsg}</span>
        </div>
      )}

      {extractionNotice && (
        <div className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
          <Check size={14} className="text-emerald-600 shrink-0" />
          <span>{extractionNotice}</span>
        </div>
      )}

      {/* AI Extraction Suite (Voice Speech, NLP Text, Drag & Drop OCR) */}
      <AIInvoiceExtractor onExtracted={handleAIExtracted} existingCustomers={customers} />

      <form id="invoice-form-section" onSubmit={handleSubmitInvoice} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Form */}
        <div className="lg:col-span-7 space-y-5">
          {/* Section 1: Customer Details */}
          <SectionCard title="1. Customer & Place of Supply">
            <div className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Customer *
                  </label>
                  {customers.length === 0 ? (
                    <div className="flex items-center justify-between rounded-md border border-amber-200 bg-amber-50 p-2 text-xs text-amber-800">
                      <span>No customers added</span>
                      <button
                        type="button"
                        onClick={() => navigate('/customers')}
                        className="font-medium underline text-blue-600"
                      >
                        + Add Customer
                      </button>
                    </div>
                  ) : (
                    <select
                      value={String(selectedCustomerId || '')}
                      onChange={(e) => setSelectedCustomerId(e.target.value)}
                      className="w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                      required
                    >
                      <option value="">-- Select or Auto-Extracted Customer --</option>
                      {customers.map((c) => (
                        <option key={c.id} value={String(c.id)}>
                          {c.name} {c.company ? `(${c.company})` : ''}
                        </option>
                      ))}
                    </select>
                  )}
                  {selectedCustomer?.gstin && (
                    <p className="mt-1 font-mono text-[11px] text-gray-500">
                      GSTIN: <span className="font-medium text-gray-800">{selectedCustomer.gstin}</span>
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Place of Supply (State) *
                  </label>
                  <select
                    value={placeOfSupply}
                    onChange={(e) => handlePlaceOfSupplyChange(e.target.value)}
                    className="w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                  >
                    {INDIAN_STATES.map((s) => (
                      <option key={s.code} value={s.code}>
                        {s.code} — {s.name}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-[11px] text-gray-500">
                    Seller: <span className="font-medium text-gray-800">{sellerState.name} ({sellerState.code})</span>
                  </p>
                </div>
              </div>

              {/* Tax Supply Notice Banner */}
              <div className="flex items-center justify-between rounded-md border border-gray-200 bg-gray-50 p-2.5 text-xs">
                <div className="text-gray-700">
                  <span className="font-semibold text-gray-900">
                    {isInterstate ? 'Interstate Supply:' : 'Intrastate Supply:'}
                  </span>{' '}
                  <span>
                    {isInterstate
                      ? 'IGST (Integrated Tax) applied at full rate.'
                      : 'CGST + SGST split 50/50.'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsInterstate(!isInterstate)}
                  className="font-medium text-blue-600 hover:underline text-[11px] shrink-0 ml-2"
                >
                  Override
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Invoice Date *
                  </label>
                  <input
                    type="date"
                    value={invoiceDate}
                    onChange={(e) => handleInvoiceDateChange(e.target.value)}
                    className="w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Terms
                  </label>
                  <select
                    value={paymentTerms}
                    onChange={(e) => handlePaymentTermsChange(e.target.value)}
                    className="w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                  >
                    {PAYMENT_TERMS.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Due Date *
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  PO / Reference Number (Optional)
                </label>
                <input
                  type="text"
                  value={poNumber}
                  onChange={(e) => setPoNumber(e.target.value)}
                  placeholder="e.g. PO-2026-9912"
                  className="w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 placeholder:text-gray-400 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                />
              </div>
            </div>
          </SectionCard>

          {/* Section 2: Line Items */}
          <SectionCard
            title="2. Items & Tax Table"
            action={
              <button
                type="button"
                onClick={handleAddItem}
                className="flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
              >
                <Plus size={13} />
                <span>Add Item</span>
              </button>
            }
          >
            <div className="space-y-3">
              {items.map((item, index) => (
                <div
                  key={index}
                  className="rounded-md border border-gray-200 bg-gray-50/50 p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between border-b border-gray-200 pb-1.5">
                    <span className="text-xs font-medium text-gray-700">
                      Line Item #{index + 1}
                    </span>
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(index)}
                        className="text-gray-400 hover:text-red-600 text-xs flex items-center gap-1 transition"
                      >
                        <Trash2 size={12} />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-start">
                    <div className="sm:col-span-8 space-y-1.5">
                      {products.length > 0 && (
                        <select
                          value={item.product_id}
                          onChange={(e) => handleSelectProduct(index, e.target.value)}
                          className="w-full rounded border border-gray-200 bg-white px-2 py-1 text-[11px] text-gray-700 outline-none"
                        >
                          <option value="">-- Choose from Catalog or Enter Below --</option>
                          {products.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} — {formatINR(p.price)} ({p.gst_rate}% GST)
                            </option>
                          ))}
                        </select>
                      )}
                      <input
                        type="text"
                        value={item.name}
                        onChange={(e) => handleItemChange(index, 'name', e.target.value)}
                        placeholder="Item or Service Name *"
                        className="w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-900 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                        required
                      />
                      <input
                        type="text"
                        value={item.description}
                        onChange={(e) => handleItemChange(index, 'description', e.target.value)}
                        placeholder="Description (optional)"
                        className="w-full rounded-md border border-gray-200 bg-white px-3 py-1 text-xs text-gray-600 placeholder:text-gray-400 outline-none focus:border-blue-500"
                      />
                    </div>

                    <div className="sm:col-span-4">
                      <label className="block text-[11px] font-medium text-gray-600 mb-1">
                        HSN / SAC Code
                      </label>
                      <input
                        type="text"
                        value={item.hsn_sac_code}
                        onChange={(e) => handleItemChange(index, 'hsn_sac_code', e.target.value)}
                        placeholder="e.g. 1905"
                        className="w-full font-mono rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                    <div>
                      <label className="block text-[11px] font-medium text-gray-600 mb-1">
                        Quantity *
                      </label>
                      <input
                        type="number"
                        min="0.001"
                        step="any"
                        value={item.quantity}
                        onChange={(e) => handleItemChange(index, 'quantity', e.target.value)}
                        className="w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 outline-none focus:border-blue-500"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-gray-600 mb-1">
                        Unit
                      </label>
                      <select
                        value={item.unit}
                        onChange={(e) => handleItemChange(index, 'unit', e.target.value)}
                        className="w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 outline-none focus:border-blue-500"
                      >
                        {STANDARD_UNITS.map((u) => (
                          <option key={u.value} value={u.value}>
                            {u.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-gray-600 mb-1">
                        Rate (₹) *
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={item.unit_price}
                        onChange={(e) => handleItemChange(index, 'unit_price', e.target.value)}
                        placeholder="0.00"
                        className="w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-mono text-gray-900 outline-none focus:border-blue-500"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-gray-600 mb-1">
                        GST Slab
                      </label>
                      <select
                        value={item.gst_rate}
                        onChange={(e) => handleItemChange(index, 'gst_rate', Number(e.target.value))}
                        className="w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 outline-none focus:border-blue-500"
                      >
                        {GST_SLABS.map((s) => (
                          <option key={s.value} value={s.value}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex justify-between items-center text-xs pt-1.5 border-t border-gray-200 text-gray-500">
                    <span>
                      Subtotal: {formatINR((parseFloat(item.quantity) || 0) * (parseFloat(item.unit_price) || 0))}
                    </span>
                    <span className="font-medium text-gray-900">
                      Total: {formatINR(((parseFloat(item.quantity) || 0) * (parseFloat(item.unit_price) || 0)) * (1 + (parseFloat(item.gst_rate) || 0) / 100))}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </SectionCard>

          {/* Section 3: Notes & Terms */}
          <SectionCard title="3. Notes & Terms">
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Customer Notes
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Terms & Conditions
                </label>
                <textarea
                  rows={3}
                  value={terms}
                  onChange={(e) => setTerms(e.target.value)}
                  className="w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 outline-none focus:border-blue-500"
                />
              </div>
            </div>
          </SectionCard>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => navigate('/invoices')}
              className="rounded-md border border-gray-300 bg-white px-4 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex items-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-xs font-medium text-white shadow-xs hover:bg-blue-700 disabled:opacity-50 transition"
            >
              {submitting ? (
                <span>Generating Invoice...</span>
              ) : (
                <>
                  <Check size={14} />
                  <span>Issue Invoice</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Right Preview */}
        <div className="lg:col-span-5 space-y-3">
          <div className="sticky top-20">
            <div className="flex items-center justify-between pb-2">
              <span className="text-xs font-medium uppercase tracking-wider text-gray-500">
                Live Document Preview
              </span>
              <span className="rounded bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 border border-emerald-200">
                GST Compliant
              </span>
            </div>
            <InvoicePreview invoice={previewInvoiceData} business={user} />
          </div>
        </div>
      </form>
    </div>
  );
}
