import { z } from 'zod';

/**
 * Strip dangerous HTML control characters to defend against stored XSS (NFR 4.1).
 * React already escapes rendered strings; this adds defense-in-depth at the API boundary.
 */
export function cleanText(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/[<>]/g, '').trim();
}

export function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const details = result.error.issues.map((i) => ({
        field: i.path.join('.'),
        message: i.message,
      }));
      return res.status(400).json({
        error: details[0]?.message || 'Validation failed',
        details,
      });
    }
    req.validated = result.data;
    next();
  };
}

export function csvEscape(value) {
  const str = String(value ?? '');
  // Guard against spreadsheet formula injection (CWE-1236)
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

export { z };
