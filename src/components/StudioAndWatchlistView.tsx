import { useMemo, useState } from 'react';
import {
  Bookmark,
  Check,
  Film,
  Flame,
  History,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  CinemaStore,
  CriticProfile,
  DailyStreakState,
  RatingHistoryEntry,
  RatingHistoryKind,
} from '../types/cinema';
import {
  computeMovieStats,
  computePersonalizedRecommendations,
  formatRelativeTime,
  getDateKey,
  getLast7DaysCalendar,
  IOS_MAGNIFY_SPRING,
  IOS_SPRING,
  VIEW_TRANSITION,
} from '../utils/cinemaHelpers';
import { MoviePoster } from './MoviePoster';

interface CriticStudioViewProps {
  profile: CriticProfile;
  streak: DailyStreakState;
  store: CinemaStore;
  ratingHistory: RatingHistoryEntry[];
  onSaveProfile: (next: CriticProfile) => Promise<void>;
  onCheckInStreak: () => void;
  onSelectMovie: (movieId: string) => void;
  onSelectCelebrity: (celebrityId: string) => void;
  onOpenPostModal: () => void;
  onEditHistoryEntry: (entry: RatingHistoryEntry) => void;
  onQuickRateMovie: (movieId: string) => void;
  onRemoveHistoryEntry: (id: string) => void;
  onClearHistory: () => void;
}

