export const SECURITY_QUESTIONS = [
  'What was the name of your first pet?',
  'What city were you born in?',
  'What was the name of your first school?',
  "What is your favorite childhood teacher's name?",
  'What is your favorite movie or book?',
  "What is your mother's maiden name?",
] as const;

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

export function normalizeSecurityAnswer(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, ' ');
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

export function validateSecurityAnswer(answer: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const normalized = normalizeSecurityAnswer(answer);
  if (!normalized) {
    return { valid: false, normalized, error: 'Security answer is required.' };
  }
  if (normalized.length < 2) {
    return {
      valid: false,
      normalized,
      error: 'Security answer must be at least 2 characters.',
    };
  }
  if (normalized.length > 100) {
    return {
      valid: false,
      normalized,
      error: 'Security answer cannot exceed 100 characters.',
    };
  }
  return { valid: true, normalized };
}

export function validateSignupInputs(params: {
  username: string;
  password: string;
  confirmPassword: string;
  securityQuestion?: string;
  securityAnswer?: string;
  requireSecurityQuestion?: boolean;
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

  if (params.requireSecurityQuestion) {
    if (!params.securityQuestion?.trim()) {
      return {
        valid: false,
        error: 'Please choose a security question.',
        normalizedUsername: u.normalized,
      };
    }
    const ans = validateSecurityAnswer(params.securityAnswer ?? '');
    if (!ans.valid) {
      return {
        valid: false,
        error: ans.error,
        normalizedUsername: u.normalized,
      };
    }
  }

  return { valid: true, normalizedUsername: u.normalized };
}

export function validatePasswordResetInputs(params: {
  username: string;
  securityAnswer: string;
  newPassword: string;
  confirmPassword: string;
}): { valid: boolean; error?: string; normalizedUsername: string; normalizedAnswer: string } {
  const u = validateUsername(params.username);
  if (!u.valid) {
    return {
      valid: false,
      error: u.error,
      normalizedUsername: u.normalized,
      normalizedAnswer: '',
    };
  }

  const ans = validateSecurityAnswer(params.securityAnswer);
  if (!ans.valid) {
    return {
      valid: false,
      error: ans.error,
      normalizedUsername: u.normalized,
      normalizedAnswer: ans.normalized,
    };
  }

  if (params.newPassword.length < 6 || params.newPassword.length > 128) {
    return {
      valid: false,
      error: 'New password must be between 6 and 128 characters.',
      normalizedUsername: u.normalized,
      normalizedAnswer: ans.normalized,
    };
  }

  if (params.newPassword !== params.confirmPassword) {
    return {
      valid: false,
      error: 'New password and confirm password do not match.',
      normalizedUsername: u.normalized,
      normalizedAnswer: ans.normalized,
    };
  }

  return {
    valid: true,
    normalizedUsername: u.normalized,
    normalizedAnswer: ans.normalized,
  };
}
