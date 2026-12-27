import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Bell,
  BellRing,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Flame,
  LayoutGrid,
  List,
  Loader2,
  MessageSquare,
  Play,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
  Star,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AnticipationVote,
  CinemaStore,
  DailyStreakState,
  GeminiMovieSearchResult,
  Movie,
  RatingHistoryEntry,
  TrailerTarget,
  UpcomingRelease,
} from '../types/cinema';
import {
  CINEMA_LANGUAGES,
  computeCelebrityMetrics,
  computeMovieStats,
  computePersonalizedRecommendations,
  getDateKey,
  getFunnyCelebVerdict,
  getFunnyMovieVerdict,
  getReleaseCountdown,
  IOS_MAGNIFY_SPRING,
  IOS_SPRING,
  safeParseJsonResponse,
  VIEW_TRANSITION,
} from '../utils/cinemaHelpers';
import {
  ANTICIPATION_SCORE_OPTIONS,
  ANTICIPATION_TAGS,
  UPCOMING_RELEASES,
} from '../utils/upcomingReleases';
import { CelebrityAvatar, MoviePoster } from './MoviePoster';
import { AppSection } from './TopBarAndUtility';

interface DiscoverHomeViewProps {
  store: CinemaStore;
  streak: DailyStreakState;
  reminders: string[];
  anticipationVotes: Record<string, AnticipationVote>;
  ratingHistory: RatingHistoryEntry[];
  onSelectMovie: (movieId: string) => void;
  onSelectCelebrity: (celebrityId: string) => void;
  onNavigate: (section: AppSection) => void;
  onCheckInStreak: () => void;
  onOpenStreakModal: () => void;
  onImportMovie: (title: string, year?: number) => Promise<void>;
  onQuickRateMovie: (movieId: string) => void;
  onRefreshDailyChart: () => Promise<void>;
  onVoteCelebrity: (celebrityId: string, starRating?: number, funnyTag?: string) => Promise<void>;
  onToggleReminder: (release: UpcomingRelease) => void;
  onScoreAnticipation: (release: UpcomingRelease, score?: number, tag?: string) => void;
  onWatchTeaser: (target: TrailerTarget) => void;
}

const DECADE_FILTERS = ['All Decades', '2020s', '2010s', '2000s', '1990s', '1980s'];
const QUICK_LOOKUP_EXAMPLES = ['Interstellar', 'Kantara', '3 Idiots', 'Vikram', 'RRR', 'Logan'];
const DAILY_WATCH_LANGUAGES = ['English', 'Kannada', 'Hindi', 'Tamil', 'Telugu'] as const;
const DAILY_PICK_QUOTA: Record<string, number> = {
  English: 8,
  Kannada: 6,
  Hindi: 4,
  Tamil: 4,
  Telugu: 4,
};

