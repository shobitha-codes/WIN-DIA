import { formatStatusLabel } from "../_lib/orderFormatters";

// Map DTDC statuses to display colors
const colorMap = {
  placed: "#f59e0b",         // Orange - Order placed
  shipped: "#06b6d4",         // Cyan - In transit (includes softdata, pickup, accepted, in transit)
  out_for_delivery: "#8b5cf6", // Purple - Out for delivery
  delivered: "#10b981",       // Green - Delivered
  cancelled: "#ef4444",       // Red - Cancelled
};

// Human-readable labels
const labelMap = {
  placed: "Placed",
  shipped: "In Transit",
  out_for_delivery: "Out for Delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

export function StatusBadge({ status }) {
  const color = colorMap[status] || "#6b7280";

  return (
    <span
      style={{
        display: "inline-block",
        padding: "4px 12px",
        borderRadius: "12px",
        fontSize: "12px",
        fontWeight: 600,
        backgroundColor: `${color}18`,
        color: color,
        border: `1px solid ${color}40`,
      }}
    >
      {labelMap[status] || formatStatusLabel(status)}
    </span>
  );
}
