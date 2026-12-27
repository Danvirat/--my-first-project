import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  AnticipationVote,
  CinemaStore,
  CriticProfile,
  DailyStreakState,
  Movie,
  RatingHistoryEntry,
  TierGrade,
  TrailerTarget,
  UpcomingRelease,
  Verdict,
  WatchRoomTopic,
} from './types/cinema';
import {
  IOS_SPRING,
  loadStreakState,
  recordStreakAction,
  safeParseJsonResponse,
} from './utils/cinemaHelpers';
import { AppSection, TopBarAndUtility } from './components/TopBarAndUtility';
import { DiscoverHomeView } from './components/DiscoverHomeView';
import { MovieDossierView } from './components/MovieDossierView';
import { RankingsAndTiersView } from './components/RankingsAndTiersView';
import { CelebritiesView } from './components/CelebritiesView';
import { SuperheroesHubView } from './components/SuperheroesHubView';
import { WatchRoomsFeedView } from './components/WatchRoomsFeedView';
import { CriticStudioView, WatchlistView } from './components/StudioAndWatchlistView';
import {
  CelebrityDossierModal,
  DailyStreakModal,
  PostReviewModal,
  TrailerModal,
} from './components/Overlays';

const THEME_KEY = 'popcorn_planetz_theme';
const WATCHLIST_KEY = 'popcorn_planetz_watchlist';
const REMINDERS_KEY = 'popcorn_planetz_reminders';
const ANTICIPATION_KEY = 'popcorn_planetz_anticipation';
const RATING_HISTORY_KEY = 'popcorn_planetz_rating_history';

