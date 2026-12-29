(async function (CS) {
  "use strict";
  let user = await CS.layout.initPage("profile");
  if (!user) return;

  const { escapeHtml, formatDate, getInitials, renderPoster, detailUrl, showToast } = CS.utils;
  const { AVATAR_COLORS } = CS.CONFIG;
  let items = [], diary = [], feed = [], people = [], selectedColor = user.avatarColor;

  async function loadAndRender() {
    const [lRes, dRes, aRes, pRes, meRes] = await Promise.all([CS.api.library(), CS.api.diary(), CS.api.activity(), CS.api.accounts(), CS.api.me()]);
    items = lRes.items || [];
    diary = dRes.diary || [];
    feed = aRes.feed || [];
    people = pRes.accounts || [];
    if (meRes.user) user = meRes.user;
    CS.libraryItems = items;
    render();
  }

  function renderShelf(favs, type) {
    const slots = [];
    for (let i = 0; i < 5; i++) {
      const it = favs[i];
      if (it) {
        slots.push(`<div class="fav-slot filled"><a href="${detailUrl(it)}" style="display:block;width:100%;height:100%;">${renderPoster(it, "")}</a><span class="fav-rank">#${i + 1}</span><div class="fav-slot-actions">${i > 0 ? `<button type="button" class="fav-slot-btn" data-action="move" data-id="${escapeHtml(it.id)}" data-dir="-1">‹</button>` : ""}${i < favs.length - 1 ? `<button type="button" class="fav-slot-btn" data-action="move" data-id="${escapeHtml(it.id)}" data-dir="1">›</button>` : ""}<button type="button" class="fav-slot-btn remove" data-action="unfav" data-id="${escapeHtml(it.id)}">&times;</button></div><div class="fav-overlay"><div class="fav-overlay-title">${escapeHtml(it.title)}</div><div class="fav-overlay-meta">${[it.year, it.userRating ? `★ ${it.userRating}/5` : ""].filter(Boolean).join(" · ")}</div></div></div>`);
      } else {
        slots.push(`<button type="button" class="fav-slot empty" data-action="pick" data-type="${type}"><span class="fav-slot-plus">+</span><span class="fav-slot-empty-label">Add ${type}</span></button>`);
      }
    }
    return slots.join("");
  }

  function render() {
    const header = document.getElementById("profile-header");
    header.classList.toggle("has-banner", Boolean(user.bannerUrl));
    header.innerHTML = `${user.bannerUrl ? `<div class="profile-banner-bg" style="background-image:url('${escapeHtml(user.bannerUrl)}')"></div><div class="profile-banner-scrim"></div>` : ""}<div class="profile-hero-content"><div class="profile-identity"><div class="avatar-circle avatar-lg" style="background:${escapeHtml(user.avatarColor)}">${escapeHtml(getInitials(user.displayName))}</div><div><h2 class="profile-name">${escapeHtml(user.displayName)}</h2><div class="profile-handle">@${escapeHtml(user.username)}</div><p class="profile-bio">${escapeHtml(user.bio || "No bio yet — click Edit Profile.")}</p>${user.quote ? `<div class="profile-quote">“${escapeHtml(user.quote)}”</div>` : ""}<div class="profile-joined">Member since ${escapeHtml(formatDate(user.createdAt))}</div></div></div><button type="button" class="btn btn-secondary" data-action="open-edit-profile">Edit Profile</button></div>`;

    const movies = items.filter((i) => i.type === "movie"), series = items.filter((i) => i.type === "series");
    const completed = items.filter((i) => i.status === "completed");
    const eps = series.reduce((s, x) => s + (Number(x.watchedEpisodes) || 0), 0);
    const rated = items.filter((i) => i.userRating > 0);
    const avg = rated.length ? (rated.reduce((s, x) => s + x.userRating, 0) / rated.length).toFixed(1) : "—";
    document.getElementById("profile-stats").innerHTML = `<div class="stat-card"><span class="stat-value">${completed.length}</span><span class="stat-label">Completed</span></div><div class="stat-card"><span class="stat-value">${eps}</span><span class="stat-label">Episodes Watched</span></div><div class="stat-card"><span class="stat-value">${movies.length} / ${series.length}</span><span class="stat-label">Movies / Series</span></div><div class="stat-card"><span class="stat-value">${avg}</span><span class="stat-label">Avg Rating</span></div>`;
    document.getElementById("profile-analytics").innerHTML = CS.charts.renderAnalyticsDashboard(user, items, diary);

    const favM = items.filter((i) => i.isFavorite && i.type === "movie").sort((a, b) => (a.favoriteOrder ?? 99) - (b.favoriteOrder ?? 99));
    const favS = items.filter((i) => i.isFavorite && i.type === "series").sort((a, b) => (a.favoriteOrder ?? 99) - (b.favoriteOrder ?? 99));
    document.getElementById("fav-movies-counter").textContent = `${favM.length} / 5`;
    document.getElementById("fav-series-counter").textContent = `${favS.length} / 5`;
    document.getElementById("fav-movies-shelf").innerHTML = renderShelf(favM, "movie");
    document.getElementById("fav-series-shelf").innerHTML = renderShelf(favS, "series");

    document.getElementById("activity-list").innerHTML = feed.length ? feed.slice(0, 12).map((ev) => `<div class="activity-item"><div class="activity-left"><span class="avatar-circle avatar-sm" style="background:${escapeHtml(ev.avatarColor)}">${escapeHtml(getInitials(ev.displayName))}</span><div class="activity-text"><strong>${escapeHtml(ev.displayName)}</strong> ${escapeHtml(ev.text)}</div></div><span class="activity-time">${escapeHtml(formatDate(ev.createdAt))}</span></div>`).join("") : `<p class="section-meta">No activity yet.</p>`;

    const others = people.filter((p) => p.id !== user.id);
    const fol = Array.isArray(user.following) ? user.following : [];
    document.getElementById("people-list").innerHTML = others.length ? others.map((p) => `<div class="person-row"><div class="person-left"><span class="avatar-circle avatar-sm" style="background:${escapeHtml(p.avatarColor)}">${escapeHtml(getInitials(p.displayName))}</span><div><div style="font-weight:700;font-size:0.86rem;">${escapeHtml(p.displayName)}</div><div class="review-meta">@${escapeHtml(p.username)}</div></div></div><button type="button" class="btn ${fol.includes(p.id) ? "btn-secondary" : "btn-primary"} btn-sm" data-action="follow" data-id="${escapeHtml(p.id)}">${fol.includes(p.id) ? "Following" : "Follow"}</button></div>`).join("") : `<p class="section-meta">Invite friends to create accounts on CineShelf!</p>`;
  }

  document.getElementById("profile-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const r = await CS.api.updateProfile({
      displayName: document.getElementById("ep-name").value,
      bio: document.getElementById("ep-bio").value,
      quote: document.getElementById("ep-quote").value,
      yearlyGoal: document.getElementById("ep-goal").value,
      bannerUrl: document.getElementById("ep-banner").value,
      avatarColor: selectedColor,
    });
    if (r.ok) { user = r.user; document.getElementById("profile-modal").classList.add("hidden"); document.body.style.overflow = ""; showToast("Profile updated!", "success"); render(); }
  });

  document.getElementById("download-png-btn").addEventListener("click", () => {
    try {
      const a = document.createElement("a"); a.download = `cineshelf-top5-${user.username}.png`;
      a.href = document.getElementById("share-canvas").toDataURL("image/png"); a.click();
    } catch { showToast("Some external posters blocked PNG export — try a screenshot.", "warning"); }
  });

  document.addEventListener("click", async (e) => {
    const sw = e.target.closest("[data-color]");
    if (sw) { selectedColor = sw.dataset.color; document.querySelectorAll("[data-color]").forEach((s) => s.classList.toggle("active", s === sw)); return; }
    const el = e.target.closest("[data-action]");
    if (!el) return;
    const { action, id, dir, type } = el.dataset;
    if (action === "open-edit-profile") {
      document.getElementById("ep-name").value = user.displayName;
      document.getElementById("ep-bio").value = user.bio || "";
      document.getElementById("ep-quote").value = user.quote || "";
      document.getElementById("ep-goal").value = user.yearlyGoal || 50;
      selectedColor = user.avatarColor;
      document.getElementById("ep-colors").innerHTML = AVATAR_COLORS.map((c) => `<button type="button" class="color-swatch ${c === selectedColor ? "active" : ""}" style="background:${escapeHtml(c)}" data-color="${escapeHtml(c)}"></button>`).join("");
      document.getElementById("ep-banner").innerHTML = `<option value="">None</option>` + items.filter((i) => i.backdrop || i.poster).map((i) => `<option value="${escapeHtml(i.backdrop || i.poster)}" ${user.bannerUrl === (i.backdrop || i.poster) ? "selected" : ""}>${escapeHtml(i.title)}</option>`).join("");
      document.getElementById("profile-modal").classList.remove("hidden"); document.body.style.overflow = "hidden";
    } else if (action === "pick") {
      const cands = items.filter((i) => i.type === type && !i.isFavorite);
      document.getElementById("fp-title").textContent = `Pick Favorite ${type === "movie" ? "Movie" : "Series"}`;
      document.getElementById("fp-list").innerHTML = cands.length ? cands.map((i) => `<button type="button" class="picker-item" data-action="do-fav" data-id="${escapeHtml(i.id)}">${i.poster ? `<img src="${escapeHtml(i.poster)}" alt="" />` : `<div class="picker-item-fallback">${escapeHtml(i.title)}</div>`}<div class="picker-item-title">${escapeHtml(i.title)}</div></button>`).join("") : `<div class="empty-state" style="grid-column:1/-1;"><p>Add ${type === "movie" ? "movies" : "series"} to your Library first.</p></div>`;
      document.getElementById("fav-picker-modal").classList.remove("hidden"); document.body.style.overflow = "hidden";
    } else if (action === "do-fav" || action === "unfav") {
      const r = await CS.api.toggleFavorite(id);
      if (!r.ok) showToast(r.error, "warning", 4200);
      else { document.getElementById("fav-picker-modal").classList.add("hidden"); document.body.style.overflow = ""; loadAndRender(); }
    } else if (action === "move") { await CS.api.moveFavorite(id, Number(dir)); loadAndRender(); }
    else if (action === "follow") { const r = await CS.api.toggleFollow(id); if (r.ok) { user = r.user; render(); } }
    else if (action === "open-share") {
      document.getElementById("share-modal").classList.remove("hidden"); document.body.style.overflow = "hidden";
      const favM = items.filter((i) => i.isFavorite && i.type === "movie").sort((a, b) => (a.favoriteOrder ?? 99) - (b.favoriteOrder ?? 99));
      const favS = items.filter((i) => i.isFavorite && i.type === "series").sort((a, b) => (a.favoriteOrder ?? 99) - (b.favoriteOrder ?? 99));
      await CS.charts.drawShareCard(document.getElementById("share-canvas"), user, favM, favS);
    }
  });

  await loadAndRender();
})(window.CineShelf);
