(async function (CS) {
  "use strict";
  const user = await CS.layout.initPage("home");
  if (!user) return;

  const { escapeHtml, formatDate, formatRuntime, formatTotalDuration, getInitials, renderPoster, renderStars, renderDiscoverCard, makeEpKey, ensureWatchedKeys, getSeasonBreakdown, showToast, showConfirmModal } = CS.utils;
  const { STATUS_LABELS } = CS.CONFIG;

  const p = new URLSearchParams(window.location.search);
  const queryParams = {
    key: p.get("key") || "",
    type: p.get("type") || "movie",
    id: p.get("id") || "",
    imdb: p.get("imdb") || "",
    title: p.get("title") || "",
    year: p.get("year") || "",
  };

  let media = null, tracked = null, reviews = [], selectedSeason = 1, draftRating = 0, draftSpoiler = false;
  const revealedSpoilers = new Set();

  function findTracked() {
    return (CS.libraryItems || []).find((it) => it.externalKey === media.externalKey || (media.imdbId && it.imdbId === media.imdbId)) || null;
  }

  function render() {
    if (!media) return;
    document.title = `${media.title} — CineShelf`;
    const isTracked = Boolean(tracked);
    const active = tracked ? { ...media, ...tracked, episodes: media.episodes || [], wikiExtra: media.wikiExtra || "" } : media;
    const isSeries = active.type === "series";
    const bg = active.backdrop || active.poster || "";
    const sb = isSeries && tracked ? getSeasonBreakdown({ ...tracked, seasonsSummary: media.seasonsSummary?.length ? media.seasonsSummary : tracked.seasonsSummary }) : null;

    const avgEpMin = Number(media.runtime) || Number(active.runtime) || 0;
    const totalEpCount = sb?.totalEpisodes || (media.episodes?.length || Number(active.totalEpisodes) || 0);
    const totalSeriesMin = isSeries ? (Number(media.totalMinutes) || Number(active.totalMinutes) || (avgEpMin > 0 && totalEpCount > 0 ? avgEpMin * totalEpCount : 0)) : 0;
    const formattedTotalBinge = isSeries && totalSeriesMin > 0 ? formatTotalDuration(totalSeriesMin) : "";

    const metaParts = [];
    if (active.year) metaParts.push(`<span>${escapeHtml(active.year)}</span>`);
    if (isSeries) {
      if (avgEpMin > 0) metaParts.push(`<span>${escapeHtml(formatRuntime(avgEpMin))} / ep avg</span>`);
      if (formattedTotalBinge) metaParts.push(`<span>${escapeHtml(formattedTotalBinge)} total</span>`);
    } else if (avgEpMin > 0) {
      metaParts.push(`<span>${escapeHtml(formatRuntime(avgEpMin))}</span>`);
    }
    if (active.country) metaParts.push(`<span>${escapeHtml(active.country)}</span>`);
    if (active.showStatus) metaParts.push(`<span>${escapeHtml(active.showStatus)}</span>`);

    const hasUpcoming = active.nextEpisodeDate && active.nextEpisodeDate >= new Date().toISOString().slice(0, 10);
    const imdbTitle = active.imdbId ? `https://www.imdb.com/title/${encodeURIComponent(active.imdbId)}/` : "";
    const imdbReviews = active.imdbId ? `https://www.imdb.com/title/${encodeURIComponent(active.imdbId)}/reviews` : "";

    // Season-by-season tracker & Episode Guide
    let seasonsHtml = "";
    if (isSeries && media.episodes?.length) {
      const map = new Map();
      media.episodes.forEach((ep) => { if (!map.has(ep.season)) map.set(ep.season, []); map.get(ep.season).push(ep); });
      const seasons = Array.from(map.keys()).sort((a, b) => a - b);
      if (!seasons.includes(selectedSeason)) selectedSeason = seasons[0];
      const curEps = map.get(selectedSeason) || [];
      const keySet = isTracked ? new Set(ensureWatchedKeys(tracked)) : new Set();

      const rows = seasons.map((s) => {
        const sEps = map.get(s);
        const sTot = sEps.length;
        const sWat = isTracked ? sEps.filter((e) => keySet.has(makeEpKey(e.season, e.number))).length : 0;
        const sDone = sTot > 0 && sWat >= sTot;
        const sPct = sTot ? Math.round((sWat / sTot) * 100) : 0;
        return `
          <div class="season-row-card ${s === selectedSeason ? "active-season" : ""} ${sDone ? "completed" : ""}">
            <div class="season-row-head" data-action="select-season" data-season="${s}"><div class="season-row-name">Season ${s}</div><div class="season-row-meta">${sTot} episodes</div></div>
            <div class="season-row-progress" data-action="select-season" data-season="${s}">
              <div class="season-row-counts"><span>${isTracked ? `${sWat} / ${sTot} watched` : `${sTot} eps`}</span><span>${isTracked ? (sDone ? "Completed" : `${sTot - sWat} left`) : "View"}</span></div>
              ${isTracked ? `<div class="progress-track"><div class="progress-fill" style="width:${sPct}%"></div></div>` : ""}
            </div>
            ${isTracked ? `<div class="season-row-actions"><button type="button" class="ep-btn" data-action="season-step" data-season="${s}" data-delta="-1" ${sWat <= 0 ? "disabled" : ""}>−</button><button type="button" class="ep-btn" data-action="season-step" data-season="${s}" data-delta="1" ${sDone ? "disabled" : ""}>+</button><button type="button" class="btn ${sDone ? "btn-ghost" : "btn-secondary"} btn-sm" data-action="${sDone ? "reset-season" : "mark-season"}" data-season="${s}">${sDone ? "Reset" : `Mark S${s}`}</button></div>` : `<div class="season-row-actions"><button type="button" class="btn btn-ghost btn-sm" data-action="select-season" data-season="${s}">View</button></div>`}
          </div>
        `;
      }).join("");

      const epList = curEps.map((ep) => {
        const w = isTracked && keySet.has(makeEpKey(ep.season, ep.number));
        return `
          <button type="button" class="ep-rich-item ${w ? "watched" : ""}" ${isTracked ? `data-action="toggle-ep" data-season="${ep.season}" data-ep="${ep.number}"` : "disabled"}>
            ${ep.thumbnail ? `<img class="ep-rich-thumb" src="${escapeHtml(ep.thumbnail)}" alt="" loading="lazy" />` : `<div class="ep-rich-thumb-fallback">E${ep.number}</div>`}
            <div><div class="ep-rich-title">S${ep.season} E${ep.number} · ${escapeHtml(ep.title)}</div><div class="ep-rich-sub">${escapeHtml(ep.airdate || `Season ${ep.season}`)}</div>${ep.overview ? `<div class="ep-rich-overview">${escapeHtml(ep.overview)}</div>` : ""}</div>
            <span class="episode-check">${w ? "✓ Watched" : "Mark"}</span>
          </button>
        `;
      }).join("");

      seasonsHtml = `
        <div class="detail-panel glass-panel">
          <div class="detail-panel-title"><span>Seasons (${seasons.length} · ${media.episodes.length} eps total)</span>${hasUpcoming ? `<span class="upcoming-badge">Next ${escapeHtml(active.nextEpisodeLabel)}: ${escapeHtml(active.nextEpisodeDate)}</span>` : `<span class="section-meta">${isTracked ? `${sb?.completedSeasons || 0} / ${seasons.length} seasons done` : "Add to library to track"}</span>`}</div>
          <div class="season-tracker-list">${rows}</div>
          <div class="detail-panel-title"><span>Season ${selectedSeason} Episodes (${curEps.length})</span><span class="section-meta">${isTracked ? "Click episode to toggle" : ""}</span></div>
          <div class="episode-grid-list">${epList}</div>
        </div>
      `;
    }

    const myRev = reviews.find((r) => r.userId === user.id);
    const revHtml = reviews.map((r) => {
      const likes = Array.isArray(r.likes) ? r.likes : [];
      const blurred = r.spoiler && !revealedSpoilers.has(r.id) && r.userId !== user.id;
      return `
        <div class="review-card">
          <div class="review-header">
            <div class="review-author"><span class="avatar-circle avatar-sm" style="background:${escapeHtml(r.avatarColor)}">${escapeHtml(getInitials(r.authorName))}</span><div><div class="review-author-name">${escapeHtml(r.authorName)} <span class="review-meta">@${escapeHtml(r.authorUsername)}</span></div><div class="review-meta">${escapeHtml(formatDate(r.updatedAt))}</div></div></div>
            <div style="display:flex;align-items:center;gap:8px;">${r.rating ? `<span class="review-stars">★ ${r.rating}/5</span>` : ""}${r.spoiler ? `<span class="upcoming-badge">Spoiler</span>` : ""}${r.userId === user.id ? `<button type="button" class="btn btn-ghost btn-sm" style="padding:3px 9px;font-size:0.72rem;" data-action="delete-review" data-id="${escapeHtml(r.id)}">Delete</button>` : ""}</div>
          </div>
          <div class="spoiler-wrap ${blurred ? "blurred" : ""}"><p class="review-text">${escapeHtml(r.text)}</p>${blurred ? `<button type="button" class="spoiler-reveal-btn" data-action="reveal-spoiler" data-id="${escapeHtml(r.id)}">Contains spoilers — click to reveal</button>` : ""}</div>
          <div class="review-actions-row"><button type="button" class="helpful-btn ${likes.includes(user.id) ? "active" : ""}" data-action="like-review" data-id="${escapeHtml(r.id)}">▲ Helpful${likes.length ? ` (${likes.length})` : ""}</button></div>
        </div>
      `;
    }).join("");

    const libMap = new Map((CS.libraryItems || []).map((x) => [x.externalKey, x]));
    const similarHtml = media.similar?.length ? `<div class="home-rail-section"><div class="rail-header"><div><h3 class="section-title">Similar &amp; You Might Also Like</h3></div></div><div class="poster-rail">${media.similar.map((s) => renderDiscoverCard(s, libMap.get(s.externalKey))).join("")}</div></div>` : "";

    document.getElementById("detail-content").innerHTML = `
      <div class="detail-page">
        <div class="detail-hero-banner">
          ${bg ? `<div class="detail-backdrop-img" style="background-image:url('${escapeHtml(bg)}')"></div>` : ""}
          <div class="detail-backdrop-scrim"></div>
          <div class="detail-hero-inner">
            <div class="detail-top-bar">
              <button type="button" class="detail-back-btn" onclick="history.back()"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m15 18-6-6 6-6"/></svg><span>Back</span></button>
              <span class="detail-pill ${isSeries ? "series" : "movie"}">${isSeries ? "Web Series" : "Movie"}</span>
            </div>
            <div class="detail-hero-grid">
              <div class="detail-hero-poster">${renderPoster(active, "")}</div>
              <div class="detail-hero-info">
                <div class="detail-badges" style="margin-bottom:0;">${(active.genres || []).slice(0, 4).map((g) => `<span class="hero-pill">${escapeHtml(g)}</span>`).join("")}</div>
                <h1 class="detail-hero-title">${escapeHtml(active.title)}</h1>
                <div class="detail-hero-meta">${active.externalRating ? `<span class="detail-rating-chip">★ ${escapeHtml(active.externalRating)} / 10 IMDb</span>` : ""}${metaParts.join("<span>·</span>")}</div>
                ${active.director?.length || active.awards ? `<div class="detail-credits">${active.director?.length ? `<div><strong>Director:</strong> ${escapeHtml(active.director.join(", "))}</div>` : ""}${active.awards ? `<div><strong>Awards:</strong> ${escapeHtml(active.awards)}</div>` : ""}</div>` : ""}
                <div class="detail-hero-actions">
                  ${isTracked ? `<button type="button" class="btn ${tracked.isFavorite ? "btn-primary" : "btn-outline-light"}" style="${tracked.isFavorite ? "background:var(--fav);border-color:var(--fav);color:#fff;" : ""}" data-action="toggle-fav">${tracked.isFavorite ? "♥ Top 5 Favorite" : "♡ Add to Top 5"}</button><button type="button" class="btn btn-outline-light" data-action="open-lists">+ List</button><button type="button" class="btn btn-outline-light" data-action="open-diary">Log Watch</button>` : `<button type="button" class="btn btn-primary" data-action="add-this">+ Add to Library</button>`}
                  <a href="${escapeHtml(active.trailerUrl || "#")}" target="_blank" rel="noopener" class="btn btn-outline-light" style="text-decoration:none;">▶ Trailer</a>
                  ${imdbTitle ? `<a href="${escapeHtml(imdbTitle)}" target="_blank" rel="noopener" class="btn btn-outline-light" style="text-decoration:none;">IMDb ↗</a>` : ""}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="detail-body-grid">
          <div class="detail-main-col">
            <div class="detail-panel glass-panel"><h3 class="detail-panel-title">Overview</h3><p class="detail-overview-text">${escapeHtml(active.summary || "No overview available.")}</p>${active.wikiExtra ? `<div class="detail-wiki-extra"><strong>More background:</strong> ${escapeHtml(active.wikiExtra)}</div>` : ""}</div>
            ${active.cast?.length ? `<div class="detail-panel glass-panel"><h3 class="detail-panel-title">Top Cast</h3><div class="cast-pills">${active.cast.slice(0, 12).map((n) => `<span class="cast-pill">${escapeHtml(n)}</span>`).join("")}</div></div>` : ""}
            ${seasonsHtml}
            <div class="detail-panel glass-panel">
              <div class="detail-panel-title"><span>Community Reviews (${reviews.length})</span>${imdbReviews ? `<a href="${escapeHtml(imdbReviews)}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm" style="text-decoration:none;">Global IMDb Reviews ↗</a>` : ""}</div>
              <form id="review-form" class="review-composer">
                <div class="review-composer-top"><span class="detail-label">${myRev ? "Update Review" : "Write a Review"}</span>${renderStars("rev", draftRating, true, "rate-draft")}</div>
                <textarea id="review-text-input" rows="3" maxlength="1200" placeholder="Share your review...">${escapeHtml(myRev?.text || "")}</textarea>
                <div class="review-composer-top"><label class="checkbox-row"><input id="review-spoiler-check" type="checkbox" ${draftSpoiler ? "checked" : ""} /><span>Contains spoilers</span></label><button type="submit" class="btn btn-primary btn-sm">${myRev ? "Update" : "Post Review"}</button></div>
              </form>
              <div class="reviews-list">${revHtml || `<p class="section-meta" style="text-align:center;padding:16px 0;">No reviews yet — be the first!</p>`}</div>
            </div>
          </div>

          <div class="detail-side-col">
            <div class="detail-panel glass-panel">
              <h3 class="detail-panel-title">${isTracked ? "Your Tracker" : "Start Tracking"}</h3>
              ${isTracked ? `
                <div style="display:flex;flex-direction:column;gap:14px;">
                  <div><div class="detail-label" style="margin-bottom:6px;">Your Rating</div>${renderStars(tracked.id, tracked.userRating, true)}</div>
                  <div class="field-group"><label class="detail-label">Status</label><select id="detail-status-select">${Object.entries(STATUS_LABELS).map(([v, l]) => `<option value="${v}" ${tracked.status === v ? "selected" : ""}>${l}</option>`).join("")}</select></div>
                  ${isSeries && sb?.totalSeasons ? `<div class="field-group"><div class="detail-row"><span class="detail-label">Overall</span><span class="section-meta">${sb.completedSeasons}/${sb.totalSeasons} seasons</span></div><div style="font-weight:700;">${sb.watchedEpisodes} / ${sb.totalEpisodes} total eps</div><div class="progress-track"><div class="progress-fill" style="width:${sb.totalEpisodes ? Math.round((sb.watchedEpisodes / sb.totalEpisodes) * 100) : 0}%"></div></div></div>` : isSeries ? `<div class="ep-detail-bar"><button type="button" class="ep-btn" data-action="step-ep" data-delta="-1">−</button><strong>${tracked.watchedEpisodes} eps</strong><button type="button" class="ep-btn" data-action="step-ep" data-delta="1">+</button></div>` : `<button type="button" class="btn ${tracked.status === "completed" ? "btn-secondary" : "btn-primary"} btn-block" data-action="toggle-movie">${tracked.status === "completed" ? "✓ Watched" : "Mark Movie Watched"}</button>`}
                  <div class="field-group"><label class="detail-label">Personal Notes</label><textarea id="detail-notes" rows="3" maxlength="500">${escapeHtml(tracked.notes || "")}</textarea></div>
                  <button type="button" class="btn btn-danger-ghost btn-sm btn-block" data-action="remove-this">Remove from Library</button>
                </div>
              ` : `<p class="section-meta" style="margin-bottom:14px;">Add this title to rate, track seasons/episodes, log diary dates, or pin to Top 5.</p><button type="button" class="btn btn-primary btn-block" data-action="add-this">+ Add to Library</button>`}
            </div>
            <div class="detail-panel glass-panel">
              <h3 class="detail-panel-title">Information</h3>
              <div class="facts-list">
                <div class="fact-row"><span class="fact-key">Type</span><span class="fact-val">${isSeries ? "Web / TV Series" : "Feature Film"}</span></div>
                ${active.year ? `<div class="fact-row"><span class="fact-key">Release</span><span class="fact-val">${escapeHtml(active.year)}</span></div>` : ""}
                ${isSeries ? `${avgEpMin > 0 ? `<div class="fact-row"><span class="fact-key">Avg Episode</span><span class="fact-val">${escapeHtml(formatRuntime(avgEpMin))} / ep</span></div>` : ""}${formattedTotalBinge ? `<div class="fact-row"><span class="fact-key">Total Length</span><span class="fact-val">${escapeHtml(formattedTotalBinge)} (${escapeHtml(formatRuntime(totalSeriesMin))})</span></div>` : ""}` : `${avgEpMin > 0 ? `<div class="fact-row"><span class="fact-key">Total Runtime</span><span class="fact-val">${escapeHtml(formatRuntime(avgEpMin))}</span></div>` : ""}`}
                ${active.country ? `<div class="fact-row"><span class="fact-key">Country</span><span class="fact-val">${escapeHtml(active.country)}</span></div>` : ""}
                ${active.externalRating ? `<div class="fact-row"><span class="fact-key">IMDb Rating</span><span class="fact-val">★ ${escapeHtml(active.externalRating)} / 10</span></div>` : ""}
              </div>
            </div>
          </div>
        </div>
        ${similarHtml}
      </div>
    `;
  }

  // Initial load from backend API
  const detRes = await CS.api.mediaDetails(queryParams);
  if (!detRes.ok || !detRes.detail) {
    document.getElementById("detail-content").innerHTML = `<div class="empty-state"><h4>Could not load title</h4><a href="/" class="btn btn-primary" style="text-decoration:none;">Back to Home</a></div>`;
    return;
  }
  media = detRes.detail;
  tracked = findTracked();

  // Sync full season counts / runtime back to saved DB record
  if (tracked) {
    const patch = {};
    if (media.seasonsSummary?.length && (media.totalEpisodes > (tracked.totalEpisodes || 0) || !tracked.seasonsSummary?.length)) {
      patch.seasonsSummary = media.seasonsSummary;
      patch.totalEpisodes = media.totalEpisodes;
    }
    if (media.runtime > 0 && !tracked.runtime) patch.runtime = media.runtime;
    if (media.totalMinutes > 0) patch.totalMinutes = media.totalMinutes;
    if (media.backdrop && !tracked.backdrop) patch.backdrop = media.backdrop;
    if (Object.keys(patch).length) {
      const up = await CS.api.updateItem(tracked.id, patch);
      if (up.ok) tracked = up.item;
    }
  }

  const revRes = await CS.api.reviews(media.externalKey, media.imdbId);
  reviews = revRes.reviews || [];
  const myR = reviews.find((r) => r.userId === user.id);
  draftRating = myR ? myR.rating : tracked?.userRating || 0;
  draftSpoiler = Boolean(myR?.spoiler);
  render();

  document.addEventListener("click", async (e) => {
    const el = e.target.closest("[data-action]");
    if (!el) return;
    const { action, season, ep, delta, rating, id, listId } = el.dataset;

    if (action === "add-this") {
      const res = await CS.api.addToLibrary(media);
      if (res.ok) { tracked = res.item; CS.layout.updateNavCount((CS.libraryItems.length || 0) + (res.alreadyExists ? 0 : 1)); showToast("Added to library!", "success"); render(); }
    } else if (action === "select-season") { selectedSeason = Number(season); render(); }
    else if (action === "toggle-ep" && tracked) { const r = await CS.api.toggleEpisode(tracked.id, Number(season), Number(ep)); if (r.ok) { tracked = r.item; render(); } }
    else if (action === "season-step" && tracked) { const r = await CS.api.stepSeason(tracked.id, Number(season), Number(delta)); if (r.ok) { tracked = r.item; render(); } }
    else if (action === "mark-season" && tracked) { const r = await CS.api.markSeason(tracked.id, Number(season), true); if (r.ok) { tracked = r.item; showToast(`Marked Season ${season} watched!`, "success"); render(); } }
    else if (action === "reset-season" && tracked) { const r = await CS.api.markSeason(tracked.id, Number(season), false); if (r.ok) { tracked = r.item; showToast(`Reset Season ${season}.`, "info"); render(); } }
    else if (action === "step-ep" && tracked) { const r = await CS.api.stepEpisode(tracked.id, Number(delta)); if (r.ok) { tracked = r.item; render(); } }
    else if (action === "toggle-movie" && tracked) {
      const next = tracked.status === "completed" ? "plan" : "completed";
      const r = await CS.api.updateItem(tracked.id, { status: next });
      if (r.ok) {
        tracked = r.item;
        if (next === "completed") await CS.api.addDiary({ itemId: tracked.id, externalKey: tracked.externalKey, imdbId: tracked.imdbId, title: tracked.title, type: tracked.type, poster: tracked.poster, rating: tracked.userRating, watchedDate: new Date().toISOString().slice(0, 10) });
        render();
      }
    } else if (action === "rate" && tracked) {
      const clicked = Number(rating);
      const r = await CS.api.updateItem(tracked.id, { userRating: tracked.userRating === clicked ? 0 : clicked });
      if (r.ok) { tracked = r.item; render(); }
    } else if (action === "toggle-fav" && tracked) {
      const r = await CS.api.toggleFavorite(tracked.id);
      if (!r.ok) showToast(r.error, "warning", 4200);
      else { tracked = r.item; showToast(r.isFavorite ? "Added to Top 5!" : "Removed from favorites.", r.isFavorite ? "fav" : "info"); render(); }
    } else if (action === "remove-this" && tracked) {
      showConfirmModal({
        title: `Remove “${tracked.title}”?`,
        message: "Do you really want to delete this from your library?",
        onConfirm: async () => {
          await CS.api.deleteItem(tracked.id);
          window.location.href = "/library";
        },
      });
    } else if (action === "rate-draft") {
      draftRating = draftRating === Number(rating) ? 0 : Number(rating);
      draftSpoiler = Boolean(document.getElementById("review-spoiler-check")?.checked);
      const txt = document.getElementById("review-text-input")?.value || "";
      render();
      const ta = document.getElementById("review-text-input"); if (ta) ta.value = txt;
    } else if (action === "reveal-spoiler") { revealedSpoilers.add(id); render(); }
    else if (action === "like-review") {
      const r = await CS.api.likeReview(id);
      if (r.ok) { reviews = (await CS.api.reviews(media.externalKey, media.imdbId)).reviews || []; render(); }
    } else if (action === "delete-review") {
      showConfirmModal({
        title: "Delete review?",
        message: "Your review will be permanently removed.",
        onConfirm: async () => {
          await CS.api.deleteReview(id);
          reviews = reviews.filter((x) => x.id !== id);
          showToast("Review deleted.", "info");
          render();
        },
      });
    } else if (action === "open-lists" && tracked) {
      const lRes = await CS.api.lists();
      const lists = lRes.lists || [];
      document.getElementById("add-list-subtitle").textContent = `Include “${tracked.title}” in:`;
      document.getElementById("add-to-list-items").innerHTML = lists.length
        ? lists.map((l) => `<button type="button" class="checklist-row ${(l.itemIds || []).includes(tracked.id) ? "checked" : ""}" data-action="toggle-in-list" data-list-id="${escapeHtml(l.id)}"><strong>${escapeHtml(l.name)}</strong><span>${(l.itemIds || []).includes(tracked.id) ? "✓ Added" : "+ Add"}</span></button>`).join("")
        : `<p class="section-meta" style="text-align:center;padding:12px;">No custom lists yet — click Manage Lists.</p>`;
      document.getElementById("add-to-list-modal").classList.remove("hidden");
      document.body.style.overflow = "hidden";
    } else if (action === "toggle-in-list" && tracked) {
      const r = await CS.api.toggleListItem(listId, tracked.id);
      if (r.ok) { el.classList.toggle("checked", r.added); el.lastElementChild.textContent = r.added ? "✓ Added" : "+ Add"; }
    } else if (action === "open-diary" && tracked) {
      document.getElementById("diary-modal-subtitle").textContent = `Log when you watched “${tracked.title}”.`;
      document.getElementById("diary-date-input").value = new Date().toISOString().slice(0, 10);
      const sg = document.getElementById("diary-season-group"), ss = document.getElementById("diary-season-select");
      if (tracked.type === "series" && tracked.seasonsSummary?.length) {
        sg.classList.remove("hidden");
        ss.innerHTML = `<option value="">Full Series</option>` + tracked.seasonsSummary.map((s) => `<option value="Season ${s.season}">Season ${s.season} (${s.total} eps)</option>`).join("");
      } else sg.classList.add("hidden");
      document.getElementById("diary-modal").classList.remove("hidden");
      document.body.style.overflow = "hidden";
    }
  });

  document.addEventListener("change", async (e) => {
    if (!tracked) return;
    if (e.target.id === "detail-status-select") { const r = await CS.api.updateItem(tracked.id, { status: e.target.value }); if (r.ok) { tracked = r.item; render(); } }
    if (e.target.id === "detail-notes") { const r = await CS.api.updateItem(tracked.id, { notes: e.target.value }); if (r.ok) { tracked = r.item; showToast("Note saved.", "success", 1600); } }
  });

  document.addEventListener("submit", async (e) => {
    if (e.target.id === "review-form") {
      e.preventDefault();
      const res = await CS.api.saveReview({
        externalKey: media.externalKey,
        imdbId: media.imdbId,
        title: media.title,
        rating: draftRating,
        text: document.getElementById("review-text-input").value,
        spoiler: document.getElementById("review-spoiler-check")?.checked,
      });
      if (!res.ok) return showToast(res.error, "warning");
      reviews = (await CS.api.reviews(media.externalKey, media.imdbId)).reviews || [];
      showToast(res.updated ? "Review updated!" : "Review posted!", "success");
      render();
    }
  });

  document.getElementById("diary-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!tracked) return;
    const res = await CS.api.addDiary({
      itemId: tracked.id, externalKey: tracked.externalKey, imdbId: tracked.imdbId, title: tracked.title,
      seasonLabel: document.getElementById("diary-season-select")?.value || "",
      type: tracked.type, poster: tracked.poster, rating: tracked.userRating,
      watchedDate: document.getElementById("diary-date-input").value,
      rewatch: document.getElementById("diary-rewatch-input").checked,
      note: document.getElementById("diary-note-input").value,
    });
    if (res.ok) {
      document.getElementById("diary-modal").classList.add("hidden");
      document.body.style.overflow = "";
      showToast("Logged in Watch Diary!", "success");
    }
  });
})(window.CineShelf);
