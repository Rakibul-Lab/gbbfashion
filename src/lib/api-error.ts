/**
 * Turns a thrown error into something safe to show a user.
 *
 * Returning `error.message` straight to the client leaks internals — bundler
 * module ids, absolute file paths, database hosts — and reads as noise rather
 * than guidance. Domain errors we raise deliberately (a stock shortfall, a
 * missing variant) are worth showing verbatim; everything else is replaced
 * with a plain sentence and logged in full on the server.
 */

export type ClientError = { message: string; status: number }

/** Phrases from errors we raise on purpose and want the user to read. */
const DOMAIN_HINTS = [
  'stock',
  'insufficient',
  'left to',
  'not found',
  'already',
  'cannot be',
  'must be',
  'select at least',
  'choose',
]

/** Prisma connectivity / timeout failures, which are environmental. */
function isInfrastructureError(message: string): boolean {
  const m = message.toLowerCase()
  return (
    m.includes("can't reach database server") ||
    m.includes('cannot reach database server') ||
    m.includes('connection refused') ||
    m.includes('econnrefused') ||
    m.includes('timed out') ||
    m.includes('p1001') ||
    m.includes('p1002') ||
    m.includes('p1017')
  )
}

export function toClientError(error: unknown, fallback: string): ClientError {
  const raw = error instanceof Error ? error.message : String(error ?? '')

  if (isInfrastructureError(raw)) {
    return {
      message:
        'Cannot reach the database right now. Check that the database server is running, then try again.',
      status: 503,
    }
  }

  // Deliberate, single-line domain messages are safe and useful. Anything
  // multi-line or long is a stack-shaped internal error, so it is withheld.
  const oneLine = !raw.includes('\n') && raw.length <= 200
  const isDomain =
    oneLine && DOMAIN_HINTS.some((hint) => raw.toLowerCase().includes(hint))

  if (isDomain) {
    const stockish =
      raw.toLowerCase().includes('stock') || raw.toLowerCase().includes('left to')
    return { message: raw, status: stockish ? 409 : 400 }
  }

  return { message: fallback, status: 500 }
}
