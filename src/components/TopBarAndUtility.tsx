import { Bookmark, ChevronLeft, ChevronRight, Flame, Moon, PenSquare, Sun, UserCheck } from 'lucide-react';
import { motion } from 'motion/react';
import { CriticProfile, DailyStreakState } from '../types/cinema';
import { getDateKey, IOS_MAGNIFY_SPRING, IOS_SPRING } from '../utils/cinemaHelpers';

export type AppSection =
  | 'discover'
  | 'rankings'
  | 'celebrities'
  | 'superheroes'
  | 'watch-rooms'
  | 'studio'
  | 'watchlist'
  | 'movie-detail';

interface TopBarProps {
  activeSection: AppSection;
  onNavigate: (section: AppSection) => void;
  canGoBack: boolean;
  canGoForward: boolean;
  onGoBack: () => void;
  onGoForward: () => void;
  onOpenPostModal: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  streak: DailyStreakState;
  onOpenStreakModal: () => void;
  watchlistCount: number;
  ratingHistoryCount: number;
  criticProfile: CriticProfile;
}

const PRIMARY_NAV: { id: AppSection; label: string }[] = [
  { id: 'discover', label: 'Discover' },
  { id: 'rankings', label: 'Rankings' },
  { id: 'celebrities', label: 'Celebrities' },
  { id: 'superheroes', label: 'Superheroes' },
  { id: 'watch-rooms', label: 'Watch Rooms' },
];

