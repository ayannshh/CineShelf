/* ============================================================
   CineShelf UI Renderers — Complete Feature Set
   ============================================================ */

(function (CS) {
  "use strict";

  const { escapeHtml, formatDate, formatRuntime, formatTotalDuration, getInitials } = CS.utils;
  const { STATUS_LABELS, MAX_FAV_MOVIES, MAX_FAV_SERIES, AVATAR_COLORS } = CS.CONFIG;

  const HEART_SVG = `<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`;
  const HEART_OUTLINE_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`;
  const TRASH_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>`;
  const STAR_PATH = `M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z`;

  let starGradSeq = 0;

  function renderPoster(media, cssClass = "poster-img") {
    if (media.poster) {
      return `<img class="${cssClass}" src="${escapeHtml(media.poster)}" alt="${escapeHtml(media.title)} poster" loading="lazy" />`;
    }
    return `<div class="poster-placeholder"><span>${escapeHtml(media.title)}</span></div>`;
  }

  /* ---------------- Half-Star Interactive Rating (0.5 - 5.0) ---------------- */
  function renderStars(itemId, rating, large = false, actionName = "rate") {
    const val = Number(rating) || 0;
    const stars = [1, 2, 3, 4, 5]
      .map((n) => {
        const isFull = val >= n;
        const isHalf = !isFull && val >= n - 0.5;
        let svg;
        if (isFull) {
          svg = `<svg viewBox="0 0 24 24" fill="var(--star)" stroke="var(--star)" stroke-width="1.2"><path d="${STAR_PATH}"/></svg>`;
        } else if (isHalf) {
          const gid = `hs_${++starGradSeq}`;
          svg = `<svg viewBox="0 0 24 24"><defs><linearGradient id="${gid}"><stop offset="50%" stop-color="var(--star)"/><stop offset="50%" stop-color="transparent"/></linearGradient></defs><path d="${STAR_PATH}" fill="url(#${gid})" stroke="var(--star)" stroke-width="1.6"/></svg>`;
        } else {
          svg = `<svg viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" stroke-width="1.7"><path d="${STAR_PATH}"/></svg>`;
        }

        return `
          <span class="star-half-wrap">
            ${svg}
            <button type="button" class="star-hit left" data-action="${actionName}" data-id="${escapeHtml(itemId)}" data-rating="${n - 0.5}" title="Rate ${n - 0.5}/5" aria-label="Rate ${n - 0.5} stars"></button>
            <button type="button" class="star-hit right" data-action="${actionName}" data-id="${escapeHtml(itemId)}" data-rating="${n}" title="Rate ${n}/5" aria-label="Rate ${n} stars"></button>
          </span>
        `;
      })
      .join("");

    return `
      <div class="star-row ${large ? "star-lg" : ""}">
        ${stars}
        ${large ? `<span class="rating-label">${val ? `${val} / 5` : "Not rated"}</span>` : ""}
      </div>
    `;
  }

  function renderSkeletons(count = 8) {
    return Array.from({ length: count })
      .map(
        () => `
        <div class="skeleton-card" aria-hidden="true">
          <div class="skeleton-box skeleton-poster"></div>
          <div class="skeleton-box skeleton-line"></div>
          <div class="skeleton-box skeleton-line short"></div>
        </div>
      `
      )
      .join("");
  }

  /* ---------------- Continue Watching Rail ---------------- */
  function renderContinueWatching(items) {
    return items
      .map((it) => {
        const isSeries = it.type === "series";
        const sb = isSeries ? CS.storage.getSeasonBreakdown(it) : null;
        const activeS = sb?.activeSeason;
        const pct = activeS ? activeS.pct : sb && sb.totalEpisodes > 0 ? Math.min(100, Math.round((sb.watchedEpisodes / sb.totalEpisodes) * 100)) : 0;
        const hasUpcoming = it.nextEpisodeDate && it.nextEpisodeDate >= new Date().toISOString().slice(0, 10);

        const metaLine = isSeries
          ? activeS
            ? `S${activeS.season} · ${activeS.watched}/${activeS.total} eps · ${sb.completedSeasons}/${sb.totalSeasons} Seasons`
            : `${sb.watchedEpisodes}${sb.totalEpisodes ? ` / ${sb.totalEpisodes}` : ""} eps`
          : STATUS_LABELS[it.status] || it.status;

        return `
          <div class="continue-card">
            <div class="continue-poster" data-action="open-library-detail" data-id="${escapeHtml(it.id)}">
              ${renderPoster(it, "")}
            </div>
            <div class="continue-body">
              <div class="continue-title" data-action="open-library-detail" data-id="${escapeHtml(it.id)}">${escapeHtml(it.title)}</div>
              <div class="continue-meta">${escapeHtml(metaLine)}</div>
              ${hasUpcoming ? `<span class="upcoming-badge">Next ${escapeHtml(it.nextEpisodeLabel)}: ${escapeHtml(it.nextEpisodeDate)}</span>` : ""}
              ${isSeries && (activeS || sb.totalEpisodes > 0) ? `<div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>` : ""}
              <div style="margin-top:auto;display:flex;gap:6px;">
                ${
                  isSeries
                    ? `<button type="button" class="btn btn-primary btn-sm" style="flex:1;" data-action="ep-step" data-id="${escapeHtml(it.id)}" data-delta="1" ${sb.totalEpisodes > 0 && sb.watchedEpisodes >= sb.totalEpisodes ? "disabled" : ""}>+1 Ep</button>`
                    : `<button type="button" class="btn btn-secondary btn-sm" style="flex:1;" data-action="toggle-movie-watched" data-id="${escapeHtml(it.id)}">Mark Watched</button>`
                }
                <button type="button" class="btn btn-ghost btn-sm" data-action="open-library-detail" data-id="${escapeHtml(it.id)}">Open</button>
              </div>
            </div>
          </div>
        `;
      })
      .join("");
  }

  /* ---------------- Hero Spotlight Carousel ---------------- */
  function renderHeroSpotlight(slides, activeIndex, trackedByKey) {
    if (!slides.length) {
      return `
        <div class="hero-content" style="justify-content:center;">
          <h2 class="hero-title">Discover World Cinema</h2>
          <p class="hero-desc">Search any Hindi, Bengali, English, Korean, or global movie and web series using the search bar above.</p>
        </div>
      `;
    }

    const slide = slides[activeIndex % slides.length];
    const isSeries = slide.type === "series";
    const bg = slide.backdrop || slide.poster || "";
    const tracked = trackedByKey.get(slide.externalKey) || (slide.imdbId ? trackedByKey.get(`imdb:${slide.imdbId}`) : null);
    const meta = [slide.year, ...(slide.genres || []).slice(0, 3), slide.runtime ? formatRuntime(slide.runtime) : ""].filter(Boolean).join(" · ");

    return `
      ${bg ? `<div class="hero-backdrop" style="background-image:url('${escapeHtml(bg)}')"></div>` : ""}
      <div class="hero-scrim"></div>
      <div class="hero-content">
        <div class="hero-eyebrow">
          <span class="hero-pill accent">Trending #${activeIndex + 1}</span>
          <span class="hero-pill">${isSeries ? "Series" : "Movie"}</span>
          ${slide.externalRating ? `<span class="hero-pill rating">★ ${escapeHtml(slide.externalRating)} IMDb</span>` : ""}
        </div>
        <h2 class="hero-title">${escapeHtml(slide.title)}</h2>
        ${meta ? `<div class="hero-meta">${escapeHtml(meta)}</div>` : ""}
        ${slide.summary ? `<p class="hero-desc">${escapeHtml(slide.summary)}</p>` : ""}
        <div class="hero-actions">
          <button type="button" class="btn btn-primary" data-action="open-detail" data-key="${escapeHtml(slide.externalKey)}">
            View Details &amp; Reviews
          </button>
          ${
            tracked
              ? `<button type="button" class="btn btn-ghost-light" data-action="open-detail" data-key="${escapeHtml(slide.externalKey)}">✓ In Library</button>`
              : `<button type="button" class="btn btn-ghost-light" data-action="add-media" data-key="${escapeHtml(slide.externalKey)}">+ Add to Library</button>`
          }
        </div>
      </div>

      <div class="hero-nav-controls">
        <button type="button" class="hero-arrow" data-action="hero-step" data-delta="-1" aria-label="Previous spotlight">‹</button>
        <div class="hero-dots">
          ${slides
            .map((_, idx) => `<button type="button" class="hero-dot ${idx === activeIndex ? "active" : ""}" data-action="hero-dot" data-index="${idx}" aria-label="Slide ${idx + 1}"></button>`)
            .join("")}
        </div>
        <button type="button" class="hero-arrow" data-action="hero-step" data-delta="1" aria-label="Next spotlight">›</button>
      </div>
    `;
  }

  /* ---------------- Discover / Rail Card ---------------- */
  function renderDiscoverCard(media, trackedItem) {
    const isSeries = media.type === "series";
    const metaParts = [];
    if (media.year) metaParts.push(media.year);
    if (media.genres?.length) metaParts.push(media.genres[0]);
    else if (media.runtime) metaParts.push(formatRuntime(media.runtime));

    return `
      <article class="media-card">
        <div class="poster-frame" data-action="open-detail" data-key="${escapeHtml(media.externalKey)}">
          ${renderPoster(media)}
          <div class="poster-scrim"></div>
          <span class="type-badge ${isSeries ? "series" : "movie"}">${isSeries ? "Series" : "Movie"}</span>
          ${
            trackedItem
              ? `<button type="button" class="poster-fav-btn ${trackedItem.isFavorite ? "active" : ""}" data-action="toggle-fav" data-id="${escapeHtml(trackedItem.id)}" aria-label="Toggle favorite">${trackedItem.isFavorite ? HEART_SVG : HEART_OUTLINE_SVG}</button>`
              : ""
          }
          <div class="poster-bottom-meta">
            ${media.externalRating ? `<span class="external-rating"><span class="star-glyph">★</span>${escapeHtml(media.externalRating)}</span>` : `<span></span>`}
            ${trackedItem ? `<span class="status-chip ${escapeHtml(trackedItem.status)}">${escapeHtml(STATUS_LABELS[trackedItem.status] || trackedItem.status)}</span>` : ""}
          </div>
        </div>
        <div class="card-body">
          <h4 class="card-title" data-action="open-detail" data-key="${escapeHtml(media.externalKey)}">${escapeHtml(media.title)}</h4>
          <p class="card-meta">${escapeHtml(metaParts.join(" · ") || (isSeries ? "Web Series" : "Movie"))}</p>
          <div class="card-footer">
            ${
              trackedItem
                ? `<button type="button" class="btn btn-secondary btn-sm btn-block" data-action="open-library-detail" data-id="${escapeHtml(trackedItem.id)}">✓ Tracked · Open</button>`
                : `<button type="button" class="btn btn-primary btn-sm btn-block" data-action="add-media" data-key="${escapeHtml(media.externalKey)}">+ Add to List</button>`
            }
          </div>
        </div>
      </article>
    `;
  }

  /* ---------------- Editorial Cinema Journal ---------------- */
  function renderCinemaReads(articles) {
    if (!articles.length) return `<p class="section-meta">Editorial articles will load when connected to the internet.</p>`;
    return articles
      .map(
        (a) => `
        <button type="button" class="read-card" data-action="open-reader" data-id="${escapeHtml(a.id)}">
          <div class="read-thumb-wrap">
            ${a.thumbnail ? `<img class="read-thumb" src="${escapeHtml(a.thumbnail)}" alt="${escapeHtml(a.title)}" loading="lazy" />` : ""}
            <span class="read-category">${escapeHtml(a.category)}</span>
          </div>
          <div class="read-body">
            <h4 class="read-title">${escapeHtml(a.title)}</h4>
            <p class="read-excerpt">${escapeHtml(a.extract)}</p>
            <div class="read-footer">
              <span>Read article →</span>
              <span class="read-time">${escapeHtml(a.readTime)}</span>
            </div>
          </div>
        </button>
      `
      )
      .join("");
  }

  function renderReaderModal(article) {
    return `
      ${article.thumbnail ? `<img class="reader-hero-img" src="${escapeHtml(article.thumbnail)}" alt="${escapeHtml(article.title)}" />` : ""}
      <div class="detail-badges">
        <span class="detail-pill movie">${escapeHtml(article.category)}</span>
        <span class="detail-pill">${escapeHtml(article.readTime)}</span>
      </div>
      <h3 id="reader-modal-title" class="detail-title">${escapeHtml(article.title)}</h3>
      <div class="reader-article-text">${escapeHtml(article.extract)}</div>
      <div class="modal-actions" style="margin-top:22px;">
        <button type="button" class="btn btn-ghost" data-close-modal="reader-modal">Close</button>
        <a href="${escapeHtml(article.url)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary" style="text-decoration:none;">Read Full Article on Wikipedia ↗</a>
      </div>
    `;
  }

  /* ---------------- Full Detail Page ---------------- */
  function renderDetailPage({
    media,
    trackedItem,
    similarItems,
    trackedMap,
    communityReviews,
    revealedSpoilers,
    currentUser,
    draftReviewRating,
    draftReviewSpoiler,
    selectedSeason,
    isLoadingMeta,
  }) {
    const active = trackedItem
      ? { ...media, ...trackedItem, episodes: media.episodes || [], wikiExtra: media.wikiExtra || "" }
      : media;
    const isTracked = Boolean(trackedItem);
    const isSeries = active.type === "series";
    const bg = active.backdrop || active.poster || "";
    const total = Number(trackedItem ? trackedItem.totalEpisodes : active.totalEpisodes) || 0;
    const watched = Number(trackedItem?.watchedEpisodes) || 0;
    const remaining = total > 0 ? Math.max(0, total - watched) : null;
    const pct = total > 0 ? Math.min(100, Math.round((watched / total) * 100)) : 0;
    const hasUpcoming = active.nextEpisodeDate && active.nextEpisodeDate >= new Date().toISOString().slice(0, 10);
    const seasonBreakdown = isSeries && trackedItem
      ? CS.storage.getSeasonBreakdown({ ...trackedItem, seasonsSummary: media.seasonsSummary?.length ? media.seasonsSummary : trackedItem.seasonsSummary })
      : null;

    const avgEpMin = Number(active.runtime) || 0;
    const totalEpCount = seasonBreakdown?.totalEpisodes || Number(active.totalEpisodes) || (media.episodes?.length || 0);
    const totalSeriesMinutes = isSeries
      ? (Number(media.totalMinutes) || Number(active.totalMinutes) || (avgEpMin > 0 && totalEpCount > 0 ? avgEpMin * totalEpCount : 0))
      : 0;
    const formattedTotalBinge = isSeries && totalSeriesMinutes > 0 ? formatTotalDuration(totalSeriesMinutes) : "";

    const metaParts = [];
    if (active.year) metaParts.push(`<span>${escapeHtml(active.year)}</span>`);
    if (isSeries) {
      if (avgEpMin > 0) metaParts.push(`<span>${escapeHtml(formatRuntime(avgEpMin))} / ep avg</span>`);
      if (formattedTotalBinge) metaParts.push(`<span>${escapeHtml(formattedTotalBinge)} total</span>`);
    } else if (active.runtime) {
      metaParts.push(`<span>${escapeHtml(formatRuntime(active.runtime))}</span>`);
    }
    if (active.country) metaParts.push(`<span>${escapeHtml(active.country)}</span>`);
    if (active.showStatus) metaParts.push(`<span>${escapeHtml(active.showStatus)}</span>`);

    const imdbReviewsUrl = active.imdbId ? `https://www.imdb.com/title/${encodeURIComponent(active.imdbId)}/reviews` : "";
    const imdbTitleUrl = active.imdbId ? `https://www.imdb.com/title/${encodeURIComponent(active.imdbId)}/` : "";

    let episodeSectionHtml = "";
    if (isSeries) {
      const eps = media.episodes || [];
      if (isLoadingMeta && !eps.length) {
        episodeSectionHtml = `<div class="detail-panel glass-panel"><h3 class="detail-panel-title">Seasons &amp; Episodes</h3><p class="section-meta">Fetching all seasons &amp; episodes...</p></div>`;
      } else if (eps.length) {
        const seasonsMap = new Map();
        eps.forEach((ep) => {
          if (!seasonsMap.has(ep.season)) seasonsMap.set(ep.season, []);
          seasonsMap.get(ep.season).push(ep);
        });
        const seasons = Array.from(seasonsMap.keys()).sort((a, b) => a - b);
        const curSeason = seasons.includes(selectedSeason) ? selectedSeason : seasons[0];
        const seasonEps = seasonsMap.get(curSeason) || [];
        const watchedKeySet = isTracked ? new Set(CS.storage.ensureWatchedKeys(trackedItem)) : new Set();

        const seasonsOverviewHtml = seasons
          .map((s) => {
            const sEps = seasonsMap.get(s) || [];
            const sTotal = sEps.length;
            const sWatched = isTracked
              ? sEps.filter((ep) => watchedKeySet.has(CS.storage.makeEpKey(ep.season, ep.number))).length
              : 0;
            const sRem = Math.max(0, sTotal - sWatched);
            const sPct = sTotal > 0 ? Math.min(100, Math.round((sWatched / sTotal) * 100)) : 0;
            const sDone = sTotal > 0 && sWatched >= sTotal;

            return `
              <div class="season-row-card ${s === curSeason ? "active-season" : ""} ${sDone ? "completed" : ""}">
                <div class="season-row-head" data-action="select-season" data-season="${s}">
                  <div class="season-row-name">Season ${s}</div>
                  <div class="season-row-meta">${sTotal} episodes</div>
                </div>
                <div class="season-row-progress" data-action="select-season" data-season="${s}">
                  <div class="season-row-counts">
                    <span>${isTracked ? `${sWatched} / ${sTotal} watched` : `${sTotal} eps`}</span>
                    <span>${isTracked ? (sDone ? "Completed" : `${sRem} left`) : "Click to view"}</span>
                  </div>
                  ${isTracked ? `<div class="progress-track"><div class="progress-fill" style="width:${sPct}%"></div></div>` : ""}
                </div>
                ${
                  isTracked
                    ? `<div class="season-row-actions">
                        <button type="button" class="ep-btn" data-action="season-step" data-id="${escapeHtml(trackedItem.id)}" data-season="${s}" data-delta="-1" ${sWatched <= 0 ? "disabled" : ""} title="Decrease Season ${s}">−</button>
                        <button type="button" class="ep-btn" data-action="season-step" data-id="${escapeHtml(trackedItem.id)}" data-season="${s}" data-delta="1" ${sDone ? "disabled" : ""} title="Increase Season ${s}">+</button>
                        <button type="button" class="btn ${sDone ? "btn-ghost" : "btn-secondary"} btn-sm" data-action="${sDone ? "reset-season" : "mark-season"}" data-id="${escapeHtml(trackedItem.id)}" data-season="${s}">${sDone ? "Reset" : "Mark S" + s}</button>
                      </div>`
                    : `<div class="season-row-actions">
                        <button type="button" class="btn btn-ghost btn-sm" data-action="select-season" data-season="${s}">View</button>
                      </div>`
                }
              </div>
            `;
          })
          .join("");

        episodeSectionHtml = `
          <div class="detail-panel glass-panel">
            <div class="detail-panel-title">
              <span>Seasons (${seasons.length} · ${eps.length} eps total)</span>
              ${hasUpcoming ? `<span class="upcoming-badge">Next ${escapeHtml(active.nextEpisodeLabel)}: ${escapeHtml(active.nextEpisodeDate)}</span>` : `<span class="section-meta">${isTracked ? `${seasonBreakdown?.completedSeasons || 0} / ${seasons.length} seasons done` : "Add to library to track"}</span>`}
            </div>

            <div class="season-tracker-list">
              ${seasonsOverviewHtml}
            </div>

            <div class="detail-panel-title" style="margin-top:6px;">
              <span>Season ${curSeason} Episodes (${seasonEps.length})</span>
              <span class="section-meta">${isTracked ? "Click any episode to check / uncheck" : "Add to library to check off"}</span>
            </div>
            <div class="episode-grid-list">
              ${seasonEps
                .map((ep) => {
                  const key = CS.storage.makeEpKey(ep.season, ep.number);
                  const isWatched = isTracked && watchedKeySet.has(key);
                  return `
                    <button type="button" class="ep-rich-item ${isWatched ? "watched" : ""}" ${isTracked ? `data-action="toggle-episode" data-id="${escapeHtml(trackedItem.id)}" data-season="${ep.season}" data-ep="${ep.number}"` : "disabled"}>
                      ${ep.thumbnail ? `<img class="ep-rich-thumb" src="${escapeHtml(ep.thumbnail)}" alt="" loading="lazy" />` : `<div class="ep-rich-thumb-fallback">E${ep.number}</div>`}
                      <div>
                        <div class="ep-rich-title">S${ep.season} E${ep.number} · ${escapeHtml(ep.title)}</div>
                        <div class="ep-rich-sub">${escapeHtml(ep.airdate || `Season ${ep.season}`)}</div>
                        ${ep.overview ? `<div class="ep-rich-overview">${escapeHtml(ep.overview)}</div>` : ""}
                      </div>
                      <span class="episode-check">${isWatched ? "✓ Watched" : "Mark"}</span>
                    </button>
                  `;
                })
                .join("")}
            </div>
          </div>
        `;
      }
    }

    const myExistingReview = communityReviews.find((r) => r.userId === currentUser.id);
    const reviewCardsHtml = communityReviews
      .map((r) => {
        const likes = Array.isArray(r.likes) ? r.likes : [];
        const likedByMe = likes.includes(currentUser.id);
        const isBlurred = r.spoiler && !revealedSpoilers.has(r.id) && r.userId !== currentUser.id;
        return `
          <div class="review-card">
            <div class="review-header">
              <div class="review-author">
                <span class="avatar-circle avatar-sm" style="background:${escapeHtml(r.avatarColor)}">${escapeHtml(getInitials(r.authorName))}</span>
                <div>
                  <div class="review-author-name">${escapeHtml(r.authorName)} <span class="review-meta">@${escapeHtml(r.authorUsername)}</span></div>
                  <div class="review-meta">${escapeHtml(formatDate(r.updatedAt))}</div>
                </div>
              </div>
              <div style="display:flex;align-items:center;gap:8px;">
                ${r.rating ? `<span class="review-stars">★ ${r.rating}/5</span>` : ""}
                ${r.spoiler ? `<span class="upcoming-badge">Spoiler</span>` : ""}
                ${r.userId === currentUser.id ? `<button type="button" class="btn btn-ghost btn-sm" style="padding:3px 9px;font-size:0.74rem;" data-action="delete-review" data-id="${escapeHtml(r.id)}">Delete</button>` : ""}
              </div>
            </div>
            <div class="spoiler-wrap ${isBlurred ? "blurred" : ""}">
              <p class="review-text">${escapeHtml(r.text)}</p>
              ${isBlurred ? `<button type="button" class="spoiler-reveal-btn" data-action="reveal-spoiler" data-id="${escapeHtml(r.id)}">Contains spoilers — click to reveal</button>` : ""}
            </div>
            <div class="review-actions-row">
              <button type="button" class="helpful-btn ${likedByMe ? "active" : ""}" data-action="like-review" data-id="${escapeHtml(r.id)}">
                ▲ Helpful${likes.length ? ` (${likes.length})` : ""}
              </button>
            </div>
          </div>
        `;
      })
      .join("");

    const similarHtml = similarItems?.length
      ? `
        <div class="home-rail-section" style="margin-top:32px;">
          <div class="rail-header">
            <div>
              <h3 class="section-title">Similar &amp; You Might Also Like</h3>
              <p class="rail-sub">More titles matching this vibe</p>
            </div>
          </div>
          <div class="poster-rail">
            ${similarItems
              .map((sm) => {
                const smTracked = trackedMap.get(sm.externalKey) || (sm.imdbId ? trackedMap.get(`imdb:${sm.imdbId}`) : null);
                return renderDiscoverCard(sm, smTracked);
              })
              .join("")}
          </div>
        </div>
      `
      : "";

    return `
      <div class="detail-page">
        <div class="detail-hero-banner">
          ${bg ? `<div class="detail-backdrop-img" style="background-image:url('${escapeHtml(bg)}')"></div>` : ""}
          <div class="detail-backdrop-scrim"></div>
          <div class="detail-hero-inner">
            <div class="detail-top-bar">
              <button type="button" class="detail-back-btn" data-action="detail-back">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m15 18-6-6 6-6"/></svg>
                <span>Back</span>
              </button>
              <span class="detail-pill ${isSeries ? "series" : "movie"}">${isSeries ? "Web Series" : "Movie"}</span>
            </div>

            <div class="detail-hero-grid">
              <div class="detail-hero-poster">${renderPoster(active, "")}</div>
              <div class="detail-hero-info">
                <div class="detail-badges" style="margin-bottom:0;">
                  ${(active.genres || []).slice(0, 4).map((g) => `<span class="hero-pill">${escapeHtml(g)}</span>`).join("")}
                  ${hasUpcoming ? `<span class="upcoming-badge">Next Ep ${escapeHtml(active.nextEpisodeLabel)}: ${escapeHtml(active.nextEpisodeDate)}</span>` : ""}
                </div>
                <h1 class="detail-hero-title">${escapeHtml(active.title)}</h1>
                <div class="detail-hero-meta">
                  ${active.externalRating ? `<span class="detail-rating-chip">★ ${escapeHtml(active.externalRating)} / 10 IMDb</span>` : ""}
                  ${metaParts.join("<span>·</span>")}
                </div>
                ${
                  active.director?.length || active.awards
                    ? `<div class="detail-credits">${active.director?.length ? `<div><strong>Director:</strong> ${escapeHtml(active.director.join(", "))}</div>` : ""}${active.awards ? `<div><strong>Awards:</strong> ${escapeHtml(active.awards)}</div>` : ""}</div>`
                    : ""
                }
                <div class="detail-hero-actions">
                  ${
                    isTracked
                      ? `<button type="button" class="btn ${trackedItem.isFavorite ? "btn-primary" : "btn-outline-light"}" style="${trackedItem.isFavorite ? "background:var(--fav);box-shadow:0 4px 16px rgba(244,95,124,.45);" : ""}" data-action="toggle-fav" data-id="${escapeHtml(trackedItem.id)}">
                          ${trackedItem.isFavorite ? "♥ Top 5 Favorite" : "♡ Add to Top 5"}
                        </button>
                        <button type="button" class="btn btn-outline-light" data-action="open-add-to-list" data-id="${escapeHtml(trackedItem.id)}">+ List</button>
                        <button type="button" class="btn btn-outline-light" data-action="open-diary-modal" data-id="${escapeHtml(trackedItem.id)}">Log Watch</button>`
                      : `<button type="button" class="btn btn-primary" data-action="add-media" data-key="${escapeHtml(active.externalKey)}">+ Add to My Library</button>`
                  }
                  <a href="${escapeHtml(active.trailerUrl || `https://www.youtube.com/results?search_query=${encodeURIComponent(active.title + " trailer")}`)}" target="_blank" rel="noopener noreferrer" class="btn btn-outline-light" style="text-decoration:none;">▶ Trailer</a>
                  ${imdbTitleUrl ? `<a href="${escapeHtml(imdbTitleUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-outline-light" style="text-decoration:none;">IMDb ↗</a>` : ""}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="detail-body-grid">
          <div class="detail-main-col">
            <div class="detail-panel glass-panel">
              <h3 class="detail-panel-title">Overview</h3>
              <p class="detail-overview-text">${escapeHtml(active.summary || "No detailed overview available yet.")}</p>
              ${active.wikiExtra && active.wikiExtra !== active.summary ? `<div class="detail-wiki-extra"><strong>More background:</strong> ${escapeHtml(active.wikiExtra)}</div>` : ""}
            </div>

            ${
              active.cast?.length
                ? `<div class="detail-panel glass-panel"><h3 class="detail-panel-title">Top Cast</h3><div class="cast-pills">${active.cast.slice(0, 12).map((name) => `<span class="cast-pill">${escapeHtml(name)}</span>`).join("")}</div></div>`
                : ""
            }

            ${episodeSectionHtml}

            <div class="detail-panel glass-panel">
              <div class="detail-panel-title">
                <span>Community Reviews (${communityReviews.length})</span>
                ${imdbReviewsUrl ? `<a href="${escapeHtml(imdbReviewsUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm" style="text-decoration:none;">Global Reviews on IMDb ↗</a>` : ""}
              </div>

              <form id="review-form" class="review-composer">
                <div class="review-composer-top">
                  <span class="detail-label">${myExistingReview ? "Update Your Review" : "Write a Review"}</span>
                  ${renderStars("review-draft", draftReviewRating, true, "rate-review-draft")}
                </div>
                <textarea id="review-text-input" rows="3" maxlength="1200" placeholder="Share your thoughts on ${escapeHtml(active.title)}...">${escapeHtml(myExistingReview?.text || "")}</textarea>
                <div class="review-composer-top">
                  <label class="checkbox-row">
                    <input id="review-spoiler-check" type="checkbox" ${draftReviewSpoiler ? "checked" : ""} />
                    <span>Contains spoilers</span>
                  </label>
                  <button type="submit" class="btn btn-primary btn-sm">${myExistingReview ? "Update Review" : "Post Review"}</button>
                </div>
              </form>

              <div class="reviews-list">
                ${reviewCardsHtml || `<p class="section-meta" style="text-align:center;padding:16px 0;">No CineShelf reviews yet — be the first to write one!</p>`}
              </div>
            </div>
          </div>

          <div class="detail-side-col">
            <div class="detail-panel glass-panel">
              <h3 class="detail-panel-title">${isTracked ? "Your Tracker" : "Start Tracking"}</h3>
              ${
                isTracked
                  ? `<div style="display:flex;flex-direction:column;gap:16px;">
                      <div>
                        <div class="detail-label" style="margin-bottom:6px;">Your Rating (Half-Stars Supported)</div>
                        ${renderStars(trackedItem.id, trackedItem.userRating, true)}
                      </div>
                      <div class="field-group">
                        <label for="detail-status-select" class="detail-label">Watch Status</label>
                        <select id="detail-status-select" data-action="change-status" data-id="${escapeHtml(trackedItem.id)}">
                          ${Object.entries(STATUS_LABELS).map(([v, l]) => `<option value="${v}" ${trackedItem.status === v ? "selected" : ""}>${l}</option>`).join("")}
                        </select>
                      </div>
                      ${
                        isSeries
                          ? seasonBreakdown?.totalSeasons
                            ? `<div class="field-group">
                                <div class="detail-row">
                                  <span class="detail-label">Overall Progress</span>
                                  <span class="section-meta">${seasonBreakdown.completedSeasons} / ${seasonBreakdown.totalSeasons} seasons done</span>
                                </div>
                                <div style="font-size:0.86rem;font-weight:700;">${seasonBreakdown.watchedEpisodes} / ${seasonBreakdown.totalEpisodes} total eps <span class="section-meta">(${Math.max(0, seasonBreakdown.totalEpisodes - seasonBreakdown.watchedEpisodes)} left)</span></div>
                                <div class="progress-track" style="margin-top:6px;"><div class="progress-fill" style="width:${seasonBreakdown.totalEpisodes > 0 ? Math.min(100, Math.round((seasonBreakdown.watchedEpisodes / seasonBreakdown.totalEpisodes) * 100)) : 0}%"></div></div>
                                <p class="section-meta" style="margin-top:6px;">Use the <strong>Seasons</strong> list on the left to log season by season or toggle individual episodes.</p>
                              </div>`
                            : `<div class="field-group">
                                <div class="detail-row">
                                  <span class="detail-label">Episodes</span>
                                  <span class="section-meta">${remaining !== null ? (remaining === 0 ? "All watched!" : `${remaining} remaining`) : `${watched} watched`}</span>
                                </div>
                                <div class="ep-detail-bar">
                                  <button type="button" class="ep-btn" data-action="ep-step" data-id="${escapeHtml(trackedItem.id)}" data-delta="-1" ${watched <= 0 ? "disabled" : ""}>−</button>
                                  <input type="number" min="0" ${total > 0 ? `max="${total}"` : ""} class="ep-number-input" value="${watched}" data-action="set-watched-input" data-id="${escapeHtml(trackedItem.id)}" />
                                  <span class="section-meta">/</span>
                                  <input type="number" min="0" class="ep-number-input" value="${total}" placeholder="Total" data-action="set-total-input" data-id="${escapeHtml(trackedItem.id)}" />
                                  <button type="button" class="ep-btn" data-action="ep-step" data-id="${escapeHtml(trackedItem.id)}" data-delta="1" ${total > 0 && watched >= total ? "disabled" : ""}>+</button>
                                </div>
                                ${total > 0 ? `<div class="progress-track" style="margin-top:8px;"><div class="progress-fill" style="width:${pct}%"></div></div>` : ""}
                              </div>`
                          : `<button type="button" class="btn ${trackedItem.status === "completed" ? "btn-secondary" : "btn-primary"} btn-block" data-action="toggle-movie-watched" data-id="${escapeHtml(trackedItem.id)}">${trackedItem.status === "completed" ? "✓ Marked as Watched" : "Mark Movie as Watched"}</button>`
                      }
                      <div class="field-group">
                        <label for="detail-notes-input" class="detail-label">Personal Notes</label>
                        <textarea id="detail-notes-input" rows="3" maxlength="500" placeholder="Favorite scene, who recommended it..." data-action="save-notes" data-id="${escapeHtml(trackedItem.id)}">${escapeHtml(trackedItem.notes || "")}</textarea>
                      </div>
                      <button type="button" class="btn btn-danger-ghost btn-sm btn-block" data-action="remove-item" data-id="${escapeHtml(trackedItem.id)}">Remove from Library</button>
                    </div>`
                  : `<p class="section-meta" style="margin-bottom:14px;">Add this title to rate it with half-stars, track progress, log in your diary, or pin to your Top 5.</p><button type="button" class="btn btn-primary btn-block" data-action="add-media" data-key="${escapeHtml(active.externalKey)}">+ Add to My Library</button>`
              }
            </div>

            <div class="detail-panel glass-panel">
              <h3 class="detail-panel-title">Information</h3>
              <div class="facts-list">
                <div class="fact-row"><span class="fact-key">Type</span><span class="fact-val">${isSeries ? "Web / TV Series" : "Feature Film"}</span></div>
                ${active.year ? `<div class="fact-row"><span class="fact-key">Release</span><span class="fact-val">${escapeHtml(active.year)}</span></div>` : ""}
                ${
                  isSeries
                    ? `${avgEpMin > 0 ? `<div class="fact-row"><span class="fact-key">Avg Episode</span><span class="fact-val">${escapeHtml(formatRuntime(avgEpMin))} / ep</span></div>` : ""}
                       ${formattedTotalBinge ? `<div class="fact-row"><span class="fact-key">Total Length</span><span class="fact-val">${escapeHtml(formattedTotalBinge)} (${escapeHtml(formatRuntime(totalSeriesMinutes))})</span></div>` : ""}`
                    : `${active.runtime ? `<div class="fact-row"><span class="fact-key">Total Runtime</span><span class="fact-val">${escapeHtml(formatRuntime(active.runtime))}</span></div>` : ""}`
                }
                ${active.country ? `<div class="fact-row"><span class="fact-key">Country</span><span class="fact-val">${escapeHtml(active.country)}</span></div>` : ""}
                ${active.externalRating ? `<div class="fact-row"><span class="fact-key">IMDb Rating</span><span class="fact-val">★ ${escapeHtml(active.externalRating)} / 10</span></div>` : ""}
                ${active.imdbId ? `<div class="fact-row"><span class="fact-key">IMDb ID</span><span class="fact-val">${escapeHtml(active.imdbId)}</span></div>` : ""}
              </div>
            </div>
          </div>
        </div>

        ${similarHtml}
      </div>
    `;
  }

  /* ---------------- Library Card ---------------- */
  function renderLibraryCard(item) {
    const isSeries = item.type === "series";
    const sb = isSeries ? CS.storage.getSeasonBreakdown(item) : null;
    const activeS = sb?.activeSeason;
    const total = sb ? sb.totalEpisodes : Number(item.totalEpisodes) || 0;
    const watched = sb ? sb.watchedEpisodes : Number(item.watchedEpisodes) || 0;
    const remaining = total > 0 ? Math.max(0, total - watched) : null;
    const pct = activeS ? activeS.pct : total > 0 ? Math.min(100, Math.round((watched / total) * 100)) : 0;
    const hasUpcoming = item.nextEpisodeDate && item.nextEpisodeDate >= new Date().toISOString().slice(0, 10);

    const metaParts = [];
    if (item.year) metaParts.push(item.year);
    if (isSeries && sb?.totalSeasons) metaParts.push(`${sb.totalSeasons} ${sb.totalSeasons === 1 ? "Season" : "Seasons"}`);
    else if (item.genres?.length) metaParts.push(item.genres[0]);
    else if (item.runtime) metaParts.push(formatRuntime(item.runtime));

    const trackerHtml = isSeries
      ? `
        <div class="ep-tracker">
          <div class="ep-tracker-top">
            <div>
              <div class="ep-counts">${activeS ? `S${activeS.season} · ${activeS.watched}/${activeS.total} eps` : `${watched}${total > 0 ? ` / ${total}` : ""} eps`}</div>
              <div class="ep-remaining">${activeS ? `${sb.completedSeasons}/${sb.totalSeasons} seasons · ${remaining} left` : remaining !== null ? (remaining === 0 ? "All caught up!" : `${remaining} remaining`) : "Open to load seasons"}</div>
            </div>
            <div class="ep-controls">
              <button type="button" class="ep-btn" data-action="ep-step" data-id="${escapeHtml(item.id)}" data-delta="-1" ${watched <= 0 ? "disabled" : ""}>−</button>
              <button type="button" class="ep-btn" data-action="ep-step" data-id="${escapeHtml(item.id)}" data-delta="1" ${total > 0 && watched >= total ? "disabled" : ""}>+</button>
            </div>
          </div>
          ${total > 0 ? `<div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>` : ""}
          ${hasUpcoming ? `<span class="upcoming-badge">Next: ${escapeHtml(item.nextEpisodeDate)}</span>` : ""}
        </div>
      `
      : `<button type="button" class="btn ${item.status === "completed" ? "btn-secondary" : "btn-ghost"} btn-sm btn-block" data-action="toggle-movie-watched" data-id="${escapeHtml(item.id)}">${item.status === "completed" ? "✓ Watched" : "Mark as Watched"}</button>`;

    return `
      <article class="media-card">
        <div class="poster-frame" data-action="open-library-detail" data-id="${escapeHtml(item.id)}">
          ${renderPoster(item)}
          <div class="poster-scrim"></div>
          <span class="type-badge ${isSeries ? "series" : "movie"}">${isSeries ? "Series" : "Movie"}</span>
          <button type="button" class="poster-fav-btn ${item.isFavorite ? "active" : ""}" data-action="toggle-fav" data-id="${escapeHtml(item.id)}" aria-label="Toggle favorite">${item.isFavorite ? HEART_SVG : HEART_OUTLINE_SVG}</button>
          <button type="button" class="poster-delete-btn" data-action="remove-item" data-id="${escapeHtml(item.id)}" title="Remove from Library" aria-label="Remove ${escapeHtml(item.title)} from library">${TRASH_SVG}</button>
          <div class="poster-bottom-meta">
            ${item.userRating ? `<span class="external-rating"><span class="star-glyph">★</span>${item.userRating}/5</span>` : `<span></span>`}
            <span class="status-chip ${escapeHtml(item.status)}">${escapeHtml(STATUS_LABELS[item.status] || item.status)}</span>
          </div>
        </div>
        <div class="card-body">
          <h4 class="card-title" data-action="open-library-detail" data-id="${escapeHtml(item.id)}">${escapeHtml(item.title)}</h4>
          <p class="card-meta">${escapeHtml(metaParts.join(" · ") || (isSeries ? "Web Series" : "Movie"))}</p>
          <div class="card-footer">
            ${trackerHtml}
            ${renderStars(item.id, item.userRating, false)}
          </div>
        </div>
      </article>
    `;
  }

  /* ---------------- Custom Lists View ---------------- */
  function renderCustomLists(lists, itemsById) {
    if (!lists.length) {
      return `
        <div class="empty-state">
          <h4>No custom lists yet</h4>
          <p>Create themed collections like “Best Heist Shows”, “Rainy Day Movies”, or “Satyajit Ray Essentials”.</p>
          <button type="button" class="btn btn-primary" data-action="open-create-list">+ Create Your First List</button>
        </div>
      `;
    }

    return lists
      .map((l) => {
        const listItems = (l.itemIds || []).map((id) => itemsById.get(id)).filter(Boolean);
        const collage = listItems.length
          ? listItems.slice(0, 4).map((it) => (it.poster ? `<img src="${escapeHtml(it.poster)}" alt="${escapeHtml(it.title)}" loading="lazy" />` : `<div class="poster-placeholder" style="padding:4px;"><span style="font-size:0.65rem;">${escapeHtml(it.title)}</span></div>`)).join("")
          : `<div class="list-collage-empty">Empty list — add items from any movie page</div>`;

        return `
          <div class="list-card">
            <div class="list-collage">${collage}</div>
            <div class="list-card-body">
              <div class="list-card-title">${escapeHtml(l.name)}</div>
              ${l.description ? `<p class="list-card-desc">${escapeHtml(l.description)}</p>` : ""}
              <div class="list-card-footer">
                <span class="section-meta">${listItems.length} ${listItems.length === 1 ? "title" : "titles"}</span>
                <div style="display:flex;gap:6px;">
                  <button type="button" class="btn btn-ghost btn-sm" data-action="edit-list" data-id="${escapeHtml(l.id)}">Edit</button>
                  <button type="button" class="btn btn-danger-ghost btn-sm" data-action="delete-list" data-id="${escapeHtml(l.id)}">Delete</button>
                </div>
              </div>
            </div>
          </div>
        `;
      })
      .join("");
  }

  /* ---------------- Watch Diary Timeline ---------------- */
  function renderWatchDiary(diary) {
    if (!diary.length) {
      return `
        <div class="empty-state">
          <h4>Your watch diary is empty</h4>
          <p>Open any movie or series from your Library and click <strong>Log Watch</strong> to track exact dates &amp; rewatches.</p>
        </div>
      `;
    }

    const grouped = new Map();
    diary.forEach((d) => {
      const dt = new Date(d.watchedDate + "T00:00:00");
      const label = Number.isNaN(dt.getTime()) ? "Logged" : dt.toLocaleDateString(undefined, { month: "long", year: "numeric" });
      if (!grouped.has(label)) grouped.set(label, []);
      grouped.get(label).push(d);
    });

    return Array.from(grouped.entries())
      .map(([monthLabel, entries]) => `
        <div class="diary-month-group">
          <div class="diary-month-label">${escapeHtml(monthLabel)}</div>
          <div class="diary-list">
            ${entries
              .map((d) => {
                const dt = new Date(d.watchedDate + "T00:00:00");
                const day = Number.isNaN(dt.getTime()) ? "--" : String(dt.getDate()).padStart(2, "0");
                const wk = Number.isNaN(dt.getTime()) ? "" : dt.toLocaleDateString(undefined, { weekday: "short" });
                return `
                  <div class="diary-entry">
                    <div class="diary-day"><strong>${day}</strong><span>${escapeHtml(wk)}</span></div>
                    ${d.poster ? `<img class="diary-thumb" src="${escapeHtml(d.poster)}" alt="" data-action="open-library-detail" data-id="${escapeHtml(d.itemId)}" />` : `<div class="diary-thumb" style="background:var(--surface);"></div>`}
                    <div>
                      <div class="diary-title" data-action="open-library-detail" data-id="${escapeHtml(d.itemId)}">
                        ${escapeHtml(d.title)}${d.seasonLabel ? ` <span class="rewatch-pill">${escapeHtml(d.seasonLabel)}</span>` : ""}${d.rewatch ? `<span class="rewatch-pill">Rewatch</span>` : ""}
                      </div>
                      <div class="section-meta">${d.rating ? `★ ${d.rating}/5 · ` : ""}${d.type === "series" ? "Series" : "Movie"}</div>
                      ${d.note ? `<div class="diary-note">${escapeHtml(d.note)}</div>` : ""}
                    </div>
                    <button type="button" class="btn btn-ghost btn-sm" data-action="delete-diary" data-id="${escapeHtml(d.id)}">Remove</button>
                  </div>
                `;
              })
              .join("")}
          </div>
        </div>
      `)
      .join("");
  }

  /* ---------------- Stats Strip ---------------- */
  function renderStatsGrid(items) {
    const movies = items.filter((i) => i.type === "movie");
    const series = items.filter((i) => i.type === "series");
    const completed = items.filter((i) => i.status === "completed");
    const totalEps = series.reduce((sum, s) => sum + (Number(s.watchedEpisodes) || 0), 0);
    const rated = items.filter((i) => i.userRating > 0);
    const avgRating = rated.length ? (rated.reduce((s, i) => s + i.userRating, 0) / rated.length).toFixed(1) : "—";

    return {
      libraryHtml: `
        <div class="stat-card"><span class="stat-value">${items.length}</span><span class="stat-label">Total Tracked</span></div>
        <div class="stat-card"><span class="stat-value">${movies.length}</span><span class="stat-label">Movies</span></div>
        <div class="stat-card"><span class="stat-value">${series.length}</span><span class="stat-label">Web Series</span></div>
        <div class="stat-card"><span class="stat-value">${totalEps}</span><span class="stat-label">Episodes Watched</span></div>
      `,
      profileHtml: `
        <div class="stat-card"><span class="stat-value">${completed.length}</span><span class="stat-label">Completed Titles</span></div>
        <div class="stat-card"><span class="stat-value">${totalEps}</span><span class="stat-label">Episodes Watched</span></div>
        <div class="stat-card"><span class="stat-value">${movies.length} / ${series.length}</span><span class="stat-label">Movies / Series</span></div>
        <div class="stat-card"><span class="stat-value">${avgRating}</span><span class="stat-label">Avg Rating (of 5)</span></div>
      `,
    };
  }

  /* ---------------- Profile Header (with Cover Banner + Quote) ---------------- */
  function renderProfileHeader(user) {
    const joined = formatDate(user.createdAt);
    const hasBanner = Boolean(user.bannerUrl);
    return `
      ${hasBanner ? `<div class="profile-banner-bg" style="background-image:url('${escapeHtml(user.bannerUrl)}')"></div><div class="profile-banner-scrim"></div>` : ""}
      <div class="profile-hero-content">
        <div class="profile-identity">
          <div class="avatar-circle avatar-lg" style="background:${escapeHtml(user.avatarColor)}">
            ${escapeHtml(getInitials(user.displayName))}
          </div>
          <div>
            <h2 class="profile-name">${escapeHtml(user.displayName)}</h2>
            <div class="profile-handle">@${escapeHtml(user.username)}</div>
            <p class="profile-bio">${escapeHtml(user.bio || "No bio yet — click Edit Profile to add a bio, quote, or cover banner.")}</p>
            ${user.quote ? `<div class="profile-quote">“${escapeHtml(user.quote)}”</div>` : ""}
            ${joined ? `<div class="profile-joined">Member since ${escapeHtml(joined)}</div>` : ""}
          </div>
        </div>
        <div class="btn-row">
          <button type="button" class="btn btn-secondary" data-action="open-edit-profile">Edit Profile</button>
        </div>
      </div>
    `;
  }

  /* ---------------- Top-5 Favorite Poster Shelves ---------------- */
  function renderFavoriteShelf(favs, type) {
    const maxSlots = type === "movie" ? MAX_FAV_MOVIES : MAX_FAV_SERIES;
    const noun = type === "movie" ? "movie" : "series";
    const slots = [];
    for (let i = 0; i < maxSlots; i++) {
      const item = favs[i];
      if (item) {
        const subMeta = [item.year, item.userRating ? `★ ${item.userRating}/5` : ""].filter(Boolean).join(" · ");
        slots.push(`
          <div class="fav-slot filled">
            <div data-action="open-library-detail" data-id="${escapeHtml(item.id)}" style="width:100%;height:100%;cursor:pointer;">${renderPoster(item, "")}</div>
            <span class="fav-rank">#${i + 1}</span>
            <div class="fav-slot-actions">
              ${i > 0 ? `<button type="button" class="fav-slot-btn" data-action="fav-move" data-id="${escapeHtml(item.id)}" data-dir="-1" aria-label="Move left">‹</button>` : ""}
              ${i < favs.length - 1 ? `<button type="button" class="fav-slot-btn" data-action="fav-move" data-id="${escapeHtml(item.id)}" data-dir="1" aria-label="Move right">›</button>` : ""}
              <button type="button" class="fav-slot-btn remove" data-action="toggle-fav" data-id="${escapeHtml(item.id)}" aria-label="Remove favorite">&times;</button>
            </div>
            <div class="fav-overlay">
              <div class="fav-overlay-title">${escapeHtml(item.title)}</div>
              ${subMeta ? `<div class="fav-overlay-meta">${escapeHtml(subMeta)}</div>` : ""}
            </div>
          </div>
        `);
      } else {
        slots.push(`
          <button type="button" class="fav-slot empty" data-action="open-fav-picker" data-type="${type}">
            <span class="fav-slot-plus">+</span>
            <span class="fav-slot-empty-label">Add ${noun}</span>
          </button>
        `);
      }
    }
    return slots.join("");
  }

  /* ---------------- Activity Feed & People ---------------- */
  function renderActivityFeed(feed) {
    if (!feed.length) return `<p class="section-meta">Activity will appear here as you add, rate, review, and finish titles.</p>`;
    return feed
      .slice(0, 12)
      .map(
        (ev) => `
        <div class="activity-item">
          <div class="activity-left">
            <span class="avatar-circle avatar-sm" style="background:${escapeHtml(ev.avatarColor)}">${escapeHtml(getInitials(ev.displayName))}</span>
            <div class="activity-text"><strong>${escapeHtml(ev.displayName)}</strong> ${escapeHtml(ev.text)}</div>
          </div>
          <span class="activity-time">${escapeHtml(formatDate(ev.createdAt))}</span>
        </div>
      `
      )
      .join("");
  }

  function renderPeopleList(users, currentUser) {
    const others = users.filter((u) => u.id !== currentUser.id);
    if (!others.length) {
      return `<p class="section-meta">Create another account from Sign Out to follow friends on this browser and compare activity.</p>`;
    }
    const following = Array.isArray(currentUser.following) ? currentUser.following : [];
    return others
      .map((u) => {
        const isFol = following.includes(u.id);
        return `
          <div class="person-row">
            <div class="person-left">
              <span class="avatar-circle avatar-sm" style="background:${escapeHtml(u.avatarColor)}">${escapeHtml(getInitials(u.displayName))}</span>
              <div>
                <div style="font-weight:700;font-size:0.88rem;">${escapeHtml(u.displayName)}</div>
                <div class="review-meta">@${escapeHtml(u.username)}</div>
              </div>
            </div>
            <button type="button" class="btn ${isFol ? "btn-secondary" : "btn-primary"} btn-sm" data-action="toggle-follow" data-id="${escapeHtml(u.id)}">${isFol ? "Following" : "Follow"}</button>
          </div>
        `;
      })
      .join("");
  }

  /* ---------------- Cmd+K Palette Results ---------------- */
  function renderCmdkResults(items, activeIdx) {
    if (!items.length) return `<p class="section-meta" style="padding:18px;text-align:center;">Type a movie or series name to jump instantly...</p>`;
    return items
      .map(
        (it, idx) => `
        <button type="button" class="cmdk-item ${idx === activeIdx ? "active" : ""}" data-action="cmdk-pick" data-key="${escapeHtml(it.externalKey)}">
          ${it.poster ? `<img class="cmdk-thumb" src="${escapeHtml(it.poster)}" alt="" />` : `<div class="cmdk-thumb"></div>`}
          <div>
            <div class="cmdk-title">${escapeHtml(it.title)}</div>
            <div class="cmdk-meta">${it.type === "series" ? "Series" : "Movie"}${it.year ? ` · ${escapeHtml(it.year)}` : ""}${it.externalRating ? ` · ★ ${escapeHtml(it.externalRating)}` : ""}</div>
          </div>
        </button>
      `
      )
      .join("");
  }

  function renderColorSwatches(selectedColor) {
    return AVATAR_COLORS.map(
      (color) => `<button type="button" class="color-swatch ${color === selectedColor ? "active" : ""}" style="background:${escapeHtml(color)}" data-color="${escapeHtml(color)}" aria-label="Select color"></button>`
    ).join("");
  }

  function renderFavPickerList(candidates) {
    if (!candidates.length) {
      return `
        <div class="empty-state" style="grid-column:1/-1;padding:34px 18px;">
          <h4>Nothing to pick yet</h4>
          <p>Add movies or series to your Library from Home first, then pin your favorites here.</p>
          <button type="button" class="btn btn-primary btn-sm" data-close-modal="fav-picker-modal" data-nav="discover">Go to Home</button>
        </div>
      `;
    }
    return candidates
      .map(
        (it) => `
        <button type="button" class="picker-item" data-action="pick-fav" data-id="${escapeHtml(it.id)}">
          ${it.poster ? `<img src="${escapeHtml(it.poster)}" alt="${escapeHtml(it.title)}" loading="lazy" />` : `<div class="picker-item-fallback">${escapeHtml(it.title)}</div>`}
          <div class="picker-item-title">${escapeHtml(it.title)}</div>
        </button>
      `
      )
      .join("");
  }

  /* ---------------- Live Auto-Suggest Dropdown ---------------- */
  function renderSuggestDropdown(items, query, activeIdx = -1, isLoading = false) {
    if (isLoading) {
      return `<div class="section-meta" style="padding:12px 14px;">Searching titles starting with “${escapeHtml(query)}”...</div>`;
    }
    if (!items.length) {
      return `<div class="section-meta" style="padding:12px 14px;">No quick matches for “${escapeHtml(query)}”. Press Enter for full worldwide search.</div>`;
    }
    return (
      items
        .map(
          (it, idx) => `
          <button type="button" class="suggest-item ${idx === activeIdx ? "active" : ""}" role="option" data-action="suggest-pick" data-key="${escapeHtml(it.externalKey)}">
            ${it.poster ? `<img class="suggest-thumb" src="${escapeHtml(it.poster)}" alt="" />` : `<div class="suggest-thumb"></div>`}
            <div class="suggest-info">
              <div class="suggest-title">${escapeHtml(it.title)}</div>
              <div class="suggest-meta">${[it.year, it.externalRating ? `★ ${it.externalRating}` : ""].filter(Boolean).join(" · ") || "World Title"}</div>
            </div>
            <span class="suggest-type ${it.type === "series" ? "series" : "movie"}">${it.type === "series" ? "Series" : "Movie"}</span>
          </button>
        `
        )
        .join("") +
      `<button type="button" class="suggest-footer" data-action="suggest-search-all">See all results for “${escapeHtml(query)}” →</button>`
    );
  }

  CS.ui = {
    renderSkeletons,
    renderContinueWatching,
    renderHeroSpotlight,
    renderDiscoverCard,
    renderCinemaReads,
    renderReaderModal,
    renderDetailPage,
    renderLibraryCard,
    renderCustomLists,
    renderWatchDiary,
    renderStatsGrid,
    renderProfileHeader,
    renderFavoriteShelf,
    renderActivityFeed,
    renderPeopleList,
    renderCmdkResults,
    renderSuggestDropdown,
    renderColorSwatches,
    renderFavPickerList,
  };
})(window.CineShelf);
