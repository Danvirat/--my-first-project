import { useMemo, useState } from 'react';
import { LayoutGrid, List, MessageSquare, Shield, Star, Trophy } from 'lucide-react';
import { motion } from 'motion/react';
import { CinemaStore, SuperheroUniverse } from '../types/cinema';
import {
  computeMovieStats,
  getFunnyMovieVerdict,
  IOS_MAGNIFY_SPRING,
  IOS_SPRING,
  VIEW_TRANSITION,
} from '../utils/cinemaHelpers';
import { MoviePoster } from './MoviePoster';

interface SuperheroesHubViewProps {
  store: CinemaStore;
  onSelectMovie: (movieId: string) => void;
  onQuickRateMovie?: (movieId: string) => void;
}

const UNIVERSES: ('All Universes' | SuperheroUniverse)[] = [
  'All Universes',
  'MCU',
  'DC',
  'Animated & Indie',
];

export function SuperheroesHubView({
  store,
  onSelectMovie,
  onQuickRateMovie,
}: SuperheroesHubViewProps) {
  const [universeFilter, setUniverseFilter] = useState<'All Universes' | SuperheroUniverse>(
    'All Universes'
  );
  const [sortBy, setSortBy] = useState<'rating' | 'daily' | 'newest' | 'title'>('rating');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const superheroMovies = useMemo(() => {
    return store.movies
      .filter((m) => m.isSuperhero)
      .filter((m) =>
        universeFilter === 'All Universes' ? true : m.superheroUniverse === universeFilter
      )
      .sort((a, b) => {
        if (sortBy === 'daily') return (a.dailyRank ?? 999) - (b.dailyRank ?? 999);
        if (sortBy === 'newest') return b.year - a.year;
        if (sortBy === 'title') return a.title.localeCompare(b.title);
        return computeMovieStats(b, store).avgScore - computeMovieStats(a, store).avgScore;
      });
  }, [store, universeFilter, sortBy]);

  const topHero = superheroMovies[0];
  const topHeroStats = topHero ? computeMovieStats(topHero, store) : null;

  return (
    <motion.div {...VIEW_TRANSITION} className="mx-auto max-w-6xl px-4 sm:px-6 py-7 space-y-6">
      {/* Compact Header Banner */}
      <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--accent-primary)]">
            <Shield className="h-4 w-4" />
            <span>MCU · DC · Animated & Indie</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[var(--text-primary)]">
            Superheroes Hub
          </h1>
        </div>

        {topHero && topHeroStats && (
          <motion.button
            type="button"
            whileHover={{ scale: 1.03, y: -2 }}
            whileTap={{ scale: 0.98 }}
            transition={IOS_MAGNIFY_SPRING}
            onClick={() => onSelectMovie(topHero.id)}
            className="flex items-center gap-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 p-3 text-left hover:border-[var(--accent-primary)] transition-colors shrink-0 cursor-pointer"
          >
            <MoviePoster movie={topHero} size="sm" priority className="h-16 w-12 rounded-lg shrink-0" />
            <div className="space-y-0.5">
              <div className="inline-flex items-center gap-1 text-[11px] font-mono-num text-[var(--accent-gold)] font-semibold">
                <Trophy className="h-3.5 w-3.5" />
                <span>#1 Hero Pick</span>
              </div>
              <div className="font-display text-sm font-bold text-[var(--text-primary)]">
                {topHero.title}
              </div>
              <div className="text-xs font-mono-num text-[var(--text-muted)]">
                ★ {topHeroStats.avgScore} · Tier {topHeroStats.topTier}
              </div>
            </div>
          </motion.button>
        )}
      </section>

      {/* Universe Segmented Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-[var(--bg-surface-muted)] p-1">
          {UNIVERSES.map((uni) => {
            const active = universeFilter === uni;
            return (
              <button
                key={uni}
                type="button"
                onClick={() => setUniverseFilter(uni)}
                className={`relative rounded-lg px-3.5 py-2 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="hero-universe-bg"
                    transition={IOS_SPRING}
                    className="absolute inset-0 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)]"
                  />
                )}
                <span className="relative z-10">{uni}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            aria-label="Sort superhero movies"
            className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          >
            <option value="rating">Sort: Highest Rated</option>
            <option value="daily">Sort: Daily Rank</option>
            <option value="newest">Sort: Release Year</option>
            <option value="title">Sort: Title (A → Z)</option>
          </select>

          <div className="inline-flex items-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5">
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
              <span>Cards</span>
            </button>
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
          </div>
        </div>
      </div>

      {/* Superhero Catalog Grid or List */}
      {superheroMovies.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-10 text-center text-sm text-[var(--text-muted)]">
          No superhero movies in this universe yet.
        </div>
      ) : viewMode === 'list' ? (
        <div className="space-y-3">
          {superheroMovies.map((movie, index) => {
            const stats = computeMovieStats(movie, store);
            const verdict = getFunnyMovieVerdict(stats.avgScore);
            return (
              <motion.article
                key={movie.id}
                layout
                whileHover={{ scale: 1.015, y: -2 }}
                whileTap={{ scale: 0.99 }}
                transition={IOS_MAGNIFY_SPRING}
                onClick={() => onSelectMovie(movie.id)}
                className="group flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5 cursor-pointer hover:border-[var(--accent-primary)]/50"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <span className="w-7 text-center font-mono-num text-sm font-bold text-[var(--text-primary)] shrink-0">
                    #{index + 1}
                  </span>
                  <MoviePoster movie={movie} size="sm" className="h-20 w-14 rounded-lg shrink-0" />
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-mono-num text-[var(--text-muted)]">
                      <span>{movie.superheroUniverse} · {movie.year} · {movie.language}</span>
                      <span className={`font-sans text-[11px] font-bold px-2 py-0.5 rounded-md ${verdict.highlightClass}`}>
                        {verdict.label}
                      </span>
                    </div>
                    <h3 className="font-display text-base font-bold text-[var(--text-primary)] group-hover:text-[var(--accent-primary)] truncate">
                      {movie.title}
                    </h3>
                  </div>
                </div>
                <div className="flex items-center gap-4 pl-10 sm:pl-0 shrink-0 font-mono-num text-xs">
                  <span className="inline-flex items-center gap-1 text-sm font-bold text-[var(--text-primary)]">
                    <Star className="h-3.5 w-3.5 fill-[var(--accent-gold)] text-[var(--accent-gold)]" />
                    {stats.avgScore}
                  </span>
                  <span className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1 font-bold text-[var(--text-primary)]">
                    Tier {stats.topTier}
                  </span>
                </div>
              </motion.article>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {superheroMovies.map((movie, index) => {
            const stats = computeMovieStats(movie, store);
            const verdict = getFunnyMovieVerdict(stats.avgScore);
            return (
              <motion.article
                key={movie.id}
                layout
                whileHover={{ scale: 1.025, y: -4 }}
                whileTap={{ scale: 0.985 }}
                transition={IOS_MAGNIFY_SPRING}
                onClick={() => onSelectMovie(movie.id)}
                className="group flex flex-col overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] cursor-pointer hover:border-[var(--accent-primary)]/50 transition-colors will-change-transform"
              >
                <div className="grid grid-cols-12 items-stretch">
                  <div className="col-span-5">
                    <MoviePoster movie={movie} priority className="h-full min-h-[200px] w-full" />
                  </div>
                  <div className="col-span-7 flex flex-col justify-between p-4 space-y-2.5">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-mono-num text-[var(--text-muted)]">
                        <span>#{index + 1} · {movie.superheroUniverse}</span>
                        <span className="font-bold text-[var(--text-primary)]">Tier {stats.topTier}</span>
                      </div>
                      <h3 className="font-display text-base font-bold text-[var(--text-primary)] group-hover:text-[var(--accent-primary)] transition-colors leading-snug">
                        {movie.title}
                      </h3>
                      <p className="text-xs text-[var(--text-muted)]">
                        {movie.year} · {movie.language}
                      </p>
                      <div className={`inline-block text-[11px] font-bold px-2 py-0.5 rounded-md ${verdict.highlightClass}`}>
                        {verdict.label}
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-[var(--border-hairline)] pt-2.5 text-xs font-mono-num">
                      <span className="inline-flex items-center gap-1 font-bold text-[var(--text-primary)]">
                        <Star className="h-3.5 w-3.5 fill-[var(--accent-gold)] text-[var(--accent-gold)]" />
                        {stats.avgScore}
                      </span>
                      <div className="flex items-center gap-2">
                        {onQuickRateMovie && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onQuickRateMovie(movie.id);
                            }}
                            className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-0.5 font-sans text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] cursor-pointer"
                          >
                            Rate ★
                          </button>
                        )}
                        <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
                          <MessageSquare className="h-3.5 w-3.5" />
                          {stats.roomCount}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>
      )}
    </motion.div>
  );
}
