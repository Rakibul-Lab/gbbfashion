/**
 * Order fulfillment statuses that need shared meaning between the admin UI and
 * the API — chiefly whether the goods are with the customer (so inventory is
 * committed) and how the order should read on the dashboard.
 */

/**
 * Cancelled at the doorstep after the customer paid the delivery charge.
 *
 * The goods come back to inventory like a cancellation, but unlike a
 * cancellation the courier fee was collected, so the order still earns the
 * shipping portion and must not be struck from revenue entirely.
 */
export const PARTIAL_DELIVERY_STATUS = 'partial_delivery'

const STATUS_LABELS: Record<string, string> = {
  sms_pending: 'SMS pending',
  [PARTIAL_DELIVERY_STATUS]: 'Partial delivery',
}

/** Human label for a status; handles the underscored ones. */
export function orderStatusLabel(status: string): string {
  const key = (status || '').trim()
  if (!key) return '—'
  if (STATUS_LABELS[key]) return STATUS_LABELS[key]
  return key.charAt(0).toUpperCase() + key.slice(1)
}

/**
 * Statuses where the goods are back with us rather than the customer, so the
 * units must not stay deducted from inventory.
 */
export function orderGoodsReturned(status: string | null | undefined): boolean {
  return status === PARTIAL_DELIVERY_STATUS
}
