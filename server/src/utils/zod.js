import { ApiError } from './errors.js';

/** Parse with a zod schema and throw a consistent 422 ApiError on failure. */
export function parseOrThrow(schema, data, fallbackField = 'body') {
  const result = schema.safeParse(data ?? {});
  if (!result.success) {
    throw ApiError.validation(
      result.error.issues.map((issue) => ({ field: issue.path.join('.') || fallbackField, message: issue.message })),
    );
  }
  return result.data;
}

export function tryParseJson(value, fallback) {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}
