import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

function limiter({ windowMs, limit, message }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: () => env.isTest,
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        error: { code: 'RATE_LIMITED', message: message || 'Too many requests. Please slow down and try again shortly.' },
      });
    },
  });
}

// Broad safety net for the whole API.
export const apiLimiter = limiter({ windowMs: 15 * 60 * 1000, limit: 1200 });

// Credential endpoints — slow down brute-force attempts.
export const authLimiter = limiter({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  message: 'Too many sign-in attempts. Please wait a few minutes and try again.',
});

// AI endpoints are expensive/slow — protect the Gemini quota.
export const aiLimiter = limiter({
  windowMs: 10 * 60 * 1000,
  limit: 40,
  message: 'You have reached the AI usage limit for now. Please try again in a few minutes.',
});

export const chatLimiter = limiter({
  windowMs: 5 * 60 * 1000,
  limit: 40,
  message: 'You are sending messages very quickly. Please wait a moment and try again.',
});