export function CriticStudioView({
  profile,
  streak,
  store,
  ratingHistory,
  onSaveProfile,
  onCheckInStreak,
  onSelectMovie,
  onSelectCelebrity,
  onOpenPostModal,
  onEditHistoryEntry,
  onQuickRateMovie,
  onRemoveHistoryEntry,
  onClearHistory,
}: CriticStudioViewProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [handle, setHandle] = useState(profile.handle);
  const [bio, setBio] = useState(profile.bio);
  const [favoriteDecade, setFavoriteDecade] = useState(profile.favoriteDecade);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const [historyFilter, setHistoryFilter] = useState<'all' | 'movies' | 'tiers' | 'stars'>('all');
  const [historyQuery, setHistoryQuery] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const calendar = getLast7DaysCalendar(streak.historyDates);
  const checkedInToday = streak.lastCheckInDate === getDateKey();

  const stats = useMemo(() => {
    const movieEntries = ratingHistory.filter((e) => e.kind === 'review' || e.kind === 'tier');
    const uniqueMovieIds = new Set(movieEntries.map((e) => e.targetId));
    const scoredMovies = ratingHistory.filter(
      (e) => e.kind === 'review' && typeof e.score === 'number'
    );
    const avgScore =
      scoredMovies.length > 0
        ? (
            scoredMovies.reduce((acc, cur) => acc + (cur.score ?? 0), 0) / scoredMovies.length
          ).toFixed(1)
        : '—';

    const langCounts = new Map<string, number>();
    for (const entry of movieEntries) {
      const parts = entry.subtitle.split('·').map((s) => s.trim());
      const lang = parts[1];
      if (lang) {
        langCounts.set(lang, (langCounts.get(lang) ?? 0) + 1);
      }
    }
    let topLanguage = '—';
    let topCount = 0;
    for (const [lang, count] of langCounts.entries()) {
      if (count > topCount) {
        topLanguage = lang;
        topCount = count;
      }
    }

    return {
      moviesRatedCount: uniqueMovieIds.size,
      avgScore,
      topLanguage,
      totalCount: ratingHistory.length,
    };
  }, [ratingHistory]);

  const personalizedRecs = useMemo(
    () => computePersonalizedRecommendations(store, ratingHistory, 6),
    [store, ratingHistory]
  );

  const filteredHistory = useMemo(() => {
    const q = historyQuery.trim().toLowerCase();
    return ratingHistory.filter((entry) => {
      if (historyFilter === 'movies' && entry.kind !== 'review') return false;
      if (historyFilter === 'tiers' && entry.kind !== 'tier') return false;
      if (
        historyFilter === 'stars' &&
        entry.kind !== 'celebrity' &&
        entry.kind !== 'anticipation'
      ) {
        return false;
      }
      if (!q) return true;
      return (
        entry.title.toLowerCase().includes(q) ||
        entry.subtitle.toLowerCase().includes(q) ||
        (entry.headline ?? '').toLowerCase().includes(q) ||
        (entry.tags ?? []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [ratingHistory, historyFilter, historyQuery]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveProfile({
        displayName,
        handle,
        bio,
        favoriteDecade,
      });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2200);
    } finally {
      setSaving(false);
    }
  }

  function getKindLabel(kind: RatingHistoryKind): string {
    if (kind === 'review') return 'Movie Rating';
    if (kind === 'tier') return 'Tier Vote';
    if (kind === 'celebrity') return 'Star Rating';
    return 'Coming Soon Hype';
  }

  return (
    <motion.div {...VIEW_TRANSITION} className="mx-auto max-w-6xl px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--border-hairline)] pb-6">
        <div className="space-y-1.5">
          <p className="text-xs font-mono-num text-[var(--text-muted)]">
            {profile.displayName} ({profile.handle}) · Personal Cinema Account &amp; Data
          </p>
          <h1 className="font-display text-3xl font-bold text-[var(--text-primary)]">
            My Account &amp; Rating History
          </h1>
        </div>
        <motion.button
          type="button"
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.96 }}
          transition={IOS_MAGNIFY_SPRING}
          onClick={onOpenPostModal}
          className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[var(--accent-primary-hover)] cursor-pointer shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>Rate Any Movie</span>
        </motion.button>
      </div>

      {/* Rating Stats Overview */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <div className="text-[11px] font-medium text-[var(--text-muted)]">Movies Rated</div>
          <div className="mt-1 font-mono-num text-2xl font-bold text-[var(--text-primary)]">
            {stats.moviesRatedCount}
          </div>
        </div>
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <div className="text-[11px] font-medium text-[var(--text-muted)]">Avg Score Given</div>
          <div className="mt-1 font-mono-num text-2xl font-bold text-[var(--accent-gold)]">
            {stats.avgScore === '—' ? '—' : `${stats.avgScore}/10`}
          </div>
        </div>
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <div className="text-[11px] font-medium text-[var(--text-muted)]">Favorite Language</div>
          <div className="mt-1 font-display text-xl font-bold text-[var(--text-primary)] truncate">
            {stats.topLanguage}
          </div>
        </div>
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <div className="text-[11px] font-medium text-[var(--text-muted)]">Tracked History</div>
          <div className="mt-1 font-mono-num text-2xl font-bold text-[var(--accent-primary)]">
            {stats.totalCount}
          </div>
        </div>
      </div>

      {/* SECTION: Tracked Rating History */}
      <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <History className="h-5 w-5 text-[var(--accent-primary)]" />
            <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
              Tracked Rating History ({filteredHistory.length})
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                value={historyQuery}
                onChange={(e) => setHistoryQuery(e.target.value)}
                placeholder="Search rated movies..."
                className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] pl-8 pr-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>

            {ratingHistory.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (!confirmClear) {
                    setConfirmClear(true);
                    setTimeout(() => setConfirmClear(false), 3000);
                  } else {
                    onClearHistory();
                    setConfirmClear(false);
                  }
                }}
                className={`rounded-xl border px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                  confirmClear
                    ? 'border-[var(--accent-rotten)] bg-[var(--accent-rotten)] text-white'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-muted)] hover:text-[var(--accent-rotten)]'
                }`}
              >
                {confirmClear ? 'Confirm Clear All?' : 'Clear History'}
              </button>
            )}
          </div>
        </div>

        {/* Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: 'All Activity' },
              { id: 'movies', label: 'Movie Ratings' },
              { id: 'tiers', label: 'Tier Votes' },
              { id: 'stars', label: 'Stars & Coming Soon' },
            ] as const
          ).map((tab) => {
            const active = historyFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setHistoryFilter(tab.id)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                  active
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {filteredHistory.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-canvas)]/60 p-8 text-center space-y-3">
            <Film className="h-7 w-7 mx-auto text-[var(--text-muted)]" />
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              {ratingHistory.length === 0
                ? 'No movie ratings tracked yet.'
                : 'No entries match that filter.'}
            </p>
            <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
              Search and rate any favorite movie from Post Review or vote on films, stars, and Coming Soon releases—everything is automatically saved here.
            </p>
            <button
              type="button"
              onClick={onOpenPostModal}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-primary-hover)] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Search &amp; Rate Your First Movie</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredHistory.map((entry) => {
              const linkedMovie =
                entry.kind === 'review' || entry.kind === 'tier'
                  ? store.movies.find((m) => m.id === entry.targetId)
                  : undefined;
              const linkedCeleb =
                entry.kind === 'celebrity'
                  ? store.celebrities.find((c) => c.id === entry.targetId)
                  : undefined;
              const canOpen = Boolean(linkedMovie || linkedCeleb);

              return (
                <div
                  key={entry.id}
                  className="flex items-start gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 p-3"
                >
                  {entry.posterUrl ? (
                    <img
                      src={entry.posterUrl}
                      alt={entry.title}
                      referrerPolicy="no-referrer"
                      className="h-16 w-11 shrink-0 rounded-md object-cover border border-[var(--border-hairline)] bg-stone-900"
                    />
                  ) : (
                    <div className="flex h-16 w-11 shrink-0 items-center justify-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] text-[var(--text-muted)]">
                      <Film className="h-4 w-4" />
                    </div>
                  )}

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono-num">
                      <span className="rounded bg-[var(--accent-primary)]/10 px-1.5 py-0.5 font-semibold text-[var(--accent-primary)]">
                        {getKindLabel(entry.kind)}
                      </span>
                      <span className="text-[var(--text-muted)]">
                        {formatRelativeTime(entry.createdAt)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        disabled={!canOpen}
                        onClick={() => {
                          if (linkedMovie) onSelectMovie(linkedMovie.id);
                          else if (linkedCeleb) onSelectCelebrity(linkedCeleb.id);
                        }}
                        className={`font-display text-sm font-bold text-left truncate ${
                          canOpen
                            ? 'text-[var(--text-primary)] hover:text-[var(--accent-primary)] cursor-pointer'
                            : 'text-[var(--text-primary)] cursor-default'
                        }`}
                      >
                        {entry.title}
                      </button>

                      {typeof entry.score === 'number' && (
                        <span className="inline-flex items-center gap-1 font-mono-num text-xs font-bold text-[var(--accent-gold)] shrink-0">
                          <Star className="h-3 w-3 fill-[var(--accent-gold)] text-[var(--accent-gold)]" />
                          <span>{entry.score.toFixed(1)}/10</span>
                        </span>
                      )}
                      {entry.tier && (
                        <span className="rounded border border-[var(--accent-gold)]/40 bg-[var(--accent-gold)]/15 px-1.5 py-0.5 font-mono-num text-[11px] font-bold text-[var(--text-primary)] shrink-0">
                          Tier {entry.tier}
                        </span>
                      )}
                    </div>

                    <div className="text-[11px] font-mono-num text-[var(--text-muted)] truncate">
                      {entry.subtitle}
                      {entry.verdict ? ` · ${entry.verdict === 'fresh' ? 'Fresh' : 'Rotten'}` : ''}
                    </div>

                    {entry.headline && (
                      <p className="text-xs text-[var(--text-primary)]/90 line-clamp-1">
                        “{entry.headline}”
                      </p>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <div className="flex flex-wrap gap-1 min-w-0">
                        {(entry.tags ?? []).slice(0, 2).map((tag) => (
                          <span
                            key={tag}
                            className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)] truncate"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {entry.kind === 'review' && (
                          <button
                            type="button"
                            onClick={() => onEditHistoryEntry(entry)}
                            aria-label={`Edit rating for ${entry.title}`}
                            className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] cursor-pointer"
                          >
                            <Pencil className="h-3 w-3" />
                            <span>Edit</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onRemoveHistoryEntry(entry.id)}
                          aria-label={`Remove ${entry.title} from history`}
                          className="text-[11px] text-[var(--text-muted)] hover:text-[var(--accent-rotten)] cursor-pointer shrink-0 p-1"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* SECTION: Personalized Recommendations Based on Rating History */}
      <section className="rounded-2xl border border-[var(--accent-gold)]/35 bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-5 w-5 text-[var(--accent-gold)]" />
            <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
              Picked For You
            </h2>
          </div>
          <span className="text-xs text-[var(--text-muted)]">
            Powered by your rated movies, languages &amp; tier votes
          </span>
        </div>

        {personalizedRecs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-canvas)]/60 p-6 text-center space-y-2">
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              Rate 1 or more movies to unlock personalized picks.
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              We analyze your favorite languages, genres, and directors to recommend what to watch next.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {personalizedRecs.map(({ movie, reason }) => {
              const mStats = computeMovieStats(movie, store);
              return (
                <div
                  key={`studio-rec-${movie.id}`}
                  onClick={() => onSelectMovie(movie.id)}
                  className="group flex items-center gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 p-3 cursor-pointer hover:border-[var(--accent-primary)]/60 transition-colors"
                >
                  <MoviePoster
                    movie={movie}
                    size="sm"
                    className="h-24 w-16 shrink-0 rounded-lg border border-[var(--border-hairline)]"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-mono-num">
                      <span className="text-[var(--text-muted)]">
                        {movie.year} · {movie.language}
                      </span>
                      <span className="font-bold text-[var(--accent-gold)]">
                        ★ {mStats.avgScore}
                      </span>
                    </div>
                    <h3 className="font-display text-sm font-bold text-[var(--text-primary)] truncate group-hover:text-[var(--accent-primary)]">
                      {movie.title}
                    </h3>
                    <div className="rounded bg-[var(--accent-gold)]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text-primary)] truncate">
                      {reason}
                    </div>
                    <div className="flex items-center justify-between pt-0.5">
                      <span className="text-[10px] text-[var(--text-muted)] truncate">
                        {movie.genres.slice(0, 2).join(' / ')}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onQuickRateMovie(movie.id);
                        }}
                        className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] cursor-pointer shrink-0"
                      >
                        Rate ★
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Profile Editor */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 space-y-5"
        >
          <div className="flex items-center gap-2.5">
            <UserCheck className="h-5 w-5 text-[var(--accent-primary)]" />
            <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
              Account Identity &amp; Preferences
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                Display Name
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
                className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                Account Handle
              </label>
              <input
                type="text"
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                required
                className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
              Favorite Cinema Decade
            </label>
            <select
              value={favoriteDecade}
              onChange={(e) => setFavoriteDecade(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            >
              {['1980s', '1990s', '2000s', '2010s', '2020s'].map((dec) => (
                <option key={dec} value={dec}>
                  {dec}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
              Account Bio
            </label>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-between gap-4">
            <span className="text-xs text-[var(--accent-fresh)] font-medium">
              {savedNotice ? 'Account saved to Popcorn Planetz.' : ''}
            </span>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[var(--accent-primary)] px-5 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[var(--accent-primary-hover)] disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Account'}
            </button>
          </div>
        </form>

        {/* Right: Daily Streak Tracker Card */}
        <div className="lg:col-span-5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Flame className="h-5 w-5 text-[var(--accent-gold)]" />
              <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
                Daily Streak
              </h2>
            </div>
            <span className="font-mono-num text-2xl font-bold text-[var(--text-primary)]">
              {streak.currentStreak}d
            </span>
          </div>

          <div className="grid grid-cols-7 gap-2">
            {calendar.map((day) => (
              <div
                key={day.dateKey}
                className={`flex flex-col items-center justify-center rounded-xl border py-2.5 text-xs font-mono-num ${
                  day.checkedIn
                    ? 'border-[var(--accent-gold)]/50 bg-[var(--accent-gold)]/15 text-[var(--text-primary)]'
                    : day.isToday
                      ? 'border-[var(--accent-primary)] border-dashed text-[var(--accent-primary)]'
                      : 'border-[var(--border-hairline)] text-[var(--text-muted)]'
                }`}
              >
                <span className="text-[10px]">{day.dayShort}</span>
                <span className="mt-1">
                  {day.checkedIn ? <Check className="h-3.5 w-3.5 text-[var(--accent-gold)]" /> : '·'}
                </span>
              </div>
            ))}
          </div>

          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            Longest streak: <strong className="font-mono-num text-[var(--text-primary)]">{streak.longestStreak} days</strong>. Every movie rating, tier vote, star vote, or Watch Room post tracks here and keeps your streak alive.
          </p>

          {!checkedInToday && (
            <button
              type="button"
              onClick={onCheckInStreak}
              className="w-full rounded-xl bg-[var(--accent-primary)] py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[var(--accent-primary-hover)] cursor-pointer"
            >
              Claim Today’s Check-In
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
}

interface WatchlistViewProps {
  store: CinemaStore;
  watchlistIds: string[];
  onSelectMovie: (movieId: string) => void;
  onRemoveFromWatchlist: (movieId: string) => void;
}

export function WatchlistView({
  store,
  watchlistIds,
  onSelectMovie,
  onRemoveFromWatchlist,
}: WatchlistViewProps) {
  const savedMovies = store.movies.filter((m) => watchlistIds.includes(m.id));

  return (
    <motion.div {...VIEW_TRANSITION} className="mx-auto max-w-6xl px-4 sm:px-6 py-8 space-y-8">
      <div className="border-b border-[var(--border-hairline)] pb-6 space-y-1.5">
        <p className="text-xs font-mono-num text-[var(--text-muted)]">
          Personal Screening Queue · {savedMovies.length} Saved
        </p>
        <h1 className="font-display text-3xl font-bold text-[var(--text-primary)]">
          Your Watchlist
        </h1>
        <p className="text-sm text-[var(--text-muted)]">
          Keep track of films across decades to rate, tier, and discuss next.
        </p>
      </div>

      {savedMovies.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-12 text-center space-y-3">
          <Bookmark className="h-8 w-8 mx-auto text-[var(--text-muted)]" />
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            Your Watchlist is empty.
          </p>
          <p className="text-xs text-[var(--text-muted)]">
            Open any movie dossier and click Add to Watchlist to queue it here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {savedMovies.map((movie) => {
            const stats = computeMovieStats(movie, store);
            return (
              <motion.div
                key={movie.id}
                layout
                transition={IOS_SPRING}
                className="flex flex-col overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
              >
                <div
                  onClick={() => onSelectMovie(movie.id)}
                  className="flex gap-4 p-4 cursor-pointer group flex-1"
                >
                  <MoviePoster movie={movie} size="sm" className="h-24 w-16 rounded-lg shrink-0" />
                  <div className="min-w-0 space-y-1">
                    <div className="text-xs font-mono-num text-[var(--text-muted)]">
                      {movie.year} · Tier {stats.topTier}
                    </div>
                    <h3 className="font-display text-base font-bold text-[var(--text-primary)] group-hover:text-[var(--accent-primary)] transition-colors">
                      {movie.title}
                    </h3>
                    <p className="text-xs text-[var(--text-muted)] truncate">
                      Dir. {movie.director}
                    </p>
                    <div className="flex items-center gap-1.5 text-xs font-mono-num pt-1">
                      <Star className="h-3.5 w-3.5 fill-[var(--accent-gold)] text-[var(--accent-gold)]" />
                      <span className="font-semibold text-[var(--text-primary)]">{stats.avgScore}</span>
                      <span className="text-[var(--text-muted)]">· {stats.freshPercent}% Fresh</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-[var(--border-hairline)] px-4 py-2.5 text-xs">
                  <button
                    type="button"
                    onClick={() => onSelectMovie(movie.id)}
                    className="font-semibold text-[var(--accent-primary)] hover:underline cursor-pointer"
                  >
                    Open Dossier
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveFromWatchlist(movie.id)}
                    className="inline-flex items-center gap-1 text-[var(--text-muted)] hover:text-[var(--accent-rotten)] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Remove</span>
                  </button>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </motion.div>
  );
}