export function DiscoverHomeView({
  store,
  streak,
  reminders,
  anticipationVotes,
  ratingHistory,
  onSelectMovie,
  onSelectCelebrity,
  onNavigate,
  onCheckInStreak,
  onOpenStreakModal,
  onImportMovie,
  onQuickRateMovie,
  onRefreshDailyChart,
  onVoteCelebrity,
  onToggleReminder,
  onScoreAnticipation,
  onWatchTeaser,
}: DiscoverHomeViewProps) {
  const [localFilter, setLocalFilter] = useState('');
  const [selectedLanguage, setSelectedLanguage] = useState<string>('All Languages');
  const [selectedDecade, setSelectedDecade] = useState('All Decades');
  const [superheroOnly, setSuperheroOnly] = useState(false);
  const [sortBy, setSortBy] = useState<
    'daily' | 'rating' | 'fresh' | 'discussed' | 'newest' | 'oldest' | 'title'
  >('daily');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [dailyPickLangTab, setDailyPickLangTab] = useState<string>('All 5');
  const [comingSoonLang, setComingSoonLang] = useState<string>('All');
  const [celebLangTab, setCelebLangTab] = useState<string>('All Languages');
  const [refreshingPicks, setRefreshingPicks] = useState(false);
  const [showAllDailyLangs, setShowAllDailyLangs] = useState(false);
  const [showAllComingSoon, setShowAllComingSoon] = useState(false);
  const [catalogVisibleCount, setCatalogVisibleCount] = useState(12);

  // Gemini Live All-Years Search + instant live type-ahead suggestions
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [geminiResults, setGeminiResults] = useState<GeminiMovieSearchResult[] | null>(null);
  const [importingKey, setImportingKey] = useState<string | null>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  // Draggable iOS shelf refs & constraints
  const dailyTrackOuterRef = useRef<HTMLDivElement>(null);
  const dailyTrackInnerRef = useRef<HTMLDivElement>(null);
  const [dailyDragLeft, setDailyDragLeft] = useState(-600);

  const celebTrackOuterRef = useRef<HTMLDivElement>(null);
  const celebTrackInnerRef = useRef<HTMLDivElement>(null);
  const [celebDragLeft, setCelebDragLeft] = useState(-900);

  const checkedInToday = streak.lastCheckInDate === getDateKey();

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const liveSuggestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return { movies: [] as Movie[], celebrities: [] as typeof store.celebrities };

    const matchedMovies = [...store.movies]
      .filter((m) => {
        return (
          m.title.toLowerCase().includes(q) ||
          m.director.toLowerCase().includes(q) ||
          m.language.toLowerCase().includes(q) ||
          m.cast.some((c) => c.name.toLowerCase().includes(q)) ||
          m.genres.some((g) => g.toLowerCase().includes(q)) ||
          String(m.year).includes(q)
        );
      })
      .sort((a, b) => {
        const aStarts = a.title.toLowerCase().startsWith(q) ? 1 : 0;
        const bStarts = b.title.toLowerCase().startsWith(q) ? 1 : 0;
        if (aStarts !== bStarts) return bStarts - aStarts;
        return (a.dailyRank ?? 999) - (b.dailyRank ?? 999);
      })
      .slice(0, 6);

    const matchedCelebs = [...store.celebrities]
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.language.toLowerCase().includes(q) ||
          c.knownFor.toLowerCase().includes(q)
      )
      .sort((a, b) => {
        const aStarts = a.name.toLowerCase().startsWith(q) ? 1 : 0;
        const bStarts = b.name.toLowerCase().startsWith(q) ? 1 : 0;
        if (aStarts !== bStarts) return bStarts - aStarts;
        return b.upvotes - a.upvotes;
      })
      .slice(0, 3);

    return { movies: matchedMovies, celebrities: matchedCelebs };
  }, [searchQuery, store.movies, store.celebrities]);

  // Daily movies to watch: English #1 (8), Kannada #2 Priority (6), Hindi/Tamil/Telugu (4 each) = 26 picks
  const dailyWatchByLanguage = useMemo(() => {
    const serverPicks = store.dailyUpdate.dailyLanguagePicks ?? {};
    return DAILY_WATCH_LANGUAGES.map((lang, idx) => {
      const targetCount = DAILY_PICK_QUOTA[lang] ?? 4;
      const rawPickIds = serverPicks[lang];
      const pickIds = Array.isArray(rawPickIds)
        ? rawPickIds
        : typeof rawPickIds === 'string' && rawPickIds
          ? [rawPickIds]
          : [];

      const resolved: Movie[] = [];
      for (const id of pickIds) {
        const found = store.movies.find((m) => m.id === id);
        if (found && !resolved.some((r) => r.id === found.id)) {
          resolved.push(found);
        }
      }

      if (resolved.length < targetCount) {
        const pool = store.movies
          .filter((m) => m.language === lang && !resolved.some((r) => r.id === m.id))
          .sort((a, b) => (a.dailyRank ?? 99) - (b.dailyRank ?? 99));
        for (let offset = 0; offset < pool.length && resolved.length < targetCount; offset += 1) {
          const candidate = pool[(store.dailyUpdate.editionNumber + idx + offset) % pool.length];
          if (candidate && !resolved.some((r) => r.id === candidate.id)) {
            resolved.push(candidate);
          }
        }
      }

      return { lang, movies: resolved.slice(0, targetCount) };
    }).filter((entry) => entry.movies.length > 0);
  }, [store.movies, store.dailyUpdate]);

  const personalizedPicks = useMemo(
    () => computePersonalizedRecommendations(store, ratingHistory, 4),
    [store, ratingHistory]
  );

  const visibleDailyGroups = useMemo(() => {
    if (dailyPickLangTab !== 'All 5') {
      return dailyWatchByLanguage.filter((g) => g.lang === dailyPickLangTab);
    }
    return showAllDailyLangs ? dailyWatchByLanguage : dailyWatchByLanguage.slice(0, 2);
  }, [dailyWatchByLanguage, dailyPickLangTab, showAllDailyLangs]);

  const allMatchingUpcoming = useMemo(() => {
    const list =
      comingSoonLang === 'All'
        ? UPCOMING_RELEASES
        : UPCOMING_RELEASES.filter((r) => r.language === comingSoonLang);
    return [...list].sort((a, b) => a.releaseSortKey.localeCompare(b.releaseSortKey));
  }, [comingSoonLang]);

  const visibleUpcomingReleases = useMemo(() => {
    return showAllComingSoon ? allMatchingUpcoming : allMatchingUpcoming.slice(0, 6);
  }, [allMatchingUpcoming, showAllComingSoon]);

  const dailyTopMovies = useMemo(() => {
    return [...store.movies]
      .sort((a, b) => (a.dailyRank ?? 99) - (b.dailyRank ?? 99))
      .slice(0, 12);
  }, [store.movies]);

  // Balanced & unbiased celebrity spotlight sortable by language or pure rating
  const spotlightCelebrities = useMemo(() => {
    const pool =
      celebLangTab === 'All Languages'
        ? store.celebrities
        : store.celebrities.filter((c) => c.language === celebLangTab);

    return [...pool]
      .sort((a, b) => {
        const scoreDiff = computeCelebrityMetrics(b).avgStar - computeCelebrityMetrics(a).avgStar;
        if (Math.abs(scoreDiff) > 0.05) return scoreDiff;
        return b.upvotes - a.upvotes;
      })
      .slice(0, 18);
  }, [store.celebrities, celebLangTab]);

  useEffect(() => {
    function measureConstraints() {
      if (dailyTrackOuterRef.current && dailyTrackInnerRef.current) {
        const diff =
          dailyTrackOuterRef.current.offsetWidth - dailyTrackInnerRef.current.scrollWidth;
        setDailyDragLeft(Math.min(0, diff - 16));
      }
      if (celebTrackOuterRef.current && celebTrackInnerRef.current) {
        const diff =
          celebTrackOuterRef.current.offsetWidth - celebTrackInnerRef.current.scrollWidth;
        setCelebDragLeft(Math.min(0, diff - 16));
      }
    }
    measureConstraints();
    window.addEventListener('resize', measureConstraints);
    return () => window.removeEventListener('resize', measureConstraints);
  }, [dailyTopMovies.length, spotlightCelebrities.length]);

  const filteredMovies = useMemo(() => {
    const q = localFilter.trim().toLowerCase();
    const list = store.movies.filter((movie) => {
      if (selectedLanguage !== 'All Languages' && movie.language !== selectedLanguage) {
        return false;
      }
      if (selectedDecade !== 'All Decades' && movie.decade !== selectedDecade) {
        return false;
      }
      if (superheroOnly && !movie.isSuperhero) {
        return false;
      }
      if (!q) return true;
      return (
        movie.title.toLowerCase().includes(q) ||
        movie.director.toLowerCase().includes(q) ||
        movie.language.toLowerCase().includes(q) ||
        movie.cast.some((c) => c.name.toLowerCase().includes(q)) ||
        movie.genres.some((g) => g.toLowerCase().includes(q)) ||
        String(movie.year).includes(q)
      );
    });

    return list.sort((a, b) => {
      if (sortBy === 'daily') {
        return (a.dailyRank ?? 999) - (b.dailyRank ?? 999);
      }
      if (sortBy === 'title') {
        return a.title.localeCompare(b.title);
      }
      if (sortBy === 'newest') {
        return b.year - a.year;
      }
      if (sortBy === 'oldest') {
        return a.year - b.year;
      }
      const statsA = computeMovieStats(a, store);
      const statsB = computeMovieStats(b, store);
      if (sortBy === 'rating') return statsB.avgScore - statsA.avgScore;
      if (sortBy === 'fresh') return statsB.freshPercent - statsA.freshPercent;
      return statsB.reviewCount + statsB.roomCount - (statsA.reviewCount + statsA.roomCount);
    });
  }, [store, localFilter, selectedLanguage, selectedDecade, superheroOnly, sortBy]);

  async function runGeminiSearch(queryValue: string) {
    const q = queryValue.trim();
    if (q.length < 2) {
      setSearchError('Enter at least 2 characters to search.');
      return;
    }

    setSearchFocused(false);
    setSearching(true);
    setSearchError(null);

    try {
      const res = await fetch('/api/movies/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: q }),
      });
      const data = await safeParseJsonResponse<{
        results?: GeminiMovieSearchResult[];
        error?: string;
      }>(res);
      if (!res.ok) {
        throw new Error(data.error || 'Could not complete global AI lookup.');
      }
      setGeminiResults(Array.isArray(data.results) ? data.results : []);
    } catch (err: unknown) {
      setSearchError(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setSearching(false);
    }
  }

  async function handleGeminiSearch(e: React.FormEvent) {
    e.preventDefault();
    await runGeminiSearch(searchQuery);
  }

  async function handleImport(item: GeminiMovieSearchResult) {
    const key = `${item.title}-${item.year}`;
    setImportingKey(key);
    try {
      await onImportMovie(item.title, item.year);
      setGeminiResults(null);
      setSearchQuery('');
    } catch (err: unknown) {
      setSearchError(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setImportingKey(null);
    }
  }

  async function handleRefreshDailyPicks() {
    setRefreshingPicks(true);
    try {
      await onRefreshDailyChart();
    } finally {
      setRefreshingPicks(false);
    }
  }

  function findExistingMovie(title: string, year: number): Movie | undefined {
    return store.movies.find(
      (m) => m.title.toLowerCase() === title.toLowerCase() && m.year === year
    );
  }

  return (
    <motion.div {...VIEW_TRANSITION} className="mx-auto max-w-6xl px-4 sm:px-6 py-6 space-y-8">
      {/* SECTION 1: Find Any Movie First (Clean, Short, Zero Bulky Subheadings) */}
      <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[var(--text-primary)]">
              Find Any Movie
            </h1>
            <motion.button
              type="button"
              whileHover={{ scale: 1.06 }}
              whileTap={{ scale: 0.95 }}
              transition={IOS_MAGNIFY_SPRING}
              onClick={checkedInToday ? onOpenStreakModal : onCheckInStreak}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] cursor-pointer"
            >
              <Flame className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
              <span className="font-mono-num">{streak.currentStreak}d</span>
              <span className="text-[var(--text-muted)]">
                {checkedInToday ? 'Streak Active' : 'Check In'}
              </span>
            </motion.button>
          </div>

          <div ref={searchBoxRef} className="relative w-full lg:max-w-lg">
            <form onSubmit={handleGeminiSearch} noValidate className="flex w-full items-center gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  type="text"
                  autoComplete="off"
                  value={searchQuery}
                  onFocus={() => setSearchFocused(true)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setSearchFocused(false);
                  }}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSearchFocused(true);
                    if (searchError) setSearchError(null);
                  }}
                  placeholder="Type a movie, star, or language..."
                  className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] pl-10 pr-3 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>
              <motion.button
                type="submit"
                disabled={searching}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.96 }}
                transition={IOS_MAGNIFY_SPRING}
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[var(--accent-primary-hover)] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                <span>{searching ? 'Searching...' : 'Find Movie'}</span>
              </motion.button>
            </form>

            {/* Instant Live Type-Ahead Suggestions Dropdown */}
            <AnimatePresence>
              {searchFocused && searchQuery.trim().length >= 1 && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.98 }}
                  transition={IOS_SPRING}
                  className="absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-xl"
                >
                  {liveSuggestions.movies.length > 0 && (
                    <div className="p-2">
                      <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                        Instant Movie Suggestions
                      </div>
                      {liveSuggestions.movies.map((m) => {
                        const mStats = computeMovieStats(m, store);
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              setSearchFocused(false);
                              setSearchQuery('');
                              onSelectMovie(m.id);
                            }}
                            className="flex w-full items-center justify-between gap-3 rounded-xl px-2.5 py-2 text-left hover:bg-[var(--bg-surface-muted)] cursor-pointer transition-colors"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <MoviePoster
                                movie={m}
                                size="sm"
                                magnify={false}
                                className="h-11 w-8 shrink-0 rounded-md border border-[var(--border-hairline)]"
                              />
                              <div className="min-w-0">
                                <div className="font-display text-sm font-bold text-[var(--text-primary)] truncate">
                                  {m.title}
                                </div>
                                <div className="text-[11px] font-mono-num text-[var(--text-muted)] truncate">
                                  {m.year} · {m.language} · Dir. {m.director}
                                </div>
                              </div>
                            </div>
                            <span className="shrink-0 font-mono-num text-xs font-bold text-[var(--accent-gold)]">
                              ★ {mStats.avgScore}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {liveSuggestions.celebrities.length > 0 && (
                    <div className="border-t border-[var(--border-hairline)] p-2">
                      <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                        Stars & Directors
                      </div>
                      {liveSuggestions.celebrities.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            setSearchFocused(false);
                            setSearchQuery('');
                            onSelectCelebrity(c.id);
                          }}
                          className="flex w-full items-center justify-between gap-3 rounded-xl px-2.5 py-1.5 text-left hover:bg-[var(--bg-surface-muted)] cursor-pointer transition-colors"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <CelebrityAvatar
                              celebrity={c}
                              className="h-8 w-8 shrink-0 rounded-full border border-[var(--border-hairline)]"
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-[var(--text-primary)] truncate">
                                {c.name}
                              </div>
                              <div className="text-[10px] text-[var(--text-muted)] truncate">
                                {c.primaryRole} · {c.language}
                              </div>
                            </div>
                          </div>
                          <span className="text-[11px] font-semibold text-[var(--accent-primary)] shrink-0">
                            Profile
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {liveSuggestions.movies.length === 0 && liveSuggestions.celebrities.length === 0 && (
                    <div className="px-4 py-3 text-xs text-[var(--text-muted)]">
                      Not in our {store.movies.length}-film catalog yet — search global cinema below!
                    </div>
                  )}

                  {searchQuery.trim().length >= 2 && (
                    <button
                      type="button"
                      onClick={() => runGeminiSearch(searchQuery)}
                      className="flex w-full items-center justify-between gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 px-4 py-2.5 text-xs font-semibold text-[var(--accent-primary)] hover:bg-[var(--accent-primary)]/10 cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2 truncate">
                        <Sparkles className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">
                          Search worldwide movies for “{searchQuery.trim()}”
                        </span>
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                    </button>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Quick Search Chips & Language Filter Dock */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--border-hairline)] pt-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {CINEMA_LANGUAGES.map((lang) => {
              const active = selectedLanguage === lang;
              return (
                <motion.button
                  key={lang}
                  type="button"
                  whileHover={{ scale: 1.08, y: -1 }}
                  whileTap={{ scale: 0.95 }}
                  transition={IOS_MAGNIFY_SPRING}
                  onClick={() => setSelectedLanguage(lang)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                    active
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--accent-primary)]/60'
                  }`}
                >
                  {lang}
                </motion.button>
              );
            })}
            <motion.button
              type="button"
              whileHover={{ scale: 1.08, y: -1 }}
              whileTap={{ scale: 0.95 }}
              transition={IOS_MAGNIFY_SPRING}
              onClick={() => setSuperheroOnly((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold border whitespace-nowrap shrink-0 cursor-pointer ${
                superheroOnly
                  ? 'border-[var(--accent-gold)] bg-[var(--accent-gold)]/20 text-[var(--text-primary)]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Shield className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              <span>Superheroes</span>
            </motion.button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-[var(--text-muted)]">Try:</span>
            {QUICK_LOOKUP_EXAMPLES.map((title) => (
              <motion.button
                key={title}
                type="button"
                whileHover={{ scale: 1.06 }}
                whileTap={{ scale: 0.95 }}
                transition={IOS_MAGNIFY_SPRING}
                onClick={() => {
                  setSearchQuery(title);
                  runGeminiSearch(title);
                }}
                className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-primary)] cursor-pointer"
              >
                {title}
              </motion.button>
            ))}
          </div>
        </div>

        {searchError && (
          <p className="text-xs font-medium text-[var(--accent-rotten)]">{searchError}</p>
        )}

        {/* Live Search Results */}
        <AnimatePresence>
          {geminiResults && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={IOS_SPRING}
              className="overflow-hidden"
            >
              <div className="pt-3 border-t border-[var(--border-hairline)] space-y-3">
                <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                  <span>{geminiResults.length} films found</span>
                  <button
                    type="button"
                    onClick={() => setGeminiResults(null)}
                    className="font-semibold text-[var(--accent-primary)] hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                </div>

                {geminiResults.length === 0 ? (
                  <p className="text-sm text-[var(--text-muted)] py-2">
                    No matching feature films found.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {geminiResults.map((item) => {
                      const existing = findExistingMovie(item.title, item.year);
                      const key = `${item.title}-${item.year}`;
                      const isImporting = importingKey === key;

                      return (
                        <motion.div
                          key={key}
                          whileHover={{ scale: 1.03, y: -2 }}
                          transition={IOS_MAGNIFY_SPRING}
                          className="flex flex-col justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 p-4 space-y-3"
                        >
                          <div className="space-y-1">
                            <div className="text-xs font-mono-num text-[var(--text-muted)]">
                              {item.year} · {item.language} · {item.runtime}m
                            </div>
                            <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                              {item.title}
                            </h3>
                            <p className="text-xs text-[var(--text-muted)]">
                              Dir. {item.director}
                            </p>
                          </div>

                          {existing ? (
                            <button
                              type="button"
                              onClick={() => onSelectMovie(existing.id)}
                              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-primary)] cursor-pointer"
                            >
                              <Check className="h-3.5 w-3.5 text-[var(--accent-fresh)]" />
                              <span>Open Dossier</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={isImporting}
                              onClick={() => handleImport(item)}
                              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-primary-hover)] disabled:opacity-60 cursor-pointer"
                            >
                              {isImporting ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Plus className="h-3.5 w-3.5" />
                              )}
                              <span>{isImporting ? 'Fetching Poster...' : 'Import Film'}</span>
                            </button>
                          )}
                        </motion.div>
                      );
                    })}
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* SECTION 1B: Compact Picked For You Shelf (driven by viewer's Account Rating History) */}
      {personalizedPicks.length > 0 && (
        <section className="rounded-2xl border border-[var(--accent-gold)]/35 bg-[var(--bg-surface)] p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[var(--accent-gold)]" />
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                Picked For You
              </h2>
              <span className="text-[11px] font-mono-num text-[var(--text-muted)]">
                Based on your ratings
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('studio')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-primary)] hover:underline cursor-pointer"
            >
              <span>View History</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {personalizedPicks.map(({ movie, reason }) => {
              const stats = computeMovieStats(movie, store);
              return (
                <motion.article
                  key={`rec-${movie.id}`}
                  whileHover={{ scale: 1.03, y: -2 }}
                  whileTap={{ scale: 0.97 }}
                  transition={IOS_MAGNIFY_SPRING}
                  onClick={() => onSelectMovie(movie.id)}
                  className="group flex items-center gap-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/75 p-2.5 cursor-pointer hover:border-[var(--accent-primary)]/60"
                >
                  <MoviePoster
                    movie={movie}
                    size="sm"
                    className="h-24 w-16 shrink-0 rounded-lg border border-[var(--border-hairline)]"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-mono-num">
                      <span className="text-[var(--text-muted)] truncate">{movie.language}</span>
                      <span className="font-bold text-[var(--accent-gold)]">★ {stats.avgScore}</span>
                    </div>
                    <h3 className="font-display text-sm font-bold text-[var(--text-primary)] truncate group-hover:text-[var(--accent-primary)]">
                      {movie.title}
                    </h3>
                    <div className="rounded bg-[var(--accent-gold)]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text-primary)] truncate">
                      {reason}
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onQuickRateMovie(movie.id);
                      }}
                      className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] cursor-pointer"
                    >
                      Rate ★
                    </button>
                  </div>
                </motion.article>
              );
            })}
          </div>
        </section>
      )}

      {/* SECTION 2: Compact Multi-Pick Daily Movies to Watch (Show More toggle for remaining languages) */}
      <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-display text-lg sm:text-xl font-bold text-[var(--text-primary)]">
              Daily Movies to Watch
            </h2>
            <span className="inline-flex items-center gap-1.5 text-xs font-mono-num text-[var(--text-muted)]">
              <Calendar className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
              Edition #{store.dailyUpdate.editionNumber} · 26 Picks · English #1 & Kannada #2 Priority
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-1">
              {(['All 5', ...DAILY_WATCH_LANGUAGES] as const).map((tab) => {
                const active = dailyPickLangTab === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setDailyPickLangTab(tab)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--accent-primary)] text-white'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {tab === 'All 5'
                      ? 'All 5 (26)'
                      : `${tab} (${DAILY_PICK_QUOTA[tab] ?? 4})`}
                  </button>
                );
              })}
            </div>

            <motion.button
              type="button"
              disabled={refreshingPicks}
              whileHover={{ scale: 1.06 }}
              whileTap={{ scale: 0.95 }}
              transition={IOS_MAGNIFY_SPRING}
              onClick={handleRefreshDailyPicks}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-primary)] disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshingPicks ? 'animate-spin' : ''}`} />
              <span>{refreshingPicks ? 'Finding Movies...' : 'Refresh Picks'}</span>
            </motion.button>
          </div>
        </div>

        <div className="space-y-4">
          {visibleDailyGroups.map(({ lang, movies: langMovies }) => {
            const isPriorityOne = lang === 'English';
            const isPriorityTwo = lang === 'Kannada';
            const gridColsClass =
              langMovies.length === 6
                ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4';

            return (
              <div
                key={lang}
                className={`space-y-2 ${
                  isPriorityTwo
                    ? 'rounded-xl border border-[var(--accent-gold)]/35 bg-[var(--accent-gold)]/[0.04] p-3'
                    : ''
                }`}
              >
                <div className="flex items-center justify-between px-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent-primary)]">
                      {lang} Picks ({langMovies.length})
                    </span>
                    {isPriorityOne && (
                      <span className="rounded bg-[var(--accent-primary)]/10 px-1.5 py-0.5 text-[10px] font-bold text-[var(--accent-primary)]">
                        #1 Priority
                      </span>
                    )}
                    {isPriorityTwo && (
                      <span className="rounded bg-[var(--accent-gold)]/20 px-1.5 py-0.5 text-[10px] font-bold text-[var(--accent-gold)]">
                        ★ #2 Priority
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] font-mono-num text-[var(--text-muted)]">
                    {store.movies.filter((m) => m.language === lang).length} {lang} films in pool
                  </span>
                </div>

                <div className={`grid gap-2.5 ${gridColsClass}`}>
                {langMovies.map((movie) => {
                  const stats = computeMovieStats(movie, store);
                  const funny = getFunnyMovieVerdict(stats.avgScore);
                  const isClassic = movie.year < 2010;

                  return (
                    <motion.article
                      key={`${lang}-${movie.id}`}
                      initial={{ opacity: 0, y: 8, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      whileHover={{ scale: 1.03, y: -2 }}
                      whileTap={{ scale: 0.97 }}
                      transition={IOS_MAGNIFY_SPRING}
                      onClick={() => onSelectMovie(movie.id)}
                      className="group flex items-center gap-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/75 p-2 cursor-pointer hover:border-[var(--accent-primary)]/60 will-change-transform"
                    >
                      <MoviePoster
                        movie={movie}
                        size="sm"
                        priority
                        className="h-24 w-16 shrink-0 rounded-lg border border-[var(--border-hairline)]"
                      />

                      <div className="min-w-0 flex-1 flex flex-col justify-between gap-1">
                        <div className="flex items-center justify-between text-[10px] font-mono-num">
                          <span
                            className={`font-semibold ${
                              isClassic
                                ? 'text-[var(--accent-gold)]'
                                : 'text-[var(--accent-primary)]'
                            }`}
                          >
                            {isClassic ? `Classic · ${movie.year}` : movie.year}
                          </span>
                          <span className="font-bold text-[var(--accent-gold)]">
                            ★ {stats.avgScore}
                          </span>
                        </div>
                        <h3 className="font-display text-sm font-bold text-[var(--text-primary)] truncate group-hover:text-[var(--accent-primary)] transition-colors">
                          {movie.title}
                        </h3>
                        <div
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold truncate ${funny.highlightClass}`}
                        >
                          {funny.label}
                        </div>
                        <div className="flex items-center justify-between pt-0.5 text-[10px]">
                          <span className="truncate text-[var(--text-muted)] pr-1">
                            {movie.genres[0] ?? 'Cinema'}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onQuickRateMovie(movie.id);
                            }}
                            className="shrink-0 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-semibold text-[var(--text-primary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] cursor-pointer"
                          >
                            Rate ★
                          </button>
                        </div>
                      </div>
                    </motion.article>
                  );
                })}
                </div>
              </div>
            );
          })}
        </div>

        {dailyPickLangTab === 'All 5' && dailyWatchByLanguage.length > 2 && (
          <div className="flex justify-center pt-1">
            <button
              type="button"
              onClick={() => setShowAllDailyLangs((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] cursor-pointer transition-colors"
            >
              {showAllDailyLangs ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5" />
                  <span>Show Less (Priority Only)</span>
                </>
              ) : (
                <>
                  <ChevronDown className="h-3.5 w-3.5" />
                  <span>Show More Languages (Hindi, Tamil, Telugu)</span>
                </>
              )}
            </button>
          </div>
        )}
      </section>

      {/* SECTION 2B: Coming Soon — Official Posters, Anticipation Scoring & Excitement Tags */}
      <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-display text-lg sm:text-xl font-bold text-[var(--text-primary)]">
              Coming Soon
            </h2>
            <span className="inline-flex items-center gap-1.5 text-xs font-mono-num text-[var(--text-muted)]">
              <Clock className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              Official Posters · {reminders.length} Reminder{reminders.length === 1 ? '' : 's'} Saved
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-1">
            {(['All', ...DAILY_WATCH_LANGUAGES] as const).map((lang) => {
              const active = comingSoonLang === lang;
              return (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setComingSoonLang(lang)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--accent-primary)] text-white'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {lang}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {visibleUpcomingReleases.map((release) => {
            const isReminded = reminders.includes(release.id);
            const userVote = anticipationVotes[release.id];
            const totalVotes = release.baseAnticipationVotes + (userVote ? 1 : 0);
            const liveAnticipationScore = userVote
              ? (
                  (release.baseAnticipationScore * release.baseAnticipationVotes + userVote.score) /
                  totalVotes
                ).toFixed(1)
              : release.baseAnticipationScore.toFixed(1);
            const activeTag = userVote?.tag ?? release.defaultHypeTag;
            const countdown = getReleaseCountdown(release.releaseSortKey, release.releaseDateLabel);

            const posterMovie: Movie = {
              id: release.id,
              title: release.title,
              year: release.year,
              decade: `${Math.floor(release.year / 10) * 10}s`,
              director: release.director,
              writers: [],
              cast: [],
              country: release.language === 'English' ? 'USA' : 'India',
              language: release.language,
              runtime: 150,
              mpaaRating: 'TBA',
              genres: release.genres,
              isSuperhero: Boolean(release.isSuperhero),
              superheroUniverse: release.superheroUniverse ?? null,
              synopsis: release.hook,
              trivia: '',
              boxOffice: release.formatLabel,
              posterUrl: release.posterUrl,
              accentPalette: release.accentPalette,
              dailyRank: null,
              dailyRankDelta: 0,
              dailyBuzzNote: activeTag,
              tierVotes: { S: 0, A: 0, B: 0, C: 0, D: 0 },
              imdbBaselineScore: release.baseAnticipationScore,
              source: 'curated',
              createdAt: release.releaseSortKey,
            };

            return (
              <motion.article
                key={release.id}
                layout
                initial={{ opacity: 0, y: 10, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                whileHover={{ scale: 1.02, y: -3 }}
                transition={IOS_MAGNIFY_SPRING}
                className="flex gap-3.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/75 p-3.5 hover:border-[var(--accent-primary)]/50 will-change-transform"
              >
                {/* Official Movie Poster with iOS Magnify & Quick Teaser Overlay */}
                <div className="relative h-48 w-32 shrink-0 group/poster">
                  <MoviePoster
                    movie={posterMovie}
                    size="sm"
                    priority
                    className="h-full w-full rounded-xl border border-[var(--border-hairline)] shadow-sm"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onWatchTeaser({
                        title: release.title,
                        year: release.year,
                        language: release.language,
                        director: release.director,
                        label: 'Official Teaser & Trailer',
                      })
                    }
                    aria-label={`Watch teaser for ${release.title}`}
                    className="absolute inset-x-1.5 bottom-1.5 inline-flex items-center justify-center gap-1 rounded-lg bg-black/75 backdrop-blur-xs px-2 py-1 text-[10px] font-bold text-white hover:bg-[var(--accent-primary)] transition-colors cursor-pointer"
                  >
                    <Play className="h-3 w-3 fill-current" />
                    <span>Teaser</span>
                  </button>
                </div>

                {/* Release Metadata, Countdown, Anticipation Scoring, Hype Tag & Set Reminder */}
                <div className="min-w-0 flex-1 flex flex-col justify-between gap-2">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono-num">
                      <span
                        className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold truncate ${
                          countdown.isImminent
                            ? 'bg-[var(--accent-fresh)]/15 text-[var(--accent-fresh)]'
                            : 'bg-[var(--accent-gold)]/15 text-[var(--accent-gold)]'
                        }`}
                      >
                        <Clock className="h-2.5 w-2.5 shrink-0" />
                        <span>{countdown.label}</span>
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-md border border-[var(--accent-primary)]/30 bg-[var(--accent-primary)]/10 px-1.5 py-0.5 text-[10px] font-bold text-[var(--accent-primary)] shrink-0">
                        <Flame className="h-3 w-3" />
                        <span>{liveAnticipationScore}/10</span>
                      </span>
                    </div>

                    <h3 className="font-display text-sm sm:text-base font-bold text-[var(--text-primary)] leading-snug line-clamp-1">
                      {release.title}
                    </h3>

                    <p className="text-[11px] font-medium text-[var(--text-muted)] truncate">
                      {release.releaseDateLabel} · {release.language}
                    </p>

                    {/* Highlighted Excitement Tag & Crowd Hype Count */}
                    <div className="flex items-center justify-between gap-1.5 rounded-lg border border-[var(--accent-gold)]/30 bg-[var(--accent-gold)]/10 px-2 py-1">
                      <span className="text-[11px] font-bold text-[var(--text-primary)] truncate">
                        {activeTag}
                      </span>
                      <span className="text-[10px] font-mono-num text-[var(--text-muted)] shrink-0">
                        {totalVotes} hyped
                      </span>
                    </div>

                    {/* Viewer Score Anticipation Controls */}
                    <div className="space-y-1 pt-0.5">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10px] font-semibold text-[var(--text-muted)]">
                          {userVote ? `Your Hype: ${userVote.score}/10` : 'Score Hype:'}
                        </span>
                        <div className="flex items-center gap-1">
                          {ANTICIPATION_SCORE_OPTIONS.map((opt) => {
                            const selected = userVote?.score === opt.score;
                            return (
                              <button
                                key={opt.score}
                                type="button"
                                onClick={() => onScoreAnticipation(release, opt.score)}
                                className={`rounded px-1.5 py-0.5 text-[10px] font-mono-num font-bold border transition-colors cursor-pointer ${
                                  selected
                                    ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white'
                                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent-gold)]'
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Excitement Tag Picker */}
                      <div className="flex flex-wrap gap-1">
                        {ANTICIPATION_TAGS.slice(0, 3).map((tagOption) => {
                          const isTagged = userVote?.tag === tagOption;
                          return (
                            <button
                              key={tagOption}
                              type="button"
                              onClick={() => onScoreAnticipation(release, undefined, tagOption)}
                              className={`rounded px-1.5 py-0.5 text-[9.5px] font-semibold border transition-colors cursor-pointer ${
                                isTagged
                                  ? 'border-[var(--accent-gold)] bg-[var(--accent-gold)]/20 text-[var(--text-primary)]'
                                  : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--accent-primary)]/50'
                              }`}
                            >
                              {tagOption}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.96 }}
                    transition={IOS_MAGNIFY_SPRING}
                    onClick={() => onToggleReminder(release)}
                    className={`inline-flex w-full items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      isReminded
                        ? 'border-[var(--accent-gold)] bg-[var(--accent-gold)]/15 text-[var(--text-primary)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)]'
                    }`}
                  >
                    {isReminded ? (
                      <>
                        <BellRing className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
                        <span>Reminder Set</span>
                      </>
                    ) : (
                      <>
                        <Bell className="h-3.5 w-3.5" />
                        <span>Set Reminder</span>
                      </>
                    )}
                  </motion.button>
                </div>
              </motion.article>
            );
          })}
        </div>

        {allMatchingUpcoming.length > 6 && (
          <div className="flex justify-center pt-1">
            <button
              type="button"
              onClick={() => setShowAllComingSoon((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] cursor-pointer transition-colors"
            >
              {showAllComingSoon ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5" />
                  <span>Show Less</span>
                </>
              ) : (
                <>
                  <ChevronDown className="h-3.5 w-3.5" />
                  <span>Show All {allMatchingUpcoming.length} Upcoming Movies</span>
                </>
              )}
            </button>
          </div>
        )}
      </section>

      {/* SECTION 3: Glass-Smooth Draggable Daily Top Rankings */}
      <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-3 overflow-hidden">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
            Daily Top Rankings
          </h2>
          <motion.button
            type="button"
            whileHover={{ scale: 1.06 }}
            transition={IOS_MAGNIFY_SPRING}
            onClick={() => onNavigate('rankings')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-primary)] hover:underline cursor-pointer"
          >
            <span>Full Chart</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </motion.button>
        </div>

        <div ref={dailyTrackOuterRef} className="overflow-hidden cursor-grab active:cursor-grabbing py-1.5">
          <motion.div
            ref={dailyTrackInnerRef}
            drag="x"
            dragConstraints={{ left: dailyDragLeft, right: 0 }}
            dragElastic={0.14}
            dragTransition={{ bounceStiffness: 340, bounceDamping: 28 }}
            className="flex gap-4 w-max"
          >
            {dailyTopMovies.map((movie, idx) => {
              const stats = computeMovieStats(movie, store);
              const delta = movie.dailyRankDelta;
              const funny = getFunnyMovieVerdict(stats.avgScore);

              return (
                <motion.div
                  key={movie.id}
                  whileHover={{ scale: 1.05, y: -4 }}
                  whileTap={{ scale: 0.97 }}
                  transition={IOS_MAGNIFY_SPRING}
                  onClick={() => onSelectMovie(movie.id)}
                  className="group w-[240px] shrink-0 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 p-3 space-y-2 cursor-pointer hover:border-[var(--accent-primary)]/60 will-change-transform"
                >
                  <div className="flex items-center gap-3">
                    <MoviePoster
                      movie={movie}
                      size="sm"
                      priority={idx < 6}
                      className="h-20 w-14 rounded-lg shrink-0"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-1.5 text-xs font-mono-num">
                        <span className="font-bold text-[var(--text-primary)]">
                          #{movie.dailyRank ?? idx + 1}
                        </span>
                        {delta > 0 ? (
                          <span className="inline-flex items-center text-[var(--accent-fresh)]">
                            <ArrowUpRight className="h-3 w-3" />
                            {delta}
                          </span>
                        ) : delta < 0 ? (
                          <span className="inline-flex items-center text-[var(--accent-rotten)]">
                            <ArrowDownRight className="h-3 w-3" />
                            {Math.abs(delta)}
                          </span>
                        ) : null}
                        <span className="text-[var(--text-muted)]">· {movie.language}</span>
                      </div>
                      <div className="font-display text-sm font-bold text-[var(--text-primary)] truncate">
                        {movie.title}
                      </div>
                      <div className="text-xs font-mono-num text-[var(--text-muted)]">
                        <span className="font-bold text-[var(--accent-gold)]">★ {stats.avgScore}</span> · Tier {stats.topTier}
                      </div>
                    </div>
                  </div>
                  <div className={`rounded-lg px-2 py-1 text-[11px] font-semibold truncate ${funny.highlightClass}`}>
                    {funny.label}
                  </div>
                </motion.div>
              );
            })}
          </motion.div>
        </div>
      </section>

      {/* SECTION 4: Unbiased Language-Sortable Stars Spotlight with Direct Rate Option */}
      <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
            Rate Stars by Language
          </h2>
          <motion.button
            type="button"
            whileHover={{ scale: 1.06 }}
            transition={IOS_MAGNIFY_SPRING}
            onClick={() => onNavigate('celebrities')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-primary)] hover:underline cursor-pointer"
          >
            <span>All {store.celebrities.length} Stars</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </motion.button>
        </div>

        {/* Language Quick Tabs */}
        <div className="flex flex-wrap items-center gap-1.5">
          {CINEMA_LANGUAGES.map((lang) => {
            const active = celebLangTab === lang;
            return (
              <motion.button
                key={lang}
                type="button"
                whileHover={{ scale: 1.07 }}
                whileTap={{ scale: 0.95 }}
                transition={IOS_MAGNIFY_SPRING}
                onClick={() => setCelebLangTab(lang)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold border cursor-pointer ${
                  active
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--accent-primary)]/60'
                }`}
              >
                {lang}
              </motion.button>
            );
          })}
        </div>

        <div ref={celebTrackOuterRef} className="overflow-hidden cursor-grab active:cursor-grabbing py-1.5">
          <motion.div
            ref={celebTrackInnerRef}
            drag="x"
            dragConstraints={{ left: celebDragLeft, right: 0 }}
            dragElastic={0.14}
            dragTransition={{ bounceStiffness: 340, bounceDamping: 28 }}
            className="flex gap-4 w-max"
          >
            {spotlightCelebrities.map((celeb) => {
              const metrics = computeCelebrityMetrics(celeb);
              const funnyTitle = getFunnyCelebVerdict(metrics.avgStar);
              return (
                <motion.div
                  key={celeb.id}
                  whileHover={{ scale: 1.05, y: -4 }}
                  whileTap={{ scale: 0.97 }}
                  transition={IOS_MAGNIFY_SPRING}
                  onClick={() => onSelectCelebrity(celeb.id)}
                  className="group w-[188px] shrink-0 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 overflow-hidden cursor-pointer hover:border-[var(--accent-primary)]/60 will-change-transform"
                >
                  <CelebrityAvatar celebrity={celeb} priority className="aspect-[4/5] w-full" />
                  <div className="p-3 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-mono-num text-[var(--text-muted)]">
                      <span>{celeb.language}</span>
                      <span className="font-bold text-[var(--accent-gold)]">★ {metrics.avgStar}</span>
                    </div>
                    <div className="font-display text-sm font-bold text-[var(--text-primary)] truncate">
                      {celeb.name}
                    </div>
                    <div className="text-[11px] font-medium text-[var(--accent-primary)] truncate">
                      {funnyTitle}
                    </div>
                    <div className="flex items-center justify-between pt-1 border-t border-[var(--border-hairline)]">
                      {[8, 9, 10].map((val) => (
                        <button
                          key={val}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onVoteCelebrity(celeb.id, val);
                          }}
                          className="rounded px-1.5 py-0.5 text-[10px] font-mono-num font-bold border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent-gold)] hover:text-[var(--accent-gold)] cursor-pointer"
                        >
                          {val}★
                        </button>
                      ))}
                      <span className="text-[10px] font-semibold text-[var(--text-muted)]">Rate</span>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </motion.div>
        </div>
      </section>

      {/* SECTION 5: Explore Movies Catalog (Compact Heading, Smooth Magnify Cards) */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[var(--text-primary)]">
            Explore Movies ({filteredMovies.length})
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={localFilter}
              onChange={(e) => setLocalFilter(e.target.value)}
              placeholder="Filter title, star, director..."
              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              aria-label="Sort catalog"
              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs sm:text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            >
              <option value="daily">Sort: Daily Rank</option>
              <option value="rating">Sort: Highest Rated</option>
              <option value="fresh">Sort: Fresh %</option>
              <option value="discussed">Sort: Most Discussed</option>
              <option value="newest">Sort: Release Year (New → Old)</option>
              <option value="oldest">Sort: Release Year (Old → New)</option>
              <option value="title">Sort: Title (A → Z)</option>
            </select>

            <div className="inline-flex items-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                aria-label="Grid view"
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  viewMode === 'grid'
                    ? 'bg-[var(--accent-primary)] text-white'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span>Grid</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-label="List view"
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-[var(--accent-primary)] text-white'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <List className="h-3.5 w-3.5" />
                <span>List</span>
              </button>
            </div>
          </div>
        </div>

        {/* Decade Tabs */}
        <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[var(--bg-surface-muted)] p-1 w-fit">
          {DECADE_FILTERS.map((decade) => {
            const active = selectedDecade === decade;
            return (
              <button
                key={decade}
                type="button"
                onClick={() => setSelectedDecade(decade)}
                className={`relative rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'text-[var(--text-primary)] font-semibold'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="decade-filter-bg"
                    transition={IOS_SPRING}
                    className="absolute inset-0 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)]"
                  />
                )}
                <span className="relative z-10">{decade}</span>
              </button>
            );
          })}
        </div>

        {filteredMovies.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--text-muted)]">
            No films match those filters. Try switching language or searching at the top.
          </div>
        ) : viewMode === 'list' ? (
          <div className="space-y-2.5">
            {filteredMovies.slice(0, catalogVisibleCount).map((movie, idx) => {
              const stats = computeMovieStats(movie, store);
              const funny = getFunnyMovieVerdict(stats.avgScore);
              return (
                <motion.article
                  key={movie.id}
                  layout
                  whileHover={{ scale: 1.01, y: -2 }}
                  whileTap={{ scale: 0.99 }}
                  transition={IOS_MAGNIFY_SPRING}
                  onClick={() => onSelectMovie(movie.id)}
                  className="group flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5 cursor-pointer hover:border-[var(--accent-primary)]/60 transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span className="w-7 text-center font-mono-num text-xs font-bold text-[var(--text-muted)] shrink-0">
                      #{idx + 1}
                    </span>
                    <MoviePoster
                      movie={movie}
                      size="sm"
                      className="h-20 w-14 shrink-0 rounded-lg border border-[var(--border-hairline)]"
                    />
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-mono-num text-[var(--text-muted)]">
                        <span>{movie.year} · {movie.language} · {movie.runtime}m</span>
                        <span className={`font-sans text-[11px] font-bold px-2 py-0.5 rounded-md ${funny.highlightClass}`}>
                          {funny.label}
                        </span>
                      </div>
                      <h3 className="font-display text-base font-bold text-[var(--text-primary)] group-hover:text-[var(--accent-primary)] truncate">
                        {movie.title}
                      </h3>
                      <p className="text-xs text-[var(--text-muted)] truncate">
                        Dir. {movie.director} · {movie.genres.join(' / ')}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 pl-10 sm:pl-0 shrink-0 font-mono-num text-xs">
                    <div className="text-right">
                      <div className="flex items-center gap-1 text-sm font-bold text-[var(--text-primary)]">
                        <Star className="h-3.5 w-3.5 fill-[var(--accent-gold)] text-[var(--accent-gold)]" />
                        <span>{stats.avgScore}</span>
                      </div>
                      <div
                        className={
                          stats.freshPercent >= 60
                            ? 'text-[var(--accent-fresh)] font-semibold'
                            : 'text-[var(--accent-rotten)] font-semibold'
                        }
                      >
                        {stats.freshPercent}% Fresh
                      </div>
                    </div>
                    <span className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1 font-bold text-[var(--text-primary)]">
                      Tier {stats.topTier}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onQuickRateMovie(movie.id);
                      }}
                      className="rounded-lg bg-[var(--accent-primary)] px-3 py-1.5 font-sans font-semibold text-white hover:bg-[var(--accent-primary-hover)] cursor-pointer"
                    >
                      Rate ★
                    </button>
                  </div>
                </motion.article>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {filteredMovies.slice(0, catalogVisibleCount).map((movie) => {
              const stats = computeMovieStats(movie, store);
              const funny = getFunnyMovieVerdict(stats.avgScore);

              return (
                <motion.article
                  key={movie.id}
                  layout
                  whileHover={{ scale: 1.035, y: -5 }}
                  whileTap={{ scale: 0.98 }}
                  transition={IOS_MAGNIFY_SPRING}
                  onClick={() => onSelectMovie(movie.id)}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] cursor-pointer hover:border-[var(--accent-primary)]/60 transition-colors will-change-transform"
                >
                  <MoviePoster movie={movie} className="aspect-[3/4] w-full" />

                  <div className="flex flex-1 flex-col justify-between p-4 space-y-2.5">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-mono-num text-[var(--text-muted)]">
                        <span>
                          {movie.year} · {movie.language}
                        </span>
                        <span className="font-bold text-[var(--text-primary)]">
                          Tier {stats.topTier}
                        </span>
                      </div>
                      <h3 className="font-display text-base font-bold text-[var(--text-primary)] leading-snug line-clamp-1 group-hover:text-[var(--accent-primary)] transition-colors">
                        {movie.title}
                      </h3>
                      <p className="text-xs text-[var(--text-muted)] truncate">
                        {movie.director} · {movie.genres.slice(0, 2).join(' / ')}
                      </p>

                      <div
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold w-full truncate ${funny.highlightClass}`}
                      >
                        <Sparkles className="h-3 w-3 shrink-0" />
                        <span className="truncate">{funny.label}</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-[var(--border-hairline)] pt-2.5 text-xs font-mono-num">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 font-bold text-[var(--text-primary)]">
                          <Star className="h-3.5 w-3.5 fill-[var(--accent-gold)] text-[var(--accent-gold)]" />
                          {stats.avgScore}
                        </span>
                        <span className="text-[var(--text-muted)]">·</span>
                        <span
                          className={
                            stats.freshPercent >= 60
                              ? 'text-[var(--accent-fresh)] font-semibold'
                              : 'text-[var(--accent-rotten)] font-semibold'
                          }
                        >
                          {stats.freshPercent}%
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onQuickRateMovie(movie.id);
                          }}
                          className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] cursor-pointer"
                        >
                          Rate ★
                        </button>
                        <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
                          <MessageSquare className="h-3.5 w-3.5" />
                          {stats.reviewCount + stats.roomCount}
                        </span>
                      </div>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </div>
        )}

        {filteredMovies.length > 12 && (
          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            {catalogVisibleCount < filteredMovies.length && (
              <button
                type="button"
                onClick={() => setCatalogVisibleCount((c) => Math.min(filteredMovies.length, c + 24))}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-5 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-primary-hover)] cursor-pointer"
              >
                <ChevronDown className="h-3.5 w-3.5" />
                <span>
                  Show More ({Math.min(24, filteredMovies.length - catalogVisibleCount)} of{' '}
                  {filteredMovies.length - catalogVisibleCount} left)
                </span>
              </button>
            )}
            {catalogVisibleCount > 12 && (
              <button
                type="button"
                onClick={() => setCatalogVisibleCount(12)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-primary)] cursor-pointer"
              >
                <ChevronUp className="h-3.5 w-3.5" />
                <span>Show Less</span>
              </button>
            )}
          </div>
        )}
      </section>
    </motion.div>
  );
}
