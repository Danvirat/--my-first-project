import { useMemo, useState } from 'react';
import {
  LayoutGrid,
  List,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Star,
  ThumbsUp,
} from 'lucide-react';
import { motion } from 'motion/react';
import { Celebrity, CinemaStore } from '../types/cinema';
import {
  CINEMA_LANGUAGES,
  computeCelebrityMetrics,
  getFunnyCelebVerdict,
  IOS_MAGNIFY_SPRING,
  IOS_SPRING,
  VIEW_TRANSITION,
} from '../utils/cinemaHelpers';
import { CelebrityAvatar } from './MoviePoster';

interface CelebritiesViewProps {
  store: CinemaStore;
  onSelectCelebrity: (celebrityId: string) => void;
  onVoteCelebrity: (celebrityId: string, starRating?: number, funnyTag?: string) => Promise<void>;
  onLookupCelebrity: (name: string) => Promise<void>;
}

type CelebSortMode = 'rating' | 'language' | 'votes' | 'name';

export function CelebritiesView({
  store,
  onSelectCelebrity,
  onVoteCelebrity,
  onLookupCelebrity,
}: CelebritiesViewProps) {
  const [roleFilter, setRoleFilter] = useState<'All' | 'Actor' | 'Actress' | 'Director'>('All');
  const [langFilter, setLangFilter] = useState<string>('All Languages');
  const [sortMode, setSortMode] = useState<CelebSortMode>('language');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [query, setQuery] = useState('');
  const [lookupName, setLookupName] = useState('');
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [justRated, setJustRated] = useState<Record<string, number>>({});

  const filteredCelebrities = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = store.celebrities
      .map((celeb) => ({
        celeb,
        metrics: computeCelebrityMetrics(celeb),
      }))
      .filter(({ celeb }) => {
        if (roleFilter !== 'All' && celeb.primaryRole !== roleFilter) return false;
        if (langFilter !== 'All Languages' && celeb.language !== langFilter) return false;
        if (!q) return true;
        return (
          celeb.name.toLowerCase().includes(q) ||
          celeb.knownFor.toLowerCase().includes(q) ||
          celeb.language.toLowerCase().includes(q)
        );
      });

    list.sort((a, b) => {
      if (sortMode === 'language') {
        const langCmp = a.celeb.language.localeCompare(b.celeb.language);
        if (langCmp !== 0) return langCmp;
        return b.metrics.avgStar - a.metrics.avgStar;
      }
      if (sortMode === 'votes') {
        return b.celeb.upvotes - a.celeb.upvotes;
      }
      if (sortMode === 'name') {
        return a.celeb.name.localeCompare(b.celeb.name);
      }
      return b.metrics.avgStar - a.metrics.avgStar;
    });

    return list.map((item, idx) => ({ ...item, rank: idx + 1 }));
  }, [store.celebrities, roleFilter, langFilter, sortMode, query]);

  const groupedByLanguage = useMemo(() => {
    if (sortMode !== 'language' || langFilter !== 'All Languages') {
      return null;
    }
    const order = ['Kannada', 'English', 'Hindi', 'Tamil', 'Telugu', 'Malayalam'];
    const map = new Map<string, { celeb: Celebrity; metrics: ReturnType<typeof computeCelebrityMetrics>; rank: number }[]>();
    for (const item of filteredCelebrities) {
      const lang = item.celeb.language || 'Other';
      const arr = map.get(lang) ?? [];
      arr.push(item);
      map.set(lang, arr);
    }
    const orderedKeys = [
      ...order.filter((k) => map.has(k)),
      ...[...map.keys()].filter((k) => !order.includes(k)),
    ];
    return orderedKeys.map((lang) => ({
      language: lang,
      items: (map.get(lang) ?? []).map((entry, idx) => ({ ...entry, rank: idx + 1 })),
    }));
  }, [filteredCelebrities, sortMode, langFilter]);

  async function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = lookupName.trim();
    if (trimmed.length < 2) {
      setLookupError('Enter a star name.');
      return;
    }
    setLookingUp(true);
    setLookupError(null);
    try {
      await onLookupCelebrity(trimmed);
      setLookupName('');
    } catch (err: unknown) {
      setLookupError(err instanceof Error ? err.message : 'Celebrity lookup failed.');
    } finally {
      setLookingUp(false);
    }
  }

  async function handleQuickStar(celebId: string, stars: number) {
    setJustRated((prev) => ({ ...prev, [celebId]: stars }));
    await onVoteCelebrity(celebId, stars);
  }

  function renderCelebrityCard(
    celeb: Celebrity,
    metrics: ReturnType<typeof computeCelebrityMetrics>,
    rank: number
  ) {
    const funnyRankTitle = getFunnyCelebVerdict(metrics.avgStar);
    const activePick = justRated[celeb.id];

    if (viewMode === 'grid') {
      return (
        <motion.div
          key={celeb.id}
          layout
          whileHover={{ scale: 1.03, y: -4 }}
          transition={IOS_MAGNIFY_SPRING}
          onClick={() => onSelectCelebrity(celeb.id)}
          className="group flex flex-col overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] cursor-pointer hover:border-[var(--accent-primary)]/60 will-change-transform"
        >
          <CelebrityAvatar celebrity={celeb} priority={rank <= 8} className="aspect-[4/5] w-full" />
          <div className="p-3.5 space-y-2 flex-1 flex flex-col justify-between">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] font-mono-num text-[var(--text-muted)]">
                <span>#{rank} · {celeb.language}</span>
                <span className="font-bold text-[var(--accent-gold)]">★ {metrics.avgStar}</span>
              </div>
              <h3 className="font-display text-sm font-bold text-[var(--text-primary)] truncate group-hover:text-[var(--accent-primary)]">
                {celeb.name}
              </h3>
              <div className="text-[11px] font-medium text-[var(--accent-primary)] truncate">
                {funnyRankTitle}
              </div>
            </div>
            <div className="flex items-center justify-between border-t border-[var(--border-hairline)] pt-2">
              {[8, 9, 10].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleQuickStar(celeb.id, val);
                  }}
                  className={`rounded px-1.5 py-0.5 font-mono-num text-[10px] font-bold border cursor-pointer ${
                    activePick === val
                      ? 'border-[var(--accent-gold)] bg-[var(--accent-gold)] text-black'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--accent-gold)]'
                  }`}
                >
                  {val}★
                </button>
              ))}
            </div>
          </div>
        </motion.div>
      );
    }

    return (
      <motion.div
        key={celeb.id}
        layout
        whileHover={{ scale: 1.015, y: -2 }}
        transition={IOS_MAGNIFY_SPRING}
        className="group flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 hover:border-[var(--accent-primary)]/50 transition-colors will-change-transform"
      >
        <div
          onClick={() => onSelectCelebrity(celeb.id)}
          className="flex items-center gap-3.5 min-w-0 flex-1 cursor-pointer"
        >
          <span className="w-8 shrink-0 text-center font-mono-num text-lg font-bold text-[var(--text-primary)]">
            #{rank}
          </span>

          <CelebrityAvatar
            celebrity={celeb}
            priority={rank <= 8}
            className="h-16 w-14 shrink-0 rounded-xl border border-[var(--border-hairline)]"
          />

          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
              <span className="font-semibold text-[var(--accent-primary)]">{celeb.primaryRole}</span>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-[var(--text-primary)]">{celeb.language}</span>
            </div>
            <h3 className="font-display text-lg font-bold text-[var(--text-primary)] group-hover:text-[var(--accent-primary)] transition-colors truncate">
              {celeb.name}
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                <Sparkles className="h-3 w-3" />
                {funnyRankTitle}
              </span>
              <span className="text-[11px] text-[var(--text-muted)] truncate max-w-[260px]">
                {celeb.knownFor}
              </span>
            </div>
          </div>
        </div>

        {/* Direct Star Rater + Score + Bio */}
        <div className="flex flex-wrap items-center justify-between md:justify-end gap-3 pl-11 md:pl-0 shrink-0">
          <div className="flex items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-1">
            <span className="text-[10px] font-semibold text-[var(--text-muted)] mr-1">Rate:</span>
            {[6, 7, 8, 9, 10].map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => handleQuickStar(celeb.id, val)}
                className={`rounded-md px-1.5 py-0.5 font-mono-num text-[11px] font-bold transition-colors cursor-pointer ${
                  activePick === val
                    ? 'bg-[var(--accent-gold)] text-black'
                    : 'text-[var(--text-primary)] hover:bg-[var(--accent-gold)]/20'
                }`}
              >
                {val}★
              </button>
            ))}
          </div>

          <div className="text-right font-mono-num min-w-[60px]">
            <div className="flex items-center justify-end gap-1 text-base font-bold text-[var(--text-primary)]">
              <Star className="h-4 w-4 fill-[var(--accent-gold)] text-[var(--accent-gold)]" />
              <span>{metrics.avgStar}</span>
            </div>
            <div className="text-[10px] text-[var(--text-muted)]">{metrics.voteCount} votes</div>
          </div>

          <motion.button
            type="button"
            whileHover={{ scale: 1.07 }}
            whileTap={{ scale: 0.94 }}
            transition={IOS_MAGNIFY_SPRING}
            onClick={() => onVoteCelebrity(celeb.id)}
            aria-label={`Upvote ${celeb.name}`}
            className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-primary)] cursor-pointer"
          >
            <ThumbsUp className="h-3.5 w-3.5" />
            <span className="font-mono-num">{celeb.upvotes}</span>
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ scale: 1.06 }}
            whileTap={{ scale: 0.95 }}
            transition={IOS_MAGNIFY_SPRING}
            onClick={() => onSelectCelebrity(celeb.id)}
            className="rounded-xl bg-[var(--accent-primary)] px-3 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-primary-hover)] cursor-pointer"
          >
            Bio & Tags
          </motion.button>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div {...VIEW_TRANSITION} className="mx-auto max-w-6xl px-4 sm:px-6 py-7 space-y-6">
      {/* Compact Header + Lookup */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-5">
        <div className="flex items-center gap-3">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[var(--text-primary)]">
            Actors, Actresses & Directors
          </h1>
          <span className="text-xs font-mono-num text-[var(--text-muted)]">
            ({filteredCelebrities.length})
          </span>
        </div>

        <form onSubmit={handleLookup} className="flex w-full lg:max-w-md items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={lookupName}
              onChange={(e) => setLookupName(e.target.value)}
              placeholder="Lookup any star (e.g. Suriya, Mohan, Radhika)..."
              className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] pl-9 pr-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>
          <motion.button
            type="submit"
            disabled={lookingUp}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.96 }}
            transition={IOS_MAGNIFY_SPRING}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[var(--accent-primary-hover)] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {lookingUp ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            <span>{lookingUp ? 'Fetching...' : 'Add Star'}</span>
          </motion.button>
        </form>
      </div>

      {lookupError && (
        <p className="text-xs font-medium text-[var(--accent-rotten)]">{lookupError}</p>
      )}

      {/* Role + Sort + Language Controls */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-[var(--bg-surface-muted)] p-1">
            {(['All', 'Actor', 'Actress', 'Director'] as const).map((role) => (
              <button
                key={role}
                type="button"
                onClick={() => setRoleFilter(role)}
                className={`relative rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  roleFilter === role
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {roleFilter === role && (
                  <motion.span
                    layoutId="celeb-role-bg"
                    transition={IOS_SPRING}
                    className="absolute inset-0 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)]"
                  />
                )}
                <span className="relative z-10">
                  {role === 'All' ? 'All' : role === 'Actress' ? 'Actresses' : `${role}s`}
                </span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter name or film..."
              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
            <select
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as CelebSortMode)}
              aria-label="Sort stars"
              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs sm:text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            >
              <option value="language">Sort: Group by Language</option>
              <option value="rating">Sort: Highest Rated</option>
              <option value="votes">Sort: Most Voted</option>
              <option value="name">Sort: Name (A → Z)</option>
            </select>

            <div className="inline-flex items-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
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
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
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
        </div>

        {/* Language Dock */}
        <div className="flex flex-wrap items-center gap-1.5">
          {CINEMA_LANGUAGES.map((lang) => {
            const active = langFilter === lang;
            return (
              <motion.button
                key={lang}
                type="button"
                whileHover={{ scale: 1.07 }}
                whileTap={{ scale: 0.95 }}
                transition={IOS_MAGNIFY_SPRING}
                onClick={() => setLangFilter(lang)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold border cursor-pointer ${
                  active
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent-primary)]/60'
                }`}
              >
                {lang}
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* Grouped by Language OR Flat Sorted List / Grid */}
      {groupedByLanguage ? (
        <div className="space-y-7">
          {groupedByLanguage.map((group) => (
            <section key={group.language} className="space-y-3">
              <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-2">
                <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                  {group.language} Stars
                </h2>
                <span className="text-xs font-mono-num text-[var(--text-muted)]">
                  {group.items.length} stars
                </span>
              </div>
              <div
                className={
                  viewMode === 'grid'
                    ? 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4'
                    : 'space-y-2.5'
                }
              >
                {group.items.map(({ celeb, metrics, rank }) =>
                  renderCelebrityCard(celeb, metrics, rank)
                )}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div
          className={
            viewMode === 'grid'
              ? 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4'
              : 'space-y-2.5'
          }
        >
          {filteredCelebrities.map(({ celeb, metrics, rank }) =>
            renderCelebrityCard(celeb, metrics, rank)
          )}
        </div>
      )}
    </motion.div>
  );
}
