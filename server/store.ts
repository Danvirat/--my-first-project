import fs from 'fs';
import path from 'path';
import { CinemaStore, Movie, TierGrade } from '../src/types/cinema';
import { createSeedStore } from './seedData';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'popcorn-planetz-v4-store.json');

let cachedStore: CinemaStore | null = null;

function ensureStoreShape(raw: Partial<CinemaStore>): CinemaStore {
  const seed = createSeedStore();
  const rawMovies = Array.isArray(raw.movies) && raw.movies.length >= 26 ? raw.movies : [];
  const mergedMovies =
    rawMovies.length > 0
      ? [
          ...rawMovies,
          ...seed.movies.filter((sm) => !rawMovies.some((rm) => rm.id === sm.id)),
        ]
      : seed.movies;

  const rawReviews = Array.isArray(raw.reviews) && raw.reviews.length >= 40 ? raw.reviews : [];
  const mergedReviews =
    rawReviews.length > 0
      ? [
          ...rawReviews,
          ...seed.reviews.filter((sr) => !rawReviews.some((rr) => rr.id === sr.id)),
        ]
      : seed.reviews;

  const baseDailyUpdate = raw.dailyUpdate ?? seed.dailyUpdate;
  const rawPicks = (baseDailyUpdate.dailyLanguagePicks ?? {}) as Record<string, unknown>;
  const normalizedPicks: Record<string, string[]> = {};
  for (const lang of ['English', 'Kannada', 'Hindi', 'Tamil', 'Telugu']) {
    const val = rawPicks[lang];
    if (Array.isArray(val)) {
      normalizedPicks[lang] = val.map(String).filter(Boolean);
    } else if (typeof val === 'string' && val) {
      normalizedPicks[lang] = [val];
    } else {
      normalizedPicks[lang] = seed.dailyUpdate.dailyLanguagePicks?.[lang] ?? [];
    }
  }

  const shaped: CinemaStore = {
    criticProfile: raw.criticProfile ?? seed.criticProfile,
    movies: mergedMovies,
    celebrities:
      Array.isArray(raw.celebrities) && raw.celebrities.length >= 30
        ? raw.celebrities
        : seed.celebrities,
    reviews: mergedReviews,
    reviewReplies: Array.isArray(raw.reviewReplies) ? raw.reviewReplies : seed.reviewReplies,
    watchRoomMessages: Array.isArray(raw.watchRoomMessages)
      ? raw.watchRoomMessages
      : seed.watchRoomMessages,
    dailyUpdate: {
      ...baseDailyUpdate,
      dailyLanguagePicks: normalizedPicks,
    },
  };

  // Top up any language below its target quota (English #1: 8, Kannada #2: 6, others: 4)
  const needsTopUp = ['English', 'Kannada', 'Hindi', 'Tamil', 'Telugu'].some(
    (lang) =>
      (shaped.dailyUpdate.dailyLanguagePicks?.[lang]?.length ?? 0) <
      (PICKS_BY_LANGUAGE[lang] ?? 4)
  );
  if (needsTopUp) {
    const { picks, recent } = computeDailyLanguagePicks(
      shaped,
      shaped.dailyUpdate.editionNumber,
      shaped.dailyUpdate.dateKey
    );
    shaped.dailyUpdate.dailyLanguagePicks = picks;
    shaped.dailyUpdate.recentLanguagePicks = recent;
  }

  return shaped;
}

export function loadStore(): CinemaStore {
  if (cachedStore) {
    return cachedStore;
  }

  try {
    if (fs.existsSync(STORE_PATH)) {
      const text = fs.readFileSync(STORE_PATH, 'utf-8');
      const parsed = JSON.parse(text) as Partial<CinemaStore>;
      cachedStore = ensureStoreShape(parsed);
      return cachedStore;
    }
  } catch (err) {
    console.warn('Failed to load existing store, initializing fresh seed store:', err);
  }

  cachedStore = createSeedStore();
  saveStore(cachedStore);
  return cachedStore;
}

export function saveStore(store: CinemaStore): void {
  cachedStore = store;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to persist store:', err);
  }
}

export function computeMovieScoreStats(movie: Movie, store: CinemaStore) {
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

  const tiers: TierGrade[] = ['S', 'A', 'B', 'C', 'D'];
  let topTier: TierGrade = 'A';
  let topVotes = -1;
  for (const t of tiers) {
    const v = movie.tierVotes[t] ?? 0;
    if (v > topVotes) {
      topVotes = v;
      topTier = t;
    }
  }

  const tierScore =
    (movie.tierVotes.S * 5 +
      movie.tierVotes.A * 4 +
      movie.tierVotes.B * 3 +
      movie.tierVotes.C * 2 +
      movie.tierVotes.D * 1) /
    Math.max(
      1,
      movie.tierVotes.S +
        movie.tierVotes.A +
        movie.tierVotes.B +
        movie.tierVotes.C +
        movie.tierVotes.D
    );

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
  };
}

