/**
 * Returns true when the order's created_at date falls within the named range.
 * Extracted from the duplicate switch blocks in applyClientFilters and
 * TransactionDetailsTable. No behaviour change.
 *
 * @param {object} order  - must have a created_at string
 * @param {string} range  - one of DATE_FILTERS[*].value
 * @returns {boolean}
 */
export function matchesDateRange(order, range) {
  if (!range) return true;

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const orderDate = new Date(order.created_at);

  switch (range) {
    case "today":
      return orderDate >= today;
    case "yesterday":
      const yesterday = new Date(today);
      yesterday.setDate(yesterday.getDate() - 1);
      return orderDate >= yesterday && orderDate < today;
    case "last7days":
      const last7 = new Date(today);
      last7.setDate(last7.getDate() - 7);
      return orderDate >= last7;
    case "thisweek":
      const thisWeekStart = new Date(today);
      thisWeekStart.setDate(today.getDate() - today.getDay());
      return orderDate >= thisWeekStart;
    case "lastweek":
      const lastWeekEnd = new Date(today);
      lastWeekEnd.setDate(today.getDate() - today.getDay() - 1);
      const lastWeekStart = new Date(lastWeekEnd);
      lastWeekStart.setDate(lastWeekEnd.getDate() - 6);
      return orderDate >= lastWeekStart && orderDate <= lastWeekEnd;
    case "thismonth":
      const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
      return orderDate >= thisMonthStart;
    case "lastmonth":
      const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const lastMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0);
      return orderDate >= lastMonthStart && orderDate <= lastMonthEnd;
    default:
      return true;
  }
}
