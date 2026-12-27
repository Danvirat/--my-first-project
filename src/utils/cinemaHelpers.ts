import {
  Celebrity,
  CinemaStore,
  DailyStreakState,
  Movie,
  RatingHistoryEntry,
  TierGrade,
} from '../types/cinema';

export const IOS_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 30,
  mass: 0.72,
};

export const IOS_MAGNIFY_SPRING = {
  type: 'spring' as const,
  stiffness: 340,
  damping: 28,
  mass: 0.65,
};

export const IOS_SHEET_TRANSITION = {
  type: 'spring' as const,
  stiffness: 360,
  damping: 32,
  mass: 0.85,
};

export const VIEW_TRANSITION = {
  initial: { opacity: 0, y: 14, scale: 0.99 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: -10, scale: 0.992 },
  transition: { type: 'spring' as const, stiffness: 360, damping: 32, mass: 0.8 },
};

export const CINEMA_LANGUAGES = [
  'All Languages',
  'English',
  'Kannada',
  'Hindi',
  'Tamil',
  'Telugu',
  'Malayalam',
] as const;

export const VIBE_TAG_OPTIONS = [
  'Extra Butter Worthy',
  'Goosebumps Guarantee',
  'Theater Roof Blown Off',
  'Pure Aura',
  'Rewatchable',
  'Cry + Laugh Combo',
  'Mind-Bending',
  'Interval Chaos',
  'Certified Meme Material',
  'Slow Burn',
];

export const CELEB_FUNNY_TAGS = [
  'Pure Aura',
  'Scene Stealer',
  'Acts With Eyes',
  'Goosebumps Guarantee',
  'Comedy Gold',
  'Whistle Magnet',
  'Zero Bad Roles',
  'Main Character Energy',
];

export const TIER_ORDER: TierGrade[] = ['S', 'A', 'B', 'C', 'D'];

export const TIER_DESCRIPTIONS: Record<TierGrade, { label: string; subtitle: string; colorClass: string }> = {
  S: {
    label: 'S Tier',
    subtitle: 'Butter Overflow — All-time essentials',
    colorClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  },
  A: {
    label: 'A Tier',
    subtitle: 'Extra Butter Certified standouts',
    colorClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  },
  B: {
    label: 'B Tier',
    subtitle: 'Solid Popcorn Bucket rewatches',
    colorClass: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
  },
  C: {
    label: 'C Tier',
    subtitle: 'Half-Popped Kernels — divisive',
    colorClass: 'bg-stone-500/15 text-stone-700 dark:text-stone-300 border-stone-500/30',
  },
  D: {
    label: 'D Tier',
    subtitle: 'Burnt Bottom Bag — meme watch',
    colorClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
  },
};

export function getFunnyMovieVerdict(score: number): {
  label: string;
  highlightClass: string;
} {
  if (score >= 9.3) {
    return {
      label: 'Butter Overflow · Quit Your Job & Watch',
      highlightClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
    };
  }
  if (score >= 8.5) {
    return {
      label: 'Extra Butter · Pure Cinema',
      highlightClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
    };
  }
  if (score >= 7.5) {
    return {
      label: 'Solid Bucket · Worth the Ticket',
      highlightClass: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
    };
  }
  if (score >= 6.0) {
    return {
      label: 'Half-Popped · Watch With Friends',
      highlightClass: 'bg-stone-500/15 text-stone-700 dark:text-stone-300',
    };
  }
  return {
    label: 'Burnt Bag · Certified Meme Watch',
    highlightClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
  };
}

export function getFunnyCelebVerdict(score: number): string {
  if (score >= 9.5) return 'Walk of Fame Royalty';
  if (score >= 9.0) return 'Carries Every Scene';
  if (score >= 8.3) return 'Guaranteed Theater Pop';
  if (score >= 7.2) return 'Certified Crowd Favorite';
  return 'Wildcard Energy';
}

export function computeMovieStats(movie: Movie, store: CinemaStore) {
  const movieReviews = store.reviews.filter((r) => r.movieId === movie.id);
  const criticReviews = movieReviews.filter((r) => r.authorType === 'critic');
  const communityReviews = movieReviews.filter((r) => r.authorType === 'community');

  const freshCount = movieReviews.filter((r) => r.verdict === 'fresh').length;
  const freshPercent =
    movieReviews.length > 0
      ? Math.round((freshCount / movieReviews.length) * 100)
      : Math.round(movie.imdbBaselineScore * 10);

  const avgScore =
    movieReviews.length > 0
      ? Number(
          (
            (movieReviews.reduce((acc, r) => acc + r.score, 0) + movie.imdbBaselineScore * 2) /
            (movieReviews.length + 2)
          ).toFixed(1)
        )
      : movie.imdbBaselineScore;

  const roomCount = store.watchRoomMessages.filter((m) => m.movieId === movie.id).length;
  const replyCount = store.reviewReplies.filter((r) => r.movieId === movie.id).length;

  let topTier: TierGrade = 'A';
  let topVotes = -1;
  for (const t of TIER_ORDER) {
    const count = movie.tierVotes[t] ?? 0;
    if (count > topVotes) {
      topVotes = count;
      topTier = t;
    }
  }

  const totalTierVotes = TIER_ORDER.reduce((sum, t) => sum + (movie.tierVotes[t] ?? 0), 0);
  const tierScore =
    (movie.tierVotes.S * 5 +
      movie.tierVotes.A * 4 +
      movie.tierVotes.B * 3 +
      movie.tierVotes.C * 2 +
      movie.tierVotes.D * 1) /
    Math.max(1, totalTierVotes);

  return {
    freshPercent,
    avgScore,
    reviewCount: movieReviews.length,
    criticCount: criticReviews.length,
    communityCount: communityReviews.length,
    roomCount,
    replyCount,
    topTier,
    tierScore,
    totalTierVotes,
  };
}

