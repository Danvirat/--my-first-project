import { useEffect, useMemo, useState } from 'react';
import { Award, Check, Flame, Loader2, Play, Search, Sparkles, Star, ThumbsUp, X } from 'lucide-react';
import { AnimatePresence, motion, PanInfo } from 'motion/react';
import {
  Celebrity,
  CinemaStore,
  DailyStreakState,
  GeminiMovieSearchResult,
  Movie,
  RatingHistoryEntry,
  TrailerTarget,
  Verdict,
} from '../types/cinema';
import {
  CELEB_FUNNY_TAGS,
  computeCelebrityMetrics,
  getDateKey,
  getFunnyCelebVerdict,
  getFunnyMovieVerdict,
  getLast7DaysCalendar,
  IOS_MAGNIFY_SPRING,
  IOS_SHEET_TRANSITION,
  safeParseJsonResponse,
  VIBE_TAG_OPTIONS,
} from '../utils/cinemaHelpers';
import { CelebrityAvatar, MoviePoster } from './MoviePoster';

interface CelebrityModalProps {
  celebrity: Celebrity | null;
  onClose: () => void;
  onVoteCelebrity: (celebrityId: string, starRating?: number, funnyTag?: string) => Promise<void>;
  onSelectMovie: (movieId: string) => void;
}

export function CelebrityDossierModal({
  celebrity,
  onClose,
  onVoteCelebrity,
  onSelectMovie,
}: CelebrityModalProps) {
  const [ratingInput, setRatingInput] = useState(9.0);
  const [selectedFunnyTag, setSelectedFunnyTag] = useState(CELEB_FUNNY_TAGS[0]);
  const [voted, setVoted] = useState(false);

  if (!celebrity) return null;
  const metrics = computeCelebrityMetrics(celebrity);
  const funnyRankTitle = getFunnyCelebVerdict(metrics.avgStar);

  async function handleRateSubmit() {
    if (!celebrity) return;
    await onVoteCelebrity(celebrity.id, ratingInput, selectedFunnyTag);
    setVoted(true);
    setTimeout(() => setVoted(false), 1800);
  }

  function handleDragEnd(_: unknown, info: PanInfo) {
    if (info.offset.y > 110 || info.velocity.y > 450) {
      onClose();
    }
  }

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-black/55 backdrop-blur-xs"
        />

        <motion.div
          initial={{ opacity: 0, y: 48, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 36, scale: 0.97 }}
          transition={IOS_SHEET_TRANSITION}
          drag="y"
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={{ top: 0.05, bottom: 0.45 }}
          onDragEnd={handleDragEnd}
          className="relative z-10 w-full sm:max-w-xl max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 space-y-5"
        >
          {/* iOS sheet drag handle */}
          <div className="mx-auto h-1 w-10 rounded-full bg-[var(--border-hairline)] sm:hidden" />

          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-4">
              <CelebrityAvatar
                celebrity={celebrity}
                className="h-20 w-16 shrink-0 rounded-xl border border-[var(--border-hairline)]"
              />
              <div>
                <div className="text-xs font-mono-num text-[var(--accent-primary)] font-semibold">
                  {celebrity.primaryRole} · {celebrity.language} · b. {celebrity.birthYear}
                </div>
                <h2 className="font-display text-2xl font-bold text-[var(--text-primary)] mt-0.5">
                  {celebrity.name}
                </h2>
                <div className="mt-1 inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                  <Sparkles className="h-3 w-3" />
                  <span>{funnyRankTitle}</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close celebrity dossier"
              className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-4 border-y border-[var(--border-hairline)] py-3 text-xs font-mono-num">
            <div className="flex items-center gap-1.5 text-base font-bold text-[var(--text-primary)]">
              <Star className="h-4 w-4 fill-[var(--accent-gold)] text-[var(--accent-gold)]" />
              <span>{metrics.avgStar} / 10</span>
            </div>
            <span className="text-[var(--text-muted)]">·</span>
            <span className="text-[var(--text-muted)]">{celebrity.upvotes} Upvotes</span>
            <span className="text-[var(--text-muted)]">·</span>
            <span className="inline-flex items-center gap-1 text-[var(--text-primary)]">
              <Award className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
              {celebrity.awardsSummary}
            </span>
          </div>

          <p className="text-sm leading-relaxed text-[var(--text-primary)]/90">
            {celebrity.bio}
          </p>

          {/* Fan Rating + Funny Reaction Tag Control */}
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[var(--text-primary)]">
                Rate {celebrity.name} & Drop a Funny Tag
              </span>
              <span className="font-mono-num font-bold text-[var(--accent-gold)]">
                {ratingInput.toFixed(1)} / 10
              </span>
            </div>

            <input
              type="range"
              min={1}
              max={10}
              step={0.5}
              value={ratingInput}
              onChange={(e) => setRatingInput(Number(e.target.value))}
              className="w-full accent-[var(--accent-primary)]"
            />

            <div className="flex flex-wrap gap-1.5">
              {CELEB_FUNNY_TAGS.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setSelectedFunnyTag(tag)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                    selectedFunnyTag === tag
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/10 text-[var(--accent-primary)] font-semibold'
                      : 'border-[var(--border-hairline)] text-[var(--text-muted)]'
                  }`}
                >
                  {tag}
                </button>
              ))}
            </div>

            <motion.button
              type="button"
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.96 }}
              transition={IOS_MAGNIFY_SPRING}
              onClick={handleRateSubmit}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-primary)] py-2.5 text-xs font-semibold text-white hover:bg-[var(--accent-primary-hover)] cursor-pointer"
            >
              {voted ? <Check className="h-3.5 w-3.5" /> : <ThumbsUp className="h-3.5 w-3.5" />}
              <span>{voted ? 'Star Vote & Tag Saved!' : 'Submit Star Rating & Tag'}</span>
            </motion.button>
          </div>

          {/* Notable Credits */}
          <div className="space-y-2.5">
            <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
              Notable Credits & Filmography
            </h3>
            <div className="space-y-2">
              {celebrity.notableCredits.map((credit) => (
                <div
                  key={`${credit.title}-${credit.year}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/50 px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <div className="font-semibold text-[var(--text-primary)]">
                      {credit.title}{' '}
                      <span className="font-mono-num text-[var(--text-muted)]">({credit.year})</span>
                    </div>
                    <div className="text-[var(--text-muted)]">{credit.role}</div>
                  </div>
                  {credit.movieId && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onSelectMovie(credit.movieId!);
                      }}
                      className="rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] px-2.5 py-1 font-semibold text-[var(--accent-primary)] hover:border-[var(--accent-primary)] cursor-pointer"
                    >
                      Open Film
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}

