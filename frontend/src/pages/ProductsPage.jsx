import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Plus,
  Search,
  Edit2,
  Trash2,
  AlertCircle,
  X,
  Check,
  FileSpreadsheet,
  Download,
  Upload,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import PageHeader from '../components/PageHeader';
import SectionCard from '../components/SectionCard';
import { productService } from '../services';
import { MICRO_UNITS } from '../utils/microUnitsData';

export default function ProductsPage() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  // Manual Add / Edit Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [formLoading, setFormLoading] = useState(false);
  const [formError, setFormError] = useState('');
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    category: '',
    unit: 'pcs',
    price: '',
    gst_rate: 18,
    hsn_sac_code: '',
    is_service: false,
  });

  // Excel Import Modal states
  const [isExcelModalOpen, setIsExcelModalOpen] = useState(false);
  const [excelFile, setExcelFile] = useState(null);
  const [parsedRows, setParsedRows] = useState([]);
  const [excelErrors, setExcelErrors] = useState([]);
  const [excelImporting, setExcelImporting] = useState(false);
  const [starterLoading, setStarterLoading] = useState('');
  const fileInputRef = useRef(null);

  const fetchProducts = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params = {};
      if (search.trim()) params.search = search.trim();
      if (selectedCategory) params.category = selectedCategory;

      const { data } = await productService.getAll(params);
      setProducts(data.data?.products || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load catalog');
    } finally {
      setLoading(false);
    }
  }, [search, selectedCategory]);

  useEffect(() => {
    productService
      .getCategories()
      .then(({ data }) => setCategories(data.data?.categories || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchProducts();
    }, 250);
    return () => clearTimeout(timer);
  }, [fetchProducts]);

  const notifySuccess = (msg) => {
    setActionSuccess(msg);
    setTimeout(() => setActionSuccess(''), 4500);
  };

  // ── Manual Product Modal ───────────────────────────────────────
  const handleOpenAdd = () => {
    setEditingProduct(null);
    setFormData({
      name: '',
      description: '',
      category: '',
      unit: 'pcs',
      price: '',
      gst_rate: 18,
      hsn_sac_code: '',
      is_service: false,
    });
    setFormError('');
    setIsModalOpen(true);
  };

  const handleOpenEdit = (p) => {
    setEditingProduct(p);
    setFormData({
      name: p.name || '',
      description: p.description || '',
      category: p.category || '',
      unit: p.unit || 'pcs',
      price: p.price || '',
      gst_rate: p.gst_rate ?? 18,
      hsn_sac_code: p.hsn_sac_code || '',
      is_service: Boolean(p.is_service),
    });
    setFormError('');
    setIsModalOpen(true);
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    if (!formData.name.trim() || formData.price === '' || isNaN(parseFloat(formData.price))) {
      setFormError('Product name and valid price are required');
      return;
    }

    try {
      setFormLoading(true);
      setFormError('');

      if (editingProduct) {
        await productService.update(editingProduct.id, formData);
        notifySuccess(`Updated "${formData.name}" successfully`);
      } else {
        await productService.create(formData);
        notifySuccess(`Added "${formData.name}" to catalog`);
      }

      setIsModalOpen(false);
      fetchProducts();
      productService.getCategories().then(({ data }) => setCategories(data.data?.categories || []));
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to save product');
    } finally {
      setFormLoading(false);
    }
  };

  const handleDeleteProduct = async (id, name) => {
    if (!window.confirm(`Are you sure you want to deactivate "${name}"?`)) return;
    try {
      await productService.delete(id);
      notifySuccess(`Deactivated "${name}"`);
      fetchProducts();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to remove product');
    }
  };

  // ── Excel / CSV Import Handling ─────────────────────────────────
  const handleOpenExcelModal = () => {
    setExcelFile(null);
    setParsedRows([]);
    setExcelErrors([]);
    setIsExcelModalOpen(true);
  };

  const parseExcelFile = (file) => {
    setExcelFile(file);
    setExcelErrors([]);
    setParsedRows([]);

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target.result);
        const workbook = XLSX.read(data, { type: 'array' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        const rawJson = XLSX.utils.sheet_to_json(worksheet, { defval: '' });

        if (!rawJson.length) {
          setExcelErrors(['Uploaded sheet is empty. Please verify file content.']);
          return;
        }

        const normalized = rawJson.map((row, idx) => {
          const keys = Object.keys(row);
          const findVal = (patterns) => {
            for (const key of keys) {
              const cleanKey = key.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
              for (const p of patterns) {
                if (cleanKey === p.toLowerCase().replace(/[^a-z0-9]/g, '')) {
                  return row[key];
                }
              }
            }
            return '';
          };

          const name = String(findVal(['name', 'productname', 'itemname', 'product', 'item', 'title'])).trim();
          const description = String(findVal(['description', 'desc', 'details', 'particulars'])).trim();
          const category = String(findVal(['category', 'group', 'type'])).trim();
          const unit = String(findVal(['unit', 'uom', 'measurement'])).trim() || 'pcs';
          const rawPrice = findVal(['price', 'rate', 'unitprice', 'mrp', 'amount', 'cost']);
          const rawGst = findVal(['gstrate', 'gst', 'gstpercent', 'tax', 'taxrate']);
          const hsn = String(findVal(['hsnsaccode', 'hsncode', 'hsnsac', 'hsn', 'sac', 'saccode'])).trim();
          const rawService = findVal(['isservice', 'service', 'type']);

          const priceNum = parseFloat(rawPrice);
          const gstNum = rawGst !== '' && !isNaN(parseFloat(rawGst)) ? parseFloat(rawGst) : 18;
          const isServiceBool = typeof rawService === 'boolean'
            ? rawService
            : ['true', 'yes', '1', 'service'].includes(String(rawService).trim().toLowerCase());

          const isValid = Boolean(name) && !isNaN(priceNum) && priceNum >= 0;

          return {
            rowNumber: idx + 2,
            name,
            description,
            category: category || null,
            unit: unit || 'pcs',
            price: !isNaN(priceNum) ? priceNum : 0,
            gst_rate: gstNum,
            hsn_sac_code: hsn || null,
            is_service: isServiceBool,
            isValid,
            error: !name ? 'Missing Product Name' : isNaN(priceNum) ? 'Invalid Price' : null,
          };
        });

        const validCount = normalized.filter((r) => r.isValid).length;
        if (validCount === 0) {
          setExcelErrors(['No valid products found. Ensure columns contain "Name" and "Price".']);
        }

        setParsedRows(normalized);
      } catch (err) {
        setExcelErrors([`Failed to parse spreadsheet: ${err.message}`]);
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) parseExcelFile(file);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) parseExcelFile(file);
  };

  const handleConfirmImport = async () => {
    const validItems = parsedRows.filter((r) => r.isValid).map((r) => ({
      name: r.name,
      description: r.description || null,
      category: r.category || null,
      unit: r.unit || 'pcs',
      price: r.price,
      gst_rate: r.gst_rate,
      hsn_sac_code: r.hsn_sac_code || null,
      is_service: r.is_service,
    }));

    if (!validItems.length) return;

    try {
      setExcelImporting(true);
      await productService.createBulk(validItems);
      notifySuccess(`Successfully imported ${validItems.length} products to catalog.`);
      setIsExcelModalOpen(false);
      fetchProducts();
      productService.getCategories().then(({ data }) => setCategories(data.data?.categories || []));
    } catch (err) {
      setExcelErrors([err.response?.data?.message || 'Bulk upload failed. Please try again.']);
    } finally {
      setExcelImporting(false);
    }
  };

  const handleDownloadTemplate = () => {
    const sampleData = [
      {
        Name: 'Fresh White Bread (400g)',
        Description: 'Daily fresh milk bread loaf',
        Category: 'Bakery',
        Unit: 'pcs',
        Price: 40,
        GST_Rate: 0,
        HSN_SAC_Code: '1905',
        Is_Service: 'No',
      },
      {
        Name: 'Pure Cotton Handloom Saree (5.5m)',
        Description: 'Mulmul cotton saree with zari border',
        Category: 'Sarees',
        Unit: 'pcs',
        Price: 1450,
        GST_Rate: 5,
        HSN_SAC_Code: '5208',
        Is_Service: 'No',
      },
      {
        Name: 'Sharbati Wheat Flour (10kg Bag)',
        Description: 'Fresh stone-ground chakki flour',
        Category: 'Flour',
        Unit: 'bag',
        Price: 420,
        GST_Rate: 0,
        HSN_SAC_Code: '1101',
        Is_Service: 'No',
      },
      {
        Name: 'Mild Steel Window Grill (per sq.ft)',
        Description: 'MS square bar painted grill',
        Category: 'Fabrication',
        Unit: 'sq.ft',
        Price: 240,
        GST_Rate: 18,
        HSN_SAC_Code: '7308',
        Is_Service: 'No',
      },
    ];

    const worksheet = XLSX.utils.json_to_sheet(sampleData);
    worksheet['!cols'] = [
      { wch: 35 },
      { wch: 40 },
      { wch: 18 },
      { wch: 10 },
      { wch: 12 },
      { wch: 12 },
      { wch: 15 },
      { wch: 12 },
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Products_Template');
    XLSX.writeFile(workbook, 'InvoiceAI_Products_Template.xlsx');
  };

  const handleQuickLoadStarter = async (unit) => {
    try {
      setStarterLoading(unit.id);
      await productService.createBulk(unit.products);
      notifySuccess(`Added ${unit.products.length} starter products for ${unit.name}`);
      fetchProducts();
      productService.getCategories().then(({ data }) => setCategories(data.data?.categories || []));
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to seed starter products');
    } finally {
      setStarterLoading('');
    }
  };

  const fmt = (n) =>
    new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(n || 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Products & Services Catalog"
        subtitle="Manage billing items, rates, Indian HSN/SAC codes, and GST tax brackets."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleDownloadTemplate}
              className="flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 shadow-xs hover:bg-gray-50 transition"
            >
              <Download size={13} className="text-gray-500" />
              <span>Excel Template</span>
            </button>

            <button
              onClick={handleOpenExcelModal}
              className="flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 shadow-xs hover:bg-gray-50 transition"
            >
              <FileSpreadsheet size={13} className="text-blue-600" />
              <span>Upload Spreadsheet</span>
            </button>

            <button
              onClick={handleOpenAdd}
              className="flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-blue-700 transition"
            >
              <Plus size={14} />
              <span>Add Product</span>
            </button>
          </div>
        }
      />

      {/* Action Notification */}
      {actionSuccess && (
        <div className="flex items-center justify-between rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
          <div className="flex items-center gap-2">
            <Check size={14} className="text-emerald-600" />
            <span>{actionSuccess}</span>
          </div>
          <button onClick={() => setActionSuccess('')} className="text-emerald-600 hover:text-emerald-800">
            <X size={13} />
          </button>
        </div>
      )}

      {/* Starter Catalogs Toolbar */}
      <div className="rounded-lg border border-gray-200 bg-white p-3.5 shadow-xs">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-xs font-semibold text-gray-900">
              Industry Starter Catalogs
            </h3>
            <p className="text-[11px] text-gray-500">
              Pre-load verified Indian products, HSN codes, and GST rates with one click.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {MICRO_UNITS.map((unit) => (
              <button
                key={unit.id}
                onClick={() => handleQuickLoadStarter(unit)}
                disabled={Boolean(starterLoading)}
                className="rounded-md border border-gray-200 bg-gray-50/80 px-2.5 py-1 text-[11px] font-medium text-gray-700 hover:border-blue-500 hover:bg-blue-50/40 hover:text-blue-700 transition disabled:opacity-50"
              >
                <span>{unit.shortName}</span>
                {starterLoading === unit.id && <span className="text-[10px] text-blue-600 ml-1">...</span>}
              </button>
            ))}
          </div>
        </div>
      </div>

      <SectionCard
        title="Items Directory"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search size={14} className="absolute left-2.5 top-2.5 text-gray-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search items or HSN..."
                className="w-44 sm:w-60 rounded-md border border-gray-300 bg-white py-1.5 pl-8 pr-3 text-xs text-gray-900 placeholder:text-gray-400 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
              />
            </div>

            {categories.length > 0 && (
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="rounded-md border border-gray-300 bg-white py-1.5 px-2.5 text-xs text-gray-700 outline-none focus:border-blue-500"
              >
                <option value="">All Categories</option>
                {categories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            )}
          </div>
        }
      >
        {error && (
          <div className="mb-4 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-700">
            {error}
          </div>
        )}

        <div className="overflow-x-auto">
          {loading ? (
            <div className="space-y-2 py-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-10 animate-pulse rounded bg-gray-100" />
              ))}
            </div>
          ) : products.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-xs text-gray-500">
                {search ? 'No matching catalog items found.' : 'No items added to catalog yet.'}
              </p>
              {!search && (
                <div className="mt-3 flex items-center justify-center gap-2">
                  <button
                    onClick={handleOpenAdd}
                    className="rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-blue-700"
                  >
                    Add Product
                  </button>
                  <button
                    onClick={handleOpenExcelModal}
                    className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                  >
                    Upload Spreadsheet
                  </button>
                </div>
              )}
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-gray-200 text-gray-500 text-[11px] font-medium">
                <tr>
                  <th className="py-2.5 px-3">Item Description</th>
                  <th className="py-2.5 px-3">Category</th>
                  <th className="py-2.5 px-3">HSN / SAC</th>
                  <th className="py-2.5 px-3">Rate (₹) / UOM</th>
                  <th className="py-2.5 px-3">GST Bracket</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {products.map((p) => (
                  <tr key={p.id} className="hover:bg-gray-50/60 transition">
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-gray-900">{p.name}</span>
                        {p.is_service && (
                          <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-700">
                            Service
                          </span>
                        )}
                      </div>
                      {p.description && (
                        <p className="mt-0.5 text-[11px] text-gray-500 line-clamp-1">{p.description}</p>
                      )}
                    </td>
                    <td className="py-3 px-3 text-gray-600">
                      {p.category || '—'}
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] text-gray-600">
                      {p.hsn_sac_code || '—'}
                    </td>
                    <td className="py-3 px-3 font-medium text-gray-900">
                      {fmt(p.price)}{' '}
                      <span className="text-[11px] font-normal text-gray-500">/ {p.unit || 'unit'}</span>
                    </td>
                    <td className="py-3 px-3">
                      <span className="inline-block rounded bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-700">
                        {p.gst_rate}% GST
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => handleOpenEdit(p)}
                          className="rounded p-1 text-gray-400 hover:text-gray-700 transition"
                          title="Edit"
                        >
                          <Edit2 size={13} />
                        </button>
                        <button
                          onClick={() => handleDeleteProduct(p.id, p.name)}
                          className="rounded p-1 text-gray-400 hover:text-red-600 transition"
                          title="Delete"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </SectionCard>

      {/* Excel Upload Modal */}
      {isExcelModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/40 p-4">
          <div className="w-full max-w-xl rounded-lg border border-gray-200 bg-white p-6 shadow-md max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <h2 className="text-sm font-semibold text-gray-900">
                  Bulk Product Spreadsheet Import
                </h2>
                <p className="text-xs text-gray-500">
                  Import catalog items via .xlsx, .xls, or .csv
                </p>
              </div>
              <button
                onClick={() => setIsExcelModalOpen(false)}
                className="rounded p-1 text-gray-400 hover:text-gray-600"
              >
                <X size={15} />
              </button>
            </div>

            {excelErrors.length > 0 && (
              <div className="mt-3 rounded-md border border-red-200 bg-red-50 p-2.5 text-xs text-red-700 space-y-1">
                {excelErrors.map((err, i) => (
                  <div key={i} className="flex items-center gap-1.5">
                    <AlertCircle size={13} className="shrink-0" />
                    <span>{err}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-4 space-y-3 overflow-y-auto pr-1">
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className="cursor-pointer rounded-lg border-2 border-dashed border-gray-300 bg-gray-50/60 p-6 text-center transition hover:border-blue-500 hover:bg-blue-50/20"
              >
                <Upload size={24} className="mx-auto text-gray-400" />
                <p className="mt-2 text-xs font-medium text-gray-700">
                  {excelFile ? excelFile.name : 'Select or drag spreadsheet here'}
                </p>
                <p className="mt-0.5 text-[11px] text-gray-400">Supports .xlsx, .xls, and .csv files</p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx, .xls, .csv"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </div>

              {parsedRows.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="text-xs font-semibold text-gray-900">
                      Parsed Items Preview ({parsedRows.length} found)
                    </h4>
                    <span className="rounded bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 border border-emerald-200">
                      {parsedRows.filter((r) => r.isValid).length} Ready
                    </span>
                  </div>

                  <div className="max-h-48 overflow-y-auto rounded border border-gray-200">
                    <table className="w-full text-left text-[11px]">
                      <thead className="bg-gray-50 text-gray-600 sticky top-0 border-b border-gray-200">
                        <tr>
                          <th className="py-1.5 px-2">Row</th>
                          <th className="py-1.5 px-2">Item Name</th>
                          <th className="py-1.5 px-2">Rate (₹)</th>
                          <th className="py-1.5 px-2">UOM</th>
                          <th className="py-1.5 px-2">HSN</th>
                          <th className="py-1.5 px-2">GST</th>
                          <th className="py-1.5 px-2">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {parsedRows.map((r, i) => (
                          <tr key={i} className={r.isValid ? 'bg-white' : 'bg-red-50/50 text-red-800'}>
                            <td className="py-1 px-2 text-gray-400">{r.rowNumber}</td>
                            <td className="py-1 px-2 font-medium text-gray-900">{r.name || 'Missing name'}</td>
                            <td className="py-1 px-2">₹{r.price}</td>
                            <td className="py-1 px-2 text-gray-500">{r.unit}</td>
                            <td className="py-1 px-2 font-mono text-gray-500">{r.hsn_sac_code || '—'}</td>
                            <td className="py-1 px-2">{r.gst_rate}%</td>
                            <td className="py-1 px-2">
                              {r.isValid ? (
                                <span className="text-emerald-600 font-medium text-[10px]">Valid</span>
                              ) : (
                                <span className="text-red-600 font-medium text-[10px]">{r.error}</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-4 flex items-center justify-end gap-2 border-t border-gray-100 pt-3">
              <button
                type="button"
                onClick={() => setIsExcelModalOpen(false)}
                className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmImport}
                disabled={excelImporting || !parsedRows.filter((r) => r.isValid).length}
                className="rounded-md bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-blue-700 disabled:opacity-50"
              >
                {excelImporting ? 'Importing...' : `Import ${parsedRows.filter((r) => r.isValid).length} Products`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manual Add / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/40 p-4">
          <div className="w-full max-w-lg rounded-lg border border-gray-200 bg-white p-6 shadow-md max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <h2 className="text-sm font-semibold text-gray-900">
                {editingProduct ? 'Edit Catalog Item' : 'Add Catalog Item'}
              </h2>
              <button
                onClick={() => setIsModalOpen(false)}
                className="rounded p-1 text-gray-400 hover:text-gray-600"
              >
                <X size={15} />
              </button>
            </div>

            {formError && (
              <div className="mt-3 flex items-center gap-1.5 rounded-md border border-red-200 bg-red-50 p-2 text-xs text-red-700">
                <AlertCircle size={13} />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSaveProduct} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Product / Service Name *
                </label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g. Fresh Milk Bread or Pure Cotton Saree"
                  className="w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 placeholder:text-gray-400 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Description / Specification
                </label>
                <textarea
                  rows={2}
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Additional line item specifications"
                  className="w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 placeholder:text-gray-400 outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Rate / Price (₹) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={formData.price}
                    onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                    placeholder="0.00"
                    className="w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 placeholder:text-gray-400 outline-none focus:border-blue-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Unit of Measurement (UOM)
                  </label>
                  <select
                    value={formData.unit}
                    onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                    className="w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 outline-none focus:border-blue-500"
                  >
                    <option value="pcs">pcs (Pieces)</option>
                    <option value="box">box (Boxes)</option>
                    <option value="pkt">pkt (Packets)</option>
                    <option value="kg">kg (Kilograms)</option>
                    <option value="bag">bag (Bags)</option>
                    <option value="mtr">mtr (Meters)</option>
                    <option value="sq.ft">sq.ft (Square Feet)</option>
                    <option value="set">set (Sets)</option>
                    <option value="bundle">bundle</option>
                    <option value="unit">unit</option>
                    <option value="days">days</option>
                    <option value="hrs">hrs (Hours)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    GST Rate Bracket
                  </label>
                  <select
                    value={formData.gst_rate}
                    onChange={(e) => setFormData({ ...formData, gst_rate: Number(e.target.value) })}
                    className="w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 outline-none focus:border-blue-500"
                  >
                    <option value={0}>0% (Exempt)</option>
                    <option value={5}>5% (Essential Goods / Spices / Textiles)</option>
                    <option value={12}>12% (Handicrafts / Pottery)</option>
                    <option value={18}>18% (Standard Manufacturing / Plastics / Metal)</option>
                    <option value={28}>28% (Luxury)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    HSN / SAC Code
                  </label>
                  <input
                    type="text"
                    value={formData.hsn_sac_code}
                    onChange={(e) => setFormData({ ...formData, hsn_sac_code: e.target.value })}
                    placeholder="e.g. 1905, 5208, 1101, 7308"
                    className="w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 placeholder:text-gray-400 outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Category
                  </label>
                  <input
                    type="text"
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    placeholder="e.g. Bakery, Textiles, Spices"
                    className="w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 placeholder:text-gray-400 outline-none focus:border-blue-500"
                  />
                </div>
                <div className="flex items-center pt-5">
                  <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-gray-700">
                    <input
                      type="checkbox"
                      checked={formData.is_service}
                      onChange={(e) => setFormData({ ...formData, is_service: e.target.checked })}
                      className="h-3.5 w-3.5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>This is a Service / Jobwork (SAC)</span>
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={formLoading}
                  className="rounded-md bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-blue-700 disabled:opacity-50"
                >
                  {formLoading ? 'Saving...' : editingProduct ? 'Update Product' : 'Save Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
