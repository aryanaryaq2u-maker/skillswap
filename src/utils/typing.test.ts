import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isPartnerTypingInConversation,
  pruneExpiredTyping,
  setTypingUser,
  TYPING_TTL_MS,
} from './typing';

test('setTypingUser sets active typing entry and clears on stop', () => {
  const base = 1_000_000;
  let state = setTypingUser({}, 'conv-1', 'user-2', true, base);
  assert.equal(isPartnerTypingInConversation(state, 'conv-1', 'user-2', base + 500), true);
  assert.equal(isPartnerTypingInConversation(state, 'conv-1', 'user-3', base + 500), false);

  state = setTypingUser(state, 'conv-1', 'user-2', false, base + 800);
  assert.equal(isPartnerTypingInConversation(state, 'conv-1', 'user-2', base + 900), false);
  assert.deepEqual(state, {});
});

test('pruneExpiredTyping removes expired entries while preserving active ones', () => {
  const base = 2_000_000;
  let state = setTypingUser({}, 'conv-1', 'user-a', true, base);
  state = setTypingUser(state, 'conv-2', 'user-b', true, base + 3000);

  const pruned = pruneExpiredTyping(state, base + TYPING_TTL_MS + 100);
  assert.equal(isPartnerTypingInConversation(pruned, 'conv-1', 'user-a', base + TYPING_TTL_MS + 100), false);
  assert.equal(isPartnerTypingInConversation(pruned, 'conv-2', 'user-b', base + TYPING_TTL_MS + 100), true);
});
