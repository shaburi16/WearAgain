import { ApiError } from '../utils/errors.js';

/**
 * Validate req.{params,query,body} against zod schemas.
 * Parsed outputs replace the originals so controllers only ever see clean, typed data.
 */
export function validate(schemas) {
  return (req, _res, next) => {
    try {
      for (const key of ['params', 'query', 'body']) {
        const schema = schemas[key];
        if (!schema) continue;
        const result = schema.safeParse(req[key] ?? {});
        if (!result.success) {
          const details = result.error.issues.map((issue) => ({
            field: issue.path.join('.') || key,
            message: issue.message,
          }));
          throw ApiError.validation(details);
        }
        if (key === 'query') {
          // req.query is a getter in some Express versions; assign property-by-property.
          for (const k of Object.keys(req.query)) delete req.query[k];
          Object.assign(req.query, result.data);
        } else {
          req[key] = result.data;
        }
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}