interface DailyStreakModalProps {
  open: boolean;
  streak: DailyStreakState;
  onClose: () => void;
  onCheckIn: () => void;
}

const STREAK_ACTIONS = [
  { id: 'check-in', label: 'Daily Theater Check-In' },
  { id: 'rate-movie', label: 'Rate or Review a Movie' },
  { id: 'tier-vote', label: 'Vote a Film into an S–D Tier' },
  { id: 'celebrity-vote', label: 'Rate an Actor or Actress' },
  { id: 'watch-room', label: 'Join a Spoiler Watch Room or Reply' },
];

export function DailyStreakModal({
  open,
  streak,
  onClose,
  onCheckIn,
}: DailyStreakModalProps) {
  if (!open) return null;
  const calendar = getLast7DaysCalendar(streak.historyDates);
  const checkedInToday = streak.lastCheckInDate === getDateKey();

  function handleDragEnd(_: unknown, info: PanInfo) {
    if (info.offset.y > 100 || info.velocity.y > 420) {
      onClose();
    }
  }

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-black/55 backdrop-blur-xs"
        />

        <motion.div
          initial={{ opacity: 0, y: 48, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 36, scale: 0.97 }}
          transition={IOS_SHEET_TRANSITION}
          drag="y"
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={{ top: 0.05, bottom: 0.45 }}
          onDragEnd={handleDragEnd}
          className="relative z-10 w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 space-y-5"
        >
          <div className="mx-auto h-1 w-10 rounded-full bg-[var(--border-hairline)] sm:hidden" />

          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--accent-gold)]/15 text-[var(--accent-gold)]">
                <Flame className="h-6 w-6" />
              </div>
              <div>
                <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
                  {streak.currentStreak}-Day Cinema Streak
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Longest streak: <span className="font-mono-num">{streak.longestStreak} days</span>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close streak dialog"
              className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-surface-muted)] cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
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

          <div className="space-y-2">
            <div className="text-xs font-semibold text-[var(--text-primary)]">
              Today’s Activity Checklist
            </div>
            <div className="space-y-1.5">
              {STREAK_ACTIONS.map((act) => {
                const done = streak.todayCompletedActions.includes(act.id);
                return (
                  <div
                    key={act.id}
                    className="flex items-center justify-between rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/60 px-3 py-2 text-xs"
                  >
                    <span className={done ? 'text-[var(--text-primary)] font-medium' : 'text-[var(--text-muted)]'}>
                      {act.label}
                    </span>
                    <span className={done ? 'text-[var(--accent-fresh)] font-semibold' : 'text-[var(--text-muted)]'}>
                      {done ? 'Done' : 'Pending'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              onCheckIn();
              onClose();
            }}
            className="w-full rounded-xl bg-[var(--accent-primary)] py-2.5 text-sm font-semibold text-white hover:bg-[var(--accent-primary-hover)] cursor-pointer"
          >
            {checkedInToday ? 'Keep Browsing Films' : 'Claim Today’s Check-In'}
          </button>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}

interface PostReviewModalProps {
  open: boolean;
  store: CinemaStore;
  initialMovieId?: string | null;
  editingEntry?: RatingHistoryEntry | null;
  onClose: () => void;
  onImportMovieForReview: (title: string, year?: number) => Promise<Movie>;
  onPostReview: (payload: {
    movieId: string;
    authorType: 'critic' | 'community';
    authorName: string;
    score: number;
    verdict: Verdict;
    vibeTags: string[];
    headline: string;
    body: string;
    hasSpoilers: boolean;
  }) => Promise<void>;
  onUpdateReview: (
    entry: RatingHistoryEntry,
    payload: {
      score: number;
      verdict: Verdict;
      vibeTags: string[];
      headline: string;
      body: string;
      hasSpoilers: boolean;
    }
  ) => Promise<void>;
}

export function PostReviewModal({
  open,
  store,
  initialMovieId,
  editingEntry,
  onClose,
  onImportMovieForReview,
  onPostReview,
  onUpdateReview,
}: PostReviewModalProps) {
  const [movieId, setMovieId] = useState(initialMovieId || store.movies[0]?.id || '');
  const [moviePickerOpen, setMoviePickerOpen] = useState(!initialMovieId);
  const [movieSearchQuery, setMovieSearchQuery] = useState('');
  const [globalSearching, setGlobalSearching] = useState(false);
  const [globalResults, setGlobalResults] = useState<GeminiMovieSearchResult[] | null>(null);
  const [importingTitleKey, setImportingTitleKey] = useState<string | null>(null);

  const [authorType, setAuthorType] = useState<'community' | 'critic'>('critic');
  const [authorName, setAuthorName] = useState(store.criticProfile.displayName);
  const [score, setScore] = useState(8.5);
  const [verdict, setVerdict] = useState<Verdict>('fresh');
  const [selectedTags, setSelectedTags] = useState<string[]>(['Extra Butter Worthy']);
  const [headline, setHeadline] = useState('');
  const [body, setBody] = useState('');
  const [hasSpoilers, setHasSpoilers] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isEditing = Boolean(editingEntry);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setMovieSearchQuery('');
    setGlobalResults(null);
    if (editingEntry) {
      const linkedReview = editingEntry.reviewId
        ? store.reviews.find((r) => r.id === editingEntry.reviewId)
        : undefined;
      setMovieId(editingEntry.targetId);
      setMoviePickerOpen(false);
      setScore(linkedReview?.score ?? editingEntry.score ?? 8.0);
      setVerdict(linkedReview?.verdict ?? editingEntry.verdict ?? 'fresh');
      setSelectedTags(linkedReview?.vibeTags ?? editingEntry.tags ?? ['Extra Butter Worthy']);
      setHeadline(linkedReview?.headline ?? editingEntry.headline ?? '');
      setBody(linkedReview?.body ?? editingEntry.body ?? '');
      setHasSpoilers(linkedReview?.hasSpoilers ?? editingEntry.hasSpoilers ?? false);
      setAuthorType('critic');
      setAuthorName(store.criticProfile.displayName);
    } else {
      if (initialMovieId) {
        setMovieId(initialMovieId);
        setMoviePickerOpen(false);
      } else {
        setMoviePickerOpen(true);
      }
      setScore(8.5);
      setVerdict('fresh');
      setSelectedTags(['Extra Butter Worthy']);
      setHeadline('');
      setBody('');
      setHasSpoilers(false);
      setAuthorName(store.criticProfile.displayName);
    }
  }, [open, initialMovieId, editingEntry, store.criticProfile.displayName, store.reviews]);

  const matchingCatalogMovies = useMemo(() => {
    const q = movieSearchQuery.trim().toLowerCase();
    const list = !q
      ? [...store.movies].sort((a, b) => (a.dailyRank ?? 999) - (b.dailyRank ?? 999))
      : [...store.movies]
          .filter(
            (m) =>
              m.title.toLowerCase().includes(q) ||
              m.director.toLowerCase().includes(q) ||
              m.language.toLowerCase().includes(q) ||
              m.cast.some((c) => c.name.toLowerCase().includes(q)) ||
              String(m.year).includes(q)
          )
          .sort((a, b) => {
            const aStarts = a.title.toLowerCase().startsWith(q) ? 1 : 0;
            const bStarts = b.title.toLowerCase().startsWith(q) ? 1 : 0;
            if (aStarts !== bStarts) return bStarts - aStarts;
            return (a.dailyRank ?? 999) - (b.dailyRank ?? 999);
          });
    return list.slice(0, 12);
  }, [movieSearchQuery, store.movies]);

  if (!open) return null;

  const activeMovieId = movieId || store.movies[0]?.id || '';
  const selectedMovie = store.movies.find((m) => m.id === activeMovieId) ?? store.movies[0] ?? null;
  const funnyPreview = getFunnyMovieVerdict(score);

  function toggleTag(tag: string) {
    setSelectedTags((prev) => {
      if (prev.includes(tag)) return prev.filter((t) => t !== tag);
      if (prev.length >= 3) return prev;
      return [...prev, tag];
    });
  }

  function handleDragEnd(_: unknown, info: PanInfo) {
    if (info.offset.y > 110 || info.velocity.y > 450) {
      onClose();
    }
  }

  async function handleGlobalMovieSearch() {
    const q = movieSearchQuery.trim();
    if (q.length < 2) {
      setError('Type at least 2 letters to search worldwide movies.');
      return;
    }
    setError(null);
    setGlobalSearching(true);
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
        throw new Error(data.error || 'Could not search worldwide movies.');
      }
      setGlobalResults(Array.isArray(data.results) ? data.results : []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Movie search failed.');
    } finally {
      setGlobalSearching(false);
    }
  }

  async function handleSelectGlobalMovie(item: GeminiMovieSearchResult) {
    const key = `${item.title}-${item.year}`;
    setImportingTitleKey(key);
    setError(null);
    try {
      const imported = await onImportMovieForReview(item.title, item.year);
      setMovieId(imported.id);
      setMoviePickerOpen(false);
      setMovieSearchQuery('');
      setGlobalResults(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not select movie.');
    } finally {
      setImportingTitleKey(null);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const resolvedHeadline = headline.trim() || `${funnyPreview.label} (${score.toFixed(1)}/10)`;
    const resolvedBody =
      body.trim() ||
      `Rated ${selectedMovie?.title ?? 'this movie'} ${score.toFixed(1)}/10 (${verdict.toUpperCase()}) on Popcorn Planetz.`;

    if (resolvedHeadline.length < 3 || resolvedBody.length < 8) {
      setError('Add a short headline or rating note.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingEntry) {
        await onUpdateReview(editingEntry, {
          score,
          verdict,
          vibeTags: selectedTags,
          headline: resolvedHeadline,
          body: resolvedBody,
          hasSpoilers,
        });
      } else {
        await onPostReview({
          movieId: activeMovieId,
          authorType,
          authorName:
            authorType === 'critic'
              ? store.criticProfile.displayName
              : authorName.trim() || store.criticProfile.displayName || 'Popcorn Viewer',
          score,
          verdict,
          vibeTags: selectedTags,
          headline: resolvedHeadline,
          body: resolvedBody,
          hasSpoilers,
        });
      }
      setHeadline('');
      setBody('');
      setHasSpoilers(false);
      setMovieSearchQuery('');
      setGlobalResults(null);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save review.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-black/55 backdrop-blur-xs"
        />

        <motion.form
          initial={{ opacity: 0, y: 48, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 36, scale: 0.97 }}
          transition={IOS_SHEET_TRANSITION}
          drag="y"
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={{ top: 0.05, bottom: 0.45 }}
          onDragEnd={handleDragEnd}
          onSubmit={handleSubmit}
          className="relative z-10 w-full sm:max-w-xl max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 space-y-4"
        >
          <div className="mx-auto h-1 w-10 rounded-full bg-[var(--border-hairline)] sm:hidden" />

          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
              {isEditing ? 'Edit Your Movie Rating & Review' : 'Search, Rate & Review Any Movie'}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close review modal"
              className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-surface-muted)] cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Selected Movie Card + Live Search & Worldwide Movie Finder */}
          <div className="space-y-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--text-muted)]">
                Selected Movie
              </span>
              {!isEditing && (
                <button
                  type="button"
                  onClick={() => setMoviePickerOpen((v) => !v)}
                  className="text-xs font-semibold text-[var(--accent-primary)] hover:underline cursor-pointer"
                >
                  {moviePickerOpen ? 'Done Picking' : 'Search / Change Movie'}
                </button>
              )}
            </div>

            {selectedMovie && (
              <div className="flex items-center gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2.5">
                <MoviePoster
                  movie={selectedMovie}
                  size="sm"
                  magnify={false}
                  className="h-14 w-10 shrink-0 rounded-md border border-[var(--border-hairline)]"
                />
                <div className="min-w-0 flex-1">
                  <div className="font-display text-sm font-bold text-[var(--text-primary)] truncate">
                    {selectedMovie.title}
                  </div>
                  <div className="text-[11px] font-mono-num text-[var(--text-muted)] truncate">
                    {selectedMovie.year} · {selectedMovie.language} · Dir. {selectedMovie.director}
                  </div>
                </div>
                <Check className="h-4 w-4 text-[var(--accent-fresh)] shrink-0" />
              </div>
            )}

            {moviePickerOpen && (
              <div className="space-y-2 pt-1">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                    <input
                      type="text"
                      value={movieSearchQuery}
                      onChange={(e) => {
                        setMovieSearchQuery(e.target.value);
                        setGlobalResults(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleGlobalMovieSearch();
                        }
                      }}
                      placeholder="Search any movie by title, star, or language..."
                      className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] pl-8 pr-3 py-2 text-xs sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={globalSearching || movieSearchQuery.trim().length < 2}
                    onClick={handleGlobalMovieSearch}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--accent-primary)] bg-[var(--accent-primary)]/10 px-3 py-2 text-xs font-semibold text-[var(--accent-primary)] hover:bg-[var(--accent-primary)] hover:text-white disabled:opacity-50 cursor-pointer shrink-0 transition-colors"
                  >
                    {globalSearching ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    <span>{globalSearching ? 'Finding...' : 'Search Worldwide'}</span>
                  </button>
                </div>

                {/* Local Catalog Matches */}
                <div className="max-h-44 overflow-y-auto space-y-1 pr-1">
                  {matchingCatalogMovies.map((m) => {
                    const isSelected = m.id === activeMovieId;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setMovieId(m.id);
                          setMoviePickerOpen(false);
                        }}
                        className={`flex w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-1.5 text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[var(--accent-primary)]/15 border border-[var(--accent-primary)]/40'
                            : 'hover:bg-[var(--bg-surface)]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <MoviePoster
                            movie={m}
                            size="sm"
                            magnify={false}
                            className="h-10 w-7 shrink-0 rounded border border-[var(--border-hairline)]"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[var(--text-primary)] truncate">
                              {m.title}
                            </div>
                            <div className="text-[10px] font-mono-num text-[var(--text-muted)] truncate">
                              {m.year} · {m.language} · {m.director}
                            </div>
                          </div>
                        </div>
                        {isSelected && (
                          <span className="text-[10px] font-bold text-[var(--accent-primary)] shrink-0">
                            Selected
                          </span>
                        )}
                      </button>
                    );
                  })}

                  {matchingCatalogMovies.length === 0 && movieSearchQuery.trim().length >= 2 && (
                    <div className="rounded-lg border border-dashed border-[var(--border-hairline)] p-3 text-center text-xs text-[var(--text-muted)]">
                      Not in quick list — click <strong>Search Worldwide</strong> above to find &amp; rate “{movieSearchQuery.trim()}”!
                    </div>
                  )}
                </div>

                {/* Worldwide Search Results (Import & Select directly inside modal) */}
                {globalResults && (
                  <div className="border-t border-[var(--border-hairline)] pt-2 space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--accent-primary)]">
                      Worldwide Matches ({globalResults.length})
                    </div>
                    {globalResults.length === 0 ? (
                      <p className="text-xs text-[var(--text-muted)]">
                        No worldwide films matched that query. Try exact movie title.
                      </p>
                    ) : (
                      <div className="max-h-40 overflow-y-auto space-y-1.5">
                        {globalResults.map((item) => {
                          const key = `${item.title}-${item.year}`;
                          const isImporting = importingTitleKey === key;
                          return (
                            <div
                              key={key}
                              className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs"
                            >
                              <div className="min-w-0">
                                <div className="font-bold text-[var(--text-primary)] truncate">
                                  {item.title} ({item.year})
                                </div>
                                <div className="text-[10px] text-[var(--text-muted)] truncate">
                                  {item.language} · Dir. {item.director}
                                </div>
                              </div>
                              <button
                                type="button"
                                disabled={isImporting}
                                onClick={() => handleSelectGlobalMovie(item)}
                                className="shrink-0 rounded-lg bg-[var(--accent-primary)] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[var(--accent-primary-hover)] disabled:opacity-60 cursor-pointer"
                              >
                                {isImporting ? 'Adding...' : 'Select & Rate'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 rounded-xl bg-[var(--bg-surface-muted)] p-1 text-xs">
            <button
              type="button"
              onClick={() => setAuthorType('critic')}
              className={`rounded-lg py-1.5 font-semibold cursor-pointer ${
                authorType === 'critic'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              My Account ({store.criticProfile.handle})
            </button>
            <button
              type="button"
              onClick={() => setAuthorType('community')}
              className={`rounded-lg py-1.5 font-semibold cursor-pointer ${
                authorType === 'community'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              Community Name
            </button>
          </div>

          {authorType === 'community' && (
            <div>
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                Your Name
              </label>
              <input
                type="text"
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                placeholder="e.g. Morgan Vega"
                className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>
          )}

          <div className="space-y-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 p-3.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[var(--text-primary)]">
                Score: <span className="font-mono-num font-bold text-[var(--accent-gold)]">{score.toFixed(1)} / 10</span>
              </span>
              <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${funnyPreview.highlightClass}`}>
                {funnyPreview.label}
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={10}
              step={0.5}
              value={score}
              onChange={(e) => {
                const val = Number(e.target.value);
                setScore(val);
                setVerdict(val >= 6 ? 'fresh' : 'rotten');
              }}
              className="w-full accent-[var(--accent-primary)]"
            />
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setVerdict('fresh')}
                className={`rounded-lg border py-1.5 text-xs font-semibold cursor-pointer ${
                  verdict === 'fresh'
                    ? 'border-[var(--accent-fresh)] bg-[var(--accent-fresh)]/15 text-[var(--accent-fresh)]'
                    : 'border-[var(--border-hairline)] text-[var(--text-muted)]'
                }`}
              >
                Fresh
              </button>
              <button
                type="button"
                onClick={() => setVerdict('rotten')}
                className={`rounded-lg border py-1.5 text-xs font-semibold cursor-pointer ${
                  verdict === 'rotten'
                    ? 'border-[var(--accent-rotten)] bg-[var(--accent-rotten)]/15 text-[var(--accent-rotten)]'
                    : 'border-[var(--border-hairline)] text-[var(--text-muted)]'
                }`}
              >
                Rotten
              </button>
            </div>
          </div>

          <input
            type="text"
            value={headline}
            onChange={(e) => setHeadline(e.target.value)}
            placeholder="Optional headline (auto-generated if left blank)..."
            className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          />

          <textarea
            rows={2}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Optional review note (or leave blank to quick-rate & save to history)..."
            className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          />

          <div className="flex flex-wrap gap-1.5">
            {VIBE_TAG_OPTIONS.slice(0, 8).map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => toggleTag(tag)}
                className={`rounded-lg border px-2.5 py-1 text-xs cursor-pointer ${
                  selectedTags.includes(tag)
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/10 text-[var(--accent-primary)] font-medium'
                    : 'border-[var(--border-hairline)] text-[var(--text-muted)]'
                }`}
              >
                {tag}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-[var(--text-muted)] cursor-pointer">
              <input
                type="checkbox"
                checked={hasSpoilers}
                onChange={(e) => setHasSpoilers(e.target.checked)}
                className="accent-[var(--accent-primary)]"
              />
              <span>Contains spoilers</span>
            </label>

            <button
              type="submit"
              disabled={submitting || !activeMovieId}
              className="rounded-xl bg-[var(--accent-primary)] px-5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[var(--accent-primary-hover)] disabled:opacity-60 cursor-pointer"
            >
              {submitting
                ? 'Saving...'
                : isEditing
                  ? 'Update Rating & Review'
                  : 'Save Rating & Review'}
            </button>
          </div>
          {error && <p className="text-xs text-[var(--accent-rotten)]">{error}</p>}
        </motion.form>
      </div>
    </AnimatePresence>
  );
}

interface TrailerModalProps {
  open: boolean;
  movie?: Movie | null;
  target?: TrailerTarget | null;
  onClose: () => void;
}

export function TrailerModal({ open, movie = null, target = null, onClose }: TrailerModalProps) {
  const activeTarget: TrailerTarget | null = target
    ? target
    : movie
      ? {
          title: movie.title,
          year: movie.year,
          language: movie.language,
          director: movie.director,
          movieId: movie.id,
          youtubeId: movie.trailerYoutubeId,
          label: 'Official Trailer',
        }
      : null;

  const [youtubeId, setYoutubeId] = useState<string | null>(activeTarget?.youtubeId ?? null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !activeTarget) return;
    setError(null);
    if (activeTarget.youtubeId) {
      setYoutubeId(activeTarget.youtubeId);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setYoutubeId(null);
    setLoading(true);

    const endpoint = activeTarget.movieId
      ? `/api/movies/${encodeURIComponent(activeTarget.movieId)}/trailer`
      : `/api/trailers/search?title=${encodeURIComponent(activeTarget.title)}&year=${encodeURIComponent(
          String(activeTarget.year)
        )}&language=${encodeURIComponent(activeTarget.language)}&kind=teaser`;

    fetch(endpoint)
      .then((res) =>
        safeParseJsonResponse<{ youtubeId?: string }>(res).then((data) => ({ ok: res.ok, data }))
      )
      .then(({ ok, data }) => {
        if (cancelled) return;
        if (!ok || !data?.youtubeId) {
          setError('Official teaser or trailer could not be located yet for this title.');
        } else {
          setYoutubeId(data.youtubeId);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError('Unable to reach trailer service right now.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    open,
    activeTarget?.movieId,
    activeTarget?.title,
    activeTarget?.year,
    activeTarget?.language,
    activeTarget?.youtubeId,
  ]);

  if (!open || !activeTarget) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-black/75 backdrop-blur-sm"
        />

        <motion.div
          initial={{ opacity: 0, y: 28, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 20, scale: 0.96 }}
          transition={IOS_SHEET_TRANSITION}
          className="relative z-10 w-full max-w-4xl overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-3.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-primary)] text-white shrink-0">
                <Play className="h-4 w-4 fill-current" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-base sm:text-lg font-bold text-[var(--text-primary)] truncate">
                  {activeTarget.title} ({activeTarget.year}) — {activeTarget.label ?? 'Official Trailer'}
                </h2>
                <p className="text-[11px] font-mono-num text-[var(--text-muted)]">
                  {activeTarget.language}
                  {activeTarget.director ? ` · Dir. ${activeTarget.director}` : ''}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close trailer modal"
              className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="relative aspect-video w-full bg-black flex items-center justify-center">
            {loading ? (
              <div className="flex flex-col items-center gap-2 text-white/80 text-xs">
                <Loader2 className="h-7 w-7 animate-spin text-[var(--accent-primary)]" />
                <span>Finding official {activeTarget.movieId ? 'trailer' : 'teaser'}...</span>
              </div>
            ) : youtubeId ? (
              <iframe
                src={`https://www.youtube.com/embed/${encodeURIComponent(youtubeId)}?autoplay=1&rel=0`}
                title={`${activeTarget.title} ${activeTarget.label ?? 'Official Trailer'}`}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="h-full w-full border-0"
              />
            ) : (
              <p className="px-6 text-center text-sm text-white/80">
                {error || 'Official trailer unavailable.'}
              </p>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
