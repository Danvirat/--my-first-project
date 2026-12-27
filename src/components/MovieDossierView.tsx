import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Bookmark,
  BookmarkCheck,
  Check,
  Eye,
  EyeOff,
  Lock,
  MessageSquare,
  Play,
  Share2,
  Shield,
  Sparkles,
  Star,
  ThumbsUp,
  Unlock,
  Users,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CinemaStore,
  Movie,
  TierGrade,
  Verdict,
  WatchRoomTopic,
} from '../types/cinema';
import {
  computeMovieStats,
  formatRelativeTime,
  getFunnyMovieVerdict,
  IOS_MAGNIFY_SPRING,
  IOS_SPRING,
  TIER_ORDER,
  VIBE_TAG_OPTIONS,
  VIEW_TRANSITION,
} from '../utils/cinemaHelpers';
import { CastPortrait, MoviePoster } from './MoviePoster';
import { TrailerModal } from './Overlays';

interface MovieDossierViewProps {
  movie: Movie;
  store: CinemaStore;
  inWatchlist: boolean;
  onToggleWatchlist: (movieId: string) => void;
  onBack: () => void;
  onSelectCelebrity: (celebrityId: string) => void;
  onVoteTier: (movieId: string, tier: TierGrade) => Promise<void>;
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
  onUpvoteReview: (reviewId: string) => Promise<void>;
  onPostReply: (payload: {
    movieId: string;
    reviewId: string;
    authorName: string;
    text: string;
  }) => Promise<void>;
  onUpvoteReply: (replyId: string) => Promise<void>;
  onPostWatchRoom: (payload: {
    movieId: string;
    parentId: string | null;
    topic: WatchRoomTopic;
    authorName: string;
    message: string;
  }) => Promise<void>;
  onUpvoteWatchRoom: (messageId: string) => Promise<void>;
}

const TOPICS: ('All' | WatchRoomTopic)[] = [
  'All',
  'General Chat',
  'Ending Explained',
  'Favorite Scene',
  'Hot Take',
];

