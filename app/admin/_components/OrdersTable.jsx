import styles from "../admin.module.css";
import { STATUSES, DATE_FILTERS } from "../_lib/orderConstants";
import { formatStatusLabel } from "../_lib/orderFormatters";
import { OrderRow } from "./OrderRow";

export function OrdersTable({ orders, loading, authFetch, columnFilters, setColumnFilters, onOrderUpdate }) {
  if (loading) return <div className={styles.empty}>Loading orders...</div>;

  // Get unique values for dropdown filters
  const uniqueOrderStatuses = [...new Set(orders.map(o => o.order_status || "placed"))];

  // All possible payment status labels (not just what's in current orders)
  const allPaymentLabels = ["Paid", "Pending", "Refunding", "Refunded", "Failed"];

  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th>Order #</th>
            <th>Date</th>
            <th>Total</th>
            <th>Payment</th>
            <th>Status</th>
            <th>Label</th>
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
          </tr>
        </thead>
        <tbody>
          {orders.map((order) => (
            <OrderRow key={order.id} order={order} authFetch={authFetch} onOrderUpdate={onOrderUpdate} />
          ))}
          {!orders.length && (
            <tr>
              <td colSpan="6">No orders found.</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
