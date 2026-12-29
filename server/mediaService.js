/* ============================================================
   Server-Side Worldwide Media Engine (No API Key Required)
   Calls Cinemeta + TVmaze + Apple iTunes IN/US + Wikipedia
   from Node.js with caching and zero browser CORS issues!
   ============================================================ */

const LANGUAGE_SHELVES = {
  hindi: ["3 Idiots", "Dangal", "Tumbbad", "Gangs of Wasseypur", "Drishyam", "Mirzapur", "Sacred Games", "Jawan", "Lagaan", "Andhadhun"],
  bengali: ["Pather Panchali", "Charulata", "Baishe Srabon", "Feluda", "Sonar Kella", "Apur Sansar", "Byomkesh", "Autograph", "Chokher Bali", "Kahaani"],
  korean: ["Parasite", "Oldboy", "Train to Busan", "Squid Game", "Crash Landing on You", "All of Us Are Dead", "Memories of Murder", "Kingdom", "Vincenzo"],
  anime: ["Spirited Away", "Attack on Titan", "Death Note", "Your Name", "Demon Slayer", "One Piece", "Jujutsu Kaisen", "Arcane", "Naruto"],
  south: ["RRR", "Kumbalangi Nights", "Vikram", "Kaithi", "Premam", "Manjummel Boys", "Jai Bhim", "Kantara", "Super Deluxe"],
  hollywood: ["Inception", "Interstellar", "The Dark Knight", "Oppenheimer", "Dune", "Breaking Bad", "Stranger Things", "Fight Club", "The Godfather"],
};

const MOOD_SHELVES = {
  thriller: { genre: "Thriller", queries: ["Money Heist", "Se7en", "Gone Girl", "Shutter Island", "Drishyam", "Dark"] },
  scifi: { genre: "Sci-Fi", queries: ["Interstellar", "Inception", "Blade Runner 2049", "Arrival", "Dune", "Severance"] },
  crime: { genre: "Crime", queries: ["Breaking Bad", "The Godfather", "Goodfellas", "Peaky Blinders", "Narcos", "Mirzapur"] },
  comedy: { genre: "Comedy", queries: ["3 Idiots", "Ted Lasso", "The Bear", "Forrest Gump", "La La Land"] },
  horror: { genre: "Horror", queries: ["Tumbbad", "Hereditary", "The Conjuring", "Get Out", "Midnight Mass"] },
  romance: { genre: "Romance", queries: ["Your Name", "Past Lives", "Before Sunrise", "Barfi!", "Jab We Met"] },
  action: { genre: "Action", queries: ["The Dark Knight", "John Wick", "Mad Max: Fury Road", "Vikram", "RRR"] },
};

const JOURNAL_TOPICS = [
  { wikiTitle: "Satyajit Ray", category: "Bengali Master" },
  { wikiTitle: "Pather Panchali", category: "World Classic" },
  { wikiTitle: "Parallel cinema (India)", category: "Film Movement" },
  { wikiTitle: "Bong Joon-ho", category: "Global Auteur" },
  { wikiTitle: "Studio Ghibli", category: "Animation" },
  { wikiTitle: "Cinema of West Bengal", category: "Regional Cinema" },
];

const cache = new Map();
function getCached(key, ttlMs = 10 * 60 * 1000) {
  const hit = cache.get(key);
  if (!hit || Date.now() - hit.ts > ttlMs) return null;
  return hit.data;
}
function setCached(key, data) {
  cache.set(key, { data, ts: Date.now() });
}

