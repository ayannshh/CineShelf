/* ============================================================
   CineShelf Worldwide Multi-Engine API Layer (Zero Key Needed)
   - Cinemeta (global IMDb catalog, trending, cast, episodes, airdates)
   - TVmaze (backup series, episodes, upcoming air dates)
   - Apple iTunes IN + US JSONP (Hindi, Bengali, regional & US movies)
   - Wikipedia API (rare/classic worldwide titles + Cinema Journal reads)
   ============================================================ */

(function (CS) {
  "use strict";

  const { stripHtml, sanitizeUrl, computeRelevanceScore, normalizeTitle } = CS.utils;

  const metaCache = new Map();
  const collectionCache = new Map();
  let trendingMoviesCache = null;
  let trendingSeriesCache = null;
  let readsCache = null;
  let jsonpSeq = 0;

  /* ---------------- Helpers ---------------- */
  function parseRuntimeMinutes(val) {
    if (!val) return 0;
    if (typeof val === "number") return Math.round(val);
    const str = String(val);
    const hMatch = str.match(/(\d+)\s*h/i);
    const mMatch = str.match(/(\d+)\s*m/i);
    if (hMatch || mMatch) {
      return (hMatch ? Number(hMatch[1]) * 60 : 0) + (mMatch ? Number(mMatch[1]) : 0);
    }
    const num = str.match(/(\d+)/);
    return num ? Number(num[1]) : 0;
  }

  function extractYear(str) {
    if (!str) return "";
    const m = String(str).match(/\b(18|19|20)\d{2}\b/);
    return m ? m[0] : "";
  }

  function findNextUpcomingEpisode(episodes) {
    if (!Array.isArray(episodes) || !episodes.length) return { date: "", label: "" };
    const today = new Date().toISOString().slice(0, 10);
    const upcoming = episodes
      .filter((ep) => ep.airdate && ep.airdate >= today)
      .sort((a, b) => a.airdate.localeCompare(b.airdate));
    if (!upcoming.length) return { date: "", label: "" };
    const ep = upcoming[0];
    return { date: ep.airdate, label: `S${ep.season} E${ep.number}` };
  }

  function fetchJsonp(url, timeoutMs = 8000) {
    return new Promise((resolve, reject) => {
      const cbName = `__cineshelf_jsonp_${Date.now()}_${++jsonpSeq}`;
      const script = document.createElement("script");
      let settled = false;

      const cleanup = () => {
        if (script.parentNode) script.parentNode.removeChild(script);
        try { delete window[cbName]; } catch { window[cbName] = undefined; }
      };

      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error("JSONP timeout"));
      }, timeoutMs);

      window[cbName] = (data) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        cleanup();
        resolve(data);
      };

      script.onerror = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        cleanup();
        reject(new Error("JSONP failed"));
      };

      script.src = `${url}${url.includes("?") ? "&" : "?"}callback=${cbName}`;
      document.head.appendChild(script);
    });
  }

  function upgradeITunesPoster(url) {
    if (!url) return "";
    return sanitizeUrl(url.replace(/\/\d+x\d+bb\.(jpg|png)/i, "/600x900bb.$1"));
  }

  /* ---------------- 1. Cinemeta ---------------- */
  function mapCinemetaItem(m, forcedType) {
    const type = (forcedType || m.type) === "series" ? "series" : "movie";
    const imdbId = m.imdb_id || (String(m.id || "").startsWith("tt") ? m.id : "");
    const ratingVal = Number(m.imdbRating);
    const ytTrailer = m.trailerStreams?.[0]?.ytId || m.trailers?.[0]?.source || "";

    return {
      externalKey: `cinemeta:${type}:${m.id || imdbId}`,
      imdbId,
      source: "cinemeta",
      sourceId: m.id || imdbId,
      type,
      title: m.name || "Untitled",
      year: extractYear(m.releaseInfo || m.year || ""),
      poster: sanitizeUrl(m.poster || ""),
      backdrop: sanitizeUrl(m.background || ""),
      genres: Array.isArray(m.genres) ? m.genres : [],
      summary: stripHtml(m.description || ""),
      runtime: parseRuntimeMinutes(m.runtime),
      externalRating: !Number.isNaN(ratingVal) && ratingVal > 0 ? Number(ratingVal.toFixed(1)) : null,
      showStatus: m.status || "",
      nextEpisodeDate: "",
      nextEpisodeLabel: "",
      cast: Array.isArray(m.cast) ? m.cast : [],
      director: Array.isArray(m.director) ? m.director : [],
      country: m.country || "",
      awards: m.awards || "",
      trailerUrl: ytTrailer ? `https://www.youtube.com/watch?v=${encodeURIComponent(ytTrailer)}` : "",
      totalEpisodes: 0,
      popularity: ratingVal ? ratingVal * 10 : 75,
    };
  }

  async function searchCinemeta(query, type) {
    const res = await fetch(`https://v3-cinemeta.strem.io/catalog/${type}/top/search=${encodeURIComponent(query)}.json`);
    if (!res.ok) throw new Error(`Cinemeta HTTP ${res.status}`);
    const data = await res.json();
    return (Array.isArray(data?.metas) ? data.metas : []).map((m) => mapCinemetaItem(m, type));
  }

  async function fetchCinemetaCatalog(type) {
    const res = await fetch(`https://v3-cinemeta.strem.io/catalog/${type}/top.json`);
    if (!res.ok) throw new Error(`Cinemeta catalog HTTP ${res.status}`);
    const data = await res.json();
    return (Array.isArray(data?.metas) ? data.metas : []).map((m) => mapCinemetaItem(m, type));
  }

  async function fetchCinemetaByGenre(type, genre) {
    const res = await fetch(
      `https://v3-cinemeta.strem.io/catalog/${type}/top/genre=${encodeURIComponent(genre)}.json`
    );
    if (!res.ok) throw new Error(`Cinemeta genre HTTP ${res.status}`);
    const data = await res.json();
    return (Array.isArray(data?.metas) ? data.metas : []).map((m) => mapCinemetaItem(m, type));
  }

  async function fetchCinemetaByYear(type, year) {
    const res = await fetch(
      `https://v3-cinemeta.strem.io/catalog/${type}/year/genre=${encodeURIComponent(year)}.json`
    );
    if (!res.ok) throw new Error(`Cinemeta year HTTP ${res.status}`);
    const data = await res.json();
    return (Array.isArray(data?.metas) ? data.metas : []).map((m) => mapCinemetaItem(m, type));
  }

  async function fetchCinemetaMeta(type, imdbId) {
    const cacheKey = `cinemeta:${type}:${imdbId}`;
    if (metaCache.has(cacheKey)) return metaCache.get(cacheKey);
    const res = await fetch(`https://v3-cinemeta.strem.io/meta/${type}/${encodeURIComponent(imdbId)}.json`);
    if (!res.ok) throw new Error(`Cinemeta meta HTTP ${res.status}`);
    const m = (await res.json())?.meta;
    if (!m) return null;

    const mapped = mapCinemetaItem(m, type);
    const regularEps = (Array.isArray(m.videos) ? m.videos : [])
      .filter((v) => v && Number(v.season) > 0 && Number(v.episode || v.number) > 0)
      .sort((a, b) => Number(a.season) - Number(b.season) || Number(a.episode || a.number) - Number(b.episode || b.number));

    const episodes = regularEps.map((ep, idx) => ({
      numberOverall: idx + 1,
      season: Number(ep.season) || 1,
      number: Number(ep.episode || ep.number) || idx + 1,
      title: ep.name || ep.title || `Episode ${idx + 1}`,
      airdate: ep.released ? String(ep.released).slice(0, 10) : "",
      thumbnail: sanitizeUrl(ep.thumbnail || ""),
      overview: stripHtml(ep.overview || ep.description || ""),
    }));

    const nextEp = type === "series" ? findNextUpcomingEpisode(episodes) : { date: "", label: "" };
    const payload = {
      ...mapped,
      totalEpisodes: type === "series" ? episodes.length : 0,
      seasonsSummary: type === "series" ? buildSeasonsSummary(episodes) : [],
      nextEpisodeDate: nextEp.date,
      nextEpisodeLabel: nextEp.label,
      episodes,
    };
    metaCache.set(cacheKey, payload);
    return payload;
  }

  /* ---------------- 2. TVmaze ---------------- */
  function mapTvMazeShow(show) {
    return {
      externalKey: `tvmaze:${show.id}`,
      imdbId: show.externals?.imdb || "",
      source: "tvmaze",
      sourceId: show.id,
      type: "series",
      title: show.name || "Untitled Series",
      year: show.premiered ? String(show.premiered).slice(0, 4) : "",
      poster: sanitizeUrl(show.image?.original || show.image?.medium || ""),
      backdrop: sanitizeUrl(show.image?.original || ""),
      genres: Array.isArray(show.genres) ? show.genres : [],
      summary: stripHtml(show.summary),
      runtime: show.averageRuntime || show.runtime || 0,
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
      popularity: show.weight || 50,
    };
  }

  async function searchTvMaze(query) {
    const res = await fetch(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(query)}`);
    if (!res.ok) throw new Error(`TVmaze HTTP ${res.status}`);
    const data = await res.json();
    return (Array.isArray(data) ? data : []).map((e) => mapTvMazeShow(e.show));
  }

  function buildSeasonsSummary(episodes) {
    if (!Array.isArray(episodes) || !episodes.length) return [];
    const counts = new Map();
    episodes.forEach((ep) => {
      const s = Number(ep.season) || 1;
      counts.set(s, (counts.get(s) || 0) + 1);
    });
    return Array.from(counts.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([season, total]) => ({ season, total }));
  }

  async function fetchTvMazeByImdb(imdbId) {
    const cacheKey = `tvmaze:imdb:${imdbId}`;
    if (metaCache.has(cacheKey)) return metaCache.get(cacheKey);
    const res = await fetch(
      `https://api.tvmaze.com/lookup/shows?imdb=${encodeURIComponent(imdbId)}&embed[]=episodes&embed[]=cast`
    );
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || !data.id) return null;
    const rawEps = Array.isArray(data?._embedded?.episodes) ? data._embedded.episodes : [];
    const cast = Array.isArray(data?._embedded?.cast)
      ? data._embedded.cast.slice(0, 12).map((c) => c.person?.name).filter(Boolean)
      : [];
    const episodes = rawEps
      .filter((ep) => ep && Number(ep.season) > 0 && Number(ep.number) > 0)
      .map((ep, idx) => ({
        numberOverall: idx + 1,
        season: Number(ep.season),
        number: Number(ep.number),
        title: ep.name || `Episode ${ep.number}`,
        airdate: ep.airdate || "",
        runtime: Number(ep.runtime) || 0,
        thumbnail: sanitizeUrl(ep.image?.medium || ep.image?.original || ""),
        overview: stripHtml(ep.summary || ""),
      }));
    const epRuntimes = episodes.map((e) => e.runtime).filter((r) => r > 0);
    const totalMinutes = epRuntimes.length === episodes.length && epRuntimes.length > 0
      ? epRuntimes.reduce((a, b) => a + b, 0)
      : (Number(data.averageRuntime || data.runtime) || 0) * episodes.length;
    const avgRuntime = epRuntimes.length > 0
      ? Math.round(epRuntimes.reduce((a, b) => a + b, 0) / epRuntimes.length)
      : Number(data.averageRuntime || data.runtime) || 0;
    const nextEp = findNextUpcomingEpisode(episodes);
    const payload = {
      totalEpisodes: episodes.length,
      totalMinutes,
      avgRuntime,
      seasonsSummary: buildSeasonsSummary(episodes),
      showStatus: data.status || "",
      nextEpisodeDate: nextEp.date,
      nextEpisodeLabel: nextEp.label,
      cast,
      episodes,
    };
    metaCache.set(cacheKey, payload);
    return payload;
  }

  async function fetchTvMazeEpisodes(showId) {
    const cacheKey = `tvmaze:eps:${showId}`;
    if (metaCache.has(cacheKey)) return metaCache.get(cacheKey);
    const res = await fetch(`https://api.tvmaze.com/shows/${encodeURIComponent(showId)}?embed[]=episodes&embed[]=cast`);
    if (!res.ok) throw new Error(`TVmaze details HTTP ${res.status}`);
    const data = await res.json();
    const rawEps = Array.isArray(data?._embedded?.episodes) ? data._embedded.episodes : [];
    const cast = Array.isArray(data?._embedded?.cast)
      ? data._embedded.cast.slice(0, 12).map((c) => c.person?.name).filter(Boolean)
      : [];
    const episodes = rawEps
      .filter((ep) => ep && Number(ep.season) > 0 && Number(ep.number) > 0)
      .map((ep, idx) => ({
        numberOverall: idx + 1,
        season: Number(ep.season),
        number: Number(ep.number),
        title: ep.name || `Episode ${ep.number}`,
        airdate: ep.airdate || "",
        runtime: Number(ep.runtime) || 0,
        thumbnail: sanitizeUrl(ep.image?.medium || ep.image?.original || ""),
        overview: stripHtml(ep.summary || ""),
      }));
    const epRuntimes = episodes.map((e) => e.runtime).filter((r) => r > 0);
    const totalMinutes = epRuntimes.length === episodes.length && epRuntimes.length > 0
      ? epRuntimes.reduce((a, b) => a + b, 0)
      : (Number(data.averageRuntime || data.runtime) || 0) * episodes.length;
    const avgRuntime = epRuntimes.length > 0
      ? Math.round(epRuntimes.reduce((a, b) => a + b, 0) / epRuntimes.length)
      : Number(data.averageRuntime || data.runtime) || 0;
    const nextEp = findNextUpcomingEpisode(episodes);
    const payload = {
      totalEpisodes: episodes.length,
      totalMinutes,
      avgRuntime,
      seasonsSummary: buildSeasonsSummary(episodes),
      showStatus: data.status || "",
      nextEpisodeDate: nextEp.date,
      nextEpisodeLabel: nextEp.label,
      cast,
      episodes,
    };
    metaCache.set(cacheKey, payload);
    return payload;
  }

  /* ---------------- 3. Apple iTunes IN + US ---------------- */
  function mapITunesMovie(item) {
    return {
      externalKey: `itunes:${item.trackId}`,
      imdbId: "",
      source: "itunes",
      sourceId: item.trackId,
      type: "movie",
      title: item.trackName || "Untitled Movie",
      year: item.releaseDate ? String(item.releaseDate).slice(0, 4) : "",
      poster: upgradeITunesPoster(item.artworkUrl100 || item.artworkUrl60 || ""),
      backdrop: upgradeITunesPoster(item.artworkUrl100 || ""),
      genres: item.primaryGenreName ? [item.primaryGenreName] : [],
      summary: stripHtml(item.longDescription || item.shortDescription || ""),
      runtime: item.trackTimeMillis ? Math.round(item.trackTimeMillis / 60000) : 0,
      externalRating: null,
      showStatus: item.contentAdvisoryRating || "",
      nextEpisodeDate: "",
      nextEpisodeLabel: "",
      cast: [],
      director: item.artistName ? [item.artistName] : [],
      country: item.country || "",
      awards: "",
      trailerUrl: "",
      totalEpisodes: 0,
      popularity: 62,
    };
  }

  async function searchITunesMovies(query, country = "IN", limit = 12) {
    const data = await fetchJsonp(
      `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=movie&limit=${limit}&country=${country}`
    );
    return (Array.isArray(data?.results) ? data.results : [])
      .filter((r) => r.trackId && r.trackName && (r.kind === "feature-movie" || r.wrapperType === "track"))
      .map(mapITunesMovie);
  }

  /* ---------------- 4. Wikipedia Fallback ---------------- */
  async function searchWikipediaMedia(query, filterType = "all") {
    const suffix = filterType === "series" ? "TV series" : filterType === "movie" ? "film" : "film OR series";
    const url = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(query + " " + suffix)}&gsrlimit=8&prop=extracts|pageimages|description&exintro=true&explaintext=true&exsentences=4&piprop=thumbnail&pithumbsize=500&format=json&origin=*`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Wikipedia HTTP ${res.status}`);
    const wikiData = await res.json();
    const pages = wikiData?.query?.pages ? Object.values(wikiData.query.pages) : [];
    const mediaKeywords = /(film|movie|television series|tv series|web series|miniseries|drama series|bengali|hindi|bollywood|tollywood|cinema)/i;
    return pages
      .filter((p) => mediaKeywords.test(`${p.title} ${p.description || ""} ${p.extract || ""}`))
      .map((p) => {
        const desc = `${p.description || ""} ${p.extract || ""}`;
        const isSeries = /(television series|tv series|web series|miniseries|season)/i.test(desc) && !/\bfilm\b/i.test(p.description || "");
        const type = isSeries ? "series" : "movie";
        if (filterType !== "all" && type !== filterType) return null;
        return {
          externalKey: `wiki:${p.pageid}`,
          imdbId: "",
          source: "wikipedia",
          sourceId: p.pageid,
          type,
          title: p.title.replace(/\s*\([^)]*(film|series|TV)[^)]*\)\s*/i, "").trim(),
          year: extractYear(p.title) || extractYear(p.description) || extractYear(p.extract),
          poster: sanitizeUrl(p.thumbnail?.source || ""),
          backdrop: sanitizeUrl(p.thumbnail?.source || ""),
          genres: p.description ? [p.description.replace(/^\w+\s+/, "").slice(0, 28)] : [],
          summary: p.extract || p.description || "",
          runtime: 0,
          externalRating: null,
          showStatus: "",
          nextEpisodeDate: "",
          nextEpisodeLabel: "",
          cast: [],
          director: [],
          country: "",
          awards: "",
          trailerUrl: "",
          wikiUrl: `https://en.wikipedia.org/?curid=${p.pageid}`,
          totalEpisodes: 0,
          popularity: 45,
        };
      })
      .filter(Boolean);
  }

  async function fetchWikiSummaryByTitle(title) {
    const url = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(title)}&gsrlimit=1&prop=extracts|pageimages&exintro=true&explaintext=true&piprop=thumbnail&pithumbsize=600&format=json&origin=*`;
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const pages = Object.values((await res.json())?.query?.pages || {});
      if (!pages.length) return null;
      const p = pages[0];
      return {
        title: p.title,
        extract: p.extract || "",
        thumbnail: sanitizeUrl(p.thumbnail?.source || ""),
        url: `https://en.wikipedia.org/?curid=${p.pageid}`,
      };
    } catch {
      return null;
    }
  }

  /* ---------------- Deduplication ---------------- */
  function deduplicateItems(items) {
    const byImdb = new Map();
    const byTitleKey = new Map();
    const result = [];
    for (const item of items) {
      if (!item || !item.title) continue;
      if (item.imdbId && byImdb.has(item.imdbId)) {
        const ex = byImdb.get(item.imdbId);
        if (!ex.poster && item.poster) ex.poster = item.poster;
        if (!ex.summary && item.summary) ex.summary = item.summary;
        if (!ex.externalRating && item.externalRating) ex.externalRating = item.externalRating;
        continue;
      }
      const tk = `${item.type}:${normalizeTitle(item.title)}:${item.year || ""}`;
      if (byTitleKey.has(tk)) {
        const ex = byTitleKey.get(tk);
        if (!ex.poster && item.poster) ex.poster = item.poster;
        if (!ex.summary && item.summary) ex.summary = item.summary;
        if (!ex.imdbId && item.imdbId) ex.imdbId = item.imdbId;
        continue;
      }
      if (item.imdbId) byImdb.set(item.imdbId, item);
      byTitleKey.set(tk, item);
      result.push(item);
    }
    return result;
  }

  /* ---------------- Unified Worldwide Search ---------------- */
  async function searchMedia(query, filterType = "all") {
    const clean = (query || "").trim();
    if (!clean) return { items: [], errors: [] };

    const tasks = [];
    const errors = [];

    if (filterType === "all" || filterType === "movie") {
      tasks.push(searchCinemeta(clean, "movie").catch(() => { errors.push("Cinemeta movies"); return []; }));
      tasks.push(searchITunesMovies(clean, "IN", 12).catch(() => []));
      tasks.push(searchITunesMovies(clean, "US", 8).catch(() => []));
    }
    if (filterType === "all" || filterType === "series") {
      tasks.push(searchCinemeta(clean, "series").catch(() => { errors.push("Cinemeta series"); return []; }));
      tasks.push(searchTvMaze(clean).catch(() => []));
    }

    const groups = await Promise.all(tasks);
    let merged = deduplicateItems(groups.flat());

    if (merged.length < 10) {
      const wikiItems = await searchWikipediaMedia(clean, filterType).catch(() => []);
      merged = deduplicateItems([...merged, ...wikiItems]);
    }

    merged.sort((a, b) => computeRelevanceScore(b, clean) - computeRelevanceScore(a, clean));
    return { items: merged.slice(0, 36), errors };
  }

  /* ---------------- Fast Live Auto-Suggest Dropdown ---------------- */
  async function searchQuickSuggestions(query) {
    const clean = (query || "").trim();
    if (!clean) return [];
    const qLower = normalizeTitle(clean);

    const [m, s, tv] = await Promise.all([
      searchCinemeta(clean, "movie").catch(() => []),
      searchCinemeta(clean, "series").catch(() => []),
      searchTvMaze(clean).catch(() => []),
    ]);

    const merged = deduplicateItems([...s.slice(0, 10), ...tv.slice(0, 10), ...m.slice(0, 10)]);

    // Strongly prioritize titles starting with what the user typed (e.g., "m" -> Money Heist, Mirzapur...)
    merged.sort((a, b) => {
      const aStarts = normalizeTitle(a.title).startsWith(qLower) ? 1 : 0;
      const bStarts = normalizeTitle(b.title).startsWith(qLower) ? 1 : 0;
      if (aStarts !== bStarts) return bStarts - aStarts;
      return computeRelevanceScore(b, clean) - computeRelevanceScore(a, clean);
    });

    return merged.slice(0, 10);
  }

  /* ---------------- Enrich Full Detail Page ---------------- */
  async function enrichMediaDetails(media) {
    if (!media) return media;
    let enriched = { ...media, episodes: media.episodes || [] };
    try {
      // For series, fetch BOTH Cinemeta meta AND TVmaze (via IMDb lookup or showId)
      // and ALWAYS pick the more complete season/episode list (fixes truncated long shows like Suits!)
      let bestEpisodes = enriched.episodes || [];
      let bestSeasons = enriched.seasonsSummary || [];

      if (enriched.source === "cinemeta" || enriched.imdbId) {
        const imdb = enriched.imdbId || enriched.sourceId;
        if (imdb && String(imdb).startsWith("tt")) {
          const [cm, tv] = await Promise.all([
            fetchCinemetaMeta(enriched.type, imdb).catch(() => null),
            enriched.type === "series" ? fetchTvMazeByImdb(imdb).catch(() => null) : Promise.resolve(null),
          ]);
          if (cm) {
            enriched = {
              ...enriched,
              ...cm,
              poster: enriched.poster || cm.poster,
              backdrop: cm.backdrop || enriched.backdrop,
              summary: cm.summary || enriched.summary,
            };
            if (cm.episodes?.length >= bestEpisodes.length) {
              bestEpisodes = cm.episodes;
              bestSeasons = cm.seasonsSummary || buildSeasonsSummary(cm.episodes);
            }
          }
          if (tv && tv.episodes?.length > bestEpisodes.length) {
            bestEpisodes = tv.episodes;
            bestSeasons = tv.seasonsSummary;
            enriched.showStatus = tv.showStatus || enriched.showStatus;
            enriched.nextEpisodeDate = tv.nextEpisodeDate || enriched.nextEpisodeDate;
            enriched.nextEpisodeLabel = tv.nextEpisodeLabel || enriched.nextEpisodeLabel;
            if (tv.avgRuntime) enriched.runtime = tv.avgRuntime;
            if (tv.totalMinutes) enriched.totalMinutes = tv.totalMinutes;
            if (!enriched.cast?.length && tv.cast?.length) enriched.cast = tv.cast;
          } else if (tv?.totalMinutes && !enriched.totalMinutes) {
            enriched.totalMinutes = tv.totalMinutes;
            if (!enriched.runtime && tv.avgRuntime) enriched.runtime = tv.avgRuntime;
          }
        }
      }

      if (enriched.type === "series" && enriched.source === "tvmaze" && enriched.sourceId) {
        const tv = await fetchTvMazeEpisodes(enriched.sourceId).catch(() => null);
        if (tv && tv.episodes?.length > bestEpisodes.length) {
          bestEpisodes = tv.episodes;
          bestSeasons = tv.seasonsSummary;
          enriched.showStatus = tv.showStatus || enriched.showStatus;
          enriched.nextEpisodeDate = tv.nextEpisodeDate || enriched.nextEpisodeDate;
          enriched.nextEpisodeLabel = tv.nextEpisodeLabel || enriched.nextEpisodeLabel;
          if (!enriched.cast?.length && tv.cast?.length) enriched.cast = tv.cast;
        }
      }

      if (enriched.type === "series" && bestEpisodes.length) {
        enriched.episodes = bestEpisodes;
        enriched.seasonsSummary = bestSeasons.length ? bestSeasons : buildSeasonsSummary(bestEpisodes);
        enriched.totalEpisodes = bestEpisodes.length;
        if (!enriched.totalMinutes && enriched.runtime > 0) {
          enriched.totalMinutes = enriched.runtime * bestEpisodes.length;
        }
      }

      if (!enriched.summary || enriched.summary.length < 180) {
        const wiki = await fetchWikiSummaryByTitle(
          `${enriched.title} ${enriched.year || ""} ${enriched.type === "series" ? "series" : "film"}`
        );
        if (wiki?.extract) {
          enriched.wikiExtra = wiki.extract;
          enriched.wikiUrl = wiki.url;
          if (!enriched.poster && wiki.thumbnail) enriched.poster = wiki.thumbnail;
        }
      }
    } catch (err) {
      console.warn("Enrich failed:", err);
    }

    if (!enriched.trailerUrl) {
      enriched.trailerUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(
        `${enriched.title} ${enriched.year || ""} official trailer`
      )}`;
    }
    return enriched;
  }

  /* ---------------- Curated Language & Mood Collections ---------------- */
  async function getCollectionByQueries(cacheKey, queries) {
    if (collectionCache.has(cacheKey)) return collectionCache.get(cacheKey);
    const results = await Promise.all(
      queries.map(async (q) => {
        const [m, s] = await Promise.all([
          searchCinemeta(q, "movie").catch(() => []),
          searchCinemeta(q, "series").catch(() => []),
        ]);
        const all = [...m, ...s];
        const exact = all.find((it) => normalizeTitle(it.title) === normalizeTitle(q));
        return exact || all[0] || null;
      })
    );
    const deduped = deduplicateItems(results.filter(Boolean));
    collectionCache.set(cacheKey, deduped);
    return deduped;
  }

  /* ---------------- Similar Movies / You Might Also Like ---------------- */
  async function getSimilarMedia(media) {
    if (!media) return [];
    const primaryGenre = (media.genres?.[0] || "").toLowerCase();
    const [movies, series] = await Promise.all([getTrendingMovies(), getTrendingSeries()]);
    const pool = media.type === "series" ? [...series, ...movies] : [...movies, ...series];
    const filtered = pool.filter((it) => it.externalKey !== media.externalKey && (!media.imdbId || it.imdbId !== media.imdbId));
    if (primaryGenre) {
      const sameGenre = filtered.filter((it) =>
        (it.genres || []).some((g) => g.toLowerCase() === primaryGenre)
      );
      if (sameGenre.length >= 6) return sameGenre.slice(0, 10);
      return deduplicateItems([...sameGenre, ...filtered]).slice(0, 10);
    }
    return filtered.slice(0, 10);
  }

  /* ---------------- Live Auto-Updating Genre & New Releases ---------------- */
  async function getLiveGenreCatalog(genre, fallbackQueries = []) {
    const cacheKey = `live_genre:${genre}`;
    if (collectionCache.has(cacheKey)) return collectionCache.get(cacheKey);

    const [movies, series] = await Promise.all([
      fetchCinemetaByGenre("movie", genre).catch(() => []),
      fetchCinemetaByGenre("series", genre).catch(() => []),
    ]);

    const interleaved = [];
    const maxLen = Math.max(movies.length, series.length);
    for (let i = 0; i < maxLen && interleaved.length < 24; i++) {
      if (movies[i]) interleaved.push(movies[i]);
      if (series[i]) interleaved.push(series[i]);
    }

    let result = deduplicateItems(interleaved);
    if (!result.length && fallbackQueries.length) {
      result = await getCollectionByQueries(`fallback_genre:${genre}`, fallbackQueries);
    }

    collectionCache.set(cacheKey, result);
    return result;
  }

  let newReleasesCache = null;
  async function getNewReleases() {
    if (newReleasesCache) return newReleasesCache;
    const currentYear = new Date().getFullYear();
    const prevYear = currentYear - 1;

    const [mCurr, sCurr, mTop, sTop] = await Promise.all([
      fetchCinemetaByYear("movie", currentYear).catch(() => []),
      fetchCinemetaByYear("series", currentYear).catch(() => []),
      getTrendingMovies().catch(() => []),
      getTrendingSeries().catch(() => []),
    ]);

    let items = [];
    const maxCurr = Math.max(mCurr.length, sCurr.length);
    for (let i = 0; i < maxCurr && items.length < 20; i++) {
      if (mCurr[i]) items.push(mCurr[i]);
      if (sCurr[i]) items.push(sCurr[i]);
    }

    // If year catalog is empty/thin (e.g., early January or endpoint shift), fill with newest live trending
    if (items.length < 12) {
      const recentTrending = [...mTop, ...sTop]
        .filter((it) => Number(it.year) >= prevYear)
        .sort((a, b) => (Number(b.year) || 0) - (Number(a.year) || 0) || (b.externalRating || 0) - (a.externalRating || 0));
      items = deduplicateItems([...items, ...recentTrending]);
    }

    // Final safety fallback: newest from live top catalogs
    if (items.length < 8) {
      const newest = [...mTop, ...sTop].sort((a, b) => (Number(b.year) || 0) - (Number(a.year) || 0));
      items = deduplicateItems([...items, ...newest]);
    }

    newReleasesCache = items.slice(0, 20);
    return newReleasesCache;
  }

  /* ---------------- Home Feeds ---------------- */
  async function getTrendingMovies() {
    if (trendingMoviesCache) return trendingMoviesCache;
    trendingMoviesCache = (await fetchCinemetaCatalog("movie").catch(() => [])).slice(0, 20);
    return trendingMoviesCache;
  }

  async function getTrendingSeries() {
    if (trendingSeriesCache) return trendingSeriesCache;
    trendingSeriesCache = (await fetchCinemetaCatalog("series").catch(() => [])).slice(0, 20);
    return trendingSeriesCache;
  }

  async function getCinemaReads() {
    if (readsCache) return readsCache;
    const articles = await Promise.all(
      CS.CONFIG.CINEMA_JOURNAL_TOPICS.map(async (topic) => {
        const url = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(topic.wikiTitle)}&prop=extracts|pageimages&exintro=true&explaintext=true&piprop=thumbnail&pithumbsize=700&format=json&origin=*`;
        try {
          const res = await fetch(url);
          if (!res.ok) return null;
          const page = Object.values((await res.json())?.query?.pages || {})[0];
          if (!page || page.missing !== undefined) return null;
          const words = (page.extract || "").split(/\s+/).length;
          return {
            id: `read_${page.pageid}`,
            category: topic.category,
            title: page.title,
            extract: page.extract || "",
            thumbnail: sanitizeUrl(page.thumbnail?.source || ""),
            readTime: `${Math.max(2, Math.round(words / 180))} min read`,
            url: `https://en.wikipedia.org/?curid=${page.pageid}`,
          };
        } catch {
          return null;
        }
      })
    );
    readsCache = articles.filter(Boolean);
    return readsCache;
  }

  CS.api = {
    searchMedia,
    searchQuickSuggestions,
    enrichMediaDetails,
    getTrendingMovies,
    getTrendingSeries,
    getNewReleases,
    getLiveGenreCatalog,
    getCollectionByQueries,
    getSimilarMedia,
    getCinemaReads,
  };
})(window.CineShelf);