export function computeCelebrityMetrics(celeb: Celebrity) {
  const avgStar =
    celeb.starRatings.length > 0
      ? Number(
          (
            celeb.starRatings.reduce((sum, n) => sum + n, 0) / celeb.starRatings.length
          ).toFixed(1)
        )
      : 8.5;
  const powerScore = celeb.upvotes + avgStar * 12;
  return { avgStar, powerScore, voteCount: celeb.starRatings.length };
}

export function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

const STREAK_STORAGE_KEY = 'popcorn_planetz_streak_v1';

export function getDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getYesterdayKey(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return getDateKey(d);
}

export function loadStreakState(): DailyStreakState {
  const today = getDateKey();
  const yesterday = getYesterdayKey();

  try {
    const raw = localStorage.getItem(STREAK_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DailyStreakState;
      const isToday = parsed.lastActionDate === today;
      const stillAlive =
        parsed.lastCheckInDate === today || parsed.lastCheckInDate === yesterday;

      return {
        currentStreak: stillAlive ? parsed.currentStreak : 0,
        longestStreak: parsed.longestStreak ?? 0,
        lastCheckInDate: parsed.lastCheckInDate ?? null,
        historyDates: Array.isArray(parsed.historyDates) ? parsed.historyDates : [],
        todayCompletedActions:
          isToday && Array.isArray(parsed.todayCompletedActions)
            ? parsed.todayCompletedActions
            : [],
        lastActionDate: today,
      };
    }
  } catch {
    // fallback below
  }

  const dayBeforeYesterday = new Date();
  dayBeforeYesterday.setDate(dayBeforeYesterday.getDate() - 2);
  const initial: DailyStreakState = {
    currentStreak: 2,
    longestStreak: 2,
    lastCheckInDate: yesterday,
    historyDates: [getDateKey(dayBeforeYesterday), yesterday],
    todayCompletedActions: [],
    lastActionDate: today,
  };
  saveStreakState(initial);
  return initial;
}

