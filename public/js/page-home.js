(async function (CS) {
  "use strict";
  const user = await CS.layout.initPage("home");
  if (!user) return;

  const { escapeHtml, formatRuntime, renderSkeletons, renderDiscoverCard, renderPoster, getSeasonBreakdown, detailUrl, showToast } = CS.utils;
  const { LANGUAGE_SHELVES, MOOD_SHELVES, STATUS_LABELS } = CS.CONFIG;

  const trackedMap = new Map();
  const refreshTrackedMap = () => {
    trackedMap.clear();
    (CS.libraryItems || []).forEach((it) => {
      trackedMap.set(it.externalKey, it);
      if (it.imdbId) trackedMap.set(`imdb:${it.imdbId}`, it);
    });
  };
  refreshTrackedMap();

  const findTracked = (m) => trackedMap.get(m.externalKey) || (m.imdbId ? trackedMap.get(`imdb:${m.imdbId}`) : null);

  let heroSlides = [], heroIdx = 0, heroTimer = null, reads = [];

  function renderHero() {
    const el = document.getElementById("hero-spotlight");
    if (!heroSlides.length) return;
    const s = heroSlides[heroIdx % heroSlides.length];
    const bg = s.backdrop || s.poster || "";
    const href = detailUrl(s);
    const tracked = findTracked(s);
    const meta = [s.year, ...(s.genres || []).slice(0, 3), s.runtime ? formatRuntime(s.runtime) : ""].filter(Boolean).join(" · ");
    el.innerHTML = `
      ${bg ? `<div class="hero-backdrop" style="background-image:url('${escapeHtml(bg)}')"></div>` : ""}
      <div class="hero-scrim"></div>
      <div class="hero-content">
        <div class="hero-eyebrow"><span class="hero-pill accent">Trending #${heroIdx + 1}</span><span class="hero-pill">${s.type === "series" ? "Series" : "Movie"}</span>${s.externalRating ? `<span class="hero-pill rating">★ ${escapeHtml(s.externalRating)} IMDb</span>` : ""}</div>
        <h2 class="hero-title">${escapeHtml(s.title)}</h2>
        ${meta ? `<div class="hero-meta">${escapeHtml(meta)}</div>` : ""}
        ${s.summary ? `<p class="hero-desc">${escapeHtml(s.summary)}</p>` : ""}
        <div class="hero-actions">
          <a href="${href}" class="btn btn-primary" style="text-decoration:none;">View Details &amp; Reviews</a>
          ${tracked ? `<a href="${href}" class="btn btn-ghost-light" style="text-decoration:none;">✓ In Library</a>` : `<button type="button" class="btn btn-ghost-light" data-action="add-media" data-media='${escapeHtml(JSON.stringify(s))}'>+ Add to Library</button>`}
        </div>
      </div>
      <div class="hero-nav-controls">
        <button type="button" class="hero-arrow" data-hero-step="-1">‹</button>
        <div class="hero-dots">${heroSlides.map((_, i) => `<button type="button" class="hero-dot ${i === heroIdx ? "active" : ""}" data-hero-dot="${i}"></button>`).join("")}</div>
        <button type="button" class="hero-arrow" data-hero-step="1">›</button>
      </div>
    `;
  }

  function startHero() {
    clearInterval(heroTimer);
    if (heroSlides.length > 1) heroTimer = setInterval(() => { heroIdx = (heroIdx + 1) % heroSlides.length; renderHero(); }, 7000);
  }

  function renderContinue() {
    const active = (CS.libraryItems || []).filter((it) => it.status === "watching" || it.status === "on_hold");
    const sec = document.getElementById("continue-watching-section");
    if (!active.length) return sec.classList.add("hidden");
    sec.classList.remove("hidden");
    document.getElementById("rail-continue").innerHTML = active.map((it) => {
      const isSeries = it.type === "series";
      const sb = isSeries ? getSeasonBreakdown(it) : null;
      const a = sb?.activeSeason;
      const pct = a ? a.pct : sb?.totalEpisodes ? Math.round((sb.watchedEpisodes / sb.totalEpisodes) * 100) : 0;
      const href = detailUrl(it);
      return `
        <div class="continue-card">
          <a href="${href}" class="continue-poster">${renderPoster(it, "")}</a>
          <div class="continue-body">
            <a href="${href}" class="continue-title" style="text-decoration:none;color:inherit;">${escapeHtml(it.title)}</a>
            <div class="continue-meta">${isSeries ? (a ? `S${a.season} · ${a.watched}/${a.total} eps · ${sb.completedSeasons}/${sb.totalSeasons} Seasons` : `${sb.watchedEpisodes}/${sb.totalEpisodes || "?"} eps`) : STATUS_LABELS[it.status]}</div>
            ${isSeries && (a || sb.totalEpisodes > 0) ? `<div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>` : ""}
            <div style="margin-top:auto;display:flex;gap:6px;">
              ${isSeries ? `<button type="button" class="btn btn-primary btn-sm" style="flex:1;" data-cw-step="${escapeHtml(it.id)}">+1 Ep</button>` : ""}
              <a href="${href}" class="btn btn-ghost btn-sm" style="text-decoration:none;">Open</a>
            </div>
          </div>
        </div>
      `;
    }).join("");
  }

  renderContinue();

  // Skeletons
  ["rail-new-releases", "rail-trending-movies", "rail-trending-series", "rail-top-rated", "rail-regional", "rail-genre"].forEach((id) => {
    document.getElementById(id).innerHTML = renderSkeletons(7);
  });

  // Explorer tabs
  let curLang = LANGUAGE_SHELVES[0].id, curMood = MOOD_SHELVES[0].id;
  document.getElementById("language-tabs").innerHTML = LANGUAGE_SHELVES.map((s) => `<button type="button" class="pill ${s.id === curLang ? "active" : ""}" data-lang="${s.id}">${escapeHtml(s.label)}</button>`).join("");
  document.getElementById("mood-pills").innerHTML = MOOD_SHELVES.map((s) => `<button type="button" class="pill ${s.id === curMood ? "active" : ""}" data-mood="${s.id}">${escapeHtml(s.label)}</button>`).join("");

  async function loadCol(kind, id, mountId) {
    document.getElementById(mountId).innerHTML = renderSkeletons(6);
    const res = await CS.api.mediaCollection(kind, id);
    const items = res.items || [];
    document.getElementById(mountId).innerHTML = items.length ? items.map((m) => renderDiscoverCard(m, findTracked(m))).join("") : `<p class="section-meta" style="padding:18px 0;">Unable to load right now.</p>`;
  }

  // Fetch home data from Express backend API
  const home = await CS.api.mediaHome();
  if (home.ok) {
    document.getElementById("new-releases-title").textContent = `New Releases (${home.year || new Date().getFullYear()})`;
    const movies = home.trendingMovies || [], series = home.trendingSeries || [];
    heroSlides = [];
    for (let i = 0; i < 3; i++) { if (movies[i]) heroSlides.push(movies[i]); if (series[i]) heroSlides.push(series[i]); }
    renderHero();
    startHero();
    document.getElementById("rail-new-releases").innerHTML = (home.newReleases || []).map((m) => renderDiscoverCard(m, findTracked(m))).join("");
    document.getElementById("rail-trending-movies").innerHTML = movies.map((m) => renderDiscoverCard(m, findTracked(m))).join("");
    document.getElementById("rail-trending-series").innerHTML = series.map((m) => renderDiscoverCard(m, findTracked(m))).join("");
    const topRated = [...movies, ...series].filter((x) => x.externalRating).sort((a, b) => b.externalRating - a.externalRating).slice(0, 16);
    document.getElementById("rail-top-rated").innerHTML = topRated.map((m) => renderDiscoverCard(m, findTracked(m))).join("");
    reads = home.cinemaReads || [];
    document.getElementById("cinema-reads-grid").innerHTML = reads.map((a) => `
      <button type="button" class="read-card" data-read-id="${escapeHtml(a.id)}">
        <div class="read-thumb-wrap">${a.thumbnail ? `<img class="read-thumb" src="${escapeHtml(a.thumbnail)}" alt="" loading="lazy" />` : ""}<span class="read-category">${escapeHtml(a.category)}</span></div>
        <div class="read-body"><h4 class="read-title">${escapeHtml(a.title)}</h4><p class="read-excerpt">${escapeHtml(a.extract)}</p><div class="read-footer"><span>Read article →</span><span class="read-time">${escapeHtml(a.readTime)}</span></div></div>
      </button>
    `).join("");
  }

  loadCol("lang", curLang, "rail-regional");
  loadCol("mood", curMood, "rail-genre");

  document.getElementById("hero-spotlight").addEventListener("mouseenter", () => clearInterval(heroTimer));
  document.getElementById("hero-spotlight").addEventListener("mouseleave", startHero);

  document.addEventListener("click", async (e) => {
    const hs = e.target.closest("[data-hero-step]");
    if (hs) { heroIdx = (heroIdx + Number(hs.dataset.heroStep) + heroSlides.length) % heroSlides.length; renderHero(); startHero(); }
    const hd = e.target.closest("[data-hero-dot]");
    if (hd) { heroIdx = Number(hd.dataset.heroDot); renderHero(); startHero(); }
    const lt = e.target.closest("[data-lang]");
    if (lt) { curLang = lt.dataset.lang; document.querySelectorAll("[data-lang]").forEach((b) => b.classList.toggle("active", b === lt)); loadCol("lang", curLang, "rail-regional"); }
    const mt = e.target.closest("[data-mood]");
    if (mt) { curMood = mt.dataset.mood; document.querySelectorAll("[data-mood]").forEach((b) => b.classList.toggle("active", b === mt)); loadCol("mood", curMood, "rail-genre"); }
    const rs = e.target.closest("[data-rail-scroll]");
    if (rs) document.getElementById(rs.dataset.railScroll)?.scrollBy({ left: Number(rs.dataset.dir) * 560, behavior: "smooth" });
    const rd = e.target.closest("[data-read-id]");
    if (rd) {
      const a = reads.find((x) => x.id === rd.dataset.readId);
      if (a) {
        document.getElementById("reader-modal-body").innerHTML = `${a.thumbnail ? `<img class="reader-hero-img" src="${escapeHtml(a.thumbnail)}" alt="" />` : ""}<div class="detail-badges"><span class="detail-pill movie">${escapeHtml(a.category)}</span><span class="detail-pill">${escapeHtml(a.readTime)}</span></div><h3 class="detail-title">${escapeHtml(a.title)}</h3><div class="reader-article-text">${escapeHtml(a.extract)}</div><div class="modal-actions" style="margin-top:20px;"><button type="button" class="btn btn-ghost" data-close-modal="reader-modal">Close</button><a href="${escapeHtml(a.url)}" target="_blank" rel="noopener" class="btn btn-primary" style="text-decoration:none;">Read on Wikipedia ↗</a></div>`;
        document.getElementById("reader-modal").classList.remove("hidden");
        document.body.style.overflow = "hidden";
      }
    }
    const cw = e.target.closest("[data-cw-step]");
    if (cw) {
      const res = await CS.api.stepEpisode(cw.dataset.cwStep, 1);
      if (res.ok) {
        CS.libraryItems = CS.libraryItems.map((x) => (x.id === res.item.id ? res.item : x));
        refreshTrackedMap();
        renderContinue();
        showToast("Updated progress!", "success", 1800);
      }
    }
  });
})(window.CineShelf);
