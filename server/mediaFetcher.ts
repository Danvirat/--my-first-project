import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { CinemaStore } from '../src/types/cinema';

const WIKI_UA = 'PopcornPlanetz/1.0 (https://popcornplanetz.local; contact@popcornplanetz.local)';
const CACHE_DIR = path.resolve(process.cwd(), 'data', 'media-cache');
const MEMORY_MEDIA_CACHE = new Map<string, { contentType: string; buffer: Buffer }>();
const MAX_MEMORY_CACHE_ENTRIES = 260;

const WIKI_ACTOR_ALIAS: Record<string, string> = {
  Tabu: 'Tabu_(actress)',
  Nani: 'Nani_(actor)',
  Narain: 'Narain_(actor)',
  Meena: 'Meena_(actress)',
  Kishore: 'Kishore_(actor,_born_1974)',
  Yash: 'Yash_(actor)',
  Vijay: 'Vijay_(actor)',
  'Kiccha Sudeep': 'Sudeep',
  Upendra: 'Upendra_(actor)',
  Darshan: 'Darshan_(Kannada_actor)',
  Ganesh: 'Ganesh_(actor)',
  Ramya: 'Ramya_(actress)',
  Suriya: 'Suriya_(actor)',
  Karthi: 'Karthi',
  'Bob Gunton': 'Bob_Gunton',
};

function normalizeWikiUrl(src: string): string {
  const clean = src.startsWith('//') ? `https:${src}` : src;
  try {
    const u = new URL(clean);
    u.searchParams.delete('utm_source');
    u.searchParams.delete('utm_campaign');
    u.searchParams.delete('utm_content');
    return u.toString();
  } catch {
    return clean;
  }
}

export function toProxyImageUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  if (rawUrl.startsWith('/')) return rawUrl;
  return `/api/media/proxy?url=${encodeURIComponent(rawUrl)}`;
}

function getCacheKey(rawUrl: string): string {
  return crypto.createHash('sha1').update(rawUrl).digest('hex');
}

function setMemoryCache(key: string, value: { contentType: string; buffer: Buffer }) {
  if (MEMORY_MEDIA_CACHE.size >= MAX_MEMORY_CACHE_ENTRIES) {
    const oldest = MEMORY_MEDIA_CACHE.keys().next().value;
    if (oldest) MEMORY_MEDIA_CACHE.delete(oldest);
  }
  MEMORY_MEDIA_CACHE.set(key, value);
}

export async function fetchAndCacheMedia(
  rawUrl: string
): Promise<{ contentType: string; buffer: Buffer } | null> {
  const normalized = normalizeWikiUrl(rawUrl);
  const key = getCacheKey(normalized);

  const memHit = MEMORY_MEDIA_CACHE.get(key);
  if (memHit) return memHit;

  const binPath = path.join(CACHE_DIR, `${key}.bin`);
  const metaPath = path.join(CACHE_DIR, `${key}.json`);
  try {
    if (fs.existsSync(binPath) && fs.existsSync(metaPath)) {
      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8')) as { contentType: string };
      const buffer = fs.readFileSync(binPath);
      const entry = { contentType: meta.contentType || 'image/jpeg', buffer };
      setMemoryCache(key, entry);
      return entry;
    }
  } catch {
    // Ignore corrupt cache read and re-fetch
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const upstream = await fetch(normalized, {
      headers: {
        'User-Agent': WIKI_UA,
        Accept: 'image/webp,image/jpeg,image/png,image/*,*/*;q=0.8',
      },
      signal: controller.signal,
    });
    if (!upstream.ok) return null;
    const contentType = upstream.headers.get('content-type') || 'image/jpeg';
    const buffer = Buffer.from(await upstream.arrayBuffer());
    if (buffer.length === 0) return null;

    const entry = { contentType, buffer };
    setMemoryCache(key, entry);

    try {
      if (!fs.existsSync(CACHE_DIR)) {
        fs.mkdirSync(CACHE_DIR, { recursive: true });
      }
      fs.writeFileSync(binPath, buffer);
      fs.writeFileSync(metaPath, JSON.stringify({ contentType }));
    } catch {
      // Non-fatal disk cache failure
    }
    return entry;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 6000): Promise<any | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': WIKI_UA,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function searchWikiTitle(query: string): Promise<string | null> {
  const url = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
    query
  )}&format=json&srlimit=3`;
  const data = await fetchJsonWithTimeout(url);
  const first = data?.query?.search?.[0];
  return first?.title ? String(first.title).replace(/ /g, '_') : null;
}

function pickHighResSrcsetUrl(srcset: any[]): string | null {
  if (!Array.isArray(srcset) || srcset.length === 0) return null;
  // Pick highest-resolution unscaled original poster from srcset (Full HD / crisp Retina)
  const best = srcset[srcset.length - 1] ?? srcset[0];
  return best?.src ? String(best.src) : null;
}

export async function fetchOriginalMoviePoster(
  title: string,
  year: number,
  wikiTitle?: string
): Promise<string | null> {
  const candidates: string[] = [];
  if (wikiTitle) candidates.push(wikiTitle.replace(/ /g, '_'));
  candidates.push(`${title.replace(/ /g, '_')}_(${year}_film)`);
  candidates.push(`${title.replace(/ /g, '_')}_(film)`);
  candidates.push(title.replace(/ /g, '_'));

  const pickFromMediaList = (mediaJson: any): string | null => {
    const items: any[] = Array.isArray(mediaJson?.items) ? mediaJson.items : [];
    const valid = items.filter((item) => {
      if (item?.type !== 'image') return false;
      const t = String(item?.title || '').toLowerCase();
      if (t.endsWith('.svg') || t.includes('commons-logo') || t.includes('ambox')) return false;
      return item?.section_id === 0 || item?.leadImage === true;
    });
    const chosen =
      valid[0] ??
      items.find(
        (i) => i?.type === 'image' && !String(i?.title || '').toLowerCase().endsWith('.svg')
      );
    if (!chosen) return null;
    const chosenSrc = pickHighResSrcsetUrl(chosen.srcset);
    if (!chosenSrc) return null;
    return toProxyImageUrl(normalizeWikiUrl(chosenSrc));
  };

  for (const candidate of candidates) {
    const media = await fetchJsonWithTimeout(
      `https://en.wikipedia.org/api/rest_v1/page/media-list/${encodeURIComponent(candidate)}`
    );
    const found = pickFromMediaList(media);
    if (found) return found;
  }

  const searched = await searchWikiTitle(`${title} ${year} film`);
  if (searched) {
    const media = await fetchJsonWithTimeout(
      `https://en.wikipedia.org/api/rest_v1/page/media-list/${encodeURIComponent(searched)}`
    );
    const found = pickFromMediaList(media);
    if (found) return found;
  }

  return null;
}

