export type TierGrade = 'S' | 'A' | 'B' | 'C' | 'D';
export type Verdict = 'fresh' | 'rotten';
export type SuperheroUniverse = 'MCU' | 'DC' | 'Animated & Indie';
export type WatchRoomTopic = 'General Chat' | 'Ending Explained' | 'Favorite Scene' | 'Hot Take';
export type CinemaLanguage =
  | 'English'
  | 'Kannada'
  | 'Hindi'
  | 'Tamil'
  | 'Telugu'
  | 'Malayalam';

export interface CastMember {
  name: string;
  role: string;
  celebrityId?: string;
  wikiTitle?: string;
  portraitUrl?: string | null;
}

export interface Movie {
  id: string;
  title: string;
  year: number;
  decade: string;
  director: string;
  writers: string[];
  cast: CastMember[];
  country: string;
  language: CinemaLanguage | string;
  wikiTitle?: string;
  trailerYoutubeId?: string | null;
  runtime: number;
  mpaaRating: string;
  genres: string[];
  isSuperhero: boolean;
  superheroUniverse: SuperheroUniverse | null;
  synopsis: string;
  trivia: string;
  boxOffice: string;
  posterUrl: string | null;
  accentPalette: string;
  dailyRank: number | null;
  dailyRankDelta: number;
  dailyBuzzNote: string;
  tierVotes: Record<TierGrade, number>;
  imdbBaselineScore: number;
  source: 'curated' | 'gemini';
  createdAt: string;
}

export interface CelebrityCredit {
  title: string;
  year: number;
  role: string;
  movieId?: string;
}

export interface Celebrity {
  id: string;
  name: string;
  primaryRole: 'Actor' | 'Actress' | 'Director' | 'Writer';
  language: CinemaLanguage | string;
  wikiTitle?: string;
  portraitUrl: string | null;
  knownFor: string;
  bio: string;
  birthYear: number;
  nationality: string;
  awardsSummary: string;
  rankDelta: number;
  upvotes: number;
  starRatings: number[];
  funnyTags: string[];
  notableCredits: CelebrityCredit[];
}

export interface CriticProfile {
  displayName: string;
  handle: string;
  bio: string;
  favoriteDecade: string;
}

export interface Review {
  id: string;
  movieId: string;
  authorType: 'critic' | 'community';
  authorName: string;
  authorHandle: string;
  score: number;
  verdict: Verdict;
  vibeTags: string[];
  headline: string;
  body: string;
  hasSpoilers: boolean;
  helpfulCount: number;
  createdAt: string;
}

export interface ReviewReply {
  id: string;
  movieId: string;
  reviewId: string;
  authorName: string;
  text: string;
  helpfulCount: number;
  createdAt: string;
}

export interface WatchRoomMessage {
  id: string;
  movieId: string;
  parentId: string | null;
  topic: WatchRoomTopic;
  authorName: string;
  message: string;
  upvotes: number;
  createdAt: string;
}

export interface DailyUpdateMeta {
  dateKey: string;
  dateLabel: string;
  editionNumber: number;
  lastUpdatedAt: string;
  headline: string;
  dailyLanguagePicks?: Record<string, string[]>;
  recentLanguagePicks?: Record<string, string[]>;
}

export interface CinemaStore {
  criticProfile: CriticProfile;
  movies: Movie[];
  celebrities: Celebrity[];
  reviews: Review[];
  reviewReplies: ReviewReply[];
  watchRoomMessages: WatchRoomMessage[];
  dailyUpdate: DailyUpdateMeta;
}

export interface GeminiMovieSearchResult {
  title: string;
  year: number;
  language: string;
  director: string;
  topCast: string[];
  genres: string[];
  runtime: number;
  mpaaRating: string;
  isSuperhero: boolean;
  superheroUniverse: SuperheroUniverse | null;
  shortHook: string;
}

export interface DailyStreakState {
  currentStreak: number;
  longestStreak: number;
  lastCheckInDate: string | null;
  historyDates: string[];
  todayCompletedActions: string[];
  lastActionDate: string | null;
}

export interface AnticipationVote {
  score: number;
  tag: string;
}

export interface UpcomingRelease {
  id: string;
  title: string;
  releaseDateLabel: string;
  releaseSortKey: string;
  year: number;
  language: CinemaLanguage | string;
  director: string;
  cast: string[];
  genres: string[];
  formatLabel: string;
  hook: string;
  posterUrl: string;
  baseAnticipationScore: number;
  baseAnticipationVotes: number;
  defaultHypeTag: string;
  accentPalette: string;
  isSuperhero?: boolean;
  superheroUniverse?: SuperheroUniverse | null;
}

export type RatingHistoryKind = 'review' | 'tier' | 'celebrity' | 'anticipation';

export interface RatingHistoryEntry {
  id: string;
  kind: RatingHistoryKind;
  targetId: string;
  reviewId?: string;
  title: string;
  subtitle: string;
  posterUrl?: string | null;
  accentPalette?: string;
  score?: number;
  verdict?: Verdict;
  tier?: TierGrade;
  headline?: string;
  body?: string;
  hasSpoilers?: boolean;
  tags?: string[];
  createdAt: string;
  updatedAt?: string;
}

export interface TrailerTarget {
  title: string;
  year: number;
  language: string;
  director?: string;
  movieId?: string;
  youtubeId?: string | null;
  label?: string;
}
