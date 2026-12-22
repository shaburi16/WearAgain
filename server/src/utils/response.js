/** Standard success envelope: { success, data, meta?, message? } */
export function ok(res, data, { status = 200, message, meta } = {}) {
  const body = { success: true, data };
  if (meta) body.meta = meta;
  if (message) body.message = message;
  return res.status(status).json(body);
}

export function created(res, data, options = {}) {
  return ok(res, data, { status: 201, ...options });
}

/** Async route wrapper so controllers can simply throw ApiError. */
export const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

export function parsePagination(query, { defaultLimit = 10, maxLimit = 100 } = {}) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const rawLimit = parseInt(query.limit, 10) || defaultLimit;
  const limit = Math.min(maxLimit, Math.max(1, rawLimit));
  return { page, limit, skip: (page - 1) * limit };
}

export function buildMeta(total, page, limit) {
  return {
    total,
    page,
    limit,
    pages: Math.max(1, Math.ceil(total / limit)),
    hasMore: page * limit < total,
  };
}

/** Escape user input before using it inside a RegExp for search. */
export function escapeRegex(value = '') {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Parse comma separated query values or arrays into a clean string array. */
export function toArray(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value.map(String).filter(Boolean);
  return String(value)
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
}
