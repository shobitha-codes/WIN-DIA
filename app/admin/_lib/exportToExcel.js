import * as XLSX from "xlsx";
import toast from "react-hot-toast";
import { formatDate } from "./orderFormatters";

// ─── Excel Export (Real .xlsx format using xlsx library) ────────────────────

export function exportToExcel(orders) {
  if (!orders.length) {
    toast.error("No orders to export");
    return;
  }

  // Prepare data rows for Excel
  const excelData = orders.map((order) => {
    const addr = order.shipping_address || {};
    const shippingLine = [
      addr.address_line1 || "",
      addr.city || "",
      addr.state || "",
      addr.pincode || "",
    ]
      .filter(Boolean)
      .join(", ");

    return {
      "Order Number": order.order_number || order.id,
      "Order Date": formatDate(order.created_at),
      "Customer Email": order.user_email || order.email || "",
      "Total Amount": order.total_price || 0,
      "Payment Method": order.payment_method || "online",
      "Payment Status": order.payment_status || "pending",
      "Order Status": order.order_status || "placed",
      "Shipping Address": shippingLine,
      "Phone": addr.phone || "",
    };
  });

  // Create a new workbook and worksheet
  const worksheet = XLSX.utils.json_to_sheet(excelData);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Orders");

  // Set column widths for better readability
  const columnWidths = [
    { wch: 20 }, // Order Number
    { wch: 12 }, // Order Date
    { wch: 25 }, // Customer Email
    { wch: 12 }, // Total Amount
    { wch: 15 }, // Payment Method
    { wch: 15 }, // Payment Status
    { wch: 15 }, // Order Status
    { wch: 40 }, // Shipping Address
    { wch: 15 }, // Phone
  ];
  worksheet['!cols'] = columnWidths;

  // Generate Excel file and trigger download
  const fileName = `orders-export-${new Date().toISOString().split("T")[0]}.xlsx`;
  XLSX.writeFile(workbook, fileName);

  toast.success(`Exported ${orders.length} orders to Excel`);
}
