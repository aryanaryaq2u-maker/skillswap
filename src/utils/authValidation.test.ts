import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluatePasswordStrength,
  normalizeUsername,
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

test('validateSignupInputs checks password 1 and password 2 match', () => {
  const mismatch = validateSignupInputs({
    username: 'alex_dev',
    password: 'password123',
    confirmPassword: 'password456',
  });
  assert.equal(mismatch.valid, false);
  assert.match(mismatch.error ?? '', /do not match/i);

  const tooShort = validateSignupInputs({
    username: 'alex_dev',
    password: '123',
    confirmPassword: '123',
  });
  assert.equal(tooShort.valid, false);

  const ok = validateSignupInputs({
    username: 'Alex_Dev',
    password: 'Password123!',
    confirmPassword: 'Password123!',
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
