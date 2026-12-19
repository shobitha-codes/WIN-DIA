// ─── Packing Slip Generator (Receipt size - 80mm thermal printer format) ────

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function generateShippingLabel(order) {
  const addr = order.shipping_address || {};
  const orderDate = new Date(order.created_at).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const orderNumber = order.order_number || order.id;
  
  // Get order items - REAL DATA
  const items = order.order_items || [];

  const totalItems = items.reduce((sum, item) => sum + (item.qty || item.quantity || 1), 0);
  const subtotal = order.items_price || 0;
  const shipping = order.shipping_price || 0;
  const discount = order.discount_price || 0;
  const total = order.total_price || 0;

  // Payment status
  const paymentStatus = order.payment_status === 'paid' ? 'PAID' : 
                        order.payment_method === 'cod' ? 'COD' : 'PENDING';

  const slipHtml = `
<!DOCTYPE html>
<html>
<head>
  <title>Packing Slip - ${esc(orderNumber)}</title>
  <meta charset="UTF-8">
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    
    /* Receipt size: 80mm width (thermal printer standard) */
    @page {
      size: 80mm auto;
      margin: 0;
    }
    
    body { 
      font-family: Arial, sans-serif;
      width: 80mm;
      padding: 5mm;
      margin: 0 auto;
      background: white;
      color: #000;
      font-size: 11px;
    }
    
    /* Header: Logo + TM + Brand name - matching reference design */
    .header {
      display: flex;
      align-items: flex-start;
      justify-content: center;
      margin-bottom: 8px;
      gap: 12px;
    }
    .logo-with-tm {
      position: relative;
      display: inline-block;
    }
    .logo {
      max-width: 45px;
      height: auto;
      display: block;
    }
    .tm-badge {
      position: absolute;
      top: 0;
      right: 2px;
      font-size: 8px;
      font-weight: bold;
      color: #000;
    }
    .brand-name {
      font-family: Georgia, serif;
      font-size: 26px;
      font-weight: bold;
      letter-spacing: 1px;
      color: #000;
      line-height: 1;
      padding-top: 2px;
    }
    
    /* Title */
    .title {
      text-align: center;
      font-size: 14px;
      font-weight: bold;
      letter-spacing: 3px;
      padding: 8px 0;
      border-top: 2px solid #000;
      border-bottom: 2px solid #000;
      margin: 8px 0 12px 0;
    }
    
    /* Order info */
    .info-section {
      margin-bottom: 10px;
      line-height: 1.7;
      font-size: 11px;
    }
    .info-row {
      display: flex;
      gap: 5px;
    }
    .info-label {
      width: 80px;
    }
    .info-value {
      font-weight: bold;
    }
    
    .divider {
      border-top: 1px dashed #000;
      margin: 10px 0;
    }
    
    /* Ship to */
    .ship-to-title {
      font-weight: bold;
      margin-bottom: 6px;
    }
    .address-block {
      line-height: 1.6;
      margin-bottom: 10px;
      font-size: 11px;
    }
    
    /* Items table */
    .items-table {
      width: 100%;
      border-collapse: collapse;
      margin: 10px 0;
      font-size: 10px;
    }
    .items-table th {
      border-top: 1px solid #000;
      border-bottom: 1px solid #000;
      padding: 6px 4px;
      text-align: left;
      font-weight: bold;
    }
    .items-table td {
      padding: 6px 4px;
      border-bottom: 1px dashed #ccc;
    }
    .items-table .text-right {
      text-align: right;
    }
    .items-table .qty-col {
      width: 30px;
      text-align: center;
    }
    .items-table .price-col {
      width: 60px;
      text-align: right;
    }
    
    /* Summary */
    .summary {
      margin-top: 10px;
      font-size: 11px;
    }
    .summary-row {
      display: flex;
      justify-content: space-between;
      padding: 4px 0;
    }
    .total-section {
      border-top: 2px solid #000;
      border-bottom: 2px solid #000;
      margin-top: 8px;
    }
    .total-row {
      display: flex;
      justify-content: space-between;
      padding: 10px 0;
      font-size: 14px;
      font-weight: bold;
    }
    
    /* Thank you */
    .thank-you {
      text-align: center;
      margin: 15px 0 10px 0;
      font-size: 11px;
    }
    
    /* Footer contact */
    .footer {
      margin-top: 15px;
      padding-top: 12px;
      border-top: 1px solid #ddd;
      line-height: 1.8;
      font-size: 10px;
      text-align: center;
    }
    
    /* Packed message */
    .packed {
      text-align: center;
      margin-top: 12px;
      padding-top: 10px;
      border-top: 1px solid #000;
      font-weight: bold;
      font-size: 10px;
    }
    
    @media print {
      body { 
        width: 80mm;
      }
    }
  </style>
</head>
<body>
  <!-- Header: Logo with TM + WIN-DIA brand (matching reference) -->
  <div class="header">
    <div class="logo-with-tm">
      <img src="/images/windia-logo.png" alt="WIN-DIA" class="logo" />
      <span class="tm-badge">TM</span>
    </div>
    <div class="brand-name">WIN-DIA</div>
  </div>

  <!-- Title -->
  <div class="title">PACKING SLIP</div>

  <!-- Order Info -->
  <div class="info-section">
    <div class="info-row">
      <span class="info-label">Order #</span>
      <span class="info-value">: ${esc(orderNumber)}</span>
    </div>
    <div class="info-row">
      <span class="info-label">Order Date</span>
      <span class="info-value">: ${esc(orderDate)}</span>
    </div>
  </div>

  <div class="divider"></div>

  <!-- Ship To -->
  <div class="ship-to-title">SHIP TO:</div>
  <div class="address-block">
    ${esc(addr.full_name || addr.name || 'Customer Name')}<br>
    ${esc(addr.address_line1 || addr.street || 'Address Line 1')}<br>
    ${addr.address_line2 ? esc(addr.address_line2) + '<br>' : ''}${esc(addr.city || 'City')}, ${esc(addr.state || 'State')} - ${esc(addr.pincode || 'PIN')}<br>
    Phone: +91 ${esc(addr.phone || '00000 00000')}
  </div>

  <div class="divider"></div>

  <!-- Items Table -->
  <table class="items-table">
    <thead>
      <tr>
        <th>ITEM NAME</th>
        <th class="qty-col">QTY</th>
        <th class="price-col">PRICE</th>
      </tr>
    </thead>
    <tbody>
      ${items.map(item => {
        const productName = item.name || item.product_name || 'Product';
        const flavor = item.flavor || '';
        const displayName = flavor ? `${productName} - ${flavor}` : productName;
        return `
        <tr>
          <td>${esc(displayName)}</td>
          <td class="qty-col">${esc(item.qty || item.quantity || 1)}</td>
          <td class="price-col">₹${esc(((item.price || 0) * (item.qty || item.quantity || 1)).toFixed(0))}</td>
        </tr>
      `}).join('')}
    </tbody>
  </table>

  <!-- Summary -->
  <div class="summary">
    <div class="summary-row">
      <span>Items</span>
      <span>${esc(totalItems)}</span>
    </div>
    <div class="summary-row">
      <span>Subtotal</span>
      <span>₹${esc(subtotal.toFixed(0))}</span>
    </div>
    <div class="summary-row">
      <span>Shipping</span>
      <span>₹${esc(shipping.toFixed(0))}</span>
    </div>
    ${discount > 0 ? `
    <div class="summary-row">
      <span>Discount</span>
      <span>- ₹${esc(discount.toFixed(0))}</span>
    </div>
    ` : ''}
  </div>

  <!-- Total -->
  <div class="total-section">
    <div class="total-row">
      <span>TOTAL</span>
      <span>₹${esc(total.toFixed(0))}</span>
    </div>
  </div>

  <div class="divider"></div>

  <!-- Thank You -->
  <div class="thank-you">
    Thank you for choosing WIN-DIA! 🌿
  </div>

  <!-- Footer: Company Details -->
  <div class="footer">
    🌐 www.windiafoods.com<br>
    📞 Customer Support: +91 96861 53413<br>
    📷 @Kalpavristi_Coco_FAB
  </div>

  <!-- Packed Message -->
  <div class="packed">
    🌱 Packed with care in Mysuru
  </div>

  <script>
    window.onload = () => {
      setTimeout(() => window.print(), 300);
    };
  </script>
</body>
</html>`;

  const printWindow = window.open("", "_blank");
  printWindow.document.write(slipHtml);
  printWindow.document.close();
}
