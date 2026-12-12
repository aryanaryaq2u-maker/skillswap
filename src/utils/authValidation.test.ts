import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluatePasswordStrength,
  normalizeSecurityAnswer,
  normalizeUsername,
  validatePasswordResetInputs,
  validateSecurityAnswer,
  validateSignupInputs,
  validateUsername,
} from './authValidation';

test('normalizeUsername trims and lowercases input', () => {
  assert.equal(normalizeUsername('  Skill_Master99 '), 'skill_master99');
});

test('validateUsername enforces format and length rules', () => {
  assert.equal(validateUsername('ab').valid, false);
  assert.equal(validateUsername('bad user!').valid, false);
  assert.equal(validateUsername('user@mail.com').valid, false);
  assert.equal(validateUsername('aryan_01.dev').valid, true);
});

test('validateSignupInputs checks password 1, password 2 match, and optional required security question', () => {
  const mismatch = validateSignupInputs({
    username: 'alex_dev',
    password: 'password123',
    confirmPassword: 'password456',
  });
  assert.equal(mismatch.valid, false);
  assert.match(mismatch.error ?? '', /do not match/i);

  const missingSecurity = validateSignupInputs({
    username: 'alex_dev',
    password: 'Password123!',
    confirmPassword: 'Password123!',
    securityQuestion: 'What city were you born in?',
    securityAnswer: ' ',
    requireSecurityQuestion: true,
  });
  assert.equal(missingSecurity.valid, false);

  const ok = validateSignupInputs({
    username: 'Alex_Dev',
    password: 'Password123!',
    confirmPassword: 'Password123!',
    securityQuestion: 'What city were you born in?',
    securityAnswer: 'New Delhi',
    requireSecurityQuestion: true,
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.normalizedUsername, 'alex_dev');
});

test('evaluatePasswordStrength scores weak, fair, and strong passwords', () => {
  assert.equal(evaluatePasswordStrength('abc').strength, 'weak');
  assert.equal(evaluatePasswordStrength('abcdef').strength, 'weak');
  assert.equal(evaluatePasswordStrength('abc12345').strength, 'fair');
  assert.equal(evaluatePasswordStrength('StrongPass99!').strength, 'strong');
});

test('normalizeSecurityAnswer and validatePasswordResetInputs normalize spacing/case cleanly', () => {
  assert.equal(normalizeSecurityAnswer('  Fluffy   Dog '), 'fluffy dog');
  assert.equal(validateSecurityAnswer('a').valid, false);

  const resetBad = validatePasswordResetInputs({
    username: 'Alex_Dev',
    securityAnswer: 'Tokyo',
    newPassword: 'NewPass123!',
    confirmPassword: 'Mismatch!',
  });
  assert.equal(resetBad.valid, false);

  const resetOk = validatePasswordResetInputs({
    username: '  Alex_Dev ',
    securityAnswer: '  New   Delhi ',
    newPassword: 'NewPass123!',
    confirmPassword: 'NewPass123!',
  });
  assert.equal(resetOk.valid, true);
  assert.equal(resetOk.normalizedUsername, 'alex_dev');
  assert.equal(resetOk.normalizedAnswer, 'new delhi');
});