export async function fetchOriginalCelebrityPortrait(
  name: string,
  wikiTitle?: string
): Promise<string | null> {
  const candidates: string[] = [];
  if (wikiTitle) candidates.push(wikiTitle.replace(/ /g, '_'));
  if (WIKI_ACTOR_ALIAS[name]) candidates.push(WIKI_ACTOR_ALIAS[name]);
  candidates.push(name.replace(/ /g, '_'));

  const fetchPageImage = async (lang: 'en' | 'kn', titleSlug: string): Promise<string | null> => {
    const url = `https://${lang}.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(
      titleSlug
    )}&prop=pageimages&piprop=thumbnail|original&pithumbsize=720&redirects=1&format=json`;
    const data = await fetchJsonWithTimeout(url);
    const pages = data?.query?.pages;
    if (!pages) return null;
    const page: any = Object.values(pages)[0];
    const thumb = page?.thumbnail?.source || page?.original?.source;
    if (!thumb || String(thumb).toLowerCase().endsWith('.svg')) return null;
    return toProxyImageUrl(normalizeWikiUrl(String(thumb)));
  };

  const fetchMediaListPortrait = async (titleSlug: string): Promise<string | null> => {
    const media = await fetchJsonWithTimeout(
      `https://en.wikipedia.org/api/rest_v1/page/media-list/${encodeURIComponent(titleSlug)}`
    );
    const items: any[] = Array.isArray(media?.items) ? media.items : [];
    const chosen = items.find(
      (i) =>
        i?.type === 'image' &&
        !String(i?.title || '').toLowerCase().endsWith('.svg') &&
        !String(i?.title || '').toLowerCase().includes('commons-logo')
    );
    const chosenSrc = chosen ? pickHighResSrcsetUrl(chosen.srcset) : null;
    return chosenSrc ? toProxyImageUrl(normalizeWikiUrl(chosenSrc)) : null;
  };

  for (const candidate of candidates) {
    const found = await fetchPageImage('en', candidate);
    if (found) return found;
  }

  for (const candidate of candidates) {
    const found = await fetchMediaListPortrait(candidate);
    if (found) return found;
  }

  const searched = await searchWikiTitle(`${name} actor`);
  if (searched) {
    const found = (await fetchPageImage('en', searched)) ?? (await fetchMediaListPortrait(searched));
    if (found) return found;
  }

  // Kannada Wikipedia fallback for Kannada regional cast
  const knSearch = await fetchJsonWithTimeout(
    `https://kn.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      name
    )}&format=json&srlimit=2`
  );
  const knTitle = knSearch?.query?.search?.[0]?.title;
  if (knTitle) {
    const foundKn = await fetchPageImage('kn', String(knTitle).replace(/ /g, '_'));
    if (foundKn) return foundKn;
  }

  // Verified Wikimedia Commons portrait lookup matching person's first name
  const firstToken = name.toLowerCase().split(/\s+/)[0] || '';
  if (firstToken.length >= 4) {
    const cm = await fetchJsonWithTimeout(
      `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
        name
      )}&gsrnamespace=6&gsrlimit=4&prop=imageinfo&iiprop=url&iiurlwidth=720&format=json`
    );
    const pages: any[] = Object.values(cm?.query?.pages || {});
    const match = pages.find((p) => {
      const t = String(p?.title || '').toLowerCase();
      return (
        t.includes(firstToken) &&
        !t.includes('temple') &&
        !t.includes('peetham') &&
        !t.endsWith('.svg')
      );
    });
    const thumb = match?.imageinfo?.[0]?.thumburl || match?.imageinfo?.[0]?.url;
    if (thumb) return toProxyImageUrl(normalizeWikiUrl(String(thumb)));
  }

  return null;
}

