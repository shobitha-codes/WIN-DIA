import { useState } from "react";
import toast from "react-hot-toast";
import styles from "../admin.module.css";
import { formatDate, formatCurrency } from "../_lib/orderFormatters";
import { generateShippingLabel } from "../_lib/generateShippingLabel";
import { StatusBadge } from "./StatusBadge";

export function OrderRow({ order, authFetch, onOrderUpdate }) {
  const [showTracking, setShowTracking] = useState(false);
  const [trackingData, setTrackingData] = useState(null);
  const [loadingTracking, setLoadingTracking] = useState(false);

  const handleGenerateLabel = async () => {
    try {
      const response = await authFetch(`/api/admin/orders/${order.id}`);
      const data = await response.json();
      if (data.success && data.data) {
        generateShippingLabel(data.data);
      } else {
        toast.error("Could not load order details");
      }
    } catch (err) {
      console.error("Error fetching order details:", err);
      toast.error("Failed to load order details");
    }
  };

  const handleOrderClick = async () => {
    if (!order.tracking_token) {
      toast.error("No tracking token available yet");
      return;
    }
    if (showTracking) {
      setShowTracking(false);
      return;
    }
    setLoadingTracking(true);
    try {
      const response = await fetch(`/api/track?token=${encodeURIComponent(order.tracking_token)}`);
      const data = await response.json();
      if (response.ok && data) {
        setTrackingData(data);
        setShowTracking(true);
      } else {
        toast.error("Could not fetch tracking information");
      }
    } catch (err) {
      console.error("Error fetching tracking:", err);
      toast.error("Failed to fetch tracking");
    } finally {
      setLoadingTracking(false);
    }
  };

  return (
    <>
      <tr>
        <td>
          <strong
            onClick={handleOrderClick}
            style={{
              cursor: order.tracking_token ? "pointer" : "default",
              color: order.tracking_token ? "#C9A84C" : "inherit",
              textDecoration: order.tracking_token ? "underline" : "none",
            }}
          >
            {order.order_number || order.id}
            {loadingTracking && " ⏳"}
          </strong>
        </td>
        <td>{formatDate(order.created_at)}</td>
        <td>{formatCurrency(order.total_price)}</td>
        <td>
          <span className={styles.status}>
            {order.payment_status === "paid" || order.payment_status === "cod_collected"
              ? "Paid"
              : order.payment_status === "cod_pending"
              ? "Pending"
              : order.payment_status === "refund_initiated"
              ? "Refunding"
              : order.payment_status === "refunded"
              ? "Refunded"
              : order.payment_status || "Pending"}
          </span>
        </td>
        <td>
          <StatusBadge status={order.order_status || "placed"} />
        </td>
        <td>
          <button
            className={`${styles.button} ${styles.buttonSecondary}`}
            style={{ fontSize: "12px", padding: "6px 12px" }}
            onClick={handleGenerateLabel}
          >
            📦 Label
          </button>
        </td>
      </tr>

      {/* Tracking Details Row */}
      {showTracking && trackingData && (
        <tr>
          <td colSpan="6" style={{ padding: "16px", background: "#f9fafb" }}>
            <div style={{ maxWidth: "800px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
                <h4 style={{ margin: 0 }}>📍 Tracking Details</h4>
                <button
                  onClick={() => setShowTracking(false)}
                  style={{ background: "none", border: "none", cursor: "pointer", fontSize: "18px", color: "#6b7280" }}
                >
                  ✕
                </button>
              </div>

              <div style={{ marginBottom: "12px" }}>
                <strong style={{ color: "#3B1F0F" }}>Status:</strong> {trackingData.label}
              </div>

              {trackingData.expectedDelivery && (
                <div style={{ marginBottom: "12px", color: "#059669" }}>
                  <strong>Expected Delivery:</strong> {trackingData.expectedDelivery}
                </div>
              )}

              {trackingData.issue && (
                <div style={{ padding: "10px 12px", background: "#fef3c7", border: "1px solid #f59e0b", borderRadius: "8px", marginBottom: "12px" }}>
                  <strong style={{ color: "#b45309" }}>⚠️ Issue Detected</strong>
                  <p style={{ margin: "4px 0 0 0", fontSize: "13px", color: "#92400e" }}>
                    There is a delivery issue. Contact customer or courier.
                  </p>
                </div>
              )}

              {trackingData.events && trackingData.events.length > 0 && (
                <div>
                  <strong style={{ display: "block", marginBottom: "8px" }}>Tracking History:</strong>
                  <div style={{ borderLeft: "2px solid rgba(201,168,76,0.3)", paddingLeft: "12px" }}>
                    {trackingData.events.map((event, idx) => (
                      <div
                        key={idx}
                        style={{
                          marginBottom: "12px",
                          paddingBottom: "12px",
                          borderBottom: idx < trackingData.events.length - 1 ? "1px solid rgba(201,168,76,0.15)" : "none",
                        }}
                      >
                        <div style={{ fontSize: "13px", color: "#3B1F0F", fontWeight: 600 }}>{event.status}</div>
                        {event.location && (
                          <div style={{ fontSize: "12px", color: "#6B5948", marginTop: "2px" }}>📍 {event.location}</div>
                        )}
                        <div style={{ fontSize: "11px", color: "#9CA3AF", marginTop: "2px" }}>{event.time}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
