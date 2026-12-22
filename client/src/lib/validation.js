/** Client-side helpers mirroring the server's most important validation rules. */

export function validatePassword(password = '') {
  if (!password) return 'Enter a password';
  if (password.length < 8) return 'Use at least 8 characters';
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) return 'Include at least one letter and one number';
  return '';
}

export function validateEmail(email = '') {
  return /^\S+@\S+\.\S+$/.test(String(email).trim()) ? '' : 'Enter a valid email address';
}

export function validatePhone(phone = '', { required = false } = {}) {
  const value = String(phone).trim();
  if (!value) return required ? 'Enter a phone number' : '';
  return /^[0-9+\-\s()]{7,20}$/.test(value) ? '' : 'Enter a valid phone number';
}

export function isValidHttpUrl(value = '') {
  if (!value) return true;
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    return Boolean(url.hostname && url.hostname.includes('.'));
  } catch {
    return false;
  }
}

export function passwordStrength(password = '') {
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/[0-9]/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  return Math.min(4, score);
}
