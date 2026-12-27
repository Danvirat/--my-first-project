import { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Layers,
  LayoutGrid,
  List,
  Loader2,
  RefreshCw,
  Star,
  Trophy,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { CinemaStore, Movie, TierGrade } from '../types/cinema';
import {
  CINEMA_LANGUAGES,
  computeMovieStats,
  getFunnyMovieVerdict,
  IOS_MAGNIFY_SPRING,
  IOS_SPRING,
  TIER_DESCRIPTIONS,
  TIER_ORDER,
  VIEW_TRANSITION,
} from '../utils/cinemaHelpers';
import { MoviePoster } from './MoviePoster';

interface RankingsAndTiersViewProps {
  store: CinemaStore;
  onSelectMovie: (movieId: string) => void;
  onRefreshDailyChart: () => Promise<void>;
  onVoteTier: (movieId: string, tier: TierGrade) => Promise<void>;
}

export function RankingsAndTiersView({
  store,
  onSelectMovie,
  onRefreshDailyChart,
  onVoteTier,
}: RankingsAndTiersViewProps) {
  const [subTab, setSubTab] = useState<'daily' | 'tiers'>('daily');
  const [refreshing, setRefreshing] = useState(false);
  const [votedMap, setVotedMap] = useState<Record<string, TierGrade>>({});
  const [sortBy, setSortBy] = useState<
    'daily' | 'rating' | 'fresh' | 'takes' | 'newest' | 'title'
  >('daily');
  const [languageFilter, setLanguageFilter] = useState<string>('All Languages');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');

  const dailySortedMovies = useMemo(() => {
    const filtered = store.movies.filter((m) =>
      languageFilter === 'All Languages' ? true : m.language === languageFilter
    );
    return filtered.sort((a, b) => {
      if (sortBy === 'daily') return (a.dailyRank ?? 999) - (b.dailyRank ?? 999);
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      if (sortBy === 'newest') return b.year - a.year;
      const statsA = computeMovieStats(a, store);
      const statsB = computeMovieStats(b, store);
      if (sortBy === 'rating') return statsB.avgScore - statsA.avgScore;
      if (sortBy === 'fresh') return statsB.freshPercent - statsA.freshPercent;
      return statsB.reviewCount + statsB.roomCount - (statsA.reviewCount + statsA.roomCount);
    });
  }, [store, languageFilter, sortBy]);

  const tieredBuckets = useMemo(() => {
    const map: Record<TierGrade, { movie: Movie; tierScore: number; totalVotes: number }[]> = {
      S: [],
      A: [],
      B: [],
      C: [],
      D: [],
    };
    for (const movie of store.movies) {
      if (languageFilter !== 'All Languages' && movie.language !== languageFilter) continue;
      const stats = computeMovieStats(movie, store);
      map[stats.topTier].push({
        movie,
        tierScore: stats.tierScore,
        totalVotes: stats.totalTierVotes,
      });
    }
    for (const tier of TIER_ORDER) {
      map[tier].sort((a, b) => {
        if (sortBy === 'title') return a.movie.title.localeCompare(b.movie.title);
        if (sortBy === 'newest') return b.movie.year - a.movie.year;
        if (sortBy === 'rating') {
          return computeMovieStats(b.movie, store).avgScore - computeMovieStats(a.movie, store).avgScore;
        }
        return b.tierScore - a.tierScore;
      });
    }
    return map;
  }, [store, languageFilter, sortBy]);

  async function handleRefresh() {
    setRefreshing(true);
    try {
      await onRefreshDailyChart();
    } finally {
      setRefreshing(false);
    }
  }

  async function handleTierVote(movieId: string, tier: TierGrade) {
    setVotedMap((prev) => ({ ...prev, [movieId]: tier }));
    await onVoteTier(movieId, tier);
  }

  return (
    <motion.div {...VIEW_TRANSITION} className="mx-auto max-w-6xl px-4 sm:px-6 py-8 space-y-8">
      {/* Header & Segmented Switch */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-5">
        <div className="space-y-1">
          <p className="text-xs font-mono-num text-[var(--text-muted)]">
            Edition #{store.dailyUpdate.editionNumber} · {store.dailyUpdate.dateLabel} · Refreshes every 20m
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[var(--text-primary)]">
            Daily Rankings & S–D Tiers
          </h1>
        </div>

        <div className="inline-flex items-center gap-1 rounded-xl bg-[var(--bg-surface-muted)] p-1 self-start md:self-auto">
          <button
            type="button"
            onClick={() => setSubTab('daily')}
            className={`relative inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'daily'
                ? 'text-[var(--text-primary)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            {subTab === 'daily' && (
              <motion.span
                layoutId="rankings-tab-bg"
                transition={IOS_SPRING}
                className="absolute inset-0 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)]"
              />
            )}
            <Trophy className="relative z-10 h-3.5 w-3.5 text-[var(--accent-gold)]" />
            <span className="relative z-10">Daily Update Chart</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('tiers')}
            className={`relative inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'tiers'
                ? 'text-[var(--text-primary)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            {subTab === 'tiers' && (
              <motion.span
                layoutId="rankings-tab-bg"
                transition={IOS_SPRING}
                className="absolute inset-0 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)]"
              />
            )}
            <Layers className="relative z-10 h-3.5 w-3.5 text-[var(--accent-primary)]" />
            <span className="relative z-10">S–D Movie Tiers</span>
          </button>
        </div>
      </div>

      <AnimatePresence mode="wait">
        {subTab === 'daily' ? (
          <motion.section
            key="daily-chart"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
            className="space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={languageFilter}
                  onChange={(e) => setLanguageFilter(e.target.value)}
                  aria-label="Filter rankings by language"
                  className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                >
                  {CINEMA_LANGUAGES.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </select>

                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                  aria-label="Sort rankings view"
                  className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                >
                  <option value="daily">Sort: Daily Rank</option>
                  <option value="rating">Sort: Highest Rated</option>
                  <option value="fresh">Sort: Fresh %</option>
                  <option value="takes">Sort: Most Discussed</option>
                  <option value="newest">Sort: Release Year</option>
                  <option value="title">Sort: Title (A → Z)</option>
                </select>

                <div className="inline-flex items-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5">
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                      viewMode === 'list'
                        ? 'bg-[var(--accent-primary)] text-white'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <List className="h-3.5 w-3.5" />
                    <span>List</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                      viewMode === 'grid'
                        ? 'bg-[var(--accent-primary)] text-white'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                    <span>Grid</span>
                  </button>
                </div>
              </div>

              <motion.button
                type="button"
                disabled={refreshing}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.96 }}
                transition={IOS_MAGNIFY_SPRING}
                onClick={handleRefresh}
                className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-primary)] disabled:opacity-60 cursor-pointer"
              >
                {refreshing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                <span>{refreshing ? 'Recalculating...' : 'Refresh Daily Update'}</span>
              </motion.button>
            </div>

            {viewMode === 'grid' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {dailySortedMovies.map((movie, index) => {
                  const stats = computeMovieStats(movie, store);
                  const rank = movie.dailyRank ?? index + 1;
                  const verdict = getFunnyMovieVerdict(stats.avgScore);
                  return (
                    <motion.article
                      key={movie.id}
                      layout
                      whileHover={{ scale: 1.03, y: -4 }}
                      whileTap={{ scale: 0.98 }}
                      transition={IOS_MAGNIFY_SPRING}
                      onClick={() => onSelectMovie(movie.id)}
                      className="group flex flex-col overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] cursor-pointer hover:border-[var(--accent-primary)]/50"
                    >
                      <MoviePoster movie={movie} className="aspect-[3/4] w-full" />
                      <div className="p-3.5 space-y-2">
                        <div className="flex items-center justify-between text-xs font-mono-num">
                          <span className="font-bold text-[var(--accent-primary)]">#{rank} · {movie.language}</span>
                          <span className="font-bold text-[var(--accent-gold)]">★ {stats.avgScore}</span>
                        </div>
                        <h3 className="font-display text-sm font-bold text-[var(--text-primary)] truncate group-hover:text-[var(--accent-primary)]">
                          {movie.title}
                        </h3>
                        <div className={`rounded px-2 py-0.5 text-[10px] font-semibold truncate ${verdict.highlightClass}`}>
                          {verdict.label}
                        </div>
                      </div>
                    </motion.article>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-3">
                {dailySortedMovies.map((movie, index) => {
                  const stats = computeMovieStats(movie, store);
                  const rank = movie.dailyRank ?? index + 1;
                  const delta = movie.dailyRankDelta;
                  const verdict = getFunnyMovieVerdict(stats.avgScore);

                  return (
                    <motion.div
                      key={movie.id}
                      layout
                      whileHover={{ scale: 1.015, y: -2 }}
                      whileTap={{ scale: 0.99 }}
                      transition={IOS_MAGNIFY_SPRING}
                      onClick={() => onSelectMovie(movie.id)}
                      className="group flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 hover:border-[var(--accent-primary)]/50 hover:shadow-lg cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-4 min-w-0">
                        <div className="flex w-14 shrink-0 flex-col items-center justify-center text-center">
                          <span className="font-mono-num text-2xl font-bold text-[var(--text-primary)]">
                            #{rank}
                          </span>
                          {delta > 0 ? (
                            <span className="inline-flex items-center text-[11px] font-mono-num font-semibold text-[var(--accent-fresh)]">
                              <ArrowUpRight className="h-3 w-3" />+{delta}
                            </span>
                          ) : delta < 0 ? (
                            <span className="inline-flex items-center text-[11px] font-mono-num font-semibold text-[var(--accent-rotten)]">
                              <ArrowDownRight className="h-3 w-3" />
                              {delta}
                            </span>
                          ) : (
                            <span className="text-[11px] font-mono-num text-[var(--text-muted)]">
                              Steady
                            </span>
                          )}
                        </div>

                        <MoviePoster
                          movie={movie}
                          size="sm"
                          className="h-20 w-14 shrink-0 rounded-lg"
                        />

                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs font-mono-num text-[var(--text-muted)]">
                            <span>{movie.year} · {movie.language ?? 'English'} · {movie.director}</span>
                            <span className={`font-sans text-[11px] font-bold px-2 py-0.5 rounded-md ${verdict.highlightClass}`}>
                              {verdict.label}
                            </span>
                          </div>
                          <h3 className="font-display text-lg font-bold text-[var(--text-primary)] group-hover:text-[var(--accent-primary)] transition-colors truncate">
                            {movie.title}
                          </h3>
                          <p className="text-xs text-[var(--text-muted)] line-clamp-1">
                            {movie.dailyBuzzNote}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-6 sm:shrink-0 pl-16 sm:pl-0 font-mono-num">
                        <div className="text-right">
                          <div className="flex items-center justify-end gap-1 text-base font-bold text-[var(--text-primary)]">
                            <Star className="h-4 w-4 fill-[var(--accent-gold)] text-[var(--accent-gold)]" />
                            <span>{stats.avgScore}</span>
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)]">
                            {stats.freshPercent}% Fresh
                          </div>
                        </div>

                        <div className="text-right">
                          <div className="text-base font-bold text-[var(--text-primary)]">
                            Tier {stats.topTier}
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)]">
                            {stats.roomCount + stats.reviewCount} takes
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </motion.section>
        ) : (
          <motion.section
            key="tier-board"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
            className="space-y-4"
          >
            <p className="text-xs text-[var(--text-muted)]">
              Vote any movie directly into S, A, B, C, or D tier—each vote updates consensus placement immediately.
            </p>

            <div className="space-y-4">
              {TIER_ORDER.map((tier) => {
                const meta = TIER_DESCRIPTIONS[tier];
                const items = tieredBuckets[tier];

                return (
                  <div
                    key={tier}
                    className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] overflow-hidden"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]/60 px-5 py-3">
                      <div className="flex items-center gap-3">
                        <span
                          className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border font-mono-num text-sm font-bold ${meta.colorClass}`}
                        >
                          {tier}
                        </span>
                        <div>
                          <div className="font-display text-sm font-bold text-[var(--text-primary)]">
                            {meta.label}
                          </div>
                          <div className="text-xs text-[var(--text-muted)]">{meta.subtitle}</div>
                        </div>
                      </div>
                      <span className="text-xs font-mono-num text-[var(--text-muted)]">
                        {items.length} {items.length === 1 ? 'film' : 'films'}
                      </span>
                    </div>

                    {items.length === 0 ? (
                      <div className="px-5 py-5 text-xs text-[var(--text-muted)]">
                        No films currently sit at {tier}-tier consensus. Vote a film into {tier} tier below.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 p-4">
                        {items.map(({ movie, totalVotes }) => {
                          const stats = computeMovieStats(movie, store);
                          return (
                            <motion.div
                              key={movie.id}
                              layout
                              transition={IOS_SPRING}
                              className="flex flex-col justify-between gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/60 p-3.5"
                            >
                              <div
                                onClick={() => onSelectMovie(movie.id)}
                                className="flex items-center gap-3 cursor-pointer group"
                              >
                                <MoviePoster
                                  movie={movie}
                                  size="sm"
                                  className="h-16 w-12 shrink-0 rounded-md"
                                />
                                <div className="min-w-0">
                                  <h4 className="font-display text-sm font-bold text-[var(--text-primary)] group-hover:text-[var(--accent-primary)] truncate">
                                    {movie.title}
                                  </h4>
                                  <div className="text-xs font-mono-num text-[var(--text-muted)]">
                                    {movie.year} · {stats.avgScore}/10 · {totalVotes} tier votes
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center justify-between gap-1 border-t border-[var(--border-hairline)] pt-2.5">
                                <span className="text-[11px] text-[var(--text-muted)]">
                                  Your vote:
                                </span>
                                <div className="flex items-center gap-1">
                                  {TIER_ORDER.map((grade) => (
                                    <button
                                      key={grade}
                                      type="button"
                                      onClick={() => handleTierVote(movie.id, grade)}
                                      className={`h-6 w-7 rounded font-mono-num text-[11px] font-bold border transition-colors cursor-pointer ${
                                        votedMap[movie.id] === grade
                                          ? 'bg-[var(--accent-primary)] text-white border-[var(--accent-primary)]'
                                          : 'bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-hairline)] hover:border-[var(--accent-primary)]'
                                      }`}
                                    >
                                      {grade}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            </motion.div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </motion.section>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
