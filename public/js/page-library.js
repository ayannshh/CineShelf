(async function (CS) {
  "use strict";
  const user = await CS.layout.initPage("library");
  if (!user) return;

  const { escapeHtml, formatRuntime, renderPoster, renderStars, getSeasonBreakdown, detailUrl, showToast, showConfirmModal, HEART_SVG, HEART_OUTLINE_SVG, TRASH_SVG } = CS.utils;
  const { STATUS_LABELS } = CS.CONFIG;

  const params = new URLSearchParams(window.location.search);
  let tab = params.get("tab") || "titles";
  let items = CS.libraryItems || [], lists = [], diary = [];
  let filterType = "all", favOnly = false, statusF = "all", sortF = "updated", searchQ = "";

  async function refreshAll() {
    const [lRes, lstRes, dRes] = await Promise.all([CS.api.library(), CS.api.lists(), CS.api.diary()]);
    items = lRes.items || [];
    lists = lstRes.lists || [];
    diary = dRes.diary || [];
    CS.libraryItems = items;
    CS.layout.updateNavCount(items.length);
    render();
  }

  function render() {
    document.querySelectorAll("[data-tab]").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
    document.getElementById("panel-titles").classList.toggle("hidden", tab !== "titles");
    document.getElementById("panel-lists").classList.toggle("hidden", tab !== "lists");
    document.getElementById("panel-diary").classList.toggle("hidden", tab !== "diary");

    const movies = items.filter((i) => i.type === "movie"), series = items.filter((i) => i.type === "series");
    const totalEps = series.reduce((s, x) => s + (Number(x.watchedEpisodes) || 0), 0);
    document.getElementById("library-stats").innerHTML = `
      <div class="stat-card"><span class="stat-value">${items.length}</span><span class="stat-label">Total Tracked</span></div>
      <div class="stat-card"><span class="stat-value">${movies.length}</span><span class="stat-label">Movies</span></div>
      <div class="stat-card"><span class="stat-value">${series.length}</span><span class="stat-label">Web Series</span></div>
      <div class="stat-card"><span class="stat-value">${totalEps}</span><span class="stat-label">Episodes Watched</span></div>
    `;

    if (tab === "lists") {
      const byId = new Map(items.map((x) => [x.id, x]));
      document.getElementById("lists-grid").innerHTML = lists.length ? lists.map((l) => {
        const li = (l.itemIds || []).map((id) => byId.get(id)).filter(Boolean);
        return `<div class="list-card"><div class="list-collage">${li.length ? li.slice(0, 4).map((x) => x.poster ? `<img src="${escapeHtml(x.poster)}" alt="" />` : `<div class="poster-placeholder"><span>${escapeHtml(x.title)}</span></div>`).join("") : `<div class="list-collage-empty">Empty list</div>`}</div><div class="list-card-body"><div class="list-card-title">${escapeHtml(l.name)}</div>${l.description ? `<p class="list-card-desc">${escapeHtml(l.description)}</p>` : ""}<div class="list-card-footer"><span class="section-meta">${li.length} titles</span><div style="display:flex;gap:6px;"><button type="button" class="btn btn-ghost btn-sm" data-action="edit-list" data-id="${escapeHtml(l.id)}">Edit</button><button type="button" class="btn btn-danger-ghost btn-sm" data-action="delete-list" data-id="${escapeHtml(l.id)}">Delete</button></div></div></div></div>`;
      }).join("") : `<div class="empty-state"><h4>No custom lists yet</h4><button type="button" class="btn btn-primary" data-action="open-create-list">+ Create First List</button></div>`;
      return;
    }

    if (tab === "diary") {
      if (!diary.length) { document.getElementById("diary-container").innerHTML = `<div class="empty-state"><h4>Watch Diary is empty</h4><p>Open any movie or series and click <strong>Log Watch</strong>.</p></div>`; return; }
      const g = new Map();
      diary.forEach((d) => {
        const dt = new Date(d.watchedDate + "T00:00:00");
        const k = Number.isNaN(dt.getTime()) ? "Logged" : dt.toLocaleDateString(undefined, { month: "long", year: "numeric" });
        if (!g.has(k)) g.set(k, []);
        g.get(k).push(d);
      });
      document.getElementById("diary-container").innerHTML = Array.from(g.entries()).map(([m, list]) => `<div class="diary-month-group"><div class="diary-month-label">${escapeHtml(m)}</div><div class="diary-list">${list.map((d) => {
        const dt = new Date(d.watchedDate + "T00:00:00");
        return `<div class="diary-entry"><div class="diary-day"><strong>${Number.isNaN(dt.getTime()) ? "--" : String(dt.getDate()).padStart(2, "0")}</strong><span>${Number.isNaN(dt.getTime()) ? "" : dt.toLocaleDateString(undefined, { weekday: "short" })}</span></div>${d.poster ? `<a href="${detailUrl(d)}"><img class="diary-thumb" src="${escapeHtml(d.poster)}" alt="" /></a>` : `<div></div>`}<div><a href="${detailUrl(d)}" class="diary-title" style="text-decoration:none;color:inherit;">${escapeHtml(d.title)}${d.seasonLabel ? `<span class="rewatch-pill">${escapeHtml(d.seasonLabel)}</span>` : ""}${d.rewatch ? `<span class="rewatch-pill">Rewatch</span>` : ""}</a><div class="section-meta">${d.rating ? `★ ${d.rating}/5 · ` : ""}${d.type === "series" ? "Series" : "Movie"}</div>${d.note ? `<div class="diary-note">${escapeHtml(d.note)}</div>` : ""}</div><button type="button" class="btn btn-ghost btn-sm" data-action="delete-diary" data-id="${escapeHtml(d.id)}">Remove</button></div>`;
      }).join("")}</div></div>`).join("");
      return;
    }

    let list = items.slice();
    if (filterType !== "all") list = list.filter((i) => i.type === filterType);
    if (favOnly) list = list.filter((i) => i.isFavorite);
    if (statusF !== "all") list = list.filter((i) => i.status === statusF);
    if (searchQ) list = list.filter((i) => i.title.toLowerCase().includes(searchQ.toLowerCase()));
    if (sortF === "rating") list.sort((a, b) => (b.userRating || 0) - (a.userRating || 0));
    else if (sortF === "title") list.sort((a, b) => a.title.localeCompare(b.title));
    else if (sortF === "year") list.sort((a, b) => (Number(b.year) || 0) - (Number(a.year) || 0));

    document.getElementById("library-grid").innerHTML = list.length ? list.map((it) => {
      const isSeries = it.type === "series";
      const sb = isSeries ? getSeasonBreakdown(it) : null;
      const a = sb?.activeSeason;
      const pct = a ? a.pct : sb?.totalEpisodes ? Math.round((sb.watchedEpisodes / sb.totalEpisodes) * 100) : 0;
      const href = detailUrl(it);
      const meta = [it.year, isSeries && sb?.totalSeasons ? `${sb.totalSeasons} Seasons` : (it.genres?.[0] || formatRuntime(it.runtime))].filter(Boolean).join(" · ");
      return `
        <article class="media-card">
          <div class="poster-frame">
            <a href="${href}" style="display:block;width:100%;height:100%;">${renderPoster(it)}</a>
            <div class="poster-scrim"></div>
            <span class="type-badge ${isSeries ? "series" : "movie"}">${isSeries ? "Series" : "Movie"}</span>
            <button type="button" class="poster-fav-btn ${it.isFavorite ? "active" : ""}" data-action="toggle-fav" data-id="${escapeHtml(it.id)}">${it.isFavorite ? HEART_SVG : HEART_OUTLINE_SVG}</button>
            <button type="button" class="poster-delete-btn" data-action="delete-item" data-id="${escapeHtml(it.id)}" title="Remove">${TRASH_SVG}</button>
            <div class="poster-bottom-meta">${it.userRating ? `<span class="external-rating"><span class="star-glyph">★</span>${it.userRating}/5</span>` : `<span></span>`}<span class="status-chip ${escapeHtml(it.status)}">${escapeHtml(STATUS_LABELS[it.status])}</span></div>
          </div>
          <div class="card-body">
            <a href="${href}" class="card-title" style="text-decoration:none;color:inherit;">${escapeHtml(it.title)}</a>
            <p class="card-meta">${escapeHtml(meta)}</p>
            <div class="card-footer">
              ${isSeries ? `<div class="ep-tracker"><div class="ep-tracker-top"><div><div class="ep-counts">${a ? `S${a.season} · ${a.watched}/${a.total} eps` : `${sb.watchedEpisodes}/${sb.totalEpisodes || "?"} eps`}</div><div class="ep-remaining">${a ? `${sb.completedSeasons}/${sb.totalSeasons} done · ${sb.totalEpisodes - sb.watchedEpisodes} left` : "Open for seasons"}</div></div><div class="ep-controls"><button type="button" class="ep-btn" data-action="ep-step" data-id="${escapeHtml(it.id)}" data-delta="-1">−</button><button type="button" class="ep-btn" data-action="ep-step" data-id="${escapeHtml(it.id)}" data-delta="1">+</button></div></div>${sb.totalEpisodes ? `<div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>` : ""}</div>` : `<button type="button" class="btn ${it.status === "completed" ? "btn-secondary" : "btn-ghost"} btn-sm btn-block" data-action="toggle-movie" data-id="${escapeHtml(it.id)}">${it.status === "completed" ? "✓ Watched" : "Mark as Watched"}</button>`}
              ${renderStars(it.id, it.userRating, false)}
            </div>
          </div>
        </article>
      `;
    }).join("") : `<div class="empty-state"><h4>Nothing here yet</h4><a href="/" class="btn btn-primary" style="text-decoration:none;">Explore Home</a></div>`;
  }

  document.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => { tab = b.dataset.tab; history.replaceState(null, "", tab === "titles" ? "/library" : `/library?tab=${tab}`); render(); }));
  document.querySelectorAll("[data-type]").forEach((b) => b.addEventListener("click", () => { filterType = b.dataset.type; favOnly = false; document.querySelectorAll("[data-type],[data-fav]").forEach((x) => x.classList.remove("active")); b.classList.add("active"); render(); }));
  document.querySelectorAll("[data-fav]").forEach((b) => b.addEventListener("click", () => { favOnly = !favOnly; b.classList.toggle("active", favOnly); render(); }));
  document.getElementById("lib-status").addEventListener("change", (e) => { statusF = e.target.value; render(); });
  document.getElementById("lib-sort").addEventListener("change", (e) => { sortF = e.target.value; render(); });
  document.getElementById("lib-search").addEventListener("input", (e) => { searchQ = e.target.value; render(); });

  document.getElementById("list-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = document.getElementById("list-edit-id").value;
    const body = { name: document.getElementById("list-name").value, description: document.getElementById("list-desc").value };
    const r = id ? await CS.api.updateList(id, body) : await CS.api.createList(body);
    if (!r.ok) return showToast(r.error, "warning");
    document.getElementById("list-modal").classList.add("hidden"); document.body.style.overflow = "";
    showToast(id ? "List updated!" : "List created!", "success");
    refreshAll();
  });

  document.addEventListener("click", async (e) => {
    const el = e.target.closest("[data-action]");
    if (!el) return;
    const { action, id, delta, rating } = el.dataset;
    if (action === "open-create-list") {
      document.getElementById("list-modal-title").textContent = "Create Custom List";
      document.getElementById("list-edit-id").value = ""; document.getElementById("list-name").value = ""; document.getElementById("list-desc").value = "";
      document.getElementById("list-modal").classList.remove("hidden"); document.body.style.overflow = "hidden";
    } else if (action === "edit-list") {
      const l = lists.find((x) => x.id === id); if (!l) return;
      document.getElementById("list-modal-title").textContent = "Edit List";
      document.getElementById("list-edit-id").value = l.id; document.getElementById("list-name").value = l.name; document.getElementById("list-desc").value = l.description || "";
      document.getElementById("list-modal").classList.remove("hidden"); document.body.style.overflow = "hidden";
    } else if (action === "delete-list") {
      showConfirmModal({ title: "Delete this list?", message: "Titles stay safe in your Library.", onConfirm: async () => { await CS.api.deleteList(id); refreshAll(); } });
    } else if (action === "delete-diary") {
      showConfirmModal({ title: "Remove diary entry?", message: "Delete this Watch Diary log?", onConfirm: async () => { await CS.api.deleteDiary(id); refreshAll(); } });
    } else if (action === "delete-item") {
      const it = items.find((x) => x.id === id);
      showConfirmModal({ title: `Remove “${it?.title || "title"}”?`, message: "Do you really want to delete it from your library?", onConfirm: async () => { await CS.api.deleteItem(id); showToast("Removed from library.", "info"); refreshAll(); } });
    } else if (action === "ep-step") { const r = await CS.api.stepEpisode(id, Number(delta)); if (r.ok) refreshAll(); }
    else if (action === "toggle-movie") {
      const it = items.find((x) => x.id === id); if (!it) return;
      const next = it.status === "completed" ? "plan" : "completed";
      await CS.api.updateItem(id, { status: next });
      if (next === "completed") await CS.api.addDiary({ itemId: it.id, externalKey: it.externalKey, imdbId: it.imdbId, title: it.title, type: it.type, poster: it.poster, rating: it.userRating, watchedDate: new Date().toISOString().slice(0, 10) });
      refreshAll();
    } else if (action === "rate") {
      const it = items.find((x) => x.id === id); if (!it) return;
      await CS.api.updateItem(id, { userRating: it.userRating === Number(rating) ? 0 : Number(rating) });
      refreshAll();
    } else if (action === "toggle-fav") {
      const r = await CS.api.toggleFavorite(id);
      if (!r.ok) showToast(r.error, "warning", 4200);
      else { showToast(r.isFavorite ? "Pinned to Top 5!" : "Removed from favorites.", r.isFavorite ? "fav" : "info"); refreshAll(); }
    }
  });

  await refreshAll();
})(window.CineShelf);
