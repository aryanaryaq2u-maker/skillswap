export interface UsernameValidationResult {
  valid: boolean;
  normalized: string;
  error?: string;
}

export interface PasswordValidationResult {
  valid: boolean;
  strength: 'weak' | 'fair' | 'strong';
  score: number;
  error?: string;
}

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function validateUsername(raw: string): UsernameValidationResult {
  const normalized = normalizeUsername(raw);
  if (!normalized) {
    return { valid: false, normalized, error: 'Username is required.' };
  }
  if (normalized.length < 3 || normalized.length > 24) {
    return {
      valid: false,
      normalized,
      error: 'Username must be between 3 and 24 characters.',
    };
  }
  if (!/^[a-z0-9_.-]+$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Use only letters, numbers, underscores (_), dots (.), or hyphens (-).',
    };
  }
  return { valid: true, normalized };
}

export function evaluatePasswordStrength(password: string): {
  strength: 'weak' | 'fair' | 'strong';
  score: number;
} {
  let score = 0;
  if (password.length >= 6) score += 1;
  if (password.length >= 10) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/[0-9]/.test(password) || /[^A-Za-z0-9]/.test(password)) score += 1;

  if (score >= 3) return { strength: 'strong', score };
  if (score === 2) return { strength: 'fair', score };
  return { strength: 'weak', score };
}

export function validateSignupInputs(params: {
  username: string;
  password: string;
  confirmPassword: string;
}): { valid: boolean; error?: string; normalizedUsername: string } {
  const u = validateUsername(params.username);
  if (!u.valid) {
    return { valid: false, error: u.error, normalizedUsername: u.normalized };
  }

  if (params.password.length < 6) {
    return {
      valid: false,
      error: 'Password must be at least 6 characters long.',
      normalizedUsername: u.normalized,
    };
  }

  if (params.password.length > 128) {
    return {
      valid: false,
      error: 'Password cannot exceed 128 characters.',
      normalizedUsername: u.normalized,
    };
  }

  if (params.password !== params.confirmPassword) {
    return {
      valid: false,
      error: 'Password 1 and Confirm Password (Password 2) do not match.',
      normalizedUsername: u.normalized,
    };
  }

  return { valid: true, normalizedUsername: u.normalized };
}
