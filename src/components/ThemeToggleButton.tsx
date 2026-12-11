import { Moon, Sun } from 'lucide-react';
import type { ResolvedTheme, ThemePreference } from '../utils/theme';

interface ThemeToggleButtonProps {
  resolvedTheme: ResolvedTheme;
  themePreference: ThemePreference;
  onToggle: () => void;
  size?: 'sm' | 'md';
  testId?: string;
}

export function ThemeToggleButton({
  resolvedTheme,
  themePreference,
  onToggle,
  size = 'sm',
  testId = 'theme-toggle-btn',
}: ThemeToggleButtonProps) {
  const isDark = resolvedTheme === 'dark';
  const sizeClass = size === 'md' ? 'h-11 w-11' : 'h-10 w-10';
  const modeNote = themePreference === 'system' ? ' (System)' : '';
  const label = isDark
    ? `Switch to light mode${modeNote}`
    : `Switch to dark mode${modeNote}`;

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={label}
      title={label}
      data-testid={testId}
      className={`theme-icon-btn relative flex ${sizeClass} items-center justify-center rounded-full border border-white/10 bg-[#121833] text-slate-200 hover:border-violet-400/50 hover:text-white transition-colors`}
    >
      {isDark ? <Sun className="h-4 w-4 text-amber-300" /> : <Moon className="h-4 w-4 text-violet-600" />}
    </button>
  );
}
