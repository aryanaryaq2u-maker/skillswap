import test from 'node:test';
import assert from 'node:assert/strict';
import { formatSkillDisplayName, resolvePresenceStatus } from './presence';

test('resolvePresenceStatus returns green online when connected', () => {
  const info = resolvePresenceStatus({
    isOnline: true,
    lastSeenAt: '2026-01-01T00:00:00.000Z',
    nowMs: Date.parse('2026-01-01T01:00:00.000Z'),
  });
  assert.equal(info.state, 'online');
  assert.equal(info.label, 'Online');
  assert.match(info.dotClass, /emerald/);
});

test('resolvePresenceStatus returns grey recently_seen within 15 minute window', () => {
  const base = Date.parse('2026-01-01T10:00:00.000Z');
  const justNow = resolvePresenceStatus({
    isOnline: false,
    lastSeenAt: new Date(base - 20_000).toISOString(),
    nowMs: base,
  });
  assert.equal(justNow.state, 'recently_seen');
  assert.equal(justNow.label, 'Recently seen · just now');
  assert.match(justNow.dotClass, /slate/);

  const fiveMin = resolvePresenceStatus({
    isOnline: false,
    lastSeenAt: new Date(base - 5 * 60_000).toISOString(),
    nowMs: base,
  });
  assert.equal(fiveMin.state, 'recently_seen');
  assert.equal(fiveMin.label, 'Recently seen · 5m ago');
  assert.match(fiveMin.dotClass, /slate/);
});

test('resolvePresenceStatus returns red offline when disconnected past window or unknown', () => {
  const base = Date.parse('2026-01-01T10:00:00.000Z');
  const stale = resolvePresenceStatus({
    isOnline: false,
    lastSeenAt: new Date(base - 25 * 60_000).toISOString(),
    nowMs: base,
  });
  assert.equal(stale.state, 'offline');
  assert.equal(stale.label, 'Offline');
  assert.match(stale.dotClass, /rose/);

  const unknown = resolvePresenceStatus({ isOnline: false, lastSeenAt: undefined, nowMs: base });
  assert.equal(unknown.state, 'offline');
  assert.match(unknown.dotClass, /rose/);
});

test('formatSkillDisplayName combines category and specialization cleanly', () => {
  assert.equal(formatSkillDisplayName('Design', 'UI/UX Figma'), 'Design: UI/UX Figma');
  assert.equal(formatSkillDisplayName('Music', ''), 'Music');
  assert.equal(
    formatSkillDisplayName('Languages', 'Languages Conversation'),
    'Languages Conversation'
  );
});