export default function App() {
  const [store, setStore] = useState<CinemaStore | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeSection, setActiveSection] = useState<AppSection>('discover');
  const [selectedMovieId, setSelectedMovieId] = useState<string | null>(null);
  const [navState, setNavState] = useState<{
    entries: { section: AppSection; movieId: string | null }[];
    index: number;
  }>({
    entries: [{ section: 'discover', movieId: null }],
    index: 0,
  });
  const [selectedCelebrityId, setSelectedCelebrityId] = useState<string | null>(null);
  const [quickRateMovieId, setQuickRateMovieId] = useState<string | null>(null);

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  const [watchlist, setWatchlist] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(WATCHLIST_KEY);
      return raw ? (JSON.parse(raw) as string[]) : ['mov-dark-knight', 'mov-rrr', 'mov-kantara'];
    } catch {
      return ['mov-dark-knight', 'mov-rrr', 'mov-kantara'];
    }
  });

  const [reminders, setReminders] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(REMINDERS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
    } catch {
      return [];
    }
  });

  const [anticipationVotes, setAnticipationVotes] = useState<Record<string, AnticipationVote>>(() => {
    try {
      const raw = localStorage.getItem(ANTICIPATION_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, AnticipationVote>) : {};
    } catch {
      return {};
    }
  });

  const [ratingHistory, setRatingHistory] = useState<RatingHistoryEntry[]>(() => {
    try {
      const raw = localStorage.getItem(RATING_HISTORY_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? (parsed as RatingHistoryEntry[]) : [];
    } catch {
      return [];
    }
  });

  const [streak, setStreak] = useState<DailyStreakState>(() => loadStreakState());
  const [streakModalOpen, setStreakModalOpen] = useState(false);
  const [postModalOpen, setPostModalOpen] = useState(false);
  const [editingHistoryEntry, setEditingHistoryEntry] = useState<RatingHistoryEntry | null>(null);
  const [teaserTarget, setTeaserTarget] = useState<TrailerTarget | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  function showToast(message: string) {
    setToast(message);
    setTimeout(() => {
      setToast((cur) => (cur === message ? null : cur));
    }, 2800);
  }

  function advanceStreak(actionId: string, label?: string) {
    setStreak((prev) => {
      const { next, advancedToday } = recordStreakAction(prev, actionId);
      if (advancedToday) {
        showToast(`${next.currentStreak}-Day Cinema Streak secured!`);
      } else if (label) {
        showToast(label);
      }
      return next;
    });
  }

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem(WATCHLIST_KEY, JSON.stringify(watchlist));
    } catch {
      // ignore
    }
  }, [watchlist]);

  useEffect(() => {
    try {
      localStorage.setItem(REMINDERS_KEY, JSON.stringify(reminders));
    } catch {
      // ignore
    }
  }, [reminders]);

  useEffect(() => {
    try {
      localStorage.setItem(ANTICIPATION_KEY, JSON.stringify(anticipationVotes));
    } catch {
      // ignore
    }
  }, [anticipationVotes]);

  useEffect(() => {
    try {
      localStorage.setItem(RATING_HISTORY_KEY, JSON.stringify(ratingHistory));
    } catch {
      // ignore
    }
  }, [ratingHistory]);

  function addRatingHistoryEntry(entry: Omit<RatingHistoryEntry, 'id' | 'createdAt'>) {
    const newEntry: RatingHistoryEntry = {
      ...entry,
      id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    setRatingHistory((prev) => {
      const next = [newEntry, ...prev].slice(0, 250);
      try {
        localStorage.setItem(RATING_HISTORY_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }

  function handleRemoveHistoryEntry(id: string) {
    setRatingHistory((prev) => {
      const next = prev.filter((item) => item.id !== id);
      try {
        localStorage.setItem(RATING_HISTORY_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    showToast('Removed entry from history');
  }

  function handleClearHistory() {
    setRatingHistory([]);
    try {
      localStorage.setItem(RATING_HISTORY_KEY, JSON.stringify([]));
    } catch {
      // ignore
    }
    showToast('Cleared rating history');
  }

  async function fetchBootstrap() {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch('/api/bootstrap');
      const data = await safeParseJsonResponse<{ store?: CinemaStore; error?: string }>(res);
      if (!res.ok || !data.store) {
        throw new Error(data.error || 'Failed to load Popcorn Planetz data.');
      }
      setStore(data.store);

      const params = new URLSearchParams(window.location.search);
      const movieParam = params.get('movie');
      if (movieParam && data.store.movies.some((m: { id: string }) => m.id === movieParam)) {
        setSelectedMovieId(movieParam);
        setActiveSection('movie-detail');
        setNavState({
          entries: [
            { section: 'discover', movieId: null },
            { section: 'movie-detail', movieId: movieParam },
          ],
          index: 1,
        });
      }
    } catch (err: unknown) {
      setLoadError(err instanceof Error ? err.message : 'Unable to reach server.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchBootstrap();
    const TWENTY_MINUTES_MS = 20 * 60 * 1000;
    const timer = window.setInterval(async () => {
      try {
        const res = await fetch('/api/rankings/daily-refresh', { method: 'POST' });
        const data = await safeParseJsonResponse<{
          movies?: CinemaStore['movies'];
          dailyUpdate?: CinemaStore['dailyUpdate'];
        }>(res);
        if (res.ok && data.movies && data.dailyUpdate) {
          const nextMovies = data.movies;
          const nextDailyUpdate = data.dailyUpdate;
          setStore((prev) =>
            prev ? { ...prev, movies: nextMovies, dailyUpdate: nextDailyUpdate } : prev
          );
        }
      } catch {
        // Silent background refresh
      }
    }, TWENTY_MINUTES_MS);
    return () => window.clearInterval(timer);
  }, []);

  function pushNavEntry(section: AppSection, movieId: string | null) {
    setNavState((prev) => {
      const current = prev.entries[prev.index];
      if (current && current.section === section && current.movieId === movieId) {
        return prev;
      }
      const trimmed = prev.entries.slice(0, prev.index + 1);
      const nextEntries = [...trimmed, { section, movieId }];
      return {
        entries: nextEntries,
        index: nextEntries.length - 1,
      };
    });
  }

  function applyNavEntry(entry: { section: AppSection; movieId: string | null }) {
    setActiveSection(entry.section);
    setSelectedMovieId(entry.movieId);
    if (entry.section === 'movie-detail' && entry.movieId) {
      window.history.replaceState({}, '', `?movie=${encodeURIComponent(entry.movieId)}`);
    } else {
      window.history.replaceState({}, '', window.location.pathname);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleGoBack() {
    if (navState.index <= 0) return;
    const nextIdx = navState.index - 1;
    const targetEntry = navState.entries[nextIdx];
    setNavState((prev) => ({ ...prev, index: Math.max(0, prev.index - 1) }));
    if (targetEntry) applyNavEntry(targetEntry);
  }

  function handleGoForward() {
    if (navState.index >= navState.entries.length - 1) return;
    const nextIdx = navState.index + 1;
    const targetEntry = navState.entries[nextIdx];
    setNavState((prev) => ({
      ...prev,
      index: Math.min(prev.entries.length - 1, prev.index + 1),
    }));
    if (targetEntry) applyNavEntry(targetEntry);
  }

  function handleNavigate(section: AppSection) {
    const targetMovieId = section === 'movie-detail' ? selectedMovieId : null;
    pushNavEntry(section, targetMovieId);
    applyNavEntry({ section, movieId: targetMovieId });
  }

  function handleSelectMovie(movieId: string) {
    pushNavEntry('movie-detail', movieId);
    applyNavEntry({ section: 'movie-detail', movieId });
  }

  function handleToggleWatchlist(movieId: string) {
    setWatchlist((prev) => {
      const exists = prev.includes(movieId);
      const next = exists ? prev.filter((id) => id !== movieId) : [...prev, movieId];
      showToast(exists ? 'Removed from Watchlist' : 'Added to Watchlist');
      return next;
    });
  }

  function handleToggleReminder(release: UpcomingRelease) {
    const exists = reminders.includes(release.id);
    const next = exists ? reminders.filter((id) => id !== release.id) : [...reminders, release.id];
    setReminders(next);
    try {
      localStorage.setItem(REMINDERS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    showToast(
      exists
        ? `Reminder removed for ${release.title}`
        : `Reminder set for ${release.title} (${release.releaseDateLabel})!`
    );
  }

  function handleScoreAnticipation(release: UpcomingRelease, score?: number, tag?: string) {
    const current = anticipationVotes[release.id];
    const nextScore = typeof score === 'number' ? score : (current?.score ?? 9);
    const nextTag = tag ?? current?.tag ?? release.defaultHypeTag;
    const nextMap = {
      ...anticipationVotes,
      [release.id]: { score: nextScore, tag: nextTag },
    };
    setAnticipationVotes(nextMap);
    try {
      localStorage.setItem(ANTICIPATION_KEY, JSON.stringify(nextMap));
    } catch {
      // ignore
    }
    showToast(`Scored ${release.title} ${nextScore}/10 · ${nextTag}`);
    addRatingHistoryEntry({
      kind: 'anticipation',
      targetId: release.id,
      title: release.title,
      subtitle: `${release.releaseDateLabel} · ${release.language}`,
      posterUrl: release.posterUrl,
      accentPalette: release.accentPalette,
      score: nextScore,
      tags: [nextTag],
    });
  }

  async function importMovieIntoStore(title: string, year?: number): Promise<Movie> {
    const res = await fetch('/api/movies/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, year }),
    });
    const data = await safeParseJsonResponse<{
      movie?: CinemaStore['movies'][number];
      alreadyExisted?: boolean;
      error?: string;
    }>(res);
    if (!res.ok || !data.movie) {
      throw new Error(data.error || 'Failed to import movie.');
    }
    const importedMovie = data.movie;
    setStore((prev) => {
      if (!prev) return prev;
      const exists = prev.movies.some((m) => m.id === importedMovie.id);
      return {
        ...prev,
        movies: exists ? prev.movies : [importedMovie, ...prev.movies],
      };
    });
    return importedMovie;
  }

  async function handleImportMovie(title: string, year?: number) {
    const importedMovie = await importMovieIntoStore(title, year);
    showToast(`Opened ${importedMovie.title} (${importedMovie.year})`);
    handleSelectMovie(importedMovie.id);
  }

  async function handleImportMovieForReview(title: string, year?: number): Promise<Movie> {
    const importedMovie = await importMovieIntoStore(title, year);
    showToast(`Selected ${importedMovie.title} (${importedMovie.year}) to rate`);
    return importedMovie;
  }

  async function handleLookupCelebrity(name: string) {
    const res = await fetch('/api/celebrities/lookup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    const data = await safeParseJsonResponse<{
      celebrity?: CinemaStore['celebrities'][number];
      alreadyExisted?: boolean;
      error?: string;
    }>(res);
    if (!res.ok || !data.celebrity) {
      throw new Error(data.error || 'Failed to look up celebrity.');
    }
    const importedCeleb = data.celebrity;
    setStore((prev) => {
      if (!prev) return prev;
      const exists = prev.celebrities.some((c) => c.id === importedCeleb.id);
      return {
        ...prev,
        celebrities: exists ? prev.celebrities : [...prev.celebrities, importedCeleb],
      };
    });
    setSelectedCelebrityId(importedCeleb.id);
    showToast(
      data.alreadyExisted
        ? `Opened ${importedCeleb.name}`
        : `Added ${importedCeleb.name} to Celebrity Rankings`
    );
  }

  async function handleVoteTier(movieId: string, tier: TierGrade) {
    const res = await fetch(`/api/movies/${encodeURIComponent(movieId)}/tier`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tier }),
    });
    const data = await safeParseJsonResponse<{ movie?: CinemaStore['movies'][number] }>(res);
    if (!res.ok || !data.movie) return;
    const updatedMovie = data.movie;
    setStore((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        movies: prev.movies.map((m) => (m.id === movieId ? updatedMovie : m)),
      };
    });
    addRatingHistoryEntry({
      kind: 'tier',
      targetId: updatedMovie.id,
      title: updatedMovie.title,
      subtitle: `${updatedMovie.year} · ${updatedMovie.language}`,
      posterUrl: updatedMovie.posterUrl,
      accentPalette: updatedMovie.accentPalette,
      tier,
    });
    advanceStreak('tier-vote', `Voted ${tier} Tier & tracked in Account!`);
  }

  async function handleRefreshDailyChart() {
    const res = await fetch('/api/rankings/daily-refresh', { method: 'POST' });
    const data = await safeParseJsonResponse<{
      movies?: CinemaStore['movies'];
      dailyUpdate?: CinemaStore['dailyUpdate'];
    }>(res);
    if (!res.ok || !data.movies || !data.dailyUpdate) return;
    const nextMovies = data.movies;
    const nextDailyUpdate = data.dailyUpdate;
    setStore((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        movies: nextMovies,
        dailyUpdate: nextDailyUpdate,
      };
    });
    showToast(`Daily Edition #${nextDailyUpdate.editionNumber} updated`);
  }

  async function handleVoteCelebrity(celebrityId: string, starRating?: number, funnyTag?: string) {
    const res = await fetch(`/api/celebrities/${encodeURIComponent(celebrityId)}/vote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ starRating, funnyTag }),
    });
    const data = await safeParseJsonResponse<{ celebrity?: CinemaStore['celebrities'][number] }>(
      res
    );
    if (!res.ok || !data.celebrity) return;
    const updatedCelebrity = data.celebrity;
    setStore((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        celebrities: prev.celebrities.map((c) => (c.id === celebrityId ? updatedCelebrity : c)),
      };
    });
    addRatingHistoryEntry({
      kind: 'celebrity',
      targetId: updatedCelebrity.id,
      title: updatedCelebrity.name,
      subtitle: `${updatedCelebrity.primaryRole} · ${updatedCelebrity.language}`,
      posterUrl: updatedCelebrity.portraitUrl,
      score: typeof starRating === 'number' ? starRating : undefined,
      tags: funnyTag ? [funnyTag] : [],
    });
    advanceStreak('celebrity-vote', 'Star rating & tag saved to your Account!');
  }

  async function handlePostReview(payload: {
    movieId: string;
    authorType: 'critic' | 'community';
    authorName: string;
    score: number;
    verdict: Verdict;
    vibeTags: string[];
    headline: string;
    body: string;
    hasSpoilers: boolean;
  }) {
    const res = await fetch('/api/reviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await safeParseJsonResponse<{
      review?: CinemaStore['reviews'][number];
      error?: string;
    }>(res);
    if (!res.ok || !data.review) {
      throw new Error(data.error || 'Could not publish review.');
    }
    const createdReview = data.review;
    const ratedMovie = store?.movies.find((m) => m.id === payload.movieId);
    setStore((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        reviews: [createdReview, ...prev.reviews],
      };
    });
    if (ratedMovie) {
      addRatingHistoryEntry({
        kind: 'review',
        targetId: ratedMovie.id,
        reviewId: createdReview.id,
        title: ratedMovie.title,
        subtitle: `${ratedMovie.year} · ${ratedMovie.language}`,
        posterUrl: ratedMovie.posterUrl,
        accentPalette: ratedMovie.accentPalette,
        score: createdReview.score,
        verdict: createdReview.verdict,
        headline: createdReview.headline,
        body: createdReview.body,
        hasSpoilers: createdReview.hasSpoilers,
        tags: createdReview.vibeTags,
      });
    }
    advanceStreak('rate-movie', 'Rating & review saved to your Account History!');
  }

  async function handleUpdateReview(
    entry: RatingHistoryEntry,
    payload: {
      score: number;
      verdict: Verdict;
      vibeTags: string[];
      headline: string;
      body: string;
      hasSpoilers: boolean;
    }
  ) {
    let resolvedReviewId = entry.reviewId;

    if (resolvedReviewId) {
      const res = await fetch(`/api/reviews/${encodeURIComponent(resolvedReviewId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await safeParseJsonResponse<{
        review?: CinemaStore['reviews'][number];
        error?: string;
      }>(res);
      if (res.ok && data.review) {
        const updated = data.review;
        setStore((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            reviews: prev.reviews.map((r) => (r.id === updated.id ? updated : r)),
          };
        });
      }
    }

    setRatingHistory((prev) => {
      const next = prev.map((item) =>
        item.id === entry.id
          ? {
              ...item,
              reviewId: resolvedReviewId,
              score: Number(payload.score.toFixed(1)),
              verdict: payload.verdict,
              headline: payload.headline,
              body: payload.body,
              hasSpoilers: payload.hasSpoilers,
              tags: payload.vibeTags,
              updatedAt: new Date().toISOString(),
            }
          : item
      );
      try {
        localStorage.setItem(RATING_HISTORY_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    showToast(`Updated your rating for ${entry.title} to ${payload.score.toFixed(1)}/10`);
  }

  async function handleUpvoteReview(reviewId: string) {
    const res = await fetch(`/api/reviews/${encodeURIComponent(reviewId)}/helpful`, {
      method: 'POST',
    });
    const data = await safeParseJsonResponse<{ review?: CinemaStore['reviews'][number] }>(res);
    if (!res.ok || !data.review) return;
    const updatedReview = data.review;
    setStore((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        reviews: prev.reviews.map((r) => (r.id === reviewId ? updatedReview : r)),
      };
    });
  }

  async function handlePostReply(payload: {
    movieId: string;
    reviewId: string;
    authorName: string;
    text: string;
  }) {
    const res = await fetch('/api/replies', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await safeParseJsonResponse<{ reply?: CinemaStore['reviewReplies'][number] }>(res);
    if (!res.ok || !data.reply) return;
    const createdReply = data.reply;
    setStore((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        reviewReplies: [...prev.reviewReplies, createdReply],
      };
    });
    advanceStreak('watch-room', 'Reply added to thread');
  }

  async function handleUpvoteReply(replyId: string) {
    const res = await fetch(`/api/replies/${encodeURIComponent(replyId)}/helpful`, {
      method: 'POST',
    });
    const data = await safeParseJsonResponse<{ reply?: CinemaStore['reviewReplies'][number] }>(res);
    if (!res.ok || !data.reply) return;
    const updatedReply = data.reply;
    setStore((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        reviewReplies: prev.reviewReplies.map((r) => (r.id === replyId ? updatedReply : r)),
      };
    });
  }

  async function handlePostWatchRoom(payload: {
    movieId: string;
    parentId: string | null;
    topic: WatchRoomTopic;
    authorName: string;
    message: string;
  }) {
    const res = await fetch('/api/watch-room', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await safeParseJsonResponse<{
      message?: CinemaStore['watchRoomMessages'][number];
    }>(res);
    if (!res.ok || !data.message) return;
    const createdMessage = data.message;
    setStore((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        watchRoomMessages: [...prev.watchRoomMessages, createdMessage],
      };
    });
    advanceStreak('watch-room', 'Posted in Spoiler Watch Room');
  }

  async function handleUpvoteWatchRoom(messageId: string) {
    const res = await fetch(`/api/watch-room/${encodeURIComponent(messageId)}/upvote`, {
      method: 'POST',
    });
    const data = await safeParseJsonResponse<{
      message?: CinemaStore['watchRoomMessages'][number];
    }>(res);
    if (!res.ok || !data.message) return;
    const updatedMessage = data.message;
    setStore((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        watchRoomMessages: prev.watchRoomMessages.map((m) =>
          m.id === messageId ? updatedMessage : m
        ),
      };
    });
  }

  async function handleSaveProfile(nextProfile: CriticProfile) {
    const res = await fetch('/api/critic-profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(nextProfile),
    });
    const data = await safeParseJsonResponse<{ criticProfile?: CriticProfile }>(res);
    if (!res.ok || !data.criticProfile) return;
    const updatedProfile = data.criticProfile;
    setStore((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        criticProfile: updatedProfile,
      };
    });
  }

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-[var(--bg-canvas)] text-[var(--text-primary)]">
        <Loader2 className="h-7 w-7 animate-spin text-[var(--accent-primary)]" />
        <p className="text-sm font-medium text-[var(--text-muted)]">
          Fetching original posters & opening Popcorn Planetz...
        </p>
      </div>
    );
  }

  if (loadError || !store) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-[var(--bg-canvas)] px-4 text-center">
        <h1 className="font-display text-2xl font-bold text-[var(--text-primary)]">
          Could not load Popcorn Planetz
        </h1>
        <p className="text-sm text-[var(--text-muted)] max-w-md">{loadError}</p>
        <button
          type="button"
          onClick={fetchBootstrap}
          className="rounded-xl bg-[var(--accent-primary)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--accent-primary-hover)] cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  const activeMovie = selectedMovieId
    ? store.movies.find((m) => m.id === selectedMovieId) ?? null
    : null;
  const activeCelebrity = selectedCelebrityId
    ? store.celebrities.find((c) => c.id === selectedCelebrityId) ?? null
    : null;

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
        <TopBarAndUtility
          activeSection={activeSection}
          onNavigate={handleNavigate}
          canGoBack={navState.index > 0}
          canGoForward={navState.index < navState.entries.length - 1}
          onGoBack={handleGoBack}
          onGoForward={handleGoForward}
          onOpenPostModal={() => {
            setQuickRateMovieId(selectedMovieId);
            setPostModalOpen(true);
          }}
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
          streak={streak}
          onOpenStreakModal={() => setStreakModalOpen(true)}
          watchlistCount={watchlist.length}
          ratingHistoryCount={ratingHistory.length}
          criticProfile={store.criticProfile}
        />

        <main className="flex-1">
          <AnimatePresence mode="wait">
            {activeSection === 'movie-detail' && activeMovie ? (
              <MovieDossierView
                key={`movie-${activeMovie.id}`}
                movie={activeMovie}
                store={store}
                inWatchlist={watchlist.includes(activeMovie.id)}
                onToggleWatchlist={handleToggleWatchlist}
                onBack={() => (navState.index > 0 ? handleGoBack() : handleNavigate('discover'))}
                onSelectCelebrity={(id) => setSelectedCelebrityId(id)}
                onVoteTier={handleVoteTier}
                onPostReview={handlePostReview}
                onUpvoteReview={handleUpvoteReview}
                onPostReply={handlePostReply}
                onUpvoteReply={handleUpvoteReply}
                onPostWatchRoom={handlePostWatchRoom}
                onUpvoteWatchRoom={handleUpvoteWatchRoom}
              />
            ) : activeSection === 'rankings' ? (
              <RankingsAndTiersView
                key="rankings"
                store={store}
                onSelectMovie={handleSelectMovie}
                onRefreshDailyChart={handleRefreshDailyChart}
                onVoteTier={handleVoteTier}
              />
            ) : activeSection === 'celebrities' ? (
              <CelebritiesView
                key="celebrities"
                store={store}
                onSelectCelebrity={(id) => setSelectedCelebrityId(id)}
                onVoteCelebrity={handleVoteCelebrity}
                onLookupCelebrity={handleLookupCelebrity}
              />
            ) : activeSection === 'superheroes' ? (
              <SuperheroesHubView
                key="superheroes"
                store={store}
                onSelectMovie={handleSelectMovie}
                onQuickRateMovie={(movieId) => {
                  setQuickRateMovieId(movieId);
                  setPostModalOpen(true);
                }}
              />
            ) : activeSection === 'watch-rooms' ? (
              <WatchRoomsFeedView
                key="watch-rooms"
                store={store}
                onSelectMovie={handleSelectMovie}
              />
            ) : activeSection === 'studio' ? (
              <CriticStudioView
                key="studio"
                profile={store.criticProfile}
                streak={streak}
                store={store}
                ratingHistory={ratingHistory}
                onSaveProfile={handleSaveProfile}
                onCheckInStreak={() => advanceStreak('check-in')}
                onSelectMovie={handleSelectMovie}
                onSelectCelebrity={(id) => setSelectedCelebrityId(id)}
                onOpenPostModal={() => {
                  setEditingHistoryEntry(null);
                  setQuickRateMovieId(null);
                  setPostModalOpen(true);
                }}
                onEditHistoryEntry={(entry) => {
                  setEditingHistoryEntry(entry);
                  setQuickRateMovieId(entry.targetId);
                  setPostModalOpen(true);
                }}
                onQuickRateMovie={(movieId) => {
                  setEditingHistoryEntry(null);
                  setQuickRateMovieId(movieId);
                  setPostModalOpen(true);
                }}
                onRemoveHistoryEntry={handleRemoveHistoryEntry}
                onClearHistory={handleClearHistory}
              />
            ) : activeSection === 'watchlist' ? (
              <WatchlistView
                key="watchlist"
                store={store}
                watchlistIds={watchlist}
                onSelectMovie={handleSelectMovie}
                onRemoveFromWatchlist={(id) => handleToggleWatchlist(id)}
              />
            ) : (
              <DiscoverHomeView
                key="discover"
                store={store}
                streak={streak}
                reminders={reminders}
                anticipationVotes={anticipationVotes}
                ratingHistory={ratingHistory}
                onSelectMovie={handleSelectMovie}
                onSelectCelebrity={(id) => setSelectedCelebrityId(id)}
                onNavigate={handleNavigate}
                onCheckInStreak={() => advanceStreak('check-in')}
                onOpenStreakModal={() => setStreakModalOpen(true)}
                onImportMovie={handleImportMovie}
                onQuickRateMovie={(movieId) => {
                  setEditingHistoryEntry(null);
                  setQuickRateMovieId(movieId);
                  setPostModalOpen(true);
                }}
                onRefreshDailyChart={handleRefreshDailyChart}
                onVoteCelebrity={handleVoteCelebrity}
                onToggleReminder={handleToggleReminder}
                onScoreAnticipation={handleScoreAnticipation}
                onWatchTeaser={(target) => setTeaserTarget(target)}
              />
            )}
          </AnimatePresence>
        </main>

        {/* Quiet Editorial Footer */}
        <footer className="mt-16 border-t border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]/40">
          <div className="mx-auto flex max-w-6xl flex-col sm:flex-row items-center justify-between gap-4 px-4 sm:px-6 py-6 text-xs text-[var(--text-muted)]">
            <div className="flex items-center gap-2">
              <span className="comic-wordmark text-lg text-[#FBBF24]">
                POPCORN PLANETZ
              </span>
              <span aria-hidden="true">·</span>
              <span>Watch It. Rate It. Talk About It.</span>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => handleNavigate('discover')}
                className="hover:text-[var(--text-primary)] cursor-pointer"
              >
                Discover
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('rankings')}
                className="hover:text-[var(--text-primary)] cursor-pointer"
              >
                Rankings & Tiers
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('celebrities')}
                className="hover:text-[var(--text-primary)] cursor-pointer"
              >
                Celebrities
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('superheroes')}
                className="hover:text-[var(--text-primary)] cursor-pointer"
              >
                Superheroes
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('watch-rooms')}
                className="hover:text-[var(--text-primary)] cursor-pointer"
              >
                Watch Rooms
              </button>
            </div>
          </div>
        </footer>

        {/* Spring Modal Overlays */}
        <CelebrityDossierModal
          celebrity={activeCelebrity}
          onClose={() => setSelectedCelebrityId(null)}
          onVoteCelebrity={handleVoteCelebrity}
          onSelectMovie={handleSelectMovie}
        />

        <DailyStreakModal
          open={streakModalOpen}
          streak={streak}
          onClose={() => setStreakModalOpen(false)}
          onCheckIn={() => advanceStreak('check-in')}
        />

        <PostReviewModal
          open={postModalOpen}
          store={store}
          initialMovieId={quickRateMovieId ?? selectedMovieId}
          editingEntry={editingHistoryEntry}
          onClose={() => {
            setPostModalOpen(false);
            setQuickRateMovieId(null);
            setEditingHistoryEntry(null);
          }}
          onImportMovieForReview={handleImportMovieForReview}
          onPostReview={handlePostReview}
          onUpdateReview={handleUpdateReview}
        />

        <TrailerModal
          open={Boolean(teaserTarget)}
          target={teaserTarget}
          onClose={() => setTeaserTarget(null)}
        />

        {/* Non-Intrusive Feedback Toast */}
        <AnimatePresence>
          {toast && (
            <motion.div
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.96 }}
              transition={IOS_SPRING}
              className="fixed bottom-5 right-5 z-50 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2.5 text-xs font-semibold text-[var(--text-primary)] shadow-md"
            >
              {toast}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
