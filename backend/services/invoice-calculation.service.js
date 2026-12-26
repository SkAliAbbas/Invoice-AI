const generateInvoiceNumber = async (userId, conn) => {
  await conn.query(
    `INSERT INTO invoice_sequences (user_id, last_number, prefix) VALUES (?, 0, 'INV')
     ON DUPLICATE KEY UPDATE user_id = VALUES(user_id)`,
    [userId]
  );
  const [rows] = await conn.query(
    'SELECT last_number, prefix FROM invoice_sequences WHERE user_id = ? FOR UPDATE',
    [userId]
  );
  const prefix = rows[0].prefix;
  const next = Number(rows[0].last_number) + 1;
  await conn.query('UPDATE invoice_sequences SET last_number = ? WHERE user_id = ?', [next, userId]);
  return `${prefix}-${new Date().getFullYear()}-${String(next).padStart(4, '0')}`;
};

const recalcTotals = (items, isInterstate) => {
  let subtotal = 0;
  let cgst = 0;
  let sgst = 0;
  let igst = 0;
  const processedItems = items.map((item) => {
    const lineSubtotal = Number(item.unit_price) * Number(item.quantity);
    const gstRate = Number(item.gst_rate || 0);
    const gstAmount = (lineSubtotal * gstRate) / 100;
    subtotal += lineSubtotal;
    if (isInterstate) igst += gstAmount;
    else { cgst += gstAmount / 2; sgst += gstAmount / 2; }
    return { ...item, gst_amount: Number(gstAmount.toFixed(2)), total_price: Number((lineSubtotal + gstAmount).toFixed(2)) };
  });
  return {
    items: processedItems,
    subtotal: Number(subtotal.toFixed(2)),
    cgst_amount: Number(cgst.toFixed(2)),
    sgst_amount: Number(sgst.toFixed(2)),
    igst_amount: Number(igst.toFixed(2)),
    total_amount: Number((subtotal + cgst + sgst + igst).toFixed(2)),
  };
};

module.exports = { generateInvoiceNumber, recalcTotals };
