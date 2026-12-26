const addDays = (isoDate, days) => {
  const date = new Date(`${isoDate}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + Number(days));
  return date.toISOString().slice(0, 10);
};

const nextOccurrence = (isoDate, frequency, anchorDay) => {
  if (frequency === 'weekly') return addDays(isoDate, 7);
  if (!['monthly', 'quarterly'].includes(frequency)) throw new Error('Unsupported recurring frequency');
  const [year, month] = isoDate.split('-').map(Number);
  const monthOffset = frequency === 'quarterly' ? 3 : 1;
  const targetMonth = month - 1 + monthOffset;
  const targetYear = year + Math.floor(targetMonth / 12);
  const normalizedMonth = (targetMonth % 12) + 1;
  const lastDay = new Date(Date.UTC(targetYear, normalizedMonth, 0)).getUTCDate();
  const targetDay = Math.min(Number(anchorDay), lastDay);
  return `${targetYear}-${String(normalizedMonth).padStart(2, '0')}-${String(targetDay).padStart(2, '0')}`;
};

module.exports = { addDays, nextOccurrence };