export function TopBarAndUtility({
  activeSection,
  onNavigate,
  canGoBack,
  canGoForward,
  onGoBack,
  onGoForward,
  onOpenPostModal,
  theme,
  onToggleTheme,
  streak,
  onOpenStreakModal,
  watchlistCount,
  ratingHistoryCount,
  criticProfile,
}: TopBarProps) {
  const checkedInToday = streak.lastCheckInDate === getDateKey();

  return (
    <div className="sticky top-0 z-40 backdrop-blur-xl bg-[var(--bg-canvas)]/90 border-b border-[var(--border-hairline)]">
      {/* Strict 3-Zone Top Bar Contract with Retro Comic Branding & iOS Magnify Hover */}
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 py-3">
        {/* Zone 1: Attached Mascot Logo + Retro Comic POPCORN PLANETZ */}
        <motion.button
          type="button"
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.96 }}
          transition={IOS_MAGNIFY_SPRING}
          onClick={() => onNavigate('discover')}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] rounded-lg"
        >
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white border border-[var(--border-hairline)] shrink-0 overflow-hidden shadow-xs">
            <img
              src="/assets/aistudio/add-a-space-ring-and-a-lil-rocket-behind-the-masco_29d29133.png"
              alt="Popcorn Planetz mascot logo"
              referrerPolicy="no-referrer"
              className="h-full w-full object-contain p-0.5"
            />
          </span>
          <span className="comic-wordmark text-2xl sm:text-[28px] leading-none text-[#FBBF24]">
            POPCORN PLANETZ
          </span>
        </motion.button>

        {/* Zone 2: 5 concise single-line text nav links with cursor magnify & spring underline */}
        <nav
          aria-label="Primary Navigation"
          className="hidden md:flex items-center gap-6 text-sm font-medium"
        >
          {PRIMARY_NAV.map((item) => {
            const isActive =
              activeSection === item.id ||
              (item.id === 'discover' && activeSection === 'movie-detail');
            return (
              <motion.button
                key={item.id}
                type="button"
                whileHover={{ scale: 1.08, y: -1 }}
                whileTap={{ scale: 0.95 }}
                transition={IOS_MAGNIFY_SPRING}
                onClick={() => onNavigate(item.id)}
                className={`relative py-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-150 ${
                  isActive
                    ? 'text-[var(--text-primary)] font-semibold'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {item.label}
                {isActive && (
                  <motion.span
                    layoutId="top-nav-indicator"
                    transition={IOS_SPRING}
                    className="absolute inset-x-0 -bottom-0.5 h-0.5 rounded-full bg-[var(--accent-primary)]"
                  />
                )}
              </motion.button>
            );
          })}
        </nav>

        {/* Zone 3: 1 Primary CTA with cursor magnify */}
        <div className="flex items-center shrink-0">
          <motion.button
            type="button"
            whileHover={{ scale: 1.06, y: -1 }}
            whileTap={{ scale: 0.95 }}
            transition={IOS_MAGNIFY_SPRING}
            onClick={onOpenPostModal}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[var(--accent-primary-hover)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <PenSquare className="h-3.5 w-3.5" />
            <span>Post Review</span>
          </motion.button>
        </div>
      </header>

      {/* Editorial Utility Strip (Mobile nav + Daily Streak + Watchlist + Studio + Light/Dark Settings) */}
      <div className="border-t border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]/60">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-2 text-xs">
          {/* Mobile horizontal navigation links */}
          <div className="flex md:hidden items-center gap-4 overflow-x-auto pb-0.5">
            {PRIMARY_NAV.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`whitespace-nowrap shrink-0 py-0.5 transition-colors ${
                    isActive
                      ? 'text-[var(--accent-primary)] font-semibold'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          {/* Left side on desktop & mobile: Back / Front quick navigation + Daily Streak */}
          <div className="flex items-center gap-3">
            <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5 shrink-0">
              <motion.button
                type="button"
                disabled={!canGoBack}
                whileHover={canGoBack ? { scale: 1.06 } : undefined}
                whileTap={canGoBack ? { scale: 0.94 } : undefined}
                transition={IOS_MAGNIFY_SPRING}
                onClick={onGoBack}
                aria-label="Go back"
                className="inline-flex items-center gap-0.5 rounded-md px-2 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Back</span>
              </motion.button>
              <span aria-hidden="true" className="h-3.5 w-px bg-[var(--border-hairline)]" />
              <motion.button
                type="button"
                disabled={!canGoForward}
                whileHover={canGoForward ? { scale: 1.06 } : undefined}
                whileTap={canGoForward ? { scale: 0.94 } : undefined}
                transition={IOS_MAGNIFY_SPRING}
                onClick={onGoForward}
                aria-label="Go forward"
                className="inline-flex items-center gap-0.5 rounded-md px-2 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
              >
                <span>Front</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </motion.button>
            </div>

            <motion.button
              type="button"
              whileHover={{ scale: 1.06, y: -1 }}
              whileTap={{ scale: 0.96 }}
              transition={IOS_MAGNIFY_SPRING}
              onClick={onOpenStreakModal}
              className="inline-flex items-center gap-1.5 font-medium text-[var(--text-primary)] hover:text-[var(--accent-primary)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Flame
                className={`h-3.5 w-3.5 ${
                  checkedInToday ? 'text-[var(--accent-gold)]' : 'text-[var(--accent-primary)]'
                }`}
              />
              <span className="font-mono-num font-semibold">{streak.currentStreak}d</span>
              <span>Daily Streak</span>
              <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
              <span
                className={
                  checkedInToday
                    ? 'text-[var(--accent-fresh)] font-medium'
                    : 'text-[var(--accent-primary)] font-medium'
                }
              >
                {checkedInToday ? 'Checked in today' : 'Check in now'}
              </span>
            </motion.button>
          </div>

          {/* Right side: Watchlist, Studio, Light/Dark Theme Settings with Magnify */}
          <div className="flex items-center gap-4 sm:gap-5 ml-auto">
            <motion.button
              type="button"
              whileHover={{ scale: 1.08, y: -1 }}
              whileTap={{ scale: 0.95 }}
              transition={IOS_MAGNIFY_SPRING}
              onClick={() => onNavigate('watchlist')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                activeSection === 'watchlist'
                  ? 'text-[var(--accent-primary)] font-semibold'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Bookmark className="h-3.5 w-3.5" />
              <span>Watchlist</span>
              <span className="font-mono-num">({watchlistCount})</span>
            </motion.button>

            <motion.button
              type="button"
              whileHover={{ scale: 1.08, y: -1 }}
              whileTap={{ scale: 0.95 }}
              transition={IOS_MAGNIFY_SPRING}
              onClick={() => onNavigate('studio')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                activeSection === 'studio'
                  ? 'text-[var(--accent-primary)] font-semibold'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <UserCheck className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Account · {criticProfile.handle}</span>
              <span className="sm:hidden">Account</span>
              <span className="font-mono-num">({ratingHistoryCount})</span>
            </motion.button>

            <span aria-hidden="true" className="text-[var(--border-hairline)]">|</span>

            <motion.button
              type="button"
              whileHover={{ scale: 1.09, y: -1 }}
              whileTap={{ scale: 0.95 }}
              transition={IOS_MAGNIFY_SPRING}
              onClick={onToggleTheme}
              aria-label={`Switch to ${theme === 'light' ? 'Theater Dark' : 'Reader Light'} mode`}
              className="inline-flex items-center gap-1.5 font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              {theme === 'light' ? (
                <>
                  <Moon className="h-3.5 w-3.5" />
                  <span>Theater Dark</span>
                </>
              ) : (
                <>
                  <Sun className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
                  <span>Reader Light</span>
                </>
              )}
            </motion.button>
          </div>
        </div>
      </div>
    </div>
  );
}
