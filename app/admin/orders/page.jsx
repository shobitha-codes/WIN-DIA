"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { useAuth } from "@/src/frontend/hooks/useAuth";
import styles from "../admin.module.css";
import Pagination from "../Pagination";
import { formatCurrency } from "../_lib/orderFormatters";
import { matchesDateRange } from "../_lib/orderFilters";
import { exportToExcel } from "../_lib/exportToExcel";
import { OrdersTable } from "../_components/OrdersTable";
import { TransactionDetailsTable } from "../_components/TransactionDetailsTable";

// ─── Page ───────────────────────────────────────────────────────────────────

const PAGE_SIZE = 50;

// Client-side filters that are NOT pushed to the server (date range, amount,
// payment). Status and order-number search are applied server-side so they
// match against the whole database, not just the loaded page.
function applyClientFilters(orders, columnFilters) {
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
      const status = order.payment_status || "cod_pending"; // Default to cod_pending instead of "pending"
      const label = 
        status === "paid" || status === "cod_collected" ? "Paid" :
        status === "cod_pending" || status === "pending" ? "Pending" : // Handle both cod_pending and pending
        status === "refund_initiated" ? "Refunding" :
        status === "refunded" ? "Refunded" :
        status === "failed" ? "Failed" :
        "Pending"; // Final fallback
      return label === columnFilters.payment;
    });
  }
  if (columnFilters.status) {
    filtered = filtered.filter(order =>
      (order.order_status || "placed") === columnFilters.status
    );
  }

  // Apply date range filter
  if (columnFilters.dateRange) {
    filtered = filtered.filter(order => matchesDateRange(order, columnFilters.dateRange));
  }

  return filtered;
}

export default function AdminOrdersPage() {
  const { authFetch } = useAuth();
  const [orders, setOrders] = useState([]);
  const [filteredOrders, setFilteredOrders] = useState([]);
  const [columnFilters, setColumnFilters] = useState({
    orderNumber: "",
    dateRange: "",
    total: "",
    payment: "",
    status: "",
  });
  const [loading, setLoading] = useState(true);
  const [showDetails, setShowDetails] = useState(false);
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({ total: 0, totalPages: 1 });
  const [exporting, setExporting] = useState(false);

  // Monotonic request id so a stale response (older page/filter) can never
  // overwrite a newer one when requests race.
  const requestSeq = useRef(0);

  const load = useCallback(() => {
    const reqId = ++requestSeq.current;
    setLoading(true);
    const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
    if (columnFilters.status) params.set("status", columnFilters.status);
    if (columnFilters.orderNumber) params.set("search", columnFilters.orderNumber);

    authFetch(`/api/admin/orders?${params}`)
      .then((res) => res.json())
      .then((data) => {
        if (reqId !== requestSeq.current) return; // stale response — ignore
        if (data.success) {
          const items = data.data?.items || data.orders || data.data || [];
          setOrders(Array.isArray(items) ? items : []);
          setMeta({
            total: data.data?.total ?? (Array.isArray(items) ? items.length : 0),
            totalPages: data.data?.totalPages ?? 1,
          });
        } else {
          toast.error(data.error || "Could not load orders");
        }
      })
      .catch((err) => {
        if (reqId !== requestSeq.current) return;
        console.error("Error loading orders:", err);
        toast.error("Failed to load orders");
      })
      .finally(() => {
        if (reqId === requestSeq.current) setLoading(false);
      });
  }, [authFetch, page, columnFilters.status, columnFilters.orderNumber]);

  useEffect(() => {
    load();
  }, [load]);

  // Server-side filters (status / order-number search) always restart at page 1
  useEffect(() => {
    setPage(1);
  }, [columnFilters.status, columnFilters.orderNumber]);

  // Apply remaining (client-side) column filters to the loaded page
  useEffect(() => {
    setFilteredOrders(applyClientFilters(orders, columnFilters));
  }, [orders, columnFilters]);

  // Export: fetch ALL matching orders from the server (status + search applied
  // there), then apply the remaining client-side filters locally, so the file
  // contains every matching row — not just the current page.
  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const params = new URLSearchParams({ all: "true" });
      if (columnFilters.status) params.set("status", columnFilters.status);
      if (columnFilters.orderNumber) params.set("search", columnFilters.orderNumber);
      const res = await authFetch(`/api/admin/orders?${params}`);
      const data = await res.json();
      if (!data.success) throw new Error(data.error || "Export failed");
      const allItems = Array.isArray(data.data?.items) ? data.data.items : [];
      const rows = applyClientFilters(allItems, columnFilters);
      exportToExcel(rows);
    } catch (err) {
      console.error("Export failed:", err);
      toast.error("Failed to export orders");
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <div className={styles.toolbar}>
        <div>
          <h1 className={styles.topTitle}>Orders</h1>
        </div>
        <div style={{ display: "flex", gap: "8px" }}>
          <button
            className={styles.button}
            onClick={() => setShowDetails(true)}
            disabled={loading || !filteredOrders.length}
          >
            📊 View Details
          </button>
          <button
            className={`${styles.button} ${styles.buttonSecondary}`}
            onClick={handleExport}
            disabled={loading || exporting || !filteredOrders.length}
          >
            {exporting ? "⏳ Exporting..." : "📥 Export Excel"}
          </button>
        </div>
      </div>

      <section className={styles.panel}>
        <OrdersTable
          orders={filteredOrders}
          loading={loading}
          authFetch={authFetch}
          columnFilters={columnFilters}
          setColumnFilters={setColumnFilters}
          onOrderUpdate={load}
        />
        <Pagination
          page={page}
          totalPages={meta.totalPages}
          total={meta.total}
          pageSize={PAGE_SIZE}
          itemCount={orders.length}
          onPageChange={setPage}
        />
      </section>

      {showDetails && <TransactionDetailsTable orders={filteredOrders} onClose={() => setShowDetails(false)} />}
    </>
  );
}
