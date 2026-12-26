// Indian GST & Zoho-Compliant Invoicing Utilities

export const INDIAN_STATES = [
  { code: '01', name: 'Jammu and Kashmir' },
  { code: '02', name: 'Himachal Pradesh' },
  { code: '03', name: 'Punjab' },
  { code: '04', name: 'Chandigarh' },
  { code: '05', name: 'Uttarakhand' },
  { code: '06', name: 'Haryana' },
  { code: '07', name: 'Delhi' },
  { code: '08', name: 'Rajasthan' },
  { code: '09', name: 'Uttar Pradesh' },
  { code: '10', name: 'Bihar' },
  { code: '11', name: 'Sikkim' },
  { code: '12', name: 'Arunachal Pradesh' },
  { code: '13', name: 'Nagaland' },
  { code: '14', name: 'Manipur' },
  { code: '15', name: 'Mizoram' },
  { code: '16', name: 'Tripura' },
  { code: '17', name: 'Meghalaya' },
  { code: '18', name: 'Assam' },
  { code: '19', name: 'West Bengal' },
  { code: '20', name: 'Jharkhand' },
  { code: '21', name: 'Odisha' },
  { code: '22', name: 'Chhattisgarh' },
  { code: '23', name: 'Madhya Pradesh' },
  { code: '24', name: 'Gujarat' },
  { code: '26', name: 'Dadra and Nagar Haveli and Daman and Diu' },
  { code: '27', name: 'Maharashtra' },
  { code: '28', name: 'Andhra Pradesh' },
  { code: '29', name: 'Karnataka' },
  { code: '30', name: 'Goa' },
  { code: '31', name: 'Lakshadweep' },
  { code: '32', name: 'Kerala' },
  { code: '33', name: 'Tamil Nadu' },
  { code: '34', name: 'Puducherry' },
  { code: '35', name: 'Andaman and Nicobar Islands' },
  { code: '36', name: 'Telangana' },
  { code: '37', name: 'Andhra Pradesh (New)' },
  { code: '38', name: 'Ladakh' },
  { code: '97', name: 'Other Territory' },
];

export const GST_SLABS = [
  { value: 0,  label: '0% (Nil / Exempt)' },
  { value: 5,  label: '5% (Essential Goods)' },
  { value: 12, label: '12% (Standard Low)' },
  { value: 18, label: '18% (Standard Services/Goods)' },
  { value: 28, label: '28% (Luxury / Sin)' },
];

export const STANDARD_UNITS = [
  { value: 'unit',  label: 'Units (UNT)' },
  { value: 'pcs',   label: 'Pieces (PCS)' },
  { value: 'nos',   label: 'Numbers (NOS)' },
  { value: 'hrs',   label: 'Hours (HRS)' },
  { value: 'days',  label: 'Days (DAY)' },
  { value: 'month', label: 'Months (MON)' },
  { value: 'kgs',   label: 'Kilograms (KGS)' },
  { value: 'mtr',   label: 'Meters (MTR)' },
  { value: 'box',   label: 'Boxes (BOX)' },
  { value: 'set',   label: 'Sets (SET)' },
  { value: 'pkt',   label: 'Packets (PKT)' },
  { value: 'bag',   label: 'Bags (BAG)' },
  { value: 'ltr',   label: 'Litres (LTR)' },
];

export const PAYMENT_TERMS = [
  { id: 'due_on_receipt', label: 'Due on Receipt', days: 0 },
  { id: 'net_15',         label: 'Net 15 Days',    days: 15 },
  { id: 'net_30',         label: 'Net 30 Days',    days: 30 },
  { id: 'net_45',         label: 'Net 45 Days',    days: 45 },
  { id: 'net_60',         label: 'Net 60 Days',    days: 60 },
  { id: 'custom',         label: 'Custom Date',    days: null },
];

/**
 * Extract State Code & Name from 15-character Indian GSTIN
 * Pattern: 22AAAAA0000A1Z5 (First 2 digits = State Code)
 */
export function getStateFromGstin(gstin) {
  if (!gstin || typeof gstin !== 'string' || gstin.trim().length < 2) return null;
  const code = gstin.trim().substring(0, 2);
  const found = INDIAN_STATES.find((s) => s.code === code);
  return found || { code, name: `State Code ${code}` };
}

/**
 * Format number into Indian currency (₹ 1,23,456.78)
 */
export function formatINR(val, maximumFractionDigits = 2) {
  const num = parseFloat(val) || 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits,
  }).format(num);
}

/**
 * Convert numbers into words according to Indian numbering system (Lakhs, Crores)
 * Required under Indian GST Rule 46 (e.g. Zoho Books)
 */
export function amountToIndianWords(amount) {
  const num = Math.round(Number(amount) * 100) / 100;
  if (isNaN(num) || num === 0) return 'Rupees Zero Only';

  const [rupeesStr, paiseStr] = num.toFixed(2).split('.');
  const rupees = parseInt(rupeesStr, 10);
  const paise = parseInt(paiseStr, 10);

  const units = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
  const teens = ['Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  function convertTwoDigits(n) {
    if (n === 0) return '';
    if (n < 10) return units[n];
    if (n < 20) return teens[n - 10];
    const unitPart = units[n % 10];
    return tens[Math.floor(n / 10)] + (unitPart ? ' ' + unitPart : '');
  }

  function convertThreeDigits(n) {
    let str = '';
    if (Math.floor(n / 100) > 0) {
      str += units[Math.floor(n / 100)] + ' Hundred ';
    }
    const rem = n % 100;
    if (rem > 0) {
      str += convertTwoDigits(rem);
    }
    return str.trim();
  }

  function convertRupees(n) {
    if (n === 0) return '';
    let result = '';

    const crores = Math.floor(n / 10000000);
    n %= 10000000;
    if (crores > 0) {
      result += convertThreeDigits(crores) + ' Crore ';
    }

    const lakhs = Math.floor(n / 100000);
    n %= 100000;
    if (lakhs > 0) {
      result += convertThreeDigits(lakhs) + ' Lakh ';
    }

    const thousands = Math.floor(n / 1000);
    n %= 1000;
    if (thousands > 0) {
      result += convertThreeDigits(thousands) + ' Thousand ';
    }

    if (n > 0) {
      result += convertThreeDigits(n);
    }

    return result.trim();
  }

  let words = 'Rupees ' + convertRupees(rupees);
  if (paise > 0) {
    words += ' and ' + convertTwoDigits(paise) + ' Paise';
  }
  words += ' Only';

  return words;
}