export function MovieDossierView({
  movie,
  store,
  inWatchlist,
  onToggleWatchlist,
  onBack,
  onSelectCelebrity,
  onVoteTier,
  onPostReview,
  onUpvoteReview,
  onPostReply,
  onUpvoteReply,
  onPostWatchRoom,
  onUpvoteWatchRoom,
}: MovieDossierViewProps) {
  const [activeTab, setActiveTab] = useState<'reviews' | 'watchroom'>('reviews');
  const [reviewFilter, setReviewFilter] = useState<'all' | 'critic' | 'community'>('all');
  const [revealedSpoilers, setRevealedSpoilers] = useState<Record<string, boolean>>({});
  const [expandedReplyBox, setExpandedReplyBox] = useState<string | null>(null);
  const [replyAuthor, setReplyAuthor] = useState('');
  const [replyText, setReplyText] = useState('');
  const [copiedShare, setCopiedShare] = useState(false);
  const [tierFeedback, setTierFeedback] = useState<TierGrade | null>(null);
  const [trailerOpen, setTrailerOpen] = useState(false);

  // Inline Review Form State
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [authorType, setAuthorType] = useState<'community' | 'critic'>('community');
  const [authorName, setAuthorName] = useState('');
  const [score, setScore] = useState(8.5);
  const [verdict, setVerdict] = useState<Verdict>('fresh');
  const [selectedTags, setSelectedTags] = useState<string[]>(['Rewatchable']);
  const [headline, setHeadline] = useState('');
  const [body, setBody] = useState('');
  const [hasSpoilers, setHasSpoilers] = useState(false);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  // Spoiler Watch Room State
  const [spoilerRoomUnlocked, setSpoilerRoomUnlocked] = useState(false);
  const [roomTopicFilter, setRoomTopicFilter] = useState<'All' | WatchRoomTopic>('All');
  const [roomTopicPost, setRoomTopicPost] = useState<WatchRoomTopic>('General Chat');
  const [roomAuthor, setRoomAuthor] = useState('');
  const [roomMessage, setRoomMessage] = useState('');
  const [replyingRoomId, setReplyingRoomId] = useState<string | null>(null);
  const [roomReplyText, setRoomReplyText] = useState('');

  const stats = computeMovieStats(movie, store);

  const criticDeskTakes = useMemo(() => {
    return store.reviews
      .filter((r) => r.movieId === movie.id && r.authorType === 'critic')
      .slice(0, 2);
  }, [store.reviews, movie.id]);

  const movieReviews = useMemo(() => {
    return store.reviews
      .filter((r) => r.movieId === movie.id)
      .filter((r) => (reviewFilter === 'all' ? true : r.authorType === reviewFilter));
  }, [store.reviews, movie.id, reviewFilter]);

  const roomMessages = useMemo(() => {
    return store.watchRoomMessages
      .filter((m) => m.movieId === movie.id)
      .filter((m) => (roomTopicFilter === 'All' ? true : m.topic === roomTopicFilter));
  }, [store.watchRoomMessages, movie.id, roomTopicFilter]);

  const topLevelRoomMessages = roomMessages.filter((m) => !m.parentId);

  const matchingDirector = store.celebrities.find(
    (c) => c.name.toLowerCase() === movie.director.toLowerCase()
  );

  function toggleVibeTag(tag: string) {
    setSelectedTags((prev) => {
      if (prev.includes(tag)) return prev.filter((t) => t !== tag);
      if (prev.length >= 3) return prev;
      return [...prev, tag];
    });
  }

  async function handleCopyShare() {
    const shareUrl = `${window.location.origin}/?movie=${encodeURIComponent(movie.id)}`;
    const caption = `${movie.title} (${movie.year}) — ${stats.avgScore}/10 · ${stats.freshPercent}% Fresh · Tier ${stats.topTier} on Popcorn Planetz ${shareUrl}`;
    try {
      await navigator.clipboard.writeText(caption);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2200);
    } catch {
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2200);
    }
  }

  async function handleTierClick(tier: TierGrade) {
    setTierFeedback(tier);
    await onVoteTier(movie.id, tier);
  }

  async function handleSubmitReview(e: React.FormEvent) {
    e.preventDefault();
    setReviewError(null);
    if (headline.trim().length < 3 || body.trim().length < 10) {
      setReviewError('Please add a headline and at least 10 characters in your review.');
      return;
    }
    setSubmittingReview(true);
    try {
      await onPostReview({
        movieId: movie.id,
        authorType,
        authorName:
          authorType === 'critic'
            ? store.criticProfile.displayName
            : authorName.trim() || 'Popcorn Viewer',
        score,
        verdict,
        vibeTags: selectedTags,
        headline: headline.trim(),
        body: body.trim(),
        hasSpoilers,
      });
      setHeadline('');
      setBody('');
      setHasSpoilers(false);
      setShowReviewForm(false);
    } catch (err: unknown) {
      setReviewError(err instanceof Error ? err.message : 'Could not publish review.');
    } finally {
      setSubmittingReview(false);
    }
  }

  async function handleSendReply(reviewId: string) {
    if (replyText.trim().length < 2) return;
    await onPostReply({
      movieId: movie.id,
      reviewId,
      authorName: replyAuthor.trim() || 'Cinema Fan',
      text: replyText.trim(),
    });
    setReplyText('');
    setExpandedReplyBox(null);
  }

  async function handleSendRoomPost(e: React.FormEvent) {
    e.preventDefault();
    if (roomMessage.trim().length < 2) return;
    await onPostWatchRoom({
      movieId: movie.id,
      parentId: null,
      topic: roomTopicPost,
      authorName: roomAuthor.trim() || 'Theater Member',
      message: roomMessage.trim(),
    });
    setRoomMessage('');
  }

  async function handleSendRoomReply(parentId: string, topic: WatchRoomTopic) {
    if (roomReplyText.trim().length < 2) return;
    await onPostWatchRoom({
      movieId: movie.id,
      parentId,
      topic,
      authorName: roomAuthor.trim() || 'Theater Member',
      message: roomReplyText.trim(),
    });
    setRoomReplyText('');
    setReplyingRoomId(null);
  }

  return (
    <motion.div {...VIEW_TRANSITION} className="mx-auto max-w-6xl px-4 sm:px-6 py-8 space-y-8">
      {/* Breadcrumb Back Navigation */}
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Catalog</span>
        </button>

        <div className="flex flex-wrap items-center gap-2.5">
          <motion.button
            type="button"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.96 }}
            transition={IOS_MAGNIFY_SPRING}
            onClick={() => setTrailerOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-primary-hover)] transition-colors cursor-pointer"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            <span>Watch Official Trailer</span>
          </motion.button>

          <button
            type="button"
            onClick={() => onToggleWatchlist(movie.id)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              inWatchlist
                ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/10 text-[var(--accent-primary)]'
                : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent-primary)]'
            }`}
          >
            {inWatchlist ? <BookmarkCheck className="h-3.5 w-3.5" /> : <Bookmark className="h-3.5 w-3.5" />}
            <span>{inWatchlist ? 'In Watchlist' : 'Add to Watchlist'}</span>
          </button>

          <button
            type="button"
            onClick={handleCopyShare}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-primary)] transition-colors cursor-pointer"
          >
            {copiedShare ? <Check className="h-3.5 w-3.5 text-[var(--accent-fresh)]" /> : <Share2 className="h-3.5 w-3.5" />}
            <span>{copiedShare ? 'Copied Link' : 'Share'}</span>
          </button>
        </div>
      </div>

      {/* Movie Dossier Header Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-8">
        <div className="lg:col-span-4 space-y-3">
          <MoviePoster
            movie={movie}
            size="lg"
            priority
            className="aspect-[3/4] w-full max-w-[320px] mx-auto rounded-xl border border-[var(--border-hairline)]"
          />
          <motion.button
            type="button"
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.97 }}
            transition={IOS_MAGNIFY_SPRING}
            onClick={() => setTrailerOpen(true)}
            className="mx-auto flex w-full max-w-[320px] items-center justify-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] py-2.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] cursor-pointer"
          >
            <Play className="h-3.5 w-3.5 fill-current text-[var(--accent-primary)]" />
            <span>Play Official Trailer</span>
          </motion.button>
        </div>

        <div className="lg:col-span-8 space-y-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono-num text-[var(--text-muted)]">
              <span>{movie.year}</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-[var(--text-primary)]">{movie.language}</span>
              <span aria-hidden="true">·</span>
              <span>{movie.mpaaRating}</span>
              <span aria-hidden="true">·</span>
              <span>{movie.runtime} min</span>
              <span aria-hidden="true">·</span>
              <span>{movie.country}</span>
              {movie.isSuperhero && movie.superheroUniverse && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-[var(--accent-primary)]">
                    <Shield className="h-3 w-3" />
                    {movie.superheroUniverse}
                  </span>
                </>
              )}
            </div>

            <h1 className="font-display text-3xl sm:text-4xl font-bold text-[var(--text-primary)] leading-tight">
              {movie.title}
            </h1>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <span
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold ${
                  getFunnyMovieVerdict(stats.avgScore).highlightClass
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{getFunnyMovieVerdict(stats.avgScore).label}</span>
              </span>
            </div>

            <p className="text-sm text-[var(--text-muted)]">
              Directed by{' '}
              {matchingDirector ? (
                <button
                  type="button"
                  onClick={() => onSelectCelebrity(matchingDirector.id)}
                  className="font-semibold text-[var(--text-primary)] underline decoration-[var(--accent-primary)]/50 underline-offset-2 hover:text-[var(--accent-primary)] cursor-pointer"
                >
                  {movie.director}
                </button>
              ) : (
                <span className="font-semibold text-[var(--text-primary)]">{movie.director}</span>
              )}{' '}
              · {movie.genres.join(' / ')}
            </p>
          </div>

          {/* Dual IMDb + Fresh/Rotten + Tier Scoreboard */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-y border-[var(--border-hairline)] py-4">
            <div>
              <div className="text-xs text-[var(--text-muted)]">Popcorn Score</div>
              <div className="mt-1 flex items-center gap-1.5 font-mono-num text-2xl font-bold text-[var(--text-primary)]">
                <Star className="h-5 w-5 fill-[var(--accent-gold)] text-[var(--accent-gold)]" />
                <span>{stats.avgScore}</span>
                <span className="text-xs font-normal text-[var(--text-muted)]">/ 10</span>
              </div>
            </div>

            <div>
              <div className="text-xs text-[var(--text-muted)]">Fresh Meter</div>
              <div
                className={`mt-1 font-mono-num text-2xl font-bold ${
                  stats.freshPercent >= 60
                    ? 'text-[var(--accent-fresh)]'
                    : 'text-[var(--accent-rotten)]'
                }`}
              >
                {stats.freshPercent}%
              </div>
            </div>

            <div>
              <div className="text-xs text-[var(--text-muted)]">Community Tier</div>
              <div className="mt-1 font-mono-num text-2xl font-bold text-[var(--text-primary)]">
                {stats.topTier} <span className="text-xs font-normal text-[var(--text-muted)]">({stats.totalTierVotes} votes)</span>
              </div>
            </div>

            <div>
              <div className="text-xs text-[var(--text-muted)]">Daily Chart</div>
              <div className="mt-1 font-mono-num text-2xl font-bold text-[var(--text-primary)]">
                #{movie.dailyRank ?? '—'}
              </div>
            </div>
          </div>

          {/* Synopsis & IMDb Production Details */}
          <div className="space-y-3">
            <p className="text-[15px] leading-relaxed text-[var(--text-primary)] max-w-prose">
              {movie.synopsis}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-[var(--text-muted)] pt-1">
              <div>
                <span className="font-semibold text-[var(--text-primary)]">Writers:</span>{' '}
                {movie.writers.join(', ') || movie.director}
              </div>
              <div>
                <span className="font-semibold text-[var(--text-primary)]">Box Office:</span>{' '}
                {movie.boxOffice}
              </div>
              <div className="sm:col-span-2">
                <span className="font-semibold text-[var(--text-primary)]">Production Trivia:</span>{' '}
                {movie.trivia}
              </div>
            </div>
          </div>

          {/* Interactive S-D Tier Voting Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 px-4 py-3">
            <div className="text-xs">
              <span className="font-semibold text-[var(--text-primary)]">Rank This Movie’s Tier:</span>{' '}
              <span className="text-[var(--text-muted)]">
                {tierFeedback ? `Voted ${tierFeedback} Tier (+1 recorded)` : 'Tap S–D to vote'}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              {TIER_ORDER.map((tier) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => handleTierClick(tier)}
                  className={`h-8 w-9 rounded-lg font-mono-num text-xs font-bold border transition-all cursor-pointer active:scale-95 ${
                    tierFeedback === tier
                      ? 'bg-[var(--accent-primary)] text-white border-[var(--accent-primary)]'
                      : 'bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-hairline)] hover:border-[var(--accent-primary)]'
                  }`}
                >
                  {tier}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Full IMDb-Style Cast & Character Credits */}
      <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
              Top Billed Cast & Characters
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Click highlighted stars to view full biography, awards, and filmography rankings.
            </p>
          </div>
          <Users className="h-4 w-4 text-[var(--text-muted)]" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {movie.cast.map((member) => {
            const linkedCeleb =
              (member.celebrityId &&
                store.celebrities.find((c) => c.id === member.celebrityId)) ||
              store.celebrities.find(
                (c) => c.name.toLowerCase() === member.name.toLowerCase()
              );

            return (
              <motion.div
                key={`${member.name}-${member.role}`}
                whileHover={{ scale: 1.03, y: -2 }}
                transition={IOS_MAGNIFY_SPRING}
                onClick={() => linkedCeleb && onSelectCelebrity(linkedCeleb.id)}
                className={`group flex items-center justify-between gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/60 px-3.5 py-3 ${
                  linkedCeleb ? 'cursor-pointer hover:border-[var(--accent-primary)]/60' : ''
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <CastPortrait
                    member={member}
                    linkedCeleb={linkedCeleb}
                    className="h-12 w-10 rounded-lg border border-[var(--border-hairline)] shrink-0"
                  />
                  <div className="min-w-0">
                    <div
                      className={`text-sm font-semibold truncate ${
                        linkedCeleb
                          ? 'text-[var(--text-primary)] group-hover:text-[var(--accent-primary)]'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {member.name}
                    </div>
                    <div className="text-xs text-[var(--text-muted)] truncate">as {member.role}</div>
                  </div>
                </div>
                {linkedCeleb && (
                  <span className="text-xs font-mono-num text-[var(--accent-primary)] shrink-0">
                    Rate →
                  </span>
                )}
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* Critic Desk Reference Panel */}
      {criticDeskTakes.length > 0 && (
        <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Award className="h-4 w-4 text-[var(--accent-gold)]" />
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                Critic Desk Reference
              </h2>
            </div>
            <span className="text-xs font-mono-num text-[var(--text-muted)]">
              {criticDeskTakes.length} featured critic {criticDeskTakes.length === 1 ? 'take' : 'takes'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {criticDeskTakes.map((critic) => (
              <div
                key={critic.id}
                className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 p-4 space-y-2"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="font-semibold text-[var(--text-primary)]">
                    {critic.authorName}{' '}
                    <span className="font-normal text-[var(--text-muted)]">{critic.authorHandle}</span>
                  </div>
                  <div className="font-mono-num font-bold text-[var(--accent-gold)]">
                    ★ {critic.score.toFixed(1)}/10 ·{' '}
                    <span
                      className={
                        critic.verdict === 'fresh'
                          ? 'text-[var(--accent-fresh)]'
                          : 'text-[var(--accent-rotten)]'
                      }
                    >
                      {critic.verdict === 'fresh' ? 'Fresh' : 'Rotten'}
                    </span>
                  </div>
                </div>
                <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
                  “{critic.headline}”
                </h3>
                <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                  {critic.body}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Segmented Switch: Reviews & Threads vs Spoiler Watch Room */}
      <section className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
          <div className="inline-flex items-center gap-1 rounded-xl bg-[var(--bg-surface-muted)] p-1">
            <button
              type="button"
              onClick={() => setActiveTab('reviews')}
              className={`relative rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'reviews'
                  ? 'text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {activeTab === 'reviews' && (
                <motion.span
                  layoutId="dossier-tab-bg"
                  transition={IOS_SPRING}
                  className="absolute inset-0 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)]"
                />
              )}
              <span className="relative z-10">
                Reviews & Threads ({stats.reviewCount})
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('watchroom')}
              className={`relative rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'watchroom'
                  ? 'text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {activeTab === 'watchroom' && (
                <motion.span
                  layoutId="dossier-tab-bg"
                  transition={IOS_SPRING}
                  className="absolute inset-0 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)]"
                />
              )}
              <span className="relative z-10 flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                Spoiler Watch Room ({stats.roomCount})
              </span>
            </button>
          </div>

          {activeTab === 'reviews' && (
            <button
              type="button"
              onClick={() => setShowReviewForm((v) => !v)}
              className="rounded-lg bg-[var(--accent-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-primary-hover)] transition-colors cursor-pointer"
            >
              {showReviewForm ? 'Close Composer' : 'Write a Review'}
            </button>
          )}
        </div>

        <AnimatePresence mode="wait">
          {activeTab === 'reviews' ? (
            <motion.div
              key="reviews-tab"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
              className="space-y-6"
            >
              {/* Inline Review Composer */}
              <AnimatePresence>
                {showReviewForm && (
                  <motion.form
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    onSubmit={handleSubmitReview}
                    className="overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">
                        Rate & Review {movie.title}
                      </h3>
                      <div className="flex items-center gap-1 rounded-lg bg-[var(--bg-surface-muted)] p-1 text-xs">
                        <button
                          type="button"
                          onClick={() => setAuthorType('community')}
                          className={`rounded-md px-3 py-1 font-medium cursor-pointer ${
                            authorType === 'community'
                              ? 'bg-[var(--bg-surface)] text-[var(--text-primary)]'
                              : 'text-[var(--text-muted)]'
                          }`}
                        >
                          Viewer Take
                        </button>
                        <button
                          type="button"
                          onClick={() => setAuthorType('critic')}
                          className={`rounded-md px-3 py-1 font-medium cursor-pointer ${
                            authorType === 'critic'
                              ? 'bg-[var(--bg-surface)] text-[var(--text-primary)]'
                              : 'text-[var(--text-muted)]'
                          }`}
                        >
                          As Critic ({store.criticProfile.handle})
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      {authorType === 'community' && (
                        <div>
                          <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                            Your Name
                          </label>
                          <input
                            type="text"
                            value={authorName}
                            onChange={(e) => setAuthorName(e.target.value)}
                            placeholder="e.g. Jordan Rivera"
                            className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                          />
                        </div>
                      )}

                      <div>
                        <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                          Score: <span className="font-mono-num font-bold text-[var(--text-primary)]">{score.toFixed(1)} / 10</span>
                        </label>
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
                          className="w-full accent-[var(--accent-primary)] mt-2"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                          Verdict
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setVerdict('fresh')}
                            className={`rounded-lg border py-2 text-xs font-semibold cursor-pointer ${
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
                            className={`rounded-lg border py-2 text-xs font-semibold cursor-pointer ${
                              verdict === 'rotten'
                                ? 'border-[var(--accent-rotten)] bg-[var(--accent-rotten)]/15 text-[var(--accent-rotten)]'
                                : 'border-[var(--border-hairline)] text-[var(--text-muted)]'
                            }`}
                          >
                            Rotten
                          </button>
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                        Headline
                      </label>
                      <input
                        type="text"
                        value={headline}
                        onChange={(e) => setHeadline(e.target.value)}
                        placeholder="Summarize your verdict in one sharp line..."
                        className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                        Review Prose
                      </label>
                      <textarea
                        rows={3}
                        value={body}
                        onChange={(e) => setBody(e.target.value)}
                        placeholder="Share what worked in the pacing, performances, cinematography, or score..."
                        className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-xs font-medium text-[var(--text-muted)]">
                        Vibe Tags (pick up to 3)
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {VIBE_TAG_OPTIONS.map((tag) => {
                          const selected = selectedTags.includes(tag);
                          return (
                            <button
                              key={tag}
                              type="button"
                              onClick={() => toggleVibeTag(tag)}
                              className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                                selected
                                  ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/10 text-[var(--accent-primary)]'
                                  : 'border-[var(--border-hairline)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              {tag}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                      <label className="inline-flex items-center gap-2 text-xs text-[var(--text-muted)] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={hasSpoilers}
                          onChange={(e) => setHasSpoilers(e.target.checked)}
                          className="rounded accent-[var(--accent-primary)]"
                        />
                        <span>Contains plot spoilers</span>
                      </label>

                      <button
                        type="submit"
                        disabled={submittingReview}
                        className="rounded-lg bg-[var(--accent-primary)] px-5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[var(--accent-primary-hover)] disabled:opacity-60 cursor-pointer"
                      >
                        {submittingReview ? 'Publishing...' : 'Publish Review'}
                      </button>
                    </div>
                    {reviewError && (
                      <p className="text-xs font-medium text-[var(--accent-rotten)]">{reviewError}</p>
                    )}
                  </motion.form>
                )}
              </AnimatePresence>

              {/* Review Type Filter */}
              <div className="flex items-center gap-2 text-xs">
                {(['all', 'critic', 'community'] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setReviewFilter(type)}
                    className={`rounded-lg px-3 py-1.5 font-medium border transition-colors cursor-pointer ${
                      reviewFilter === type
                        ? 'border-[var(--accent-primary)] bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold'
                        : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {type === 'all' ? 'All Reviews' : type === 'critic' ? 'Critic Desk' : 'Community'}
                  </button>
                ))}
              </div>

              {/* Reviews List with Threaded Replies */}
              {movieReviews.length === 0 ? (
                <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--text-muted)]">
                  No reviews yet in this filter. Be the first to rate {movie.title}.
                </div>
              ) : (
                <div className="space-y-4">
                  {movieReviews.map((review) => {
                    const replies = store.reviewReplies.filter((r) => r.reviewId === review.id);
                    const isSpoilerHidden = review.hasSpoilers && !revealedSpoilers[review.id];

                    return (
                      <article
                        key={review.id}
                        className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4"
                      >
                        {/* Top Unboxed Metadata Line */}
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex flex-wrap items-center gap-2 text-[var(--text-muted)]">
                            <span className="font-semibold text-[var(--text-primary)]">
                              {review.authorName}
                            </span>
                            <span>{review.authorHandle}</span>
                            <span aria-hidden="true">·</span>
                            <span>{review.authorType === 'critic' ? 'Featured Critic' : 'Viewer'}</span>
                            <span aria-hidden="true">·</span>
                            <span>{formatRelativeTime(review.createdAt)}</span>
                          </div>

                          <div className="flex items-center gap-2 font-mono-num font-semibold">
                            <span className="text-[var(--text-primary)]">{review.score.toFixed(1)}/10</span>
                            <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                            <span
                              className={
                                review.verdict === 'fresh'
                                  ? 'text-[var(--accent-fresh)]'
                                  : 'text-[var(--accent-rotten)]'
                              }
                            >
                              {review.verdict === 'fresh' ? 'Fresh' : 'Rotten'}
                            </span>
                          </div>
                        </div>

                        {/* Review Content or Spoiler Mask */}
                        {isSpoilerHidden ? (
                          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] p-4">
                            <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
                              <EyeOff className="h-4 w-4 text-[var(--accent-primary)]" />
                              <span>This review contains plot spoilers for {movie.title}.</span>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setRevealedSpoilers((prev) => ({ ...prev, [review.id]: true }))
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-primary)] cursor-pointer"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span>Reveal Review</span>
                            </button>
                          </div>
                        ) : (
                          <div className="space-y-2">
                            <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">
                              {review.headline}
                            </h3>
                            <p className="text-[15px] leading-relaxed text-[var(--text-primary)]/90 max-w-prose">
                              {review.body}
                            </p>
                            {review.vibeTags.length > 0 && (
                              <div className="text-xs text-[var(--text-muted)] pt-1">
                                Vibes: {review.vibeTags.join(' · ')}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Actions: Helpful & Reply */}
                        <div className="flex items-center gap-4 pt-1 text-xs">
                          <button
                            type="button"
                            onClick={() => onUpvoteReview(review.id)}
                            className="inline-flex items-center gap-1.5 text-[var(--text-muted)] hover:text-[var(--accent-primary)] transition-colors cursor-pointer"
                          >
                            <ThumbsUp className="h-3.5 w-3.5" />
                            <span>Helpful ({review.helpfulCount})</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setExpandedReplyBox((cur) => (cur === review.id ? null : review.id))
                            }
                            className="inline-flex items-center gap-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                          >
                            <MessageSquare className="h-3.5 w-3.5" />
                            <span>Reply ({replies.length})</span>
                          </button>
                        </div>

                        {/* Threaded Replies */}
                        {(replies.length > 0 || expandedReplyBox === review.id) && (
                          <div className="space-y-3 border-t border-[var(--border-hairline)] pt-4 pl-4 sm:pl-6">
                            {replies.map((rep) => (
                              <div
                                key={rep.id}
                                className="rounded-xl bg-[var(--bg-canvas)]/70 border border-[var(--border-hairline)] p-3.5 space-y-1.5"
                              >
                                <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                                  <span className="font-semibold text-[var(--text-primary)]">
                                    {rep.authorName}
                                  </span>
                                  <span>{formatRelativeTime(rep.createdAt)}</span>
                                </div>
                                <p className="text-sm text-[var(--text-primary)]/90 leading-relaxed">
                                  {rep.text}
                                </p>
                                <button
                                  type="button"
                                  onClick={() => onUpvoteReply(rep.id)}
                                  className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)] hover:text-[var(--accent-primary)] cursor-pointer"
                                >
                                  <ThumbsUp className="h-3 w-3" />
                                  <span>{rep.helpfulCount}</span>
                                </button>
                              </div>
                            ))}

                            {expandedReplyBox === review.id && (
                              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                                <input
                                  type="text"
                                  value={replyAuthor}
                                  onChange={(e) => setReplyAuthor(e.target.value)}
                                  placeholder="Your name"
                                  className="sm:w-36 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                                />
                                <input
                                  type="text"
                                  value={replyText}
                                  onChange={(e) => setReplyText(e.target.value)}
                                  placeholder="Add your reply to this thread..."
                                  className="flex-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleSendReply(review.id)}
                                  className="rounded-lg bg-[var(--accent-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-primary-hover)] cursor-pointer"
                                >
                                  Post Reply
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </motion.div>
          ) : (
            <motion.div
              key="watchroom-tab"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
              className="space-y-6"
            >
              {!spoilerRoomUnlocked ? (
                <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-8 sm:p-10 text-center space-y-4">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--accent-primary)]/10 text-[var(--accent-primary)]">
                    <Lock className="h-6 w-6" />
                  </div>
                  <div className="space-y-1.5 max-w-md mx-auto">
                    <h3 className="font-display text-xl font-bold text-[var(--text-primary)]">
                      {movie.title} Spoiler Watch Room
                    </h3>
                    <p className="text-sm text-[var(--text-muted)]">
                      {stats.roomCount} active post-watch messages discussing endings, twists, and favorite scenes. Spoilers are completely unmasked inside.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSpoilerRoomUnlocked(true)}
                    className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--accent-primary-hover)] transition-colors cursor-pointer"
                  >
                    <Unlock className="h-4 w-4" />
                    <span>I’ve Watched It — Enter Spoiler Room</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-5">
                  {/* Topic Filter Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[var(--bg-surface-muted)] p-1">
                      {TOPICS.map((topic) => (
                        <button
                          key={topic}
                          type="button"
                          onClick={() => setRoomTopicFilter(topic)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                            roomTopicFilter === topic
                              ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold'
                              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {topic}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Watch Room Composer */}
                  <form
                    onSubmit={handleSendRoomPost}
                    className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-3"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        value={roomAuthor}
                        onChange={(e) => setRoomAuthor(e.target.value)}
                        placeholder="Your name (e.g. Alex Kim)"
                        className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                      />
                      <select
                        value={roomTopicPost}
                        onChange={(e) => setRoomTopicPost(e.target.value as WatchRoomTopic)}
                        className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                      >
                        <option value="General Chat">Topic: General Chat</option>
                        <option value="Ending Explained">Topic: Ending Explained</option>
                        <option value="Favorite Scene">Topic: Favorite Scene</option>
                        <option value="Hot Take">Topic: Hot Take</option>
                      </select>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={roomMessage}
                        onChange={(e) => setRoomMessage(e.target.value)}
                        placeholder={`Drop a spoiler-free-to-filter thought on ${movie.title}...`}
                        className="flex-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="rounded-lg bg-[var(--accent-primary)] px-5 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[var(--accent-primary-hover)] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Send to Room
                      </button>
                    </div>
                  </form>

                  {/* Watch Room Thread Stream */}
                  {topLevelRoomMessages.length === 0 ? (
                    <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--text-muted)]">
                      No messages in this topic yet. Start the {movie.title} discussion above.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {topLevelRoomMessages.map((msg) => {
                        const childReplies = store.watchRoomMessages.filter(
                          (m) => m.parentId === msg.id
                        );
                        return (
                          <div
                            key={msg.id}
                            className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-3"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-[var(--text-primary)]">
                                  {msg.authorName}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="font-medium text-[var(--accent-primary)]">
                                  {msg.topic}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{formatRelativeTime(msg.createdAt)}</span>
                              </div>
                            </div>

                            <p className="text-[15px] leading-relaxed text-[var(--text-primary)] max-w-prose">
                              {msg.message}
                            </p>

                            <div className="flex items-center gap-4 text-xs">
                              <button
                                type="button"
                                onClick={() => onUpvoteWatchRoom(msg.id)}
                                className="inline-flex items-center gap-1.5 text-[var(--text-muted)] hover:text-[var(--accent-primary)] cursor-pointer"
                              >
                                <ThumbsUp className="h-3.5 w-3.5" />
                                <span>Upvote ({msg.upvotes})</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setReplyingRoomId((cur) => (cur === msg.id ? null : msg.id))
                                }
                                className="inline-flex items-center gap-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                              >
                                <MessageSquare className="h-3.5 w-3.5" />
                                <span>Reply ({childReplies.length})</span>
                              </button>
                            </div>

                            {(childReplies.length > 0 || replyingRoomId === msg.id) && (
                              <div className="space-y-2.5 border-t border-[var(--border-hairline)] pt-3 pl-4 sm:pl-6">
                                {childReplies.map((child) => (
                                  <div
                                    key={child.id}
                                    className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 p-3 space-y-1"
                                  >
                                    <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                                      <span className="font-semibold text-[var(--text-primary)]">
                                        {child.authorName}
                                      </span>
                                      <span>{formatRelativeTime(child.createdAt)}</span>
                                    </div>
                                    <p className="text-sm text-[var(--text-primary)]/90">
                                      {child.message}
                                    </p>
                                  </div>
                                ))}

                                {replyingRoomId === msg.id && (
                                  <div className="flex flex-col sm:flex-row gap-2">
                                    <input
                                      type="text"
                                      value={roomReplyText}
                                      onChange={(e) => setRoomReplyText(e.target.value)}
                                      placeholder="Reply inside Watch Room..."
                                      className="flex-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => handleSendRoomReply(msg.id, msg.topic)}
                                      className="rounded-lg bg-[var(--accent-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-primary-hover)] cursor-pointer"
                                    >
                                      Send Reply
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      <TrailerModal
        open={trailerOpen}
        movie={movie}
        onClose={() => setTrailerOpen(false)}
      />
    </motion.div>
  );
}