export function saveStreakState(state: DailyStreakState): void {
  try {
    localStorage.setItem(STREAK_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

export function recordStreakAction(
  prev: DailyStreakState,
  actionName: string
): { next: DailyStreakState; advancedToday: boolean } {
  const today = getDateKey();
  const yesterday = getYesterdayKey();
  const alreadyCheckedInToday = prev.lastCheckInDate === today;

  const currentActions =
    prev.lastActionDate === today ? [...prev.todayCompletedActions] : [];
  if (!currentActions.includes(actionName)) {
    currentActions.push(actionName);
  }

  let nextStreak = prev.currentStreak;
  if (!alreadyCheckedInToday) {
    nextStreak = prev.lastCheckInDate === yesterday ? prev.currentStreak + 1 : 1;
  }

  const nextHistory = prev.historyDates.includes(today)
    ? prev.historyDates
    : [...prev.historyDates.slice(-29), today];

  const next: DailyStreakState = {
    currentStreak: nextStreak,
    longestStreak: Math.max(prev.longestStreak, nextStreak),
    lastCheckInDate: today,
    historyDates: nextHistory,
    todayCompletedActions: currentActions,
    lastActionDate: today,
  };

  saveStreakState(next);
  return { next, advancedToday: !alreadyCheckedInToday };
}

export function getLast7DaysCalendar(historyDates: string[]) {
  const todayKey = getDateKey();
  const days: { dateKey: string; dayShort: string; checkedIn: boolean; isToday: boolean }[] = [];
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = getDateKey(d);
    days.push({
      dateKey: key,
      dayShort: d.toLocaleDateString('en-US', { weekday: 'short' }).slice(0, 2),
      checkedIn: historyDates.includes(key),
      isToday: key === todayKey,
    });
  }
  return days;
}

export async function safeParseJsonResponse<T = Record<string, any>>(res: Response): Promise<T> {
  const text = await res.text();
  if (!text || !text.trim()) {
    return {} as T;
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    return { error: `Unexpected server response (${res.status}). Please try again.` } as T;
  }
}

export function getReleaseCountdown(
  releaseSortKey: string,
  releaseDateLabel: string
): { label: string; daysRemaining: number | null; isImminent: boolean } {
  const lower = releaseDateLabel.toLowerCase();
  if (lower.includes('in development') || lower.includes('slate') || lower.includes('tba')) {
    return { label: 'Date TBA', daysRemaining: null, isImminent: false };
  }

  const parsed = new Date(`${releaseSortKey}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) {
    return { label: releaseDateLabel, daysRemaining: null, isImminent: false };
  }

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.ceil((parsed.getTime() - todayStart.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays <= 0) {
    return { label: 'Out Now / This Week', daysRemaining: 0, isImminent: true };
  }
  if (diffDays === 1) {
    return { label: 'Tomorrow!', daysRemaining: 1, isImminent: true };
  }
  if (diffDays <= 30) {
    return { label: `${diffDays}d left`, daysRemaining: diffDays, isImminent: true };
  }
  if (diffDays < 365) {
    const months = Math.round(diffDays / 30);
    return {
      label: `${diffDays}d left (~${months}mo)`,
      daysRemaining: diffDays,
      isImminent: false,
    };
  }
  const years = (diffDays / 365).toFixed(1).replace(/\.0$/, '');
  return { label: `${diffDays}d left (~${years}y)`, daysRemaining: diffDays, isImminent: false };
}

export interface PersonalizedRecommendation {
  movie: Movie;
  matchScore: number;
  reason: string;
}

export function computePersonalizedRecommendations(
  store: CinemaStore,
  ratingHistory: RatingHistoryEntry[],
  limit = 6
): PersonalizedRecommendation[] {
  const ratedMovieIds = new Set<string>();
  const langAffinity = new Map<string, number>();
  const genreAffinity = new Map<string, number>();
  const directorAffinity = new Map<string, number>();
  const favoriteTitles: { title: string; language: string; genres: string[]; director: string; score: number }[] = [];

  for (const entry of ratingHistory) {
    if (entry.kind !== 'review' && entry.kind !== 'tier') continue;
    const movie = store.movies.find((m) => m.id === entry.targetId);
    if (!movie) continue;

    ratedMovieIds.add(movie.id);

    let weight = 0;
    if (entry.kind === 'review' && typeof entry.score === 'number') {
      if (entry.score >= 8.5) weight = 3.0;
      else if (entry.score >= 7.0) weight = 1.5;
      else if (entry.score <= 5.0) weight = -1.5;
      else weight = 0.3;
    } else if (entry.kind === 'tier' && entry.tier) {
      if (entry.tier === 'S') weight = 2.8;
      else if (entry.tier === 'A') weight = 1.8;
      else if (entry.tier === 'B') weight = 0.4;
      else if (entry.tier === 'C') weight = -0.8;
      else if (entry.tier === 'D') weight = -1.6;
    }

    if (weight > 1.0) {
      favoriteTitles.push({
        title: movie.title,
        language: movie.language,
        genres: movie.genres,
        director: movie.director,
        score: entry.score ?? (entry.tier === 'S' ? 9.5 : 8.5),
      });
    }

    langAffinity.set(movie.language, (langAffinity.get(movie.language) ?? 0) + weight * 1.3);
    directorAffinity.set(movie.director, (directorAffinity.get(movie.director) ?? 0) + weight * 2.0);
    for (const genre of movie.genres) {
      genreAffinity.set(genre, (genreAffinity.get(genre) ?? 0) + weight);
    }
  }

  if (ratedMovieIds.size === 0) return [];

  const candidates = store.movies.filter((m) => !ratedMovieIds.has(m.id));
  const scored: PersonalizedRecommendation[] = candidates.map((movie) => {
    const langBoost = langAffinity.get(movie.language) ?? 0;
    const dirBoost = directorAffinity.get(movie.director) ?? 0;
    let bestGenre = '';
    let bestGenreBoost = 0;
    let genreTotal = 0;
    for (const g of movie.genres) {
      const val = genreAffinity.get(g) ?? 0;
      genreTotal += val;
      if (val > bestGenreBoost) {
        bestGenreBoost = val;
        bestGenre = g;
      }
    }

    const baseQuality = (movie.imdbBaselineScore ?? 7.5) * 0.45;
    const matchScore = Number((baseQuality + langBoost + dirBoost + genreTotal * 0.85).toFixed(2));

    let reason = `Top-rated ${movie.language} pick for you`;
    if (dirBoost > 1.5) {
      reason = `More from Dir. ${movie.director}`;
    } else {
      const linkedFav = favoriteTitles.find(
        (f) => f.language === movie.language && f.genres.some((g) => movie.genres.includes(g))
      );
      if (linkedFav) {
        reason = `Because you loved ${linkedFav.title}`;
      } else if (bestGenreBoost > 0.8 && langBoost > 0.8) {
        reason = `Matches your ${movie.language} + ${bestGenre} taste`;
      } else if (bestGenreBoost > 0.8) {
        reason = `Because you enjoy ${bestGenre}`;
      } else if (langBoost > 0.8) {
        reason = `Tailored for your ${movie.language} streak`;
      }
    }

    return { movie, matchScore, reason };
  });

  return scored.sort((a, b) => b.matchScore - a.matchScore).slice(0, limit);
}
