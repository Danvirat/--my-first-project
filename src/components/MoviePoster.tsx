import { useState } from 'react';
import { Film, User } from 'lucide-react';
import { motion } from 'motion/react';
import { CastMember, Celebrity, Movie } from '../types/cinema';
import { IOS_MAGNIFY_SPRING } from '../utils/cinemaHelpers';

interface MoviePosterProps {
  movie: Movie;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  priority?: boolean;
  magnify?: boolean;
}

export function MoviePoster({
  movie,
  className = '',
  size = 'md',
  priority = false,
  magnify = true,
}: MoviePosterProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  if (movie.posterUrl && !imgFailed) {
    return (
      <motion.div
        whileHover={magnify ? { scale: 1.07 } : undefined}
        whileTap={magnify ? { scale: 0.97 } : undefined}
        transition={IOS_MAGNIFY_SPRING}
        className={`relative overflow-hidden bg-stone-900 select-none will-change-transform ${className}`}
      >
        {!loaded && (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-br from-stone-800 via-stone-900 to-black animate-pulse"
          />
        )}
        <img
          src={movie.posterUrl}
          alt={`${movie.title} (${movie.year}) original poster`}
          referrerPolicy="no-referrer"
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => setImgFailed(true)}
          className={`h-full w-full object-cover transition-opacity duration-300 ease-out ${
            loaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      </motion.div>
    );
  }

  const bgStyle = {
    background: `linear-gradient(155deg, ${movie.accentPalette || '#7F1D1D'} 0%, #16090C 100%)`,
  };

  const titleClasses =
    size === 'sm'
      ? 'text-xs leading-tight'
      : size === 'lg'
        ? 'text-2xl sm:text-3xl leading-tight'
        : 'text-base sm:text-lg leading-snug';

  return (
    <motion.div
      whileHover={magnify ? { scale: 1.07 } : undefined}
      whileTap={magnify ? { scale: 0.97 } : undefined}
      transition={IOS_MAGNIFY_SPRING}
      style={bgStyle}
      className={`relative flex flex-col justify-between overflow-hidden p-3.5 text-[#FFF7EA] select-none will-change-transform ${className}`}
    >
      <div className="pointer-events-none absolute inset-2 border border-[#FFF7EA]/15 rounded-sm" />
      <div className="relative z-10 flex items-center justify-between text-[10px] font-mono-num tracking-wider text-[#FFF7EA]/75">
        <span>{movie.year}</span>
        <span>{movie.language}</span>
      </div>
      <div className="relative z-10 my-auto py-2">
        <div className="mb-1.5 flex items-center gap-1.5 text-[#FBBF24]/90">
          <Film className="h-3.5 w-3.5 shrink-0" />
          <span className="text-[10px] tracking-wide truncate">
            {movie.isSuperhero && movie.superheroUniverse
              ? movie.superheroUniverse
              : movie.genres[0] ?? 'Cinema'}
          </span>
        </div>
        <h4 className={`font-display font-bold text-[#FFF7EA] line-clamp-3 ${titleClasses}`}>
          {movie.title}
        </h4>
      </div>
      <div className="relative z-10 border-t border-[#FFF7EA]/15 pt-2 text-[10px] text-[#FFF7EA]/70 truncate">
        Dir. {movie.director}
      </div>
    </motion.div>
  );
}

interface CelebrityAvatarProps {
  celebrity: Celebrity;
  className?: string;
  priority?: boolean;
}

export function CelebrityAvatar({
  celebrity,
  className = '',
  priority = false,
}: CelebrityAvatarProps) {
  return (
    <PortraitFrame
      name={celebrity.name}
      src={celebrity.portraitUrl}
      className={className}
      priority={priority}
    />
  );
}

export function CastPortrait({
  member,
  linkedCeleb,
  className = '',
}: {
  member: CastMember;
  linkedCeleb?: Celebrity;
  className?: string;
}) {
  return (
    <PortraitFrame
      name={member.name}
      src={linkedCeleb?.portraitUrl ?? member.portraitUrl}
      className={className}
    />
  );
}

function PortraitFrame({
  name,
  src,
  className = '',
  priority = false,
}: {
  name: string;
  src?: string | null;
  className?: string;
  priority?: boolean;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const initials = name
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0])
    .join('');

  if (src && !imgFailed) {
    return (
      <motion.div
        whileHover={{ scale: 1.06 }}
        transition={IOS_MAGNIFY_SPRING}
        className={`relative overflow-hidden bg-stone-900 select-none will-change-transform ${className}`}
      >
        {!loaded && (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-br from-stone-800 via-stone-900 to-black animate-pulse"
          />
        )}
        <img
          src={src}
          alt={`${name} portrait`}
          referrerPolicy="no-referrer"
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => setImgFailed(true)}
          className={`h-full w-full object-cover object-top transition-opacity duration-300 ease-out ${
            loaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      </motion.div>
    );
  }

  return (
    <div
      className={`flex items-center justify-center bg-[var(--bg-surface-muted)] text-[var(--text-primary)] font-display font-bold select-none ${className}`}
    >
      {initials || <User className="h-5 w-5" />}
    </div>
  );
}
