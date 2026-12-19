// DTDC Tracking Statuses - Only show statuses that DTDC provides
export const STATUSES = [
  "placed",           // Initial order placement
  "shipped",          // Softdata uploaded, pickup scheduled, or in transit
  "out_for_delivery", // Out for delivery
  "delivered",        // Delivered to customer
  "cancelled",        // Order cancelled
];

// Date filter options for sales reports
export const DATE_FILTERS = [
  { value: "all", label: "All Time" },
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "last7days", label: "Last 7 Days" },
  { value: "thisweek", label: "This Week" },
  { value: "lastweek", label: "Last Week" },
  { value: "thismonth", label: "This Month" },
  { value: "lastmonth", label: "Last Month" },
];