function stripHtml(html) {
  return String(html || "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
}
function sanitizeUrl(url) {
  const s = String(url || "").trim();
  return /^https?:\/\//i.test(s) ? s.replace(/^http:\/\//i, "https://") : "";
}
function normalizeTitle(str) {
  return String(str || "").toLowerCase().replace(/[^a-z0-9\s]/g, "").replace(/\s+/g, " ").trim();
}
function extractYear(str) {
  const m = String(str || "").match(/\b(18|19|20)\d{2}\b/);
  return m ? m[0] : "";
}
function parseRuntimeMinutes(val) {
  if (!val) return 0;
  if (typeof val === "number") return Math.round(val);
  const str = String(val);
  const h = str.match(/(\d+)\s*h/i);
  const m = str.match(/(\d+)\s*m/i);
  if (h || m) return (h ? Number(h[1]) * 60 : 0) + (m ? Number(m[1]) : 0);
  const num = str.match(/(\d+)/);
  return num ? Number(num[1]) : 0;
}
function scoreRelevance(item, query) {
  const q = normalizeTitle(query);
  const t = normalizeTitle(item.title);
  if (!q) return item.popularity || 0;
  let score = 0;
  if (t === q) score += 1000;
  else if (t.startsWith(q)) score += 650;
  else if (t.includes(q)) score += 350;
  else {
    const words = q.split(" ").filter(Boolean);
    const hits = words.filter((w) => t.includes(w)).length;
    score += (hits / Math.max(words.length, 1)) * 220;
  }
  if (item.poster) score += 45;
  if (item.externalRating) score += Number(item.externalRating) * 8;
  return score;
}
function buildSeasonsSummary(episodes) {
  const map = new Map();
  (episodes || []).forEach((ep) => map.set(ep.season, (map.get(ep.season) || 0) + 1));
  return Array.from(map.entries()).sort((a, b) => a[0] - b[0]).map(([season, total]) => ({ season, total }));
}
function findNextEp(episodes) {
  const today = new Date().toISOString().slice(0, 10);
  const up = (episodes || []).filter((e) => e.airdate && e.airdate >= today).sort((a, b) => a.airdate.localeCompare(b.airdate));
  return up.length ? { date: up[0].airdate, label: `S${up[0].season} E${up[0].number}` } : { date: "", label: "" };
}
function dedupe(items) {
  const byImdb = new Map();
  const byTitle = new Map();
  const out = [];
  for (const it of items) {
    if (!it || !it.title) continue;
    if (it.imdbId && byImdb.has(it.imdbId)) {
      const ex = byImdb.get(it.imdbId);
      if (!ex.poster && it.poster) ex.poster = it.poster;
      if (!ex.summary && it.summary) ex.summary = it.summary;
      continue;
    }
    const tk = `${it.type}:${normalizeTitle(it.title)}:${it.year || ""}`;
    if (byTitle.has(tk)) {
      const ex = byTitle.get(tk);
      if (!ex.poster && it.poster) ex.poster = it.poster;
      if (!ex.imdbId && it.imdbId) ex.imdbId = it.imdbId;
      continue;
    }
    if (it.imdbId) byImdb.set(it.imdbId, it);
    byTitle.set(tk, it);
    out.push(it);
  }
  return out;
}

async function fetchJson(url, timeoutMs = 8000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/* ---------------- Cinemeta ---------------- */
function mapCinemeta(m, forcedType) {
  const type = (forcedType || m.type) === "series" ? "series" : "movie";
  const imdbId = m.imdb_id || (String(m.id || "").startsWith("tt") ? m.id : "");
  const ratingVal = Number(m.imdbRating);
  const yt = m.trailerStreams?.[0]?.ytId || m.trailers?.[0]?.source || "";
  return {
    externalKey: `cinemeta:${type}:${m.id || imdbId}`,
    imdbId,
    source: "cinemeta",
    sourceId: String(m.id || imdbId),
    type,
    title: m.name || "Untitled",
    year: extractYear(m.releaseInfo || m.year),
    poster: sanitizeUrl(m.poster),
    backdrop: sanitizeUrl(m.background),
    genres: Array.isArray(m.genres) ? m.genres : [],
    summary: stripHtml(m.description),
    runtime: parseRuntimeMinutes(m.runtime),
    totalMinutes: 0,
    externalRating: !Number.isNaN(ratingVal) && ratingVal > 0 ? Number(ratingVal.toFixed(1)) : null,
    showStatus: m.status || "",
    nextEpisodeDate: "",
    nextEpisodeLabel: "",
    cast: Array.isArray(m.cast) ? m.cast : [],
    director: Array.isArray(m.director) ? m.director : [],
    country: m.country || "",
    awards: m.awards || "",
    trailerUrl: yt ? `https://www.youtube.com/watch?v=${encodeURIComponent(yt)}` : "",
    totalEpisodes: 0,
    seasonsSummary: [],
    popularity: ratingVal ? ratingVal * 10 : 75,
  };
}

async function searchCinemeta(query, type) {
  const data = await fetchJson(`https://v3-cinemeta.strem.io/catalog/${type}/top/search=${encodeURIComponent(query)}.json`);
  return (data?.metas || []).map((m) => mapCinemeta(m, type));
}
async function catalogCinemeta(type, extra = "") {
  const path = extra ? `catalog/${type}/top/${extra}.json` : `catalog/${type}/top.json`;
  const data = await fetchJson(`https://v3-cinemeta.strem.io/${path}`);
  return (data?.metas || []).map((m) => mapCinemeta(m, type));
}
async function yearCatalogCinemeta(type, year) {
  const data = await fetchJson(`https://v3-cinemeta.strem.io/catalog/${type}/year/genre=${encodeURIComponent(year)}.json`);
  return (data?.metas || []).map((m) => mapCinemeta(m, type));
}
async function metaCinemeta(type, imdbId) {
  const key = `cm:${type}:${imdbId}`;
  const hit = getCached(key, 30 * 60 * 1000);
  if (hit) return hit;
  const data = await fetchJson(`https://v3-cinemeta.strem.io/meta/${type}/${encodeURIComponent(imdbId)}.json`);
  if (!data?.meta) return null;
  const mapped = mapCinemeta(data.meta, type);
  const eps = (data.meta.videos || [])
    .filter((v) => v && Number(v.season) > 0 && Number(v.episode || v.number) > 0)
    .sort((a, b) => Number(a.season) - Number(b.season) || Number(a.episode || a.number) - Number(b.episode || b.number))
    .map((ep, i) => ({
      numberOverall: i + 1,
      season: Number(ep.season),
      number: Number(ep.episode || ep.number),
      title: ep.name || ep.title || `Episode ${i + 1}`,
      airdate: ep.released ? String(ep.released).slice(0, 10) : "",
      runtime: 0,
      thumbnail: sanitizeUrl(ep.thumbnail),
      overview: stripHtml(ep.overview || ep.description),
    }));
  const next = type === "series" ? findNextEp(eps) : { date: "", label: "" };
  const payload = {
    ...mapped,
    episodes: eps,
    totalEpisodes: type === "series" ? eps.length : 0,
    seasonsSummary: type === "series" ? buildSeasonsSummary(eps) : [],
    nextEpisodeDate: next.date,
    nextEpisodeLabel: next.label,
  };
  setCached(key, payload);
  return payload;
}

/* ---------------- TVmaze ---------------- */
function mapTvMazeShow(show) {
  return {
    externalKey: `tvmaze:${show.id}`,
    imdbId: show.externals?.imdb || "",
    source: "tvmaze",
    sourceId: String(show.id),
    type: "series",
    title: show.name || "Untitled Series",
    year: show.premiered ? String(show.premiered).slice(0, 4) : "",
    poster: sanitizeUrl(show.image?.original || show.image?.medium),
    backdrop: sanitizeUrl(show.image?.original),
    genres: Array.isArray(show.genres) ? show.genres : [],
    summary: stripHtml(show.summary),
    runtime: show.averageRuntime || show.runtime || 0,
    totalMinutes: 0,
    externalRating: show.rating?.average ? Number(show.rating.average.toFixed(1)) : null,
    showStatus: show.status || "",
    nextEpisodeDate: "",
    nextEpisodeLabel: "",
    cast: [],
    director: [],
    country: show.network?.country?.name || show.webChannel?.country?.name || "",
    awards: "",
    trailerUrl: "",
    totalEpisodes: 0,
    seasonsSummary: [],
    popularity: show.weight || 50,
  };
}
function mapTvMazeFull(data) {
  const rawEps = data?._embedded?.episodes || [];
  const episodes = rawEps
    .filter((ep) => ep && Number(ep.season) > 0 && Number(ep.number) > 0)
    .map((ep, i) => ({
      numberOverall: i + 1,
      season: Number(ep.season),
      number: Number(ep.number),
      title: ep.name || `Episode ${ep.number}`,
      airdate: ep.airdate || "",
      runtime: Number(ep.runtime) || 0,
      thumbnail: sanitizeUrl(ep.image?.medium || ep.image?.original),
      overview: stripHtml(ep.summary),
    }));
  const runtimes = episodes.map((e) => e.runtime).filter((r) => r > 0);
  const avgRuntime = runtimes.length ? Math.round(runtimes.reduce((a, b) => a + b, 0) / runtimes.length) : Number(data.averageRuntime || data.runtime) || 0;
  const totalMinutes = runtimes.length === episodes.length && runtimes.length ? runtimes.reduce((a, b) => a + b, 0) : avgRuntime * episodes.length;
  const next = findNextEp(episodes);
  return {
    episodes,
    totalEpisodes: episodes.length,
    seasonsSummary: buildSeasonsSummary(episodes),
    avgRuntime,
    totalMinutes,
    showStatus: data.status || "",
    nextEpisodeDate: next.date,
    nextEpisodeLabel: next.label,
    cast: (data?._embedded?.cast || []).slice(0, 12).map((c) => c.person?.name).filter(Boolean),
  };
}
async function searchTvMaze(q) {
  const data = await fetchJson(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(q)}`);
  return (data || []).map((e) => mapTvMazeShow(e.show));
}
async function tvMazeByImdb(imdbId) {
  const key = `tvm:imdb:${imdbId}`;
  const hit = getCached(key, 30 * 60 * 1000);
  if (hit) return hit;
  const data = await fetchJson(`https://api.tvmaze.com/lookup/shows?imdb=${encodeURIComponent(imdbId)}&embed[]=episodes&embed[]=cast`);
  const payload = mapTvMazeFull(data);
  setCached(key, payload);
  return payload;
}
async function tvMazeById(id) {
  const key = `tvm:id:${id}`;
  const hit = getCached(key, 30 * 60 * 1000);
  if (hit) return hit;
  const data = await fetchJson(`https://api.tvmaze.com/shows/${encodeURIComponent(id)}?embed[]=episodes&embed[]=cast`);
  const payload = mapTvMazeFull(data);
  setCached(key, payload);
  return payload;
}

/* ---------------- iTunes IN + US (Plain Fetch on Server!) ---------------- */
async function searchITunes(q, country = "IN", limit = 12) {
  const data = await fetchJson(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=movie&limit=${limit}&country=${country}`);
  return (data?.results || [])
    .filter((r) => r.trackId && r.trackName && (r.kind === "feature-movie" || r.wrapperType === "track"))
    .map((item) => ({
      externalKey: `itunes:${item.trackId}`,
      imdbId: "",
      source: "itunes",
      sourceId: String(item.trackId),
      type: "movie",
      title: item.trackName,
      year: item.releaseDate ? String(item.releaseDate).slice(0, 4) : "",
      poster: sanitizeUrl((item.artworkUrl100 || "").replace(/\/\d+x\d+bb\.(jpg|png)/i, "/600x900bb.$1")),
      backdrop: sanitizeUrl((item.artworkUrl100 || "").replace(/\/\d+x\d+bb\.(jpg|png)/i, "/600x900bb.$1")),
      genres: item.primaryGenreName ? [item.primaryGenreName] : [],
      summary: stripHtml(item.longDescription || item.shortDescription),
      runtime: item.trackTimeMillis ? Math.round(item.trackTimeMillis / 60000) : 0,
      totalMinutes: 0,
      externalRating: null,
      showStatus: item.contentAdvisoryRating || "",
      cast: [],
      director: item.artistName ? [item.artistName] : [],
      country: item.country || "",
      awards: "",
      trailerUrl: "",
      totalEpisodes: 0,
      seasonsSummary: [],
      popularity: 62,
    }));
}

/* ---------------- Wikipedia Fallback & Journal ---------------- */
async function searchWikipedia(q, filterType = "all") {
  const suffix = filterType === "series" ? "TV series" : filterType === "movie" ? "film" : "film OR series";
  const data = await fetchJson(`https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q + " " + suffix)}&gsrlimit=8&prop=extracts|pageimages|description&exintro=true&explaintext=true&exsentences=4&piprop=thumbnail&pithumbsize=500&format=json`);
  const pages = data?.query?.pages ? Object.values(data.query.pages) : [];
  const re = /(film|movie|television series|tv series|web series|miniseries|drama series|bengali|hindi|bollywood|tollywood|cinema)/i;
  return pages
    .filter((p) => re.test(`${p.title} ${p.description || ""} ${p.extract || ""}`))
    .map((p) => {
      const desc = `${p.description || ""} ${p.extract || ""}`;
      const isSeries = /(television series|tv series|web series|miniseries|season)/i.test(desc) && !/\bfilm\b/i.test(p.description || "");
      const type = isSeries ? "series" : "movie";
      if (filterType !== "all" && type !== filterType) return null;
      return {
        externalKey: `wiki:${p.pageid}`,
        imdbId: "",
        source: "wikipedia",
        sourceId: String(p.pageid),
        type,
        title: p.title.replace(/\s*\([^)]*(film|series|TV)[^)]*\)\s*/i, "").trim(),
        year: extractYear(p.title) || extractYear(p.description) || extractYear(p.extract),
        poster: sanitizeUrl(p.thumbnail?.source),
        backdrop: sanitizeUrl(p.thumbnail?.source),
        genres: p.description ? [p.description.slice(0, 28)] : [],
        summary: p.extract || p.description || "",
        runtime: 0,
        totalMinutes: 0,
        externalRating: null,
        showStatus: "",
        cast: [],
        director: [],
        country: "",
        awards: "",
        trailerUrl: "",
        wikiUrl: `https://en.wikipedia.org/?curid=${p.pageid}`,
        totalEpisodes: 0,
        seasonsSummary: [],
        popularity: 45,
      };
    })
    .filter(Boolean);
}

