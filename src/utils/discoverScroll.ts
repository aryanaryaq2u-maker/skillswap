export interface DiscoverScrollState {
  heroHidden: boolean;
  searchHidden: boolean;
  isScrolled: boolean;
  lastScrollY: number;
  lastToggleAt: number;
}

export const INITIAL_DISCOVER_SCROLL_STATE: DiscoverScrollState = {
  heroHidden: false,
  searchHidden: false,
  isScrolled: false,
  lastScrollY: 0,
  lastToggleAt: 0,
};

export interface ComputeScrollOptions {
  scrollY: number;
  now: number;
  heroHideThreshold?: number;
  searchHideThreshold?: number;
  topRestoreThreshold?: number;
  toggleCooldownMs?: number;
  minDelta?: number;
}

/**
 * Pure scroll state machine for DiscoverView:
 * 1. Scrolling down toward profile details hides the Hero section first.
 * 2. Continuing to scroll down hides the Search bar so the feed gets full height.
 * 3. Scrolling back up immediately surfaces the Search bar first at the top.
 * 4. Returning near the very top while scrolling up restores the Hero section.
 * Uses a cooldown lock to avoid layout-reflow oscillation when the Hero collapses.
 */
export function computeDiscoverScrollState(
  prev: DiscoverScrollState,
  opts: ComputeScrollOptions
): DiscoverScrollState {
  const scrollY = Math.max(0, opts.scrollY);
  const heroHideThreshold = opts.heroHideThreshold ?? 40;
  const searchHideThreshold = opts.searchHideThreshold ?? 96;
  const topRestoreThreshold = opts.topRestoreThreshold ?? 12;
  const toggleCooldownMs = opts.toggleCooldownMs ?? 380;
  const minDelta = opts.minDelta ?? 3;

  const deltaY = scrollY - prev.lastScrollY;
  const scrollingDown = deltaY >= minDelta;
  const scrollingUp = deltaY <= -minDelta;
  const inCooldown = opts.now - prev.lastToggleAt < toggleCooldownMs;

  let heroHidden = prev.heroHidden;
  let searchHidden = prev.searchHidden;
  let lastToggleAt = prev.lastToggleAt;

  // 1. Hide Hero when scrolling down toward profile details
  if (!heroHidden && scrollingDown && scrollY >= heroHideThreshold) {
    heroHidden = true;
    lastToggleAt = opts.now;
  } else if (
    heroHidden &&
    !inCooldown &&
    scrollY <= topRestoreThreshold &&
    (scrollingUp || prev.lastScrollY > topRestoreThreshold)
  ) {
    heroHidden = false;
    lastToggleAt = opts.now;
  }

  // 2. Headroom Search bar: hide on downward scroll past threshold, appear first on upward scroll
  if (scrollY <= topRestoreThreshold) {
    searchHidden = false;
  } else if (scrollingUp) {
    searchHidden = false;
  } else if (scrollingDown && scrollY >= searchHideThreshold && !inCooldown) {
    searchHidden = true;
  }

  return {
    heroHidden,
    searchHidden,
    isScrolled: scrollY > topRestoreThreshold,
    lastScrollY: scrollY,
    lastToggleAt,
  };
}
