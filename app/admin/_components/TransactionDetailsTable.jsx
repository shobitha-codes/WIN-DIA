"use client";

import { useEffect, useState } from "react";
import styles from "../admin.module.css";
import { STATUSES, DATE_FILTERS } from "../_lib/orderConstants";
import { formatStatusLabel, formatCurrency, formatDate } from "../_lib/orderFormatters";
import { matchesDateRange } from "../_lib/orderFilters";
import { exportToExcel } from "../_lib/exportToExcel";
import { StatusBadge } from "./StatusBadge";

// ─── Transaction Details Table (view in browser) ────────────────────────────

export function TransactionDetailsTable({ orders, onClose }) {
  const [columnFilters, setColumnFilters] = useState({
    orderNumber: "",
    dateRange: "",
    total: "",
    payment: "",
    status: "",
  });
  const [filteredOrders, setFilteredOrders] = useState(orders);

  // All possible payment status labels (not just what's in current orders)
  const allPaymentLabels = ["Paid", "Pending", "Refunding", "Refunded", "Failed"];

  // Apply filters
  useEffect(() => {
    let filtered = [...orders];

    if (columnFilters.orderNumber) {
      filtered = filtered.filter(order =>
        (order.order_number || order.id).toLowerCase().includes(columnFilters.orderNumber.toLowerCase())
      );
    }
    if (columnFilters.total) {
      filtered = filtered.filter(order =>
        formatCurrency(order.total_price).includes(columnFilters.total)
      );
    }
    if (columnFilters.payment) {
      filtered = filtered.filter(order => {
        const status = order.payment_status || "cod_pending";
        const label =
          status === "paid" || status === "cod_collected" ? "Paid" :
          status === "cod_pending" || status === "pending" ? "Pending" :
          status === "refund_initiated" ? "Refunding" :
          status === "refunded" ? "Refunded" :
          status === "failed" ? "Failed" :
          "Pending";
        return label === columnFilters.payment;
      });
    }
    if (columnFilters.status) {
      filtered = filtered.filter(order =>
        (order.order_status || "placed") === columnFilters.status
      );
    }

    // Date range filter
    if (columnFilters.dateRange) {
      filtered = filtered.filter(order => matchesDateRange(order, columnFilters.dateRange));
    }

    setFilteredOrders(filtered);
  }, [orders, columnFilters]);

  if (!orders.length) {
    return (
      <div className={styles.modal}>
        <div className={styles.modalContent}>
          <h2>Transaction Details</h2>
          <p>No orders to display</p>
          <button className={styles.button} onClick={onClose}>Close</button>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.modal} onClick={onClose}>
      <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
        <div className={styles.modalHeader}>
          <h2>Transaction Details ({filteredOrders.length} orders)</h2>
          <button className={styles.closeBtn} onClick={onClose}>✕</button>
        </div>
        <div className={styles.tableWrap} style={{ maxHeight: "70vh", overflow: "auto" }}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Order #</th>
                <th>Date</th>
                <th>Customer</th>
                <th>Amount</th>
                <th>Payment</th>
                <th>Status</th>
                <th>Shipping</th>
                <th>Phone</th>
              </tr>
              <tr>
                <th>
                  <input
                    type="text"
                    placeholder="Search..."
                    className={styles.filterInput}
                    value={columnFilters.orderNumber || ""}
                    onChange={(e) => setColumnFilters({ ...columnFilters, orderNumber: e.target.value })}
                  />
                </th>
                <th>
                  <select
                    className={styles.filterInput}
                    value={columnFilters.dateRange || ""}
                    onChange={(e) => setColumnFilters({ ...columnFilters, dateRange: e.target.value })}
                  >
                    <option value="">All Time</option>
                    {DATE_FILTERS.slice(1).map((df) => (
                      <option key={df.value} value={df.value}>
                        {df.label}
                      </option>
                    ))}
                  </select>
                </th>
                <th></th>
                <th>
                  <input
                    type="text"
                    placeholder="Amount..."
                    className={styles.filterInput}
                    value={columnFilters.total || ""}
                    onChange={(e) => setColumnFilters({ ...columnFilters, total: e.target.value })}
                  />
                </th>
                <th>
                  <select
                    className={styles.filterInput}
                    value={columnFilters.payment || ""}
                    onChange={(e) => setColumnFilters({ ...columnFilters, payment: e.target.value })}
                  >
                    <option value="">All</option>
                    {allPaymentLabels.map((label) => (
                      <option key={label} value={label}>
                        {label}
                      </option>
                    ))}
                  </select>
                </th>
                <th>
                  <select
                    className={styles.filterInput}
                    value={columnFilters.status || ""}
                    onChange={(e) => setColumnFilters({ ...columnFilters, status: e.target.value })}
                  >
                    <option value="">All</option>
                    {STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {formatStatusLabel(status)}
                      </option>
                    ))}
                  </select>
                </th>
                <th></th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filteredOrders.map((order) => {
                const addr = order.shipping_address || {};
                const shippingLine = [addr.address_line1, addr.city, addr.state, addr.pincode]
                  .filter(Boolean)
                  .join(", ");

                return (
                  <tr key={order.id}>
                    <td><strong>{order.order_number || order.id}</strong></td>
                    <td>{formatDate(order.created_at)}</td>
                    <td>{order.user_email || order.email || "-"}</td>
                    <td>{formatCurrency(order.total_price)}</td>
                    <td>
                      <span className={styles.status}>{order.payment_status || "pending"}</span>
                      <br />
                      <small>{order.payment_method || "online"}</small>
                    </td>
                    <td><StatusBadge status={order.order_status || "placed"} /></td>
                    <td style={{ fontSize: "12px", maxWidth: "200px" }}>{shippingLine || "-"}</td>
                    <td>{addr.phone || "-"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className={styles.modalFooter}>
          <button className={styles.button} onClick={() => exportToExcel(filteredOrders)}>
            📥 Download Excel
          </button>
          <button className={`${styles.button} ${styles.buttonSecondary}`} onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