async function fetchWikiSummary(title) {
  try {
    const data = await fetchJson(`https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(title)}&gsrlimit=1&prop=extracts|pageimages&exintro=true&explaintext=true&piprop=thumbnail&pithumbsize=600&format=json`);
    const p = Object.values(data?.query?.pages || {})[0];
    if (!p) return null;
    return { extract: p.extract || "", thumbnail: sanitizeUrl(p.thumbnail?.source), url: `https://en.wikipedia.org/?curid=${p.pageid}` };
  } catch {
    return null;
  }
}

/* ---------------- Public Media Service API ---------------- */
async function getHomeData() {
  const cached = getCached("home_bundle", 10 * 60 * 1000);
  if (cached) return cached;

  const year = new Date().getFullYear();
  const [movies, series, mCurr, sCurr, reads] = await Promise.all([
    catalogCinemeta("movie").catch(() => []),
    catalogCinemeta("series").catch(() => []),
    yearCatalogCinemeta("movie", year).catch(() => []),
    yearCatalogCinemeta("series", year).catch(() => []),
    Promise.all(
      JOURNAL_TOPICS.map(async (t) => {
        try {
          const data = await fetchJson(`https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(t.wikiTitle)}&prop=extracts|pageimages&exintro=true&explaintext=true&piprop=thumbnail&pithumbsize=700&format=json`);
          const page = Object.values(data?.query?.pages || {})[0];
          if (!page || page.missing !== undefined) return null;
          const words = (page.extract || "").split(/\s+/).length;
          return {
            id: `read_${page.pageid}`,
            category: t.category,
            title: page.title,
            extract: page.extract || "",
            thumbnail: sanitizeUrl(page.thumbnail?.source),
            readTime: `${Math.max(2, Math.round(words / 180))} min read`,
            url: `https://en.wikipedia.org/?curid=${page.pageid}`,
          };
        } catch {
          return null;
        }
      })
    ),
  ]);

  let newReleases = [];
  const maxC = Math.max(mCurr.length, sCurr.length);
  for (let i = 0; i < maxC && newReleases.length < 20; i++) {
    if (mCurr[i]) newReleases.push(mCurr[i]);
    if (sCurr[i]) newReleases.push(sCurr[i]);
  }
  if (newReleases.length < 12) {
    const recent = [...movies, ...series]
      .filter((it) => Number(it.year) >= year - 1)
      .sort((a, b) => (Number(b.year) || 0) - (Number(a.year) || 0));
    newReleases = dedupe([...newReleases, ...recent]);
  }

  const bundle = {
    year,
    trendingMovies: movies.slice(0, 20),
    trendingSeries: series.slice(0, 20),
    newReleases: newReleases.slice(0, 20),
    cinemaReads: reads.filter(Boolean),
  };
  setCached("home_bundle", bundle);
  return bundle;
}

