import assert from 'node:assert/strict';
import test from 'node:test';
import {
  INITIAL_DISCOVER_SCROLL_STATE,
  computeDiscoverScrollState,
} from './discoverScroll';

test('hides hero first when scrolling down toward profile details, then hides search box deeper down', () => {
  let state = { ...INITIAL_DISCOVER_SCROLL_STATE };

  // Small scroll near top keeps both visible
  state = computeDiscoverScrollState(state, { scrollY: 10, now: 100 });
  assert.equal(state.heroHidden, false);
  assert.equal(state.searchHidden, false);

  // Scrolling down past heroHideThreshold (40px) removes hero
  state = computeDiscoverScrollState(state, { scrollY: 60, now: 200 });
  assert.equal(state.heroHidden, true);
  assert.equal(state.searchHidden, false);

  // Scrolling deeper past cooldown & searchHideThreshold hides search box
  state = computeDiscoverScrollState(state, { scrollY: 140, now: 700 });
  assert.equal(state.heroHidden, true);
  assert.equal(state.searchHidden, true);
  assert.equal(state.isScrolled, true);
});

test('shows search box first immediately when scrolling back up while keeping hero hidden mid-feed', () => {
  let state = { ...INITIAL_DISCOVER_SCROLL_STATE };
  state = computeDiscoverScrollState(state, { scrollY: 65, now: 100 });
  state = computeDiscoverScrollState(state, { scrollY: 180, now: 600 });
  assert.equal(state.searchHidden, true);
  assert.equal(state.heroHidden, true);

  // Reverse scroll upward mid-page (180 -> 150): search box appears first, hero stays hidden
  state = computeDiscoverScrollState(state, { scrollY: 150, now: 700 });
  assert.equal(state.searchHidden, false);
  assert.equal(state.heroHidden, true);

  // Continue scrolling all the way back to top (150 -> 4): hero is restored
  state = computeDiscoverScrollState(state, { scrollY: 4, now: 1200 });
  assert.equal(state.searchHidden, false);
  assert.equal(state.heroHidden, false);
  assert.equal(state.isScrolled, false);
});

test('cooldown prevents hero bounce if collapsing hero clamps scrollY immediately', () => {
  let state = { ...INITIAL_DISCOVER_SCROLL_STATE };
  state = computeDiscoverScrollState(state, { scrollY: 55, now: 1000 });
  assert.equal(state.heroHidden, true);

  // Browser clamps scrollY to 0 right after hero collapses (within 380ms cooldown)
  state = computeDiscoverScrollState(state, { scrollY: 0, now: 1050 });
  assert.equal(state.heroHidden, true);
  assert.equal(state.searchHidden, false);
});
