import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_STANDARD_SLOTS,
  AVAILABILITY_PRESETS,
  applyAvailabilityPreset,
  formatAvailabilitySlot,
  isPresetActive,
  toggleAvailabilitySlot,
} from './availability';

test('formatAvailabilitySlot formats standard Day + TimeBlock labels', () => {
  assert.equal(formatAvailabilitySlot('Mon', 'Evenings'), 'Mon Evenings');
  assert.equal(formatAvailabilitySlot('Sat', 'Mornings'), 'Sat Mornings');
  assert.equal(ALL_STANDARD_SLOTS.length, 21);
});

test('toggleAvailabilitySlot adds and removes slots case-insensitively', () => {
  const added = toggleAvailabilitySlot(['Tue Evenings'], 'Sat Mornings');
  assert.deepEqual(added, ['Tue Evenings', 'Sat Mornings']);

  const removed = toggleAvailabilitySlot(added, 'tue evenings');
  assert.deepEqual(removed, ['Sat Mornings']);
});

test('applyAvailabilityPreset toggles preset groups without duplicates', () => {
  const weekdayEvenings = AVAILABILITY_PRESETS.find((p) => p.id === 'weekday-evenings')!;
  const afterApply = applyAvailabilityPreset(['Mon Evenings', 'Sat Mornings'], weekdayEvenings.slots);
  assert.equal(isPresetActive(afterApply, weekdayEvenings.slots), true);
  assert.equal(afterApply.filter((s) => s === 'Mon Evenings').length, 1);
  assert.ok(afterApply.includes('Sat Mornings'));

  const afterRemove = applyAvailabilityPreset(afterApply, weekdayEvenings.slots);
  assert.equal(isPresetActive(afterRemove, weekdayEvenings.slots), false);
  assert.deepEqual(afterRemove, ['Sat Mornings']);
});