async function searchAll(query, filterType = "all") {
  const clean = String(query || "").trim();
  if (!clean) return [];
  const tasks = [];
  if (filterType === "all" || filterType === "movie") {
    tasks.push(searchCinemeta(clean, "movie").catch(() => []));
    tasks.push(searchITunes(clean, "IN", 12).catch(() => []));
    tasks.push(searchITunes(clean, "US", 8).catch(() => []));
  }
  if (filterType === "all" || filterType === "series") {
    tasks.push(searchCinemeta(clean, "series").catch(() => []));
    tasks.push(searchTvMaze(clean).catch(() => []));
  }
  let merged = dedupe((await Promise.all(tasks)).flat());
  if (merged.length < 10) {
    merged = dedupe([...merged, ...(await searchWikipedia(clean, filterType).catch(() => []))]);
  }
  merged.sort((a, b) => scoreRelevance(b, clean) - scoreRelevance(a, clean));
  return merged.slice(0, 36);
}

async function quickSuggest(query) {
  const clean = String(query || "").trim();
  if (!clean) return [];
  const qNorm = normalizeTitle(clean);
  const [m, s, tv] = await Promise.all([
    searchCinemeta(clean, "movie").catch(() => []),
    searchCinemeta(clean, "series").catch(() => []),
    searchTvMaze(clean).catch(() => []),
  ]);
  const merged = dedupe([...s.slice(0, 10), ...tv.slice(0, 10), ...m.slice(0, 10)]);
  merged.sort((a, b) => {
    const aStarts = normalizeTitle(a.title).startsWith(qNorm) ? 1 : 0;
    const bStarts = normalizeTitle(b.title).startsWith(qNorm) ? 1 : 0;
    if (aStarts !== bStarts) return bStarts - aStarts;
    return scoreRelevance(b, clean) - scoreRelevance(a, clean);
  });
  return merged.slice(0, 10);
}

