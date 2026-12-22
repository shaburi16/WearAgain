import { env } from '../config/env.js';
import { ApiError } from '../utils/errors.js';

export function notFoundHandler(req, _res, next) {
  next(new ApiError(404, 'ROUTE_NOT_FOUND', `No API route matches ${req.method} ${req.originalUrl}`));
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  let statusCode = err.statusCode || 500;
  let code = err.code || 'INTERNAL_ERROR';
  let message = err.message || 'Something went wrong on our side. Please try again.';
  let details = err.details;

  // Multer upload errors
  if (err.name === 'MulterError') {
    statusCode = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    code = err.code === 'LIMIT_FILE_SIZE' ? 'FILE_TOO_LARGE' : 'UPLOAD_ERROR';
    const map = {
      LIMIT_FILE_SIZE: 'The file is larger than the allowed size limit.',
      LIMIT_FILE_COUNT: 'Too many files were uploaded.',
      LIMIT_UNEXPECTED_FILE: 'Unexpected file field in the upload.',
    };
    message = map[err.code] || 'The upload could not be processed.';
  }

  // Mongoose validation
  if (err.name === 'ValidationError' && err.errors) {
    statusCode = 422;
    code = 'VALIDATION_ERROR';
    message = 'Please check the highlighted fields and try again.';
    details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
  }

  // Mongoose bad ObjectId
  if (err.name === 'CastError') {
    statusCode = 404;
    code = 'NOT_FOUND';
    message = 'The requested resource was not found.';
  }

  // Duplicate key
  if (err.code === 11000) {
    statusCode = 409;
    code = 'DUPLICATE';
    const field = Object.keys(err.keyPattern || err.keyValue || {})[0] || 'value';
    message = `A record with this ${field} already exists.`;
    details = [{ field, message: 'Already in use' }];
  }

  if (statusCode >= 500) {
    console.error(`[error] ${req.method} ${req.originalUrl} —`, err);
    if (env.isProd) message = 'Something went wrong on our side. Please try again.';
  }

  const body = { success: false, error: { code, message } };
  if (details) body.error.details = details;
  if (!env.isProd && statusCode >= 500) body.error.stack = err.stack;

  res.status(statusCode).json(body);
}