const DAILY_WATCH_LANGUAGES = ['English', 'Kannada', 'Hindi', 'Tamil', 'Telugu'] as const;
export const PICKS_BY_LANGUAGE: Record<string, number> = {
  English: 8,
  Kannada: 6,
  Hindi: 4,
  Tamil: 4,
  Telugu: 4,
};

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function selectBalancedEraPicks(pool: Movie[], count: number, preferredIds: string[] = []): Movie[] {
  const chosen: Movie[] = [];
  const chosenSet = new Set<string>();

  for (const id of preferredIds) {
    const found = pool.find((m) => m.id === id);
    if (found && !chosenSet.has(found.id) && chosen.length < count) {
      chosen.push(found);
      chosenSet.add(found.id);
    }
  }

  const remaining = shuffleArray(pool.filter((m) => !chosenSet.has(m.id)));
  const classics = remaining.filter((m) => m.year < 2010);
  const modern = remaining.filter((m) => m.year >= 2010);

  // Ensure a rich mix of older classics and newer releases whenever available
  if (chosen.length < count && classics.length > 0 && !chosen.some((m) => m.year < 2010)) {
    const c = classics[0];
    chosen.push(c);
    chosenSet.add(c.id);
  }
  if (chosen.length < count && modern.length > 0 && !chosen.some((m) => m.year >= 2010)) {
    const m = modern[0];
    chosen.push(m);
    chosenSet.add(m.id);
  }

  for (const item of remaining) {
    if (chosen.length >= count) break;
    if (!chosenSet.has(item.id)) {
      chosen.push(item);
      chosenSet.add(item.id);
    }
  }

  return chosen;
}

export function computeDailyLanguagePicks(
  store: CinemaStore,
  _editionNumber: number,
  _dateKey: string,
  preferredIdsByLang: Record<string, string[]> = {}
): { picks: Record<string, string[]>; recent: Record<string, string[]> } {
  const rawPrevPicks = (store.dailyUpdate.dailyLanguagePicks ?? {}) as Record<string, unknown>;
  const prevRecent = store.dailyUpdate.recentLanguagePicks ?? {};
  const picks: Record<string, string[]> = {};
  const recent: Record<string, string[]> = {};

  DAILY_WATCH_LANGUAGES.forEach((lang) => {
    const pool = store.movies.filter((m) => m.language === lang);
    if (pool.length === 0) return;

    const targetCount = PICKS_BY_LANGUAGE[lang] ?? 4;
    const rawPrev = rawPrevPicks[lang];
    const currentIds = Array.isArray(rawPrev)
      ? rawPrev.map(String).filter(Boolean)
      : typeof rawPrev === 'string' && rawPrev
        ? [rawPrev]
        : [];
    const history = Array.isArray(prevRecent[lang]) ? prevRecent[lang] : [];
    const seen = new Set<string>([...history, ...currentIds]);

    const preferredIds = (preferredIdsByLang[lang] ?? []).filter((id) =>
      pool.some((m) => m.id === id)
    );
    preferredIds.forEach((id) => seen.delete(id));

    let candidates = pool.filter((m) => !seen.has(m.id));
    let nextHistory = [...history];
    for (const cid of currentIds) {
      if (!nextHistory.includes(cid)) nextHistory.push(cid);
    }

    if (candidates.length < targetCount) {
      // Top up from older history while still excluding the immediately preceding picks
      const currentSet = new Set(currentIds);
      const fallbackUnshownLast = shuffleArray(
        pool.filter((m) => !currentSet.has(m.id) && !candidates.some((c) => c.id === m.id))
      );
      candidates = [...candidates, ...fallbackUnshownLast];
      nextHistory = [...currentIds];
    }

    if (candidates.length < targetCount) {
      candidates = pool;
    }

    const chosenMovies = selectBalancedEraPicks(candidates, targetCount, preferredIds);
    const chosenIds = chosenMovies.map((m) => m.id);
    picks[lang] = chosenIds;

    const maxHistory = Math.max(targetCount, pool.length - targetCount);
    recent[lang] = [
      ...nextHistory.filter((id) => !chosenIds.includes(id)),
      ...chosenIds,
    ].slice(-maxHistory);
  });

  return { picks, recent };
}

export function refreshDailyRankings(
  store: CinemaStore,
  forceIncrement = true,
  preferredIdsByLang: Record<string, string[]> = {}
) {
  const nextEdition = forceIncrement
    ? store.dailyUpdate.editionNumber + 1
    : store.dailyUpdate.editionNumber;

  const scored = store.movies.map((m) => {
    const stats = computeMovieScoreStats(m, store);
    // Randomized live audience buzz momentum + #1 English & #2 Kannada priority boost
    const momentumJitter = Math.random() * 6.5;
    const priorityBoost = m.language === 'English' ? 1.8 : m.language === 'Kannada' ? 1.4 : 0;
    const buzzIndex =
      stats.avgScore * 10 +
      stats.tierScore * 6 +
      stats.reviewCount * 1.8 +
      stats.roomCount * 2.2 +
      stats.replyCount * 1.4 +
      priorityBoost +
      momentumJitter;
    return { movie: m, buzzIndex, stats };
  });

  scored.sort((a, b) => b.buzzIndex - a.buzzIndex);

  scored.forEach((entry, index) => {
    const newRank = index + 1;
    const oldRank = entry.movie.dailyRank ?? newRank + 1;
    entry.movie.dailyRankDelta = oldRank - newRank;
    entry.movie.dailyRank = newRank;
    entry.movie.dailyBuzzNote =
      newRank === 1
        ? `Leading today’s chart at ${entry.stats.avgScore}/10 — Extra Butter Certified.`
        : `Tier ${entry.stats.topTier} · ${entry.stats.freshPercent}% Fresh · ${entry.stats.criticCount} Critic picks.`;
  });

  const todayKey = new Date().toISOString().slice(0, 10);
  const { picks: dailyLanguagePicks, recent: recentLanguagePicks } = computeDailyLanguagePicks(
    store,
    nextEdition,
    todayKey,
    preferredIdsByLang
  );

  store.dailyUpdate = {
    dateKey: todayKey,
    dateLabel: new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }),
    editionNumber: nextEdition,
    lastUpdatedAt: new Date().toISOString(),
    headline: `Edition #${nextEdition}: ${scored[0]?.movie.title ?? 'Top Films'} (${scored[0]?.movie.language ?? 'Cinema'}) leads today’s live viewer chart.`,
    dailyLanguagePicks,
    recentLanguagePicks,
  };
}