async function getCollection(kind, id) {
  const cacheKey = `col:${kind}:${id}`;
  const hit = getCached(cacheKey, 15 * 60 * 1000);
  if (hit) return hit;

  let items = [];
  if (kind === "mood" && MOOD_SHELVES[id]) {
    const { genre, queries } = MOOD_SHELVES[id];
    const [m, s] = await Promise.all([
      catalogCinemeta("movie", `genre=${encodeURIComponent(genre)}`).catch(() => []),
      catalogCinemeta("series", `genre=${encodeURIComponent(genre)}`).catch(() => []),
    ]);
    for (let i = 0; i < Math.max(m.length, s.length) && items.length < 22; i++) {
      if (m[i]) items.push(m[i]);
      if (s[i]) items.push(s[i]);
    }
    items = dedupe(items);
    if (!items.length) {
      const found = await Promise.all(queries.map((q) => searchCinemeta(q, "movie").then((r) => r[0]).catch(() => null)));
      items = dedupe(found.filter(Boolean));
    }
  } else if (kind === "lang" && LANGUAGE_SHELVES[id]) {
    const queries = LANGUAGE_SHELVES[id];
    const results = await Promise.all(
      queries.map(async (q) => {
        const [m, s] = await Promise.all([searchCinemeta(q, "movie").catch(() => []), searchCinemeta(q, "series").catch(() => [])]);
        const all = [...m, ...s];
        return all.find((x) => normalizeTitle(x.title) === normalizeTitle(q)) || all[0] || null;
      })
    );
    items = dedupe(results.filter(Boolean));
  }
  setCached(cacheKey, items);
  return items;
}

