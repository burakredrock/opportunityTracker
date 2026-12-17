// Enforce availability even when the Python admin application is not running.
// Legacy documents without expires_at use the same 30-day freshness window.
export function visibleOpportunityQuery(now = new Date()) {
  return {
    published: true,
    lifecycle: { $nin: ["expired", "archived", "duplicate"] },
    $or: [
      { expires_at: { $gt: now } },
      {
        expires_at: { $exists: false },
        created_at: { $gt: new Date(now.getTime() - 30 * 86400000) },
      },
    ],
  };
}