async function batchResolvePortraitsBySlug(
  items: { name: string; wikiTitle?: string; onResolve: (proxyUrl: string) => void }[]
): Promise<boolean> {
  if (items.length === 0) return false;
  let changed = false;

  const chunkSize = 35;
  for (let i = 0; i < items.length; i += chunkSize) {
    const chunk = items.slice(i, i + chunkSize);
    const slugToTargets = new Map<string, typeof chunk>();
    const titleSlugs: string[] = [];

    for (const item of chunk) {
      const slug = (item.wikiTitle || WIKI_ACTOR_ALIAS[item.name] || item.name).replace(/ /g, '_');
      const keys = [slug.toLowerCase(), slug.replace(/_/g, ' ').toLowerCase()];
      for (const k of keys) {
        const list = slugToTargets.get(k) ?? [];
        list.push(item);
        slugToTargets.set(k, list);
      }
      if (!titleSlugs.includes(slug)) {
        titleSlugs.push(slug);
      }
    }

    const url = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(
      titleSlugs.join('|')
    )}&prop=pageimages&piprop=thumbnail&pithumbsize=720&redirects=1&format=json`;
    const data = await fetchJsonWithTimeout(url, 8000);
    if (data?.query) {
      const normalizedMap = new Map<string, string>();
      for (const n of data.query.normalized || []) {
        normalizedMap.set(String(n.to).toLowerCase(), String(n.from).toLowerCase());
      }
      const redirectMap = new Map<string, string>();
      for (const r of data.query.redirects || []) {
        redirectMap.set(String(r.to).toLowerCase(), String(r.from).toLowerCase());
      }

      const pages: any[] = Object.values(data.query.pages || {});
      for (const page of pages) {
        const thumb = page?.thumbnail?.source;
        if (!thumb || String(thumb).toLowerCase().endsWith('.svg')) continue;
        const pageTitleLower = String(page.title || '').toLowerCase();
        const redirFrom = redirectMap.get(pageTitleLower) || pageTitleLower;
        const origFrom = normalizedMap.get(redirFrom) || redirFrom;
        const matched =
          slugToTargets.get(origFrom) ||
          slugToTargets.get(redirFrom) ||
          slugToTargets.get(pageTitleLower);
        if (matched) {
          const proxyUrl = toProxyImageUrl(normalizeWikiUrl(String(thumb)));
          if (proxyUrl) {
            for (const target of matched) {
              target.onResolve(proxyUrl);
              changed = true;
            }
          }
        }
      }
    }
  }
  return changed;
}

export async function fetchOfficialTrailerId(
  title: string,
  year: number,
  language: string
): Promise<string | null> {
  const query = `${title} ${year} ${language !== 'English' ? language : ''} official trailer`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6500);
  try {
    const res = await fetch(
      `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`,
      {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9',
        },
        signal: controller.signal,
      }
    );
    if (!res.ok) return null;
    const html = await res.text();
    const match = html.match(/"videoId":"([a-zA-Z0-9_-]{11})"/);
    return match ? match[1] : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function prewarmMediaCache(store: CinemaStore): Promise<void> {
  const urls = new Set<string>();
  for (const m of store.movies) {
    if (m.posterUrl?.startsWith('/api/media/proxy?url=')) {
      urls.add(decodeURIComponent(m.posterUrl.replace('/api/media/proxy?url=', '')));
    }
    for (const c of m.cast) {
      if (c.portraitUrl?.startsWith('/api/media/proxy?url=')) {
        urls.add(decodeURIComponent(c.portraitUrl.replace('/api/media/proxy?url=', '')));
      }
    }
  }
  for (const c of store.celebrities) {
    if (c.portraitUrl?.startsWith('/api/media/proxy?url=')) {
      urls.add(decodeURIComponent(c.portraitUrl.replace('/api/media/proxy?url=', '')));
    }
  }

  const all = [...urls];
  const batchSize = 5;
  for (let i = 0; i < all.length; i += batchSize) {
    await Promise.all(all.slice(i, i + batchSize).map((u) => fetchAndCacheMedia(u)));
    await new Promise((r) => setTimeout(r, 60));
  }
}

let hydrationPromise: Promise<boolean> | null = null;

export async function hydrateMissingMedia(
  store: CinemaStore,
  onSave: (s: CinemaStore) => void
): Promise<boolean> {
  if (hydrationPromise) return hydrationPromise;

  hydrationPromise = (async () => {
    let changed = false;

    // 1. Hydrate missing or low-res movie posters FIRST in fast parallel batches
    const movieTargets = store.movies.filter(
      (m) =>
        !m.posterUrl ||
        m.posterUrl.startsWith('/src/assets/') ||
        m.posterUrl.includes('250px-')
    );
    const posterBatchSize = 6;
    for (let i = 0; i < movieTargets.length; i += posterBatchSize) {
      const batch = movieTargets.slice(i, i + posterBatchSize);
      await Promise.all(
        batch.map(async (movie) => {
          const url = await fetchOriginalMoviePoster(movie.title, movie.year, movie.wikiTitle);
          if (url && url !== movie.posterUrl) {
            movie.posterUrl = url;
            changed = true;
          }
        })
      );
    }

    if (changed) {
      onSave(store);
    }

    // 2. Batch-fetch all missing celebrity portraits in ~1-2 requests
    const missingCelebs = store.celebrities.filter((c) => !c.portraitUrl);
    if (
      await batchResolvePortraitsBySlug(
        missingCelebs.map((c) => ({
          name: c.name,
          wikiTitle: c.wikiTitle,
          onResolve: (url) => {
            c.portraitUrl = url;
          },
        }))
      )
    ) {
      changed = true;
    }

    // Fallback one-by-one for any remaining missed celebrity
    for (const celeb of missingCelebs.filter((c) => !c.portraitUrl)) {
      const url = await fetchOriginalCelebrityPortrait(celeb.name, celeb.wikiTitle);
      if (url) {
        celeb.portraitUrl = url;
        changed = true;
      }
      await new Promise((r) => setTimeout(r, 80));
    }

    // 3. Link & hydrate EVERY movie cast member portrait
    const celebById = new Map(store.celebrities.map((c) => [c.id, c]));
    const celebByName = new Map(store.celebrities.map((c) => [c.name.toLowerCase(), c]));
    const castNeedLookup: {
      name: string;
      wikiTitle?: string;
      member: (typeof store.movies)[0]['cast'][0];
    }[] = [];

    for (const movie of store.movies) {
      for (const member of movie.cast) {
        const linked =
          (member.celebrityId ? celebById.get(member.celebrityId) : undefined) ??
          celebByName.get(member.name.toLowerCase());
        if (linked) {
          if (member.celebrityId !== linked.id) {
            member.celebrityId = linked.id;
            changed = true;
          }
          if (linked.portraitUrl && member.portraitUrl !== linked.portraitUrl) {
            member.portraitUrl = linked.portraitUrl;
            changed = true;
          }
        }
        if (!member.portraitUrl) {
          castNeedLookup.push({ name: member.name, wikiTitle: member.wikiTitle, member });
        }
      }
    }

    if (
      await batchResolvePortraitsBySlug(
        castNeedLookup.map((item) => ({
          name: item.name,
          wikiTitle: item.wikiTitle,
          onResolve: (url) => {
            item.member.portraitUrl = url;
          },
        }))
      )
    ) {
      changed = true;
    }

    // Individual fallback for any cast member still missing portrait
    const remainingCast = castNeedLookup.filter((c) => !c.member.portraitUrl);
    for (const item of remainingCast) {
      const url = await fetchOriginalCelebrityPortrait(item.name, item.wikiTitle);
      if (url) {
        item.member.portraitUrl = url;
        changed = true;
      }
      await new Promise((r) => setTimeout(r, 60));
    }

    if (changed) {
      onSave(store);
    }

    // 4. Pre-warm local disk & RAM cache in background so image rendering is instant
    prewarmMediaCache(store).catch(() => {});

    hydrationPromise = null;
    return changed;
  })();

  return hydrationPromise;
}