async function getFullDetails({ externalKey, type, sourceId, imdbId, title, year }) {
  const safeType = type === "series" ? "series" : "movie";
  const resolvedImdb = imdbId || (String(sourceId || "").startsWith("tt") ? sourceId : "");
  let detail = {
    externalKey: externalKey || `${safeType}:${resolvedImdb || sourceId}`,
    imdbId: resolvedImdb,
    source: resolvedImdb ? "cinemeta" : (String(externalKey || "").split(":")[0] || "cinemeta"),
    sourceId: sourceId || resolvedImdb,
    type: safeType,
    title: title || "Untitled",
    year: year || "",
    poster: "",
    backdrop: "",
    genres: [],
    summary: "",
    runtime: 0,
    totalMinutes: 0,
    externalRating: null,
    showStatus: "",
    nextEpisodeDate: "",
    nextEpisodeLabel: "",
    cast: [],
    director: [],
    country: "",
    awards: "",
    trailerUrl: "",
    episodes: [],
    seasonsSummary: [],
    totalEpisodes: 0,
  };

  let bestEpisodes = [];
  let bestSeasons = [];

  if (resolvedImdb && resolvedImdb.startsWith("tt")) {
    const [cm, tv] = await Promise.all([
      metaCinemeta(safeType, resolvedImdb).catch(() => null),
      safeType === "series" ? tvMazeByImdb(resolvedImdb).catch(() => null) : Promise.resolve(null),
    ]);
    if (cm) {
      detail = { ...detail, ...cm };
      if (cm.episodes?.length) {
        bestEpisodes = cm.episodes;
        bestSeasons = cm.seasonsSummary;
      }
    }
    if (tv && tv.episodes?.length > bestEpisodes.length) {
      bestEpisodes = tv.episodes;
      bestSeasons = tv.seasonsSummary;
      detail.showStatus = tv.showStatus || detail.showStatus;
      detail.nextEpisodeDate = tv.nextEpisodeDate || detail.nextEpisodeDate;
      detail.nextEpisodeLabel = tv.nextEpisodeLabel || detail.nextEpisodeLabel;
      if (tv.avgRuntime) detail.runtime = tv.avgRuntime;
      if (tv.totalMinutes) detail.totalMinutes = tv.totalMinutes;
      if (!detail.cast.length && tv.cast.length) detail.cast = tv.cast;
    } else if (tv?.totalMinutes) {
      detail.totalMinutes = tv.totalMinutes;
      if (!detail.runtime && tv.avgRuntime) detail.runtime = tv.avgRuntime;
    }
  } else if (safeType === "series" && detail.source === "tvmaze" && detail.sourceId) {
    const tv = await tvMazeById(detail.sourceId).catch(() => null);
    if (tv) {
      bestEpisodes = tv.episodes;
      bestSeasons = tv.seasonsSummary;
      detail.runtime = tv.avgRuntime || detail.runtime;
      detail.totalMinutes = tv.totalMinutes || 0;
      detail.showStatus = tv.showStatus || detail.showStatus;
      detail.nextEpisodeDate = tv.nextEpisodeDate || detail.nextEpisodeDate;
      detail.nextEpisodeLabel = tv.nextEpisodeLabel || detail.nextEpisodeLabel;
      if (!detail.cast.length && tv.cast.length) detail.cast = tv.cast;
    }
  }

  if (safeType === "series" && bestEpisodes.length) {
    detail.episodes = bestEpisodes;
    detail.seasonsSummary = bestSeasons;
    detail.totalEpisodes = bestEpisodes.length;
    if (!detail.totalMinutes && detail.runtime > 0) detail.totalMinutes = detail.runtime * bestEpisodes.length;
  }

  if (!detail.summary || detail.summary.length < 160) {
    const wiki = await fetchWikiSummary(`${detail.title} ${detail.year} ${safeType === "series" ? "series" : "film"}`);
    if (wiki?.extract) {
      detail.wikiExtra = wiki.extract;
      detail.wikiUrl = wiki.url;
      if (!detail.poster && wiki.thumbnail) detail.poster = wiki.thumbnail;
    }
  }

  if (!detail.trailerUrl) {
    detail.trailerUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(`${detail.title} ${detail.year} official trailer`)}`;
  }

  // Similar picks from cached live home catalogs
  const home = await getHomeData().catch(() => ({ trendingMovies: [], trendingSeries: [] }));
  const pool = safeType === "series" ? [...home.trendingSeries, ...home.trendingMovies] : [...home.trendingMovies, ...home.trendingSeries];
  const primaryGenre = (detail.genres[0] || "").toLowerCase();
  const candidates = pool.filter((x) => x.externalKey !== detail.externalKey && (!detail.imdbId || x.imdbId !== detail.imdbId));
  const sameGenre = primaryGenre ? candidates.filter((x) => (x.genres || []).some((g) => g.toLowerCase() === primaryGenre)) : [];
  detail.similar = dedupe([...sameGenre, ...candidates]).slice(0, 10);

  return detail;
}

module.exports = {
  getHomeData,
  searchAll,
  quickSuggest,
  getCollection,
  getFullDetails,
};
