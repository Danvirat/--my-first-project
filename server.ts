import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';
import { loadStore, saveStore, refreshDailyRankings, PICKS_BY_LANGUAGE } from './server/store';
import {
  fetchAndCacheMedia,
  fetchOfficialTrailerId,
  fetchOriginalCelebrityPortrait,
  fetchOriginalMoviePoster,
  hydrateMissingMedia,
} from './server/mediaFetcher';
import {
  GeminiMovieSearchResult,
  Movie,
  Review,
  ReviewReply,
  SuperheroUniverse,
  TierGrade,
  Verdict,
  WatchRoomMessage,
  WatchRoomTopic,
} from './src/types/cinema';

const PORT = Number(process.env.PORT) || 3000;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const FALLBACK_PALETTES = ['#7F1D1D', '#1E3A5F', '#14532D', '#581C87', '#78350F', '#312E81'];

function pickPalette(seed: string): string {
  let sum = 0;
  for (let i = 0; i < seed.length; i += 1) {
    sum += seed.charCodeAt(i);
  }
  return FALLBACK_PALETTES[sum % FALLBACK_PALETTES.length];
}

function sanitizeUniverse(value: unknown, isSuperhero: boolean): SuperheroUniverse | null {
  if (!isSuperhero) return null;
  if (value === 'MCU' || value === 'DC' || value === 'Animated & Indie') {
    return value;
  }
  return 'Animated & Indie';
}

function parseGeminiJson<T>(rawText: string | undefined, fallback: T): T {
  const cleaned = (rawText ?? '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  if (!cleaned) return fallback;
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const arrayMatch = cleaned.match(/\[[\s\S]*\]/);
    if (arrayMatch) {
      try {
        return JSON.parse(arrayMatch[0]) as T;
      } catch {
        // continue
      }
    }
    const objMatch = cleaned.match(/\{[\s\S]*\}/);
    if (objMatch) {
      try {
        return JSON.parse(objMatch[0]) as T;
      } catch {
        // continue
      }
    }
    return fallback;
  }
}

