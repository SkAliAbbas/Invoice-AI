import { useState, useEffect } from 'react';
import { Check, AlertCircle } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import SectionCard from '../components/SectionCard';
import { authService } from '../services';
import { useAuth } from '../context/AuthContext';
import { getStateFromGstin } from '../utils/indiaGst';

export default function SettingsPage() {
  const { user, updateUser } = useAuth();

  const [formData, setFormData] = useState({
    name: '',
    business_name: '',
    email: '',
    phone: '',
    gstin: '',
    address: '',
    bank_name: '',
    account_no: '',
    ifsc: '',
    upi_id: '',
  });

  const [loading, setLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (user) {
      setFormData({
        name: user.name || '',
        business_name: user.business_name || '',
        email: user.email || '',
        phone: user.phone || '',
        gstin: user.gstin || '',
        address: user.address || '',
        bank_name: user.bank_name || '',
        account_no: user.account_no || '',
        ifsc: user.ifsc || '',
        upi_id: user.upi_id || '',
      });
    } else {
      authService.getMe()
        .then(({ data }) => {
          const u = data.data?.user;
          if (u) {
            setFormData({
              name: u.name || '',
              business_name: u.business_name || '',
              email: u.email || '',
              phone: u.phone || '',
              gstin: u.gstin || '',
              address: u.address || '',
              bank_name: u.bank_name || '',
              account_no: u.account_no || '',
              ifsc: u.ifsc || '',
              upi_id: u.upi_id || '',
            });
          }
        })
        .catch(() => {});
    }
  }, [user]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      setLoading(true);
      setErrorMsg('');
      setSuccessMsg('');

      const payload = {
        name: formData.name,
        business_name: formData.business_name,
        gstin: formData.gstin,
        address: formData.address,
        phone: formData.phone,
        bank_name: formData.bank_name,
        account_no: formData.account_no,
        ifsc: formData.ifsc,
        upi_id: formData.upi_id,
      };

      await authService.updateProfile(payload);
      updateUser(payload);

      setSuccessMsg('Business profile and banking settings updated successfully.');
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to update settings');
    } finally {
      setLoading(false);
    }
  };

  const detectedState = getStateFromGstin(formData.gstin);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings & GST Profile"
        subtitle="Manage your legal entity, Indian GSTIN, and bank remittance details for automated invoice generation."
      />

      {successMsg && (
        <div className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
          <Check size={15} className="shrink-0 text-emerald-600" />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-700">
          <AlertCircle size={15} className="shrink-0 text-red-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Section 1: Business Identity */}
          <SectionCard title="Business Entity & Tax Registration">
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Authorized Signatory / Owner Name *
                  </label>
                  <input
                    type="text"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Registered Business Name
                  </label>
                  <input
                    type="text"
                    value={formData.business_name}
                    onChange={(e) => setFormData({ ...formData, business_name: e.target.value })}
                    placeholder="e.g. Apex Technologies LLP"
                    className="w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Account Email
                  </label>
                  <input
                    type="email"
                    value={formData.email}
                    disabled
                    className="w-full rounded-md border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs text-gray-500 outline-none cursor-not-allowed"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    placeholder="+91 98765 43210"
                    className="w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Business GSTIN (15 Alphanumeric Characters)
                </label>
                <input
                  type="text"
                  maxLength={15}
                  value={formData.gstin}
                  onChange={(e) => setFormData({ ...formData, gstin: e.target.value.toUpperCase() })}
                  placeholder="27AABCU9603R1ZM"
                  className="w-full font-mono uppercase rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                />
                <p className="mt-1 text-[11px] text-gray-500">
                  {detectedState ? (
                    <span className="text-emerald-700 font-medium">
                      State detected: {detectedState.name} (Code: {detectedState.code})
                    </span>
                  ) : (
                    'First 2 digits represent your home State Code for GST tax calculation.'
                  )}
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Registered Business Address
                </label>
                <textarea
                  rows={2}
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  placeholder="Plot No 45, Industrial Area, Mumbai, Maharashtra 400093"
                  className="w-full rounded-md border border-gray-300 bg-white p-2.5 text-xs text-gray-900 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                />
              </div>
            </div>
          </SectionCard>

          {/* Section 2: Bank Remittance Details */}
          <SectionCard title="Bank Remittance & UPI Payment Details">
            <p className="text-xs text-gray-500 mb-3">
              These details are printed automatically at the bottom of your invoices for client remittances.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Bank Name
                </label>
                <input
                  type="text"
                  value={formData.bank_name}
                  onChange={(e) => setFormData({ ...formData, bank_name: e.target.value })}
                  placeholder="e.g. HDFC Bank, ICICI Bank, SBI"
                  className="w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Bank Account Number
                </label>
                <input
                  type="text"
                  value={formData.account_no}
                  onChange={(e) => setFormData({ ...formData, account_no: e.target.value })}
                  placeholder="50200012345678"
                  className="w-full font-mono rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  IFSC Code (11 Digits)
                </label>
                <input
                  type="text"
                  maxLength={11}
                  value={formData.ifsc}
                  onChange={(e) => setFormData({ ...formData, ifsc: e.target.value.toUpperCase() })}
                  placeholder="HDFC0000123"
                  className="w-full font-mono uppercase rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  UPI ID (VPA)
                </label>
                <input
                  type="text"
                  value={formData.upi_id}
                  onChange={(e) => setFormData({ ...formData, upi_id: e.target.value })}
                  placeholder="business@okaxis"
                  className="w-full font-mono rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-900 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="pt-4 flex justify-end">
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-xs font-medium text-white shadow-xs transition hover:bg-blue-700 disabled:opacity-50"
              >
                <Check size={14} />
                <span>{loading ? 'Saving Changes...' : 'Save Settings'}</span>
              </button>
            </div>
          </SectionCard>
        </div>

        {/* Right Column: Live Header & Compliance Cards */}
        <div className="space-y-6">
          <SectionCard title="Invoice Header Preview">
            <div className="rounded-lg border border-gray-200 bg-gray-50/70 p-4 text-xs space-y-2">
              <span className="inline-block rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-blue-700">
                Tax Invoice
              </span>
              <p className="font-semibold text-sm text-gray-900 pt-1">
                {formData.business_name || formData.name || 'Your Business Name'}
              </p>
              {formData.gstin && (
                <p className="font-mono text-[11px] text-blue-700">
                  GSTIN: {formData.gstin} {detectedState ? `(${detectedState.name})` : ''}
                </p>
              )}
              {formData.phone && (
                <p className="text-gray-500">Phone: {formData.phone}</p>
              )}
              {formData.address && (
                <p className="text-gray-600 whitespace-pre-line leading-relaxed">
                  {formData.address}
                </p>
              )}

              {(formData.bank_name || formData.account_no || formData.upi_id) && (
                <div className="mt-3 border-t border-gray-200 pt-2 text-[11px] text-gray-600 space-y-0.5">
                  <p className="font-medium text-gray-900 text-[10px] uppercase">
                    Bank Remittance
                  </p>
                  {formData.bank_name && <p>Bank: {formData.bank_name}</p>}
                  {formData.account_no && <p>A/C: {formData.account_no}</p>}
                  {formData.ifsc && <p>IFSC: {formData.ifsc}</p>}
                  {formData.upi_id && <p>UPI: <span className="text-emerald-700 font-medium">{formData.upi_id}</span></p>}
                </div>
              )}
            </div>
          </SectionCard>

          <SectionCard title="Compliance & Tax Engine">
            <div className="space-y-2 text-xs text-gray-600">
              <div className="flex justify-between py-1.5 border-b border-gray-100">
                <span>Currency</span>
                <span className="font-medium text-gray-900">INR (₹)</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-gray-100">
                <span>Tax System</span>
                <span className="font-medium text-gray-900">Indian GST</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-gray-100">
                <span>Rule Reference</span>
                <span className="font-medium text-gray-900">CGST Rule 46</span>
              </div>
              <div className="flex justify-between py-1.5">
                <span>Standard Rates</span>
                <span className="font-medium text-gray-900">0%, 5%, 12%, 18%, 28%</span>
              </div>
            </div>
          </SectionCard>
        </div>
      </form>
    </div>
  );
}
