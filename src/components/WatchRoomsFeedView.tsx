import { useMemo, useState } from 'react';
import { ArrowRight, Lock, MessageSquare, ThumbsUp } from 'lucide-react';
import { motion } from 'motion/react';
import { CinemaStore } from '../types/cinema';
import {
  computeMovieStats,
  formatRelativeTime,
  getFunnyMovieVerdict,
  IOS_MAGNIFY_SPRING,
  IOS_SPRING,
  VIEW_TRANSITION,
} from '../utils/cinemaHelpers';
import { MoviePoster } from './MoviePoster';

interface WatchRoomsFeedViewProps {
  store: CinemaStore;
  onSelectMovie: (movieId: string) => void;
}

export function WatchRoomsFeedView({ store, onSelectMovie }: WatchRoomsFeedViewProps) {
  const [feedFilter, setFeedFilter] = useState<'all' | 'rooms' | 'fresh' | 'rotten'>('all');
  const [sortBy, setSortBy] = useState<'latest' | 'helpful' | 'score'>('latest');

  const activeRooms = useMemo(() => {
    return store.movies
      .map((movie) => {
        const stats = computeMovieStats(movie, store);
        const latestMessage = [...store.watchRoomMessages]
          .filter((m) => m.movieId === movie.id)
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];
        return { movie, stats, latestMessage };
      })
      .filter((entry) => entry.stats.roomCount > 0)
      .sort((a, b) => b.stats.roomCount - a.stats.roomCount);
  }, [store]);

  const recentReviews = useMemo(() => {
    return [...store.reviews]
      .filter((r) => {
        if (feedFilter === 'fresh') return r.verdict === 'fresh';
        if (feedFilter === 'rotten') return r.verdict === 'rotten';
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'helpful') return b.helpfulCount - a.helpfulCount;
        if (sortBy === 'score') return b.score - a.score;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
  }, [store.reviews, feedFilter, sortBy]);

  return (
    <motion.div {...VIEW_TRANSITION} className="mx-auto max-w-6xl px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-5">
        <div className="space-y-1">
          <p className="text-xs font-mono-num text-[var(--text-muted)]">
            {store.watchRoomMessages.length} Room Notes · {store.reviews.length} Reviews
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[var(--text-primary)]">
            Watch Rooms & Discussions
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            aria-label="Sort discussions"
            className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          >
            <option value="latest">Sort: Latest</option>
            <option value="helpful">Sort: Most Helpful</option>
            <option value="score">Sort: Highest Score</option>
          </select>

          <div className="inline-flex items-center gap-1 rounded-xl bg-[var(--bg-surface-muted)] p-1">
            {(['all', 'rooms', 'fresh', 'rotten'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFeedFilter(tab)}
                className={`relative rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  feedFilter === tab
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {feedFilter === tab && (
                  <motion.span
                    layoutId="feed-filter-bg"
                    transition={IOS_SPRING}
                    className="absolute inset-0 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)]"
                  />
                )}
                <span className="relative z-10 capitalize">
                  {tab === 'all' ? 'All Activity' : tab === 'rooms' ? 'Watch Rooms' : `${tab} Takes`}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Active Spoiler Watch Rooms Directory */}
      {(feedFilter === 'all' || feedFilter === 'rooms') && (
        <section className="space-y-4">
          <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
            Active Spoiler Watch Rooms
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {activeRooms.map(({ movie, stats, latestMessage }) => (
              <motion.button
                key={movie.id}
                type="button"
                whileHover={{ scale: 1.025, y: -3 }}
                whileTap={{ scale: 0.985 }}
                transition={IOS_MAGNIFY_SPRING}
                onClick={() => onSelectMovie(movie.id)}
                className="flex flex-col justify-between rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 text-left hover:border-[var(--accent-primary)] hover:shadow-lg transition-colors space-y-3 cursor-pointer"
              >
                <div className="flex items-center gap-3.5">
                  <MoviePoster movie={movie} size="sm" className="h-16 w-12 rounded-md shrink-0" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-mono-num text-[var(--accent-primary)]">
                      <Lock className="h-3 w-3" />
                      <span>{stats.roomCount} spoiler threads</span>
                    </div>
                    <h3 className="font-display text-base font-bold text-[var(--text-primary)] truncate mt-0.5">
                      {movie.title}
                    </h3>
                    <div className="text-xs font-mono-num text-[var(--text-muted)]">
                      {movie.year} · Tier {stats.topTier} · {stats.avgScore}/10
                    </div>
                  </div>
                </div>

                {latestMessage && (
                  <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 p-3 text-xs text-[var(--text-muted)]">
                    Latest in <span className="font-semibold text-[var(--text-primary)]">{latestMessage.topic}</span> by{' '}
                    {latestMessage.authorName} · {formatRelativeTime(latestMessage.createdAt)}
                  </div>
                )}

                <div className="flex items-center justify-end gap-1 text-xs font-semibold text-[var(--accent-primary)]">
                  <span>Open Film & Watch Room</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </div>
              </motion.button>
            ))}
          </div>
        </section>
      )}

      {/* Community & Critic Review Stream */}
      {feedFilter !== 'rooms' && (
        <section className="space-y-4">
          <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
            Latest Reviews & Threaded Conversations
          </h2>
          <div className="space-y-3">
            {recentReviews.map((review) => {
              const movie = store.movies.find((m) => m.id === review.movieId);
              if (!movie) return null;
              const replyCount = store.reviewReplies.filter((r) => r.reviewId === review.id).length;
              const verdict = getFunnyMovieVerdict(review.score);

              return (
                <motion.article
                  key={review.id}
                  whileHover={{ scale: 1.012, y: -2 }}
                  whileTap={{ scale: 0.99 }}
                  transition={IOS_MAGNIFY_SPRING}
                  onClick={() => onSelectMovie(movie.id)}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 hover:border-[var(--accent-primary)]/50 hover:shadow-md cursor-pointer transition-colors"
                >
                  <div className="flex items-start gap-4 min-w-0">
                    <MoviePoster
                      movie={movie}
                      size="sm"
                      className="h-20 w-14 rounded-lg shrink-0"
                    />
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                        <span className="font-semibold text-[var(--text-primary)]">{movie.title}</span>
                        <span aria-hidden="true">·</span>
                        <span>{review.authorName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num">{review.score.toFixed(1)}/10</span>
                        <span aria-hidden="true">·</span>
                        <span className={`font-bold px-2 py-0.5 rounded-md ${verdict.highlightClass}`}>
                          {verdict.label}
                        </span>
                      </div>

                      <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                        {review.headline}
                      </h3>

                      <p className="text-sm text-[var(--text-muted)] line-clamp-2 max-w-prose">
                        {review.hasSpoilers
                          ? 'Spoiler-flagged review — click to open dossier and reveal safely.'
                          : review.body}
                      </p>

                      <div className="flex items-center gap-4 text-xs text-[var(--text-muted)] pt-1">
                        <span className="inline-flex items-center gap-1">
                          <ThumbsUp className="h-3.5 w-3.5" />
                          {review.helpfulCount} Helpful
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MessageSquare className="h-3.5 w-3.5" />
                          {replyCount} Replies
                        </span>
                        <span>{formatRelativeTime(review.createdAt)}</span>
                      </div>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </div>
        </section>
      )}
    </motion.div>
  );
}