function isAllowedMediaHost(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    return (
      parsed.hostname === 'upload.wikimedia.org' ||
      parsed.hostname === 'thumb.wikimedia.org' ||
      parsed.hostname.endsWith('.wikimedia.org')
    );
  } catch {
    return false;
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  const httpServer = http.createServer(app);

  // Kick off background hydration & local cache pre-warming immediately on boot
  hydrateMissingMedia(loadStore(), saveStore).catch((err) => {
    console.warn('Initial media hydration warning:', err);
  });

  // Automatically refresh movie columns & daily picks every 20 minutes
  const TWENTY_MINUTES_MS = 20 * 60 * 1000;
  setInterval(() => {
    const store = loadStore();
    refreshDailyRankings(store, true);
    saveStore(store);
  }, TWENTY_MINUTES_MS);

  // Cached image proxy for Wikimedia original posters & actor/actress portraits
  app.get('/api/media/proxy', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    if (!rawUrl || !isAllowedMediaHost(rawUrl)) {
      return res.status(400).send('Invalid media URL.');
    }

    const cached = await fetchAndCacheMedia(rawUrl);
    if (!cached) {
      return res.status(502).send('Upstream media unavailable.');
    }
    res.setHeader('Content-Type', cached.contentType);
    res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
    return res.send(cached.buffer);
  });

  // Fetch & cache official YouTube trailer ID for any movie
  app.get('/api/movies/:id/trailer', async (req, res) => {
    const store = loadStore();
    const movie = store.movies.find((m) => m.id === req.params.id);
    if (!movie) {
      return res.status(404).json({ error: 'Movie not found.' });
    }
    if (movie.trailerYoutubeId) {
      return res.json({ youtubeId: movie.trailerYoutubeId, title: movie.title, year: movie.year });
    }
    const youtubeId = await fetchOfficialTrailerId(movie.title, movie.year, movie.language);
    if (youtubeId) {
      movie.trailerYoutubeId = youtubeId;
      saveStore(store);
    }
    return res.json({ youtubeId, title: movie.title, year: movie.year });
  });

  // In-memory cache & route for Coming Soon official teasers/trailers
  const teaserCache = new Map<string, string | null>();
  app.get('/api/trailers/search', async (req, res) => {
    const title = typeof req.query.title === 'string' ? req.query.title.trim() : '';
    const yearRaw = Number(req.query.year);
    const year = Number.isFinite(yearRaw) && yearRaw > 1900 ? Math.floor(yearRaw) : new Date().getFullYear();
    const language = typeof req.query.language === 'string' ? req.query.language.trim() : 'English';
    const isTeaser = req.query.kind === 'teaser';

    if (!title || title.length < 2) {
      return res.status(400).json({ error: 'Movie title is required.' });
    }

    const cacheKey = `${title.toLowerCase()}|${year}|${language.toLowerCase()}|${isTeaser ? 'teaser' : 'trailer'}`;
    if (teaserCache.has(cacheKey)) {
      return res.json({ youtubeId: teaserCache.get(cacheKey) ?? null, title, year });
    }

    let youtubeId = await fetchOfficialTrailerId(
      isTeaser ? `${title} official teaser` : title,
      year,
      language
    );
    if (!youtubeId && isTeaser) {
      youtubeId = await fetchOfficialTrailerId(title, year, language);
    }
    if (youtubeId) {
      teaserCache.set(cacheKey, youtubeId);
    }
    return res.json({ youtubeId, title, year });
  });

  // Bootstrap store (auto-refreshes on date rollover or every 20 minutes + ensures media hydrated)
  app.get('/api/bootstrap', async (_req, res) => {
    const store = loadStore();
    const todayKey = new Date().toISOString().slice(0, 10);
    const lastMs = new Date(store.dailyUpdate.lastUpdatedAt).getTime();
    const expired20Min = Number.isFinite(lastMs) ? Date.now() - lastMs >= TWENTY_MINUTES_MS : false;

    const picksObj = store.dailyUpdate.dailyLanguagePicks ?? {};
    const hasUnderTargetPicks = Object.entries(PICKS_BY_LANGUAGE).some(
      ([lang, target]) => !Array.isArray(picksObj[lang]) || picksObj[lang].length < target
    );

    if (store.dailyUpdate.dateKey !== todayKey || hasUnderTargetPicks || expired20Min) {
      refreshDailyRankings(store, store.dailyUpdate.dateKey !== todayKey || expired20Min);
      saveStore(store);
    }

    // Wait briefly (up to 4.5s) if initial hydration is still finishing
    await Promise.race([
      hydrateMissingMedia(store, saveStore),
      new Promise((resolve) => setTimeout(resolve, 4500)),
    ]);

    res.json({ store });
  });

  // Update Critic Studio profile
  app.put('/api/critic-profile', (req, res) => {
    const store = loadStore();
    const { displayName, handle, bio, favoriteDecade } = req.body ?? {};
    if (typeof displayName !== 'string' || !displayName.trim()) {
      return res.status(400).json({ error: 'Display name is required.' });
    }
    store.criticProfile = {
      displayName: displayName.trim().slice(0, 60),
      handle:
        typeof handle === 'string' && handle.trim()
          ? (handle.trim().startsWith('@') ? handle.trim() : `@${handle.trim()}`).slice(0, 40)
          : store.criticProfile.handle,
      bio: typeof bio === 'string' ? bio.trim().slice(0, 280) : store.criticProfile.bio,
      favoriteDecade:
        typeof favoriteDecade === 'string' && favoriteDecade.trim()
          ? favoriteDecade.trim()
          : store.criticProfile.favoriteDecade,
    };
    saveStore(store);
    return res.json({ criticProfile: store.criticProfile });
  });

  // Live all-years, all-languages movie search via Gemini
  app.post('/api/movies/search', async (req, res) => {
    const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
    if (!query || query.length < 2) {
      return res.status(400).json({ error: 'Enter at least 2 characters to search films.' });
    }

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'Gemini movie search requires a configured GEMINI_API_KEY in Secrets.',
      });
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Find up to 6 real feature films from any decade and any language (English, Kannada, Hindi, Tamil, Telugu, Malayalam, etc.) matching this search query: "${query}". Include release year, primary language, director, top 3 cast names, runtime in minutes, MPAA/certification rating, genres, whether it is a superhero movie, its universe ("MCU", "DC", or "Animated & Indie" if superhero, else empty string ""), and a fun 1-sentence hook.`,
        config: {
          systemInstruction:
            'You are a global multilingual film encyclopedia covering Hollywood, Kannada, Hindi, Tamil, Telugu, Malayalam, and world cinema. Return accurate factual movie metadata only in valid JSON matching the schema.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                year: { type: Type.INTEGER },
                language: { type: Type.STRING },
                director: { type: Type.STRING },
                topCast: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                genres: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                runtime: { type: Type.INTEGER },
                mpaaRating: { type: Type.STRING },
                isSuperhero: { type: Type.BOOLEAN },
                superheroUniverse: { type: Type.STRING },
                shortHook: { type: Type.STRING },
              },
              required: [
                'title',
                'year',
                'language',
                'director',
                'topCast',
                'genres',
                'runtime',
                'mpaaRating',
                'isSuperhero',
                'shortHook',
              ],
            },
          },
        },
      });

      const parsed = parseGeminiJson<GeminiMovieSearchResult[]>(response.text, []);
      const sanitized = (Array.isArray(parsed) ? parsed : [])
        .filter((item) => item && String(item.title ?? '').trim().length > 0)
        .slice(0, 6)
        .map((item) => ({
          title: String(item.title ?? '').trim(),
          year: Number(item.year) || 2020,
          language: String(item.language || 'English').trim(),
          director: String(item.director ?? 'Unknown Director').trim(),
          topCast: Array.isArray(item.topCast) ? item.topCast.slice(0, 4).map(String) : [],
          genres: Array.isArray(item.genres) ? item.genres.slice(0, 3).map(String) : ['Drama'],
          runtime: Number(item.runtime) || 120,
          mpaaRating: String(item.mpaaRating || 'PG-13'),
          isSuperhero: Boolean(item.isSuperhero),
          superheroUniverse: sanitizeUniverse(item.superheroUniverse, Boolean(item.isSuperhero)),
          shortHook: String(item.shortHook ?? ''),
        }));

      return res.json({ results: sanitized });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to search films via Gemini.';
      console.error('Gemini search error:', err);
      return res.status(502).json({ error: message });
    }
  });

  // One-click full dossier import via Gemini + real Wikipedia poster fetch
  app.post('/api/movies/import', async (req, res) => {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const year = Number(req.body?.year) || undefined;
    if (!title) {
      return res.status(400).json({ error: 'Movie title is required to import.' });
    }

    const store = loadStore();
    const existing = store.movies.find(
      (m) => m.title.toLowerCase() === title.toLowerCase() && (!year || m.year === year)
    );
    if (existing) {
      if (!existing.posterUrl) {
        existing.posterUrl = await fetchOriginalMoviePoster(
          existing.title,
          existing.year,
          existing.wikiTitle
        );
        saveStore(store);
      }
      return res.json({ movie: existing, alreadyExisted: true });
    }

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'Gemini movie import requires a configured GEMINI_API_KEY in Secrets.',
      });
    }

    try {
      const [geminiRes, posterUrl, trailerYoutubeId] = await Promise.all([
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Provide a complete, factual film dossier for "${title}"${year ? ` (${year})` : ''}. Include exact English/official title, release year, director, writers, top 5 cast members with exact character names, country, primary language (e.g., English, Kannada, Hindi, Tamil, Telugu, Malayalam), runtime in minutes, MPAA/certification rating, up to 3 genres, whether it is a superhero film and its universe ("MCU", "DC", "Animated & Indie", or null), a concise 2-sentence spoiler-free synopsis, 1 production trivia fact, worldwide box office string, a realistic 1-10 consensus baseline score, and 2 sharp Critic Desk reviews (each with criticName, outletHandle, score, headline, and 1-sentence take).`,
          config: {
            systemInstruction:
              'You are a meticulous global IMDb-style film archivist covering Hollywood and Indian regional cinema. Return factual metadata strictly matching the JSON schema.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                year: { type: Type.INTEGER },
                director: { type: Type.STRING },
                writers: { type: Type.ARRAY, items: { type: Type.STRING } },
                cast: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      name: { type: Type.STRING },
                      role: { type: Type.STRING },
                    },
                    required: ['name', 'role'],
                  },
                },
                country: { type: Type.STRING },
                language: { type: Type.STRING },
                runtime: { type: Type.INTEGER },
                mpaaRating: { type: Type.STRING },
                genres: { type: Type.ARRAY, items: { type: Type.STRING } },
                isSuperhero: { type: Type.BOOLEAN },
                superheroUniverse: { type: Type.STRING },
                synopsis: { type: Type.STRING },
                trivia: { type: Type.STRING },
                boxOffice: { type: Type.STRING },
                imdbBaselineScore: { type: Type.NUMBER },
                criticTakes: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      criticName: { type: Type.STRING },
                      outletHandle: { type: Type.STRING },
                      score: { type: Type.NUMBER },
                      headline: { type: Type.STRING },
                      body: { type: Type.STRING },
                    },
                    required: ['criticName', 'outletHandle', 'score', 'headline', 'body'],
                  },
                },
              },
              required: [
                'title',
                'year',
                'director',
                'writers',
                'cast',
                'country',
                'language',
                'runtime',
                'mpaaRating',
                'genres',
                'isSuperhero',
                'synopsis',
                'trivia',
                'boxOffice',
                'imdbBaselineScore',
              ],
            },
          },
        }),
        fetchOriginalMoviePoster(title, year || 2020),
        fetchOfficialTrailerId(title, year || 2020, 'English'),
      ]);

      const data = parseGeminiJson<Record<string, any>>(geminiRes.text, {});
      const releaseYear = Number(data.year) || year || 2020;
      const decade = `${Math.floor(releaseYear / 10) * 10}s`;
      const movieId = `mov-${slugify(data.title || title)}-${releaseYear}`;

      const finalPoster =
        posterUrl ?? (await fetchOriginalMoviePoster(String(data.title || title), releaseYear));

      const rawCast = Array.isArray(data.cast) ? data.cast.slice(0, 6) : [];
      const linkedCast = await Promise.all(
        rawCast.map(async (member: { name: string; role: string }) => {
          const cleanName = String(member.name).trim();
          const celeb = store.celebrities.find(
            (c) => c.name.toLowerCase() === cleanName.toLowerCase()
          );
          const portraitUrl =
            celeb?.portraitUrl ?? (await fetchOriginalCelebrityPortrait(cleanName));
          return {
            name: cleanName,
            role: String(member.role || 'Featured Role').trim(),
            celebrityId: celeb?.id,
            portraitUrl,
          };
        })
      );

      const newMovie: Movie = {
        id: movieId,
        title: String(data.title || title).trim(),
        year: releaseYear,
        decade,
        director: String(data.director || 'Unknown Director').trim(),
        writers: Array.isArray(data.writers) ? data.writers.slice(0, 3).map(String) : [],
        cast: linkedCast,
        country: String(data.country || 'USA').trim(),
        language: String(data.language || 'English').trim(),
        trailerYoutubeId,
        runtime: Number(data.runtime) || 120,
        mpaaRating: String(data.mpaaRating || 'PG-13').trim(),
        genres: Array.isArray(data.genres) ? data.genres.slice(0, 3).map(String) : ['Drama'],
        isSuperhero: Boolean(data.isSuperhero),
        superheroUniverse: sanitizeUniverse(data.superheroUniverse, Boolean(data.isSuperhero)),
        synopsis: String(data.synopsis || '').trim(),
        trivia: String(data.trivia || '').trim(),
        boxOffice: String(data.boxOffice || 'Theatrical Release').trim(),
        posterUrl: finalPoster,
        accentPalette: pickPalette(data.title || title),
        dailyRank: store.movies.length + 1,
        dailyRankDelta: 1,
        dailyBuzzNote: 'Freshly imported to Popcorn Planetz — rate & open the Watch Room!',
        tierVotes: {
          S: Number(data.imdbBaselineScore) >= 8.5 ? 6 : 2,
          A: 8,
          B: 3,
          C: 0,
          D: 0,
        },
        imdbBaselineScore: Math.min(9.9, Math.max(1.0, Number(data.imdbBaselineScore) || 7.5)),
        source: 'gemini',
        createdAt: new Date().toISOString(),
      };

      store.movies.unshift(newMovie);

      const rawCritics = Array.isArray(data.criticTakes) ? data.criticTakes.slice(0, 2) : [];
      for (let i = 0; i < rawCritics.length; i += 1) {
        const ct = rawCritics[i];
        const s = Math.min(10, Math.max(1, Number(ct.score) || newMovie.imdbBaselineScore));
        store.reviews.unshift({
          id: `rev-critic-${Date.now()}-${i}`,
          movieId: newMovie.id,
          authorType: 'critic',
          authorName: String(ct.criticName || 'Popcorn Desk Critic').trim(),
          authorHandle: String(ct.outletHandle || '@criticdesk').trim(),
          score: Number(s.toFixed(1)),
          verdict: s >= 6 ? 'fresh' : 'rotten',
          vibeTags: ['Critic Desk Pick'],
          headline: String(ct.headline || `${newMovie.title} Critic Take`).trim(),
          body: String(ct.body || '').trim(),
          hasSpoilers: false,
          helpfulCount: 14,
          createdAt: new Date().toISOString(),
        });
      }

      saveStore(store);

      return res.json({ movie: newMovie, alreadyExisted: false });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to import film details.';
      console.error('Gemini import error:', err);
      return res.status(502).json({ error: message });
    }
  });

  // Lookup and add a Celebrity (Actor / Actress / Director) via Gemini + Wikipedia original portrait
  app.post('/api/celebrities/lookup', async (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name || name.length < 2) {
      return res.status(400).json({ error: 'Enter an actor, actress, or director name.' });
    }

    const store = loadStore();
    const existing = store.celebrities.find(
      (c) => c.name.toLowerCase() === name.toLowerCase()
    );
    if (existing) {
      if (!existing.portraitUrl) {
        existing.portraitUrl = await fetchOriginalCelebrityPortrait(
          existing.name,
          existing.wikiTitle
        );
        saveStore(store);
      }
      return res.json({ celebrity: existing, alreadyExisted: true });
    }

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'Gemini celebrity lookup requires a configured GEMINI_API_KEY in Secrets.',
      });
    }

    try {
      const [geminiRes, portraitUrl] = await Promise.all([
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Provide an IMDb-style celebrity dossier for actor, actress, or director "${name}". Include exact name, primaryRole ("Actor", "Actress", "Director", or "Writer"), primary film language (e.g. English, Kannada, Hindi, Tamil, Telugu, Malayalam), knownFor (3 titles separated by " · "), concise 2-sentence bio, birthYear (integer), nationality, awardsSummary, 2 fun fan reaction tags (e.g. "Pure Aura", "Scene Stealer"), and 3 notableCredits with title, year, and role.`,
          config: {
            systemInstruction:
              'You are a global cinema biographer covering Hollywood and Indian regional industries (Kannada, Hindi, Tamil, Telugu, Malayalam). Return accurate factual data strictly matching the JSON schema.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                primaryRole: { type: Type.STRING },
                language: { type: Type.STRING },
                knownFor: { type: Type.STRING },
                bio: { type: Type.STRING },
                birthYear: { type: Type.INTEGER },
                nationality: { type: Type.STRING },
                awardsSummary: { type: Type.STRING },
                funnyTags: { type: Type.ARRAY, items: { type: Type.STRING } },
                notableCredits: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      year: { type: Type.INTEGER },
                      role: { type: Type.STRING },
                    },
                    required: ['title', 'year', 'role'],
                  },
                },
              },
              required: [
                'name',
                'primaryRole',
                'language',
                'knownFor',
                'bio',
                'birthYear',
                'nationality',
                'awardsSummary',
                'notableCredits',
              ],
            },
          },
        }),
        fetchOriginalCelebrityPortrait(name),
      ]);

      const data = parseGeminiJson<Record<string, any>>(geminiRes.text, {});
      const celebName = String(data.name || name).trim();
      const role =
        data.primaryRole === 'Actress' ||
        data.primaryRole === 'Director' ||
        data.primaryRole === 'Writer'
          ? data.primaryRole
          : 'Actor';

      const resolvedPortrait =
        portraitUrl ?? (await fetchOriginalCelebrityPortrait(celebName));

      const newCelebrity = {
        id: `celeb-${slugify(celebName)}`,
        name: celebName,
        primaryRole: role as 'Actor' | 'Actress' | 'Director' | 'Writer',
        language: String(data.language || 'English').trim(),
        portraitUrl: resolvedPortrait,
        knownFor: String(data.knownFor || ''),
        bio: String(data.bio || ''),
        birthYear: Number(data.birthYear) || 1985,
        nationality: String(data.nationality || 'International'),
        awardsSummary: String(data.awardsSummary || 'Acclaimed Filmography'),
        rankDelta: 2,
        upvotes: 24,
        starRatings: [8.8, 9.0],
        funnyTags:
          Array.isArray(data.funnyTags) && data.funnyTags.length > 0
            ? data.funnyTags.slice(0, 3).map(String)
            : ['Scene Stealer', 'Pure Aura'],
        notableCredits: (Array.isArray(data.notableCredits) ? data.notableCredits.slice(0, 4) : []).map(
          (c: { title: string; year: number; role: string }) => {
            const matchedMovie = store.movies.find(
              (m) => m.title.toLowerCase() === String(c.title).trim().toLowerCase()
            );
            return {
              title: String(c.title).trim(),
              year: Number(c.year) || 2020,
              role: String(c.role || role).trim(),
              movieId: matchedMovie?.id,
            };
          }
        ),
      };

      store.celebrities.push(newCelebrity);
      for (const m of store.movies) {
        for (const castItem of m.cast) {
          if (castItem.name.toLowerCase() === celebName.toLowerCase()) {
            castItem.celebrityId = newCelebrity.id;
          }
        }
      }
      saveStore(store);

      return res.json({ celebrity: newCelebrity, alreadyExisted: false });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to look up celebrity.';
      console.error('Gemini celebrity lookup error:', err);
      return res.status(502).json({ error: message });
    }
  });

  // Post a Critic or Community Review
  app.post('/api/reviews', (req, res) => {
    const store = loadStore();
    const {
      movieId,
      authorType,
      authorName,
      authorHandle,
      score,
      verdict,
      vibeTags,
      headline,
      body,
      hasSpoilers,
    } = req.body ?? {};

    const movie = store.movies.find((m) => m.id === movieId);
    if (!movie) {
      return res.status(404).json({ error: 'Selected film was not found.' });
    }

    const numericScore = Number(score);
    if (!Number.isFinite(numericScore) || numericScore < 1 || numericScore > 10) {
      return res.status(400).json({ error: 'Score must be between 1.0 and 10.0.' });
    }
    if (typeof headline !== 'string' || headline.trim().length < 3) {
      return res.status(400).json({ error: 'Please include a short review headline.' });
    }
    if (typeof body !== 'string' || body.trim().length < 8) {
      return res.status(400).json({ error: 'Review body must be at least 8 characters.' });
    }

    const resolvedVerdict: Verdict = verdict === 'rotten' ? 'rotten' : 'fresh';
    const resolvedName =
      typeof authorName === 'string' && authorName.trim()
        ? authorName.trim().slice(0, 60)
        : store.criticProfile.displayName;
    const resolvedHandle =
      typeof authorHandle === 'string' && authorHandle.trim()
        ? (authorHandle.trim().startsWith('@')
            ? authorHandle.trim()
            : `@${authorHandle.trim()}`
          ).slice(0, 40)
        : `@${slugify(resolvedName) || 'viewer'}`;

    const newReview: Review = {
      id: `rev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      movieId: movie.id,
      authorType: authorType === 'critic' ? 'critic' : 'community',
      authorName: resolvedName,
      authorHandle: resolvedHandle,
      score: Number(numericScore.toFixed(1)),
      verdict: resolvedVerdict,
      vibeTags: Array.isArray(vibeTags)
        ? vibeTags.slice(0, 3).map((t) => String(t).trim()).filter(Boolean)
        : [],
      headline: headline.trim().slice(0, 140),
      body: body.trim().slice(0, 1600),
      hasSpoilers: Boolean(hasSpoilers),
      helpfulCount: 1,
      createdAt: new Date().toISOString(),
    };

    store.reviews.unshift(newReview);
    saveStore(store);
    return res.status(201).json({ review: newReview });
  });

  // Update an existing movie rating / review
  app.put('/api/reviews/:id', (req, res) => {
    const store = loadStore();
    const review = store.reviews.find((r) => r.id === req.params.id);
    if (!review) {
      return res.status(404).json({ error: 'Review not found.' });
    }

    const { score, verdict, vibeTags, headline, body, hasSpoilers } = req.body ?? {};
    const numericScore = Number(score);
    if (!Number.isFinite(numericScore) || numericScore < 1 || numericScore > 10) {
      return res.status(400).json({ error: 'Score must be between 1.0 and 10.0.' });
    }
    if (typeof headline === 'string' && headline.trim().length >= 3) {
      review.headline = headline.trim().slice(0, 140);
    }
    if (typeof body === 'string' && body.trim().length >= 8) {
      review.body = body.trim().slice(0, 1600);
    }
    review.score = Number(numericScore.toFixed(1));
    review.verdict = verdict === 'rotten' ? 'rotten' : verdict === 'fresh' ? 'fresh' : review.verdict;
    if (Array.isArray(vibeTags)) {
      review.vibeTags = vibeTags.slice(0, 3).map((t) => String(t).trim()).filter(Boolean);
    }
    if (typeof hasSpoilers === 'boolean') {
      review.hasSpoilers = hasSpoilers;
    }

    saveStore(store);
    return res.json({ review });
  });

  // Upvote review helpfulness
  app.post('/api/reviews/:id/helpful', (req, res) => {
    const store = loadStore();
    const review = store.reviews.find((r) => r.id === req.params.id);
    if (!review) {
      return res.status(404).json({ error: 'Review not found.' });
    }
    review.helpfulCount += 1;
    saveStore(store);
    return res.json({ review });
  });

  // Post a threaded reply to a review
  app.post('/api/replies', (req, res) => {
    const store = loadStore();
    const { movieId, reviewId, authorName, text } = req.body ?? {};
    const review = store.reviews.find((r) => r.id === reviewId && r.movieId === movieId);
    if (!review) {
      return res.status(404).json({ error: 'Parent review not found.' });
    }
    if (typeof text !== 'string' || text.trim().length < 2) {
      return res.status(400).json({ error: 'Reply text cannot be empty.' });
    }

    const newReply: ReviewReply = {
      id: `rep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      movieId: review.movieId,
      reviewId: review.id,
      authorName:
        typeof authorName === 'string' && authorName.trim()
          ? authorName.trim().slice(0, 50)
          : 'Cinema Fan',
      text: text.trim().slice(0, 800),
      helpfulCount: 0,
      createdAt: new Date().toISOString(),
    };

    store.reviewReplies.push(newReply);
    saveStore(store);
    return res.status(201).json({ reply: newReply });
  });

  app.post('/api/replies/:id/helpful', (req, res) => {
    const store = loadStore();
    const reply = store.reviewReplies.find((r) => r.id === req.params.id);
    if (!reply) {
      return res.status(404).json({ error: 'Reply not found.' });
    }
    reply.helpfulCount += 1;
    saveStore(store);
    return res.json({ reply });
  });

  // Post in a movie's Spoiler Watch Room
  app.post('/api/watch-room', (req, res) => {
    const store = loadStore();
    const { movieId, parentId, topic, authorName, message } = req.body ?? {};
    const movie = store.movies.find((m) => m.id === movieId);
    if (!movie) {
      return res.status(404).json({ error: 'Movie not found.' });
    }
    if (typeof message !== 'string' || message.trim().length < 2) {
      return res.status(400).json({ error: 'Please write a message before posting.' });
    }

    const allowedTopics: WatchRoomTopic[] = [
      'General Chat',
      'Ending Explained',
      'Favorite Scene',
      'Hot Take',
    ];
    const resolvedTopic: WatchRoomTopic = allowedTopics.includes(topic) ? topic : 'General Chat';

    const newMsg: WatchRoomMessage = {
      id: `wrm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      movieId: movie.id,
      parentId: typeof parentId === 'string' && parentId.trim() ? parentId.trim() : null,
      topic: resolvedTopic,
      authorName:
        typeof authorName === 'string' && authorName.trim()
          ? authorName.trim().slice(0, 50)
          : 'Theater Member',
      message: message.trim().slice(0, 1000),
      upvotes: 1,
      createdAt: new Date().toISOString(),
    };

    store.watchRoomMessages.push(newMsg);
    saveStore(store);
    return res.status(201).json({ message: newMsg });
  });

  app.post('/api/watch-room/:id/upvote', (req, res) => {
    const store = loadStore();
    const msg = store.watchRoomMessages.find((m) => m.id === req.params.id);
    if (!msg) {
      return res.status(404).json({ error: 'Message not found.' });
    }
    msg.upvotes += 1;
    saveStore(store);
    return res.json({ message: msg });
  });

  // Vote a movie into an S / A / B / C / D Tier
  app.post('/api/movies/:id/tier', (req, res) => {
    const store = loadStore();
    const movie = store.movies.find((m) => m.id === req.params.id);
    if (!movie) {
      return res.status(404).json({ error: 'Movie not found.' });
    }
    const tier = req.body?.tier as TierGrade;
    if (!['S', 'A', 'B', 'C', 'D'].includes(tier)) {
      return res.status(400).json({ error: 'Tier must be S, A, B, C, or D.' });
    }
    movie.tierVotes[tier] = (movie.tierVotes[tier] ?? 0) + 1;
    saveStore(store);
    return res.json({ movie });
  });

  // Automatically discover brand-new classic & modern movies across 5 languages via Gemini (when key exists)
  async function discoverFreshMultilingualPicks(
    store: ReturnType<typeof loadStore>
  ): Promise<Record<string, string[]>> {
    const ai = getGeminiClient();
    if (!ai) return {};

    const existingTitles = new Set(store.movies.map((m) => m.title.toLowerCase()));
    const sampleExclude = store.movies
      .slice(0, 45)
      .map((m) => m.title)
      .join(', ');

    try {
      const geminiPromise = ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Suggest 6 acclaimed, real feature films — 2 in English (#1 priority), 2 in Kannada (#2 priority), and 2 across Hindi, Tamil, or Telugu — that are NOT in this list: [${sampleExclude}]. Mix classic masterpieces (1960s-2000s) and newer gems (2010s-2025). For each film return exact title, release year, language, director, top 3 cast names with roles, runtime in minutes, certification, up to 3 genres, 2-sentence spoiler-free synopsis, 1 short trivia note, baseline score (7.0-9.3), and 1 sharp critic headline + 1-sentence take.`,
        config: {
          systemInstruction:
            'You are a multilingual global cinema curator covering English, Kannada, Hindi, Tamil, and Telugu films across all eras. Only return real, verifiable movies matching the JSON schema.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                year: { type: Type.INTEGER },
                language: { type: Type.STRING },
                director: { type: Type.STRING },
                cast: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      name: { type: Type.STRING },
                      role: { type: Type.STRING },
                    },
                    required: ['name', 'role'],
                  },
                },
                runtime: { type: Type.INTEGER },
                mpaaRating: { type: Type.STRING },
                genres: { type: Type.ARRAY, items: { type: Type.STRING } },
                synopsis: { type: Type.STRING },
                trivia: { type: Type.STRING },
                imdbBaselineScore: { type: Type.NUMBER },
                criticHeadline: { type: Type.STRING },
                criticBody: { type: Type.STRING },
              },
              required: [
                'title',
                'year',
                'language',
                'director',
                'cast',
                'runtime',
                'mpaaRating',
                'genres',
                'synopsis',
                'trivia',
                'imdbBaselineScore',
                'criticHeadline',
                'criticBody',
              ],
            },
          },
        },
      });

      const response = await Promise.race([
        geminiPromise,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 5500)),
      ]);
      if (!response) return {};

      const suggested = parseGeminiJson<Record<string, any>[]>(response.text, []);
      if (!Array.isArray(suggested) || suggested.length === 0) return {};

      const preferredByLang: Record<string, string[]> = {};
      const addedMovies: Movie[] = [];

      for (const item of suggested.slice(0, 6)) {
        const cleanTitle = String(item?.title || '').trim();
        const lang = String(item?.language || '').trim();
        if (!cleanTitle || existingTitles.has(cleanTitle.toLowerCase())) continue;
        if (!['English', 'Kannada', 'Hindi', 'Tamil', 'Telugu'].includes(lang)) continue;

        const year = Number(item.year) || 2015;
        const movieId = `mov-${slugify(cleanTitle)}-${year}`;
        if (store.movies.some((m) => m.id === movieId)) continue;

        existingTitles.add(cleanTitle.toLowerCase());
        const score = Math.min(9.6, Math.max(6.5, Number(item.imdbBaselineScore) || 8.0));
        const rawCast = Array.isArray(item.cast) ? item.cast.slice(0, 4) : [];

        const newMovie: Movie = {
          id: movieId,
          title: cleanTitle,
          year,
          decade: `${Math.floor(year / 10) * 10}s`,
          director: String(item.director || 'Acclaimed Director').trim(),
          writers: [String(item.director || 'Screenplay').trim()],
          cast: rawCast.map((c: { name: string; role: string }) => {
            const cName = String(c.name || '').trim();
            const linked = store.celebrities.find(
              (cel) => cel.name.toLowerCase() === cName.toLowerCase()
            );
            return {
              name: cName,
              role: String(c.role || 'Lead').trim(),
              celebrityId: linked?.id,
              portraitUrl: linked?.portraitUrl ?? null,
            };
          }),
          country: lang === 'English' ? 'USA / UK' : 'India',
          language: lang,
          runtime: Number(item.runtime) || 135,
          mpaaRating: String(item.mpaaRating || 'PG-13').trim(),
          genres: Array.isArray(item.genres) ? item.genres.slice(0, 3).map(String) : ['Drama'],
          isSuperhero: false,
          superheroUniverse: null,
          synopsis: String(item.synopsis || '').trim(),
          trivia: String(item.trivia || '').trim(),
          boxOffice: 'Curated Discovery',
          posterUrl: null,
          accentPalette: pickPalette(cleanTitle),
          dailyRank: store.movies.length + 1,
          dailyRankDelta: 3,
          dailyBuzzNote: String(item.criticHeadline || 'Auto-discovered spotlight pick.'),
          tierVotes: { S: score >= 8.5 ? 24 : 12, A: 18, B: 4, C: 0, D: 0 },
          imdbBaselineScore: score,
          source: 'gemini',
          createdAt: new Date().toISOString(),
        };

        store.movies.unshift(newMovie);
        addedMovies.push(newMovie);
        preferredByLang[lang] = [...(preferredByLang[lang] ?? []), newMovie.id];

        store.reviews.unshift({
          id: `rev-auto-${newMovie.id}`,
          movieId: newMovie.id,
          authorType: 'critic',
          authorName: 'Popcorn Auto-Curator',
          authorHandle: '@popcorncurator',
          score: Number(score.toFixed(1)),
          verdict: score >= 6 ? 'fresh' : 'rotten',
          vibeTags: ['Auto-Discovered', year < 2010 ? 'Classic Gem' : 'Fresh Pick'],
          headline: String(item.criticHeadline || `${cleanTitle} Spotlight`).trim(),
          body: String(item.criticBody || newMovie.synopsis).trim(),
          hasSpoilers: false,
          helpfulCount: 12,
          createdAt: new Date().toISOString(),
        });
      }

      if (addedMovies.length > 0) {
        await Promise.all(
          addedMovies.map(async (m) => {
            m.posterUrl = await fetchOriginalMoviePoster(m.title, m.year);
          })
        );
      }

      return preferredByLang;
    } catch {
      return {};
    }
  }

  // Refresh Daily Movie Update Ranking + rotate multi-language picks + auto-discover new films
  app.post('/api/rankings/daily-refresh', async (_req, res) => {
    const store = loadStore();
    const discoveredByLang = await discoverFreshMultilingualPicks(store);
    refreshDailyRankings(store, true, discoveredByLang);
    saveStore(store);
    return res.json({ movies: store.movies, dailyUpdate: store.dailyUpdate });
  });

  // Vote / rate a Celebrity (Actor / Actress / Director) + funny reaction tag
  app.post('/api/celebrities/:id/vote', (req, res) => {
    const store = loadStore();
    const celeb = store.celebrities.find((c) => c.id === req.params.id);
    if (!celeb) {
      return res.status(404).json({ error: 'Celebrity not found.' });
    }
    const { starRating, funnyTag } = req.body ?? {};
    celeb.upvotes += 1;
    if (typeof starRating === 'number' && starRating >= 1 && starRating <= 10) {
      celeb.starRatings.push(Number(starRating.toFixed(1)));
    }
    if (typeof funnyTag === 'string' && funnyTag.trim()) {
      const cleanTag = funnyTag.trim().slice(0, 32);
      if (!celeb.funnyTags.includes(cleanTag)) {
        celeb.funnyTags = [cleanTag, ...celeb.funnyTags].slice(0, 4);
      }
    }
    saveStore(store);
    return res.json({ celebrity: celeb });
  });

  if (process.env.NODE_ENV !== 'production') {
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        port: PORT,
        hmr: disableHmr ? false : true,
        ws: disableHmr ? false : { server: httpServer },
      },
      appType: 'spa',
    });

    if (disableHmr) {
      app.get('/@vite/client', async (_req, res, next) => {
        try {
          const result = await vite.transformRequest('/@vite/client');
          if (!result?.code) return next();
          const safeCode = result.code
            .replace(
              'transport.connect(createHMRHandler(handleMessage));',
              '/* HMR WebSocket disabled */'
            )
            .replace(
              'setupForwardConsoleHandler(transport, forwardConsole);',
              '/* console forwarding disabled */'
            );
          res.setHeader('Content-Type', 'application/javascript');
          return res.send(safeCode);
        } catch {
          return next();
        }
      });
    }

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Popcorn Planetz server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
