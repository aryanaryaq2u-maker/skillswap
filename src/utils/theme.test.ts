import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveTheme, toggleThemePreference } from './theme.ts';

test('resolveTheme defaults to system setting when preference is system', () => {
  assert.equal(resolveTheme('system', true), 'dark');
  assert.equal(resolveTheme('system', false), 'light');
});

test('resolveTheme respects explicit light and dark overrides', () => {
  assert.equal(resolveTheme('light', true), 'light');
  assert.equal(resolveTheme('dark', false), 'dark');
});

test('toggleThemePreference flips from currently resolved theme', () => {
  assert.equal(toggleThemePreference('system', true), 'light');
  assert.equal(toggleThemePreference('system', false), 'dark');
  assert.equal(toggleThemePreference('light', true), 'dark');
  assert.equal(toggleThemePreference('dark', false), 'light');
});
