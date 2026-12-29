(function (CS) {
  "use strict";

  const STAR_PATH = "M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z";
  const HEART_SVG = `<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.8"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`;
  const HEART_OUTLINE_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`;
  const TRASH_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>`;

  let starSeq = 0;

  function escapeHtml(v) {
    if (v === null || v === undefined) return "";
    return String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function formatDate(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString(undefined, { month: "short", year: "numeric" });
  }

  function formatRuntime(minutes) {
    const m = Math.round(Number(minutes) || 0);
    if (!m || m <= 0) return "";
    const h = Math.floor(m / 60);
    const r = m % 60;
    if (!h) return `${r}m`;
    return r ? `${h}h ${r}m` : `${h}h`;
  }

  function formatTotalDuration(totalMinutes) {
    const m = Math.round(Number(totalMinutes) || 0);
    if (!m || m <= 0) return "";
    const days = Math.floor(m / 1440);
    const rem = m % 1440;
    const hrs = Math.floor(rem / 60);
    const mins = rem % 60;
    const parts = [];
    if (days > 0) parts.push(`${days} ${days === 1 ? "day" : "days"}`);
    if (hrs > 0) parts.push(`${hrs} ${hrs === 1 ? "hr" : "hrs"}`);
    if (days === 0 && mins > 0) parts.push(`${mins} min`);
    if (days > 0 && hrs === 0 && mins > 0) parts.push(`${mins} min`);
    return parts.join(" ");
  }

  function getInitials(name) {
    const parts = String(name || "U").trim().split(/\s+/).filter(Boolean);
    return parts.length >= 2 ? (parts[0][0] + parts[1][0]).toUpperCase() : String(name || "U").slice(0, 2).toUpperCase();
  }

  function debounce(fn, delay = 200) {
    let timer;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), delay);
    };
  }

  function showToast(msg, type = "info", duration = 3200) {
    let c = document.getElementById("toast-container");
    if (!c) {
      c = document.createElement("div");
      c.id = "toast-container";
      c.className = "toast-container";
      document.body.appendChild(c);
    }
    const el = document.createElement("div");
    el.className = `toast ${type}`;
    el.innerHTML = `<span class="toast-dot"></span><span>${escapeHtml(msg)}</span>`;
    c.appendChild(el);
    setTimeout(() => {
      el.classList.add("leaving");
      setTimeout(() => el.remove(), 220);
    }, duration);
  }

  function renderPoster(media, cls = "poster-img") {
    if (media.poster) return `<img class="${cls}" src="${escapeHtml(media.poster)}" alt="${escapeHtml(media.title)} poster" loading="lazy" />`;
    return `<div class="poster-placeholder"><span>${escapeHtml(media.title)}</span></div>`;
  }

  function renderStars(itemId, rating, large = false, action = "rate") {
    const val = Number(rating) || 0;
    const html = [1, 2, 3, 4, 5].map((n) => {
      const full = val >= n;
      const half = !full && val >= n - 0.5;
      let svg;
      if (full) svg = `<svg viewBox="0 0 24 24" fill="var(--star)" stroke="var(--star)" stroke-width="1.2"><path d="${STAR_PATH}"/></svg>`;
      else if (half) {
        const gid = `hs_${++starSeq}`;
        svg = `<svg viewBox="0 0 24 24"><defs><linearGradient id="${gid}"><stop offset="50%" stop-color="var(--star)"/><stop offset="50%" stop-color="transparent"/></linearGradient></defs><path d="${STAR_PATH}" fill="url(#${gid})" stroke="var(--star)" stroke-width="1.6"/></svg>`;
      } else svg = `<svg viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" stroke-width="1.7"><path d="${STAR_PATH}"/></svg>`;
      return `<span class="star-half-wrap">${svg}<button type="button" class="star-hit left" data-action="${action}" data-id="${escapeHtml(itemId)}" data-rating="${n - 0.5}" aria-label="Rate ${n - 0.5}"></button><button type="button" class="star-hit right" data-action="${action}" data-id="${escapeHtml(itemId)}" data-rating="${n}" aria-label="Rate ${n}"></button></span>`;
    }).join("");
    return `<div class="star-row ${large ? "star-lg" : ""}">${html}${large ? `<span class="rating-label">${val ? `${val} / 5` : "Not rated"}</span>` : ""}</div>`;
  }

  function renderSkeletons(count = 7) {
    return Array.from({ length: count }).map(() => `<div class="skeleton-card"><div class="skeleton-box skeleton-poster"></div><div class="skeleton-box skeleton-line"></div><div class="skeleton-box skeleton-line short"></div></div>`).join("");
  }

  function makeEpKey(season, num) { return `S${Number(season)}E${Number(num)}`; }

  function ensureWatchedKeys(item) {
    if (Array.isArray(item?.watchedEpKeys)) return item.watchedEpKeys;
    const seasons = Array.isArray(item?.seasonsSummary) ? item.seasonsSummary : [];
    const cnt = Math.max(0, Math.floor(Number(item?.watchedEpisodes) || 0));
    if (!seasons.length || !cnt) return [];
    const all = [];
    seasons.forEach((s) => { for (let e = 1; e <= s.total; e++) all.push(makeEpKey(s.season, e)); });
    return all.slice(0, cnt);
  }

  function getSeasonBreakdown(item) {
    const seasons = Array.isArray(item?.seasonsSummary) ? item.seasonsSummary : [];
    if (!seasons.length) {
      return { seasons: [], totalSeasons: 0, completedSeasons: 0, activeSeason: null, totalEpisodes: Number(item?.totalEpisodes) || 0, watchedEpisodes: Number(item?.watchedEpisodes) || 0 };
    }
    const set = new Set(ensureWatchedKeys(item));
    const breakdown = seasons.map((s) => {
      let w = 0;
      for (let e = 1; e <= s.total; e++) if (set.has(makeEpKey(s.season, e))) w++;
      const rem = Math.max(0, s.total - w);
      return { season: s.season, total: s.total, watched: w, remaining: rem, pct: s.total ? Math.min(100, Math.round((w / s.total) * 100)) : 0, completed: s.total > 0 && w >= s.total };
    });
    return {
      seasons: breakdown,
      totalSeasons: breakdown.length,
      completedSeasons: breakdown.filter((s) => s.completed).length,
      activeSeason: breakdown.find((s) => !s.completed) || breakdown[breakdown.length - 1],
      totalEpisodes: breakdown.reduce((a, s) => a + s.total, 0),
      watchedEpisodes: breakdown.reduce((a, s) => a + s.watched, 0),
    };
  }

  function detailUrl(media) {
    const p = new URLSearchParams();
    p.set("key", media.externalKey || "");
    p.set("type", media.type || "movie");
    if (media.sourceId) p.set("id", media.sourceId);
    if (media.imdbId) p.set("imdb", media.imdbId);
    if (media.title) p.set("title", media.title);
    if (media.year) p.set("year", media.year);
    return `/detail?${p.toString()}`;
  }

  function renderDiscoverCard(media, trackedItem) {
    const isSeries = media.type === "series";
    const meta = [media.year, media.genres?.[0] || (media.runtime ? formatRuntime(media.runtime) : "")].filter(Boolean).join(" · ") || (isSeries ? "Web Series" : "Movie");
    const href = detailUrl(media);
    return `
      <article class="media-card">
        <a href="${href}" class="poster-frame" style="display:block;text-decoration:none;">
          ${renderPoster(media)}
          <div class="poster-scrim"></div>
          <span class="type-badge ${isSeries ? "series" : "movie"}">${isSeries ? "Series" : "Movie"}</span>
          <div class="poster-bottom-meta">
            ${media.externalRating ? `<span class="external-rating"><span class="star-glyph">★</span>${escapeHtml(media.externalRating)}</span>` : `<span></span>`}
            ${trackedItem ? `<span class="status-chip ${escapeHtml(trackedItem.status)}">${escapeHtml(CS.CONFIG.STATUS_LABELS[trackedItem.status] || trackedItem.status)}</span>` : ""}
          </div>
        </a>
        <div class="card-body">
          <a href="${href}" class="card-title" style="text-decoration:none;color:inherit;">${escapeHtml(media.title)}</a>
          <p class="card-meta">${escapeHtml(meta)}</p>
          <div class="card-footer">
            ${
              trackedItem
                ? `<a href="${href}" class="btn btn-secondary btn-sm btn-block" style="text-decoration:none;">✓ Tracked · Open</a>`
                : `<button type="button" class="btn btn-primary btn-sm btn-block" data-action="add-media" data-media='${escapeHtml(JSON.stringify({ externalKey: media.externalKey, imdbId: media.imdbId || "", source: media.source || "cinemeta", sourceId: media.sourceId || "", type: media.type, title: media.title, year: media.year || "", poster: media.poster || "", backdrop: media.backdrop || "", genres: media.genres || [], summary: media.summary || "", runtime: media.runtime || 0, externalRating: media.externalRating ?? null }))}'>+ Add to List</button>`
            }
          </div>
        </div>
      </article>
    `;
  }

  let pendingConfirm = null;
  function showConfirmModal({ title, message, confirmText = "Yes, Delete", onConfirm }) {
    const m = document.getElementById("confirm-modal");
    if (!m) return;
    document.getElementById("confirm-modal-title").textContent = title;
    document.getElementById("confirm-modal-message").textContent = message;
    document.getElementById("confirm-yes-btn").textContent = confirmText;
    pendingConfirm = onConfirm;
    m.classList.remove("hidden");
    document.body.style.overflow = "hidden";
  }

  function runPendingConfirm() {
    const fn = pendingConfirm;
    pendingConfirm = null;
    const m = document.getElementById("confirm-modal");
    if (m) m.classList.add("hidden");
    document.body.style.overflow = "";
    if (typeof fn === "function") fn();
  }

  CS.utils = {
    HEART_SVG,
    HEART_OUTLINE_SVG,
    TRASH_SVG,
    escapeHtml,
    formatDate,
    formatRuntime,
    formatTotalDuration,
    getInitials,
    debounce,
    showToast,
    renderPoster,
    renderStars,
    renderSkeletons,
    renderDiscoverCard,
    makeEpKey,
    ensureWatchedKeys,
    getSeasonBreakdown,
    detailUrl,
    showConfirmModal,
    runPendingConfirm,
  };
})(window.CineShelf);
