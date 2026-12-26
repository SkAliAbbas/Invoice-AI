import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ArrowLeft, Check, ChevronDown, ChevronUp, ReceiptText } from 'lucide-react';
import { MICRO_UNITS } from '../utils/microUnitsData';
import { productService, authService } from '../services';

function RegisterPage() {
  const [selectedUnitId, setSelectedUnitId] = useState('bakery');
  const [preloadProducts, setPreloadProducts] = useState(true);
  const [showProductPreview, setShowProductPreview] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    business_name: '',
    email: '',
    password: '',
  });
  const [loading, setLoading] = useState(false);
  const [quickLaunchLoading, setQuickLaunchLoading] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const { register } = useAuth();
  const navigate = useNavigate();

  const selectedUnit = MICRO_UNITS.find((u) => u.id === selectedUnitId) || null;

  const handleUnitSelect = (unitId) => {
    setSelectedUnitId(unitId);
    const unit = MICRO_UNITS.find((u) => u.id === unitId);
    if (unit && !formData.business_name) {
      setFormData((prev) => ({ ...prev, business_name: unit.defaultBusinessName }));
    }
  };

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  // 1-Click test shop launcher
  const handleInstantLaunch = async (unit) => {
    try {
      setQuickLaunchLoading(unit.id);
      setErrorMsg('');
      setStatusMsg(`Creating test workspace for ${unit.name}...`);

      const randSuffix = Math.floor(1000 + Math.random() * 9000);
      const testEmail = `${unit.id}_test${randSuffix}@invoiceai.in`;
      const testPassword = 'Password@123';
      const testName = `${unit.shortName} Admin`;
      const testBusiness = unit.defaultBusinessName;

      await register({
        name: testName,
        email: testEmail,
        password: testPassword,
        business_name: testBusiness,
      });

      setStatusMsg(`Setting up GST profile (${unit.defaultState})...`);
      await authService.updateProfile({
        name: testName,
        business_name: testBusiness,
        gstin: unit.defaultGstin,
        address: `Industrial Area, ${unit.defaultState}`,
      }).catch(() => {});

      setStatusMsg(`Loading ${unit.products.length} catalog items with HSN codes...`);
      await productService.createBulk(unit.products);

      setStatusMsg('Setup complete. Opening dashboard...');
      setTimeout(() => {
        navigate('/dashboard');
      }, 400);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || err.message || 'Failed to launch test workspace.');
      setQuickLaunchLoading('');
      setStatusMsg('');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.email || !formData.password || !formData.name) {
      setErrorMsg('Please fill in all required fields.');
      return;
    }

    try {
      setLoading(true);
      setErrorMsg('');
      setStatusMsg('Registering your account...');

      await register(formData);

      if (selectedUnit) {
        setStatusMsg('Configuring business profile...');
        await authService.updateProfile({
          name: formData.name,
          business_name: formData.business_name || selectedUnit.defaultBusinessName,
          gstin: selectedUnit.defaultGstin,
          address: `Main Market, ${selectedUnit.defaultState}`,
        }).catch(() => {});

        if (preloadProducts && selectedUnit.products?.length) {
          setStatusMsg(`Adding ${selectedUnit.products.length} starter products...`);
          await productService.createBulk(selectedUnit.products);
        }
      }

      setStatusMsg('Account ready. Launching...');
      setTimeout(() => {
        navigate('/dashboard');
      }, 350);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Registration failed. Please try again.');
      setLoading(false);
      setStatusMsg('');
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] px-4 py-8 sm:py-12">
      {/* Return link */}
      <div className="mx-auto max-w-5xl mb-6">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 rounded-md border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 shadow-xs hover:bg-gray-50 transition"
        >
          <ArrowLeft size={13} />
          <span>Home</span>
        </Link>
      </div>

      <div className="mx-auto max-w-5xl">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white shadow-xs mb-3">
            <ReceiptText size={18} />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900 sm:text-3xl">
            Create Your Business Account
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-gray-600 max-w-xl mx-auto">
            Get started with GST-compliant invoicing, automated tax calculations, and industry starter catalogs.
          </p>
        </div>

        {/* 1-Click Instant Test Shop Launcher */}
        <div className="mb-6 rounded-lg border border-gray-200 bg-white p-4 shadow-xs">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b border-gray-100 pb-3">
            <div>
              <h2 className="text-xs font-semibold text-gray-900">
                1-Click Industry Test Workspaces
              </h2>
              <p className="text-[11px] text-gray-500">
                Instantly launch a test business pre-loaded with verified Indian products, GSTIN, and rates.
              </p>
            </div>
            {statusMsg && (
              <span className="text-xs font-medium text-blue-600">
                {statusMsg}
              </span>
            )}
          </div>

          <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {MICRO_UNITS.map((unit) => {
              const isLaunching = quickLaunchLoading === unit.id;
              return (
                <button
                  key={unit.id}
                  type="button"
                  onClick={() => handleInstantLaunch(unit)}
                  disabled={Boolean(quickLaunchLoading) || loading}
                  className="rounded-md border border-gray-200 bg-gray-50/70 p-2.5 text-center transition hover:border-blue-500 hover:bg-blue-50/40 disabled:opacity-50"
                >
                  <span className="block text-xs font-semibold text-gray-900 truncate">
                    {unit.shortName}
                  </span>
                  <span className="block text-[10px] text-gray-500 mt-0.5">
                    {isLaunching ? 'Launching...' : 'Test Shop'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Form Container */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Industry Selector */}
          <div className="lg:col-span-7">
            <div className="rounded-lg border border-gray-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between mb-3 border-b border-gray-100 pb-2">
                <h3 className="text-xs font-semibold text-gray-900">
                  Select Industry Profile
                </h3>
                <span className="text-[11px] text-gray-500">Optional Preset</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {MICRO_UNITS.map((unit) => {
                  const isSelected = selectedUnitId === unit.id;
                  return (
                    <div
                      key={unit.id}
                      onClick={() => handleUnitSelect(unit.id)}
                      className={`cursor-pointer rounded-md border p-3 transition ${
                        isSelected
                          ? 'border-blue-600 bg-blue-50/30 ring-1 ring-blue-600'
                          : 'border-gray-200 bg-white hover:border-gray-300'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[10px] font-medium text-gray-700">
                          {unit.industryTag}
                        </span>
                        {isSelected && (
                          <div className="flex h-4 w-4 items-center justify-center rounded-full bg-blue-600 text-white">
                            <Check size={10} />
                          </div>
                        )}
                      </div>
                      <h4 className="mt-2 text-xs font-semibold text-gray-900">
                        {unit.name}
                      </h4>
                      <p className="mt-1 text-[11px] text-gray-500 line-clamp-2 leading-relaxed">
                        {unit.description}
                      </p>
                      <span className="mt-2 block text-[10px] text-blue-600 font-medium">
                        {unit.products.length} pre-configured products
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Starter Products Preview Accordion */}
              {selectedUnit && (
                <div className="mt-4 rounded-md border border-gray-200 bg-gray-50/60 p-3">
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-gray-700">
                      <input
                        type="checkbox"
                        checked={preloadProducts}
                        onChange={(e) => setPreloadProducts(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                      />
                      <span>Preload {selectedUnit.products.length} verified starter products</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowProductPreview(!showProductPreview)}
                      className="flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:text-blue-700"
                    >
                      <span>{showProductPreview ? 'Hide Items' : 'Preview Items'}</span>
                      {showProductPreview ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                    </button>
                  </div>

                  {showProductPreview && (
                    <div className="mt-2.5 divide-y divide-gray-200 border-t border-gray-200 pt-2 text-[11px]">
                      {selectedUnit.products.map((p, idx) => (
                        <div key={idx} className="flex items-center justify-between py-1 text-gray-700">
                          <div>
                            <span className="font-medium text-gray-900">{p.name}</span>
                            <span className="ml-2 font-mono text-[10px] text-gray-500">HSN: {p.hsn_sac_code}</span>
                          </div>
                          <div className="text-right">
                            <span className="font-medium text-gray-900">₹{p.price}</span>
                            <span className="ml-1 text-[10px] text-gray-500">/ {p.unit} ({p.gst_rate}% GST)</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Account Form */}
          <div className="lg:col-span-5">
            <div className="rounded-lg border border-gray-200 bg-white p-5 shadow-xs">
              <div className="border-b border-gray-100 pb-2 mb-3">
                <h3 className="text-xs font-semibold text-gray-900">
                  Account Details
                </h3>
              </div>

              {errorMsg && (
                <div className="mb-3 rounded-md border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">
                  {errorMsg}
                </div>
              )}

              {statusMsg && !errorMsg && (
                <div className="mb-3 rounded-md border border-blue-200 bg-blue-50 p-2.5 text-xs text-blue-700">
                  {statusMsg}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Contact Name *
                  </label>
                  <input
                    name="name"
                    value={formData.name}
                    onChange={handleChange}
                    className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-xs text-gray-900 placeholder:text-gray-400 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                    placeholder="e.g. Ramesh Patel"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Business Name
                  </label>
                  <input
                    name="business_name"
                    value={formData.business_name}
                    onChange={handleChange}
                    className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-xs text-gray-900 placeholder:text-gray-400 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                    placeholder={selectedUnit ? selectedUnit.defaultBusinessName : 'e.g. Acme Enterprises'}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Email Address *
                  </label>
                  <input
                    name="email"
                    type="email"
                    value={formData.email}
                    onChange={handleChange}
                    className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-xs text-gray-900 placeholder:text-gray-400 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                    placeholder="name@company.com"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Password *
                  </label>
                  <input
                    name="password"
                    type="password"
                    value={formData.password}
                    onChange={handleChange}
                    className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-xs text-gray-900 placeholder:text-gray-400 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                    placeholder="Minimum 6 characters"
                    required
                  />
                </div>

                {selectedUnit && (
                  <div className="rounded-md border border-gray-200 bg-gray-50 p-2.5 text-[11px] text-gray-600">
                    Default GSTIN: <strong className="font-mono text-gray-900">{selectedUnit.defaultGstin}</strong> ({selectedUnit.defaultState})
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading || Boolean(quickLaunchLoading)}
                  className="w-full rounded-md bg-blue-600 px-4 py-2.5 text-xs font-medium text-white shadow-xs transition hover:bg-blue-700 disabled:opacity-50 mt-1"
                >
                  {loading ? 'Creating Account...' : 'Create Account'}
                </button>
              </form>

              <div className="mt-4 pt-3 border-t border-gray-100 text-center text-xs text-gray-500">
                Already registered?{' '}
                <Link to="/auth/login" className="font-medium text-blue-600 hover:underline">
                  Sign In
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default RegisterPage;
