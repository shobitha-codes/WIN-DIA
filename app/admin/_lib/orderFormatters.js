export function formatStatusLabel(status) {
  return (status || "placed").replace(/_/g, " ");
}

export function formatCurrency(amount) {
  return `₹${Number(amount || 0).toFixed(0)}`;
}

export function formatDate(dateStr) {
  return new Date(dateStr).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}
