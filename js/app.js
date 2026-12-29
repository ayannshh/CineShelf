/* ============================================================
   CineShelf App Controller — Full Feature Orchestration
   ============================================================ */

(function (CS) {
  "use strict";

  const { storage, api, charts, ui, utils, CONFIG } = CS;
  const { escapeHtml, showToast, getInitials, debounce } = utils;

  const state = {
    user: null,
    view: "discover",
    previousView: "discover",
    searchQuery: "",
    searchFilter: "all",
    mediaMap: new Map(),
    searchResults: [],
    heroSlides: [],
    heroIndex: 0,
    heroTimer: null,
    newReleases: [],
    trendingMovies: [],
    trendingSeries: [],
    activeLangId: CONFIG.LANGUAGE_SHELVES[0].id,
    langItems: [],
    activeMoodId: CONFIG.MOOD_SHELVES[0].id,
    moodItems: [],
    cinemaReads: [],
    homeLoaded: false,
    libTab: "titles",
    libFilterType: "all",
    libFavoritesOnly: false,
    libStatus: "all",
    libSort: "updated",
    libSearch: "",
    detail: null,
    revealedSpoilers: new Set(),
    cmdkItems: [],
    cmdkIndex: 0,
    suggestItems: [],
    suggestIndex: -1,
    suggestReqId: 0,
    activeListItemId: null,
    activeDiaryItemId: null,
    selectedAvatarColor: CONFIG.AVATAR_COLORS[0],
  };

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  /* ---------------- Boot ---------------- */
  function init() {
    storage.setTheme(storage.getTheme());
    renderExplorerPills();
    bindEvents();
    const user = storage.getCurrentUser();
    if (user) enterApp(user);
    else showAuthView();
  }

  function cacheMediaList(items) {
    (items || []).forEach((it) => {
      if (it && it.externalKey) state.mediaMap.set(it.externalKey, it);
    });
  }

  function getTrackedMap() {
    const map = new Map();
    if (!state.user) return map;
    storage.getLibrary(state.user.id).forEach((it) => {
      map.set(it.externalKey, it);
      if (it.imdbId) map.set(`imdb:${it.imdbId}`, it);
    });
    return map;
  }

  function lookupTracked(media, trackedMap) {
    return (
      trackedMap.get(media.externalKey) ||
      (media.imdbId ? trackedMap.get(`imdb:${media.imdbId}`) : null) ||
      null
    );
  }

  /* ---------------- Explorer Pills ---------------- */
  function renderExplorerPills() {
    $("#language-tabs").innerHTML = CONFIG.LANGUAGE_SHELVES.map(
      (s) => `<button type="button" class="pill ${s.id === state.activeLangId ? "active" : ""}" data-lang-tab="${s.id}">${escapeHtml(s.label)}</button>`
    ).join("");
    $("#mood-pills").innerHTML = CONFIG.MOOD_SHELVES.map(
      (s) => `<button type="button" class="pill ${s.id === state.activeMoodId ? "active" : ""}" data-mood-tab="${s.id}">${escapeHtml(s.label)}</button>`
    ).join("");
  }

  /* ---------------- Auth Flow ---------------- */
  function showAuthView() {
    stopHeroTimer();
    state.user = null;
    $("#app-view").classList.add("hidden");
    $("#auth-view").classList.remove("hidden");
    renderQuickAccounts();
    hideAuthError();
  }

  function renderQuickAccounts() {
    const users = storage.getUsers();
    const wrap = $("#quick-accounts-wrap");
    if (!users.length) return wrap.classList.add("hidden");
    wrap.classList.remove("hidden");
    $("#quick-accounts-list").innerHTML = users
      .map(
        (u) => `
        <button type="button" class="quick-account-chip" data-quick-user="${escapeHtml(u.username)}">
          <span class="quick-account-dot" style="background:${escapeHtml(u.avatarColor)}">${escapeHtml(getInitials(u.displayName))}</span>
          <span>@${escapeHtml(u.username)}</span>
        </button>
      `
      )
      .join("");
  }

  function switchAuthTab(tab) {
    hideAuthError();
    $$("[data-auth-tab]").forEach((btn) => {
      const active = btn.dataset.authTab === tab;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", String(active));
    });
    $("#login-form").classList.toggle("hidden", tab !== "login");
    $("#register-form").classList.toggle("hidden", tab !== "register");
  }

  function showAuthError(msg) {
    const box = $("#auth-error");
    box.textContent = msg;
    box.classList.remove("hidden");
  }

  function hideAuthError() {
    $("#auth-error").classList.add("hidden");
  }

  function enterApp(user) {
    state.user = user;
    $("#auth-view").classList.add("hidden");
    $("#app-view").classList.remove("hidden");
    updateHeaderUser();
    updateNavBadge();
    switchView("discover");
    if (!state.homeLoaded) loadHomeEditorial();
  }

  function updateHeaderUser() {
    if (!state.user) return;
    const avatar = $("#header-avatar");
    avatar.textContent = getInitials(state.user.displayName);
    avatar.style.background = state.user.avatarColor;
    $("#header-username").textContent = state.user.displayName;
    $("#dropdown-display-name").textContent = state.user.displayName;
    $("#dropdown-handle").textContent = `@${state.user.username}`;
  }

  function updateNavBadge() {
    if (!state.user) return;
    $("#nav-library-count").textContent = storage.getLibrary(state.user.id).length;
  }

  /* ---------------- View Navigation ---------------- */
  function switchView(viewName, { preserveDetailBack = false } = {}) {
    if (state.view !== "detail" && viewName === "detail" && !preserveDetailBack) {
      state.previousView = state.view;
    }
    state.view = viewName;
    $("#user-dropdown").classList.add("hidden");
    $("#user-menu-btn").setAttribute("aria-expanded", "false");

    $$(".page-view").forEach((sec) => sec.classList.toggle("hidden", sec.id !== `view-${viewName}`));
    const navActive = viewName === "detail" ? state.previousView : viewName;
    $$("[data-nav]").forEach((btn) => {
      if (btn.classList.contains("nav-link") || btn.classList.contains("mobile-nav-btn")) {
        btn.classList.toggle("active", btn.dataset.nav === navActive);
      }
    });

    if (viewName === "discover") {
      if (state.searchQuery) renderSearchResults();
      else renderHomeEditorial();
      startHeroTimer();
    } else {
      stopHeroTimer();
    }
    if (viewName === "library") renderLibraryView();
    if (viewName === "profile") renderProfileView();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  /* ---------------- Hero Carousel ---------------- */
  function startHeroTimer() {
    stopHeroTimer();
    if (state.view !== "discover" || state.searchQuery || state.heroSlides.length < 2) return;
    state.heroTimer = setInterval(() => {
      state.heroIndex = (state.heroIndex + 1) % state.heroSlides.length;
      renderHero();
    }, 7000);
  }

  function stopHeroTimer() {
    if (state.heroTimer) {
      clearInterval(state.heroTimer);
      state.heroTimer = null;
    }
  }

  function renderHero() {
    const el = $("#hero-spotlight");
    if (el) el.innerHTML = ui.renderHeroSpotlight(state.heroSlides, state.heroIndex, getTrackedMap());
  }

  /* ---------------- Home Editorial ---------------- */
  async function loadLanguageShelf(langId) {
    state.activeLangId = langId;
    $$("[data-lang-tab]").forEach((b) => b.classList.toggle("active", b.dataset.langTab === langId));
    const shelf = CONFIG.LANGUAGE_SHELVES.find((s) => s.id === langId) || CONFIG.LANGUAGE_SHELVES[0];
    $("#rail-regional").innerHTML = ui.renderSkeletons(6);
    const items = await api.getCollectionByQueries(`lang:${shelf.id}`, shelf.queries);
    if (state.activeLangId !== langId) return;
    state.langItems = items;
    cacheMediaList(items);
    const trackedMap = getTrackedMap();
    $("#rail-regional").innerHTML = items.length
      ? items.map((m) => ui.renderDiscoverCard(m, lookupTracked(m, trackedMap))).join("")
      : `<p class="section-meta" style="padding:18px 0;">No titles loaded — check internet connection.</p>`;
  }

  async function loadMoodShelf(moodId) {
    state.activeMoodId = moodId;
    $$("[data-mood-tab]").forEach((b) => b.classList.toggle("active", b.dataset.moodTab === moodId));
    const shelf = CONFIG.MOOD_SHELVES.find((s) => s.id === moodId) || CONFIG.MOOD_SHELVES[0];
    $("#rail-genre").innerHTML = ui.renderSkeletons(6);
    const items = await api.getLiveGenreCatalog(shelf.genre || shelf.label, shelf.queries);
    if (state.activeMoodId !== moodId) return;
    state.moodItems = items;
    cacheMediaList(items);
    const trackedMap = getTrackedMap();
    $("#rail-genre").innerHTML = items.length
      ? items.map((m) => ui.renderDiscoverCard(m, lookupTracked(m, trackedMap))).join("")
      : `<p class="section-meta" style="padding:18px 0;">No titles loaded — check internet connection.</p>`;
  }

  async function loadHomeEditorial() {
    const curYear = new Date().getFullYear();
    const titleEl = $("#new-releases-title");
    if (titleEl) titleEl.textContent = `New Releases (${curYear})`;

    $("#rail-new-releases").innerHTML = ui.renderSkeletons(7);
    $("#rail-trending-movies").innerHTML = ui.renderSkeletons(7);
    $("#rail-trending-series").innerHTML = ui.renderSkeletons(7);
    $("#rail-top-rated").innerHTML = ui.renderSkeletons(7);
    $("#cinema-reads-grid").innerHTML = `<p class="section-meta">Loading curated cinema stories...</p>`;

    const [newReleases, movies, series, reads] = await Promise.all([
      api.getNewReleases(),
      api.getTrendingMovies(),
      api.getTrendingSeries(),
      api.getCinemaReads(),
      loadLanguageShelf(state.activeLangId),
      loadMoodShelf(state.activeMoodId),
    ]);

    state.newReleases = newReleases;
    state.trendingMovies = movies;
    state.trendingSeries = series;
    state.cinemaReads = reads;
    state.homeLoaded = true;
    cacheMediaList([...newReleases, ...movies, ...series]);

    const pool = [];
    for (let i = 0; i < 3; i++) {
      if (movies[i]) pool.push(movies[i]);
      if (series[i]) pool.push(series[i]);
    }
    state.heroSlides = pool.filter((p) => p && (p.backdrop || p.poster)).slice(0, 6);
    state.heroIndex = 0;
    renderHomeEditorial();
    startHeroTimer();

    state.heroSlides.forEach(async (slide, idx) => {
      const full = await api.enrichMediaDetails(slide);
      if (full) {
        state.heroSlides[idx] = { ...slide, ...full };
        state.mediaMap.set(full.externalKey, state.heroSlides[idx]);
        if (state.view === "discover" && !state.searchQuery && state.heroIndex === idx) renderHero();
      }
    });
  }

  function renderHomeEditorial() {
    if (!state.user) return;
    $("#search-results-section").classList.add("hidden");
    $("#home-editorial").classList.remove("hidden");

    const trackedMap = getTrackedMap();
    const watching = storage
      .getLibrary(state.user.id)
      .filter((it) => it.status === "watching" || it.status === "on_hold")
      .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
    const cwSection = $("#continue-watching-section");
    if (watching.length) {
      cwSection.classList.remove("hidden");
      $("#rail-continue").innerHTML = ui.renderContinueWatching(watching);
    } else {
      cwSection.classList.add("hidden");
    }

    renderHero();

    const renderRail = (id, list) => {
      const container = $(`#${id}`);
      if (!container) return;
      container.innerHTML = list.length
        ? list.map((m) => ui.renderDiscoverCard(m, lookupTracked(m, trackedMap))).join("")
        : `<p class="section-meta" style="padding:18px 0;">Unable to load right now — try searching directly above.</p>`;
    };

    renderRail("rail-new-releases", state.newReleases);
    renderRail("rail-trending-movies", state.trendingMovies);
    renderRail("rail-trending-series", state.trendingSeries);
    if (state.langItems.length) renderRail("rail-regional", state.langItems);
    if (state.moodItems.length) renderRail("rail-genre", state.moodItems);
    const topRated = [...state.trendingMovies, ...state.trendingSeries]
      .filter((it) => it.externalRating)
      .sort((a, b) => b.externalRating - a.externalRating)
      .slice(0, 16);
    renderRail("rail-top-rated", topRated);

    $("#cinema-reads-grid").innerHTML = ui.renderCinemaReads(state.cinemaReads);
  }

  /* ---------------- Worldwide Search ---------------- */
  function syncSearchInputs(val) {
    $("#header-search-input").value = val;
    $("#mobile-search-input").value = val;
    $("#header-search-clear").classList.toggle("hidden", !val);
  }

  async function runSearch(query) {
    const clean = (query || "").trim();
    state.searchQuery = clean;
    syncSearchInputs(clean);
    if (state.view !== "discover") switchView("discover");
    if (!clean) {
      renderHomeEditorial();
      startHeroTimer();
      return;
    }

    stopHeroTimer();
    $("#home-editorial").classList.add("hidden");
    $("#search-results-section").classList.remove("hidden");
    $("#search-section-title").textContent = `Results for “${clean}”`;
    $("#search-section-meta").textContent = "Searching global databases (Hindi, Bengali, English & world cinema)...";
    $("#discover-results").innerHTML = ui.renderSkeletons(10);

    const { items, errors } = await api.searchMedia(clean, state.searchFilter);
    state.searchResults = items;
    cacheMediaList(items);
    renderSearchResults(errors);
  }

  function renderSearchResults(errors = []) {
    if (!state.user) return;
    $("#home-editorial").classList.add("hidden");
    $("#search-results-section").classList.remove("hidden");
    const grid = $("#discover-results");
    const meta = $("#search-section-meta");

    if (!state.searchResults.length) {
      meta.textContent = "0 titles found";
      grid.innerHTML = `
        <div class="empty-state">
          <h4>No titles found for “${escapeHtml(state.searchQuery)}”</h4>
          <p>${errors.length ? "Some movie databases couldn't be reached. Please check your internet connection." : "Try checking the spelling or switching between All, Movies, and Series."}</p>
        </div>
      `;
      return;
    }
    meta.textContent = `${state.searchResults.length} worldwide ${state.searchResults.length === 1 ? "result" : "results"} — click any poster for overview, cast & reviews`;
    const trackedMap = getTrackedMap();
    grid.innerHTML = state.searchResults.map((m) => ui.renderDiscoverCard(m, lookupTracked(m, trackedMap))).join("");
  }

  /* ---------------- Live Header & Mobile Auto-Suggest ---------------- */
  function hideSuggestDropdowns() {
    $("#header-suggest-dropdown")?.classList.add("hidden");
    $("#mobile-suggest-dropdown")?.classList.add("hidden");
    state.suggestIndex = -1;
  }

  const runLiveSuggest = debounce(async (rawQuery, dropdownEl) => {
    const q = (rawQuery || "").trim();
    if (!q) {
      dropdownEl.classList.add("hidden");
      state.suggestItems = [];
      state.suggestIndex = -1;
      return;
    }

    const reqId = ++state.suggestReqId;
    dropdownEl.classList.remove("hidden");
    dropdownEl.innerHTML = ui.renderSuggestDropdown([], q, -1, true);

    const items = await api.searchQuickSuggestions(q);
    if (reqId !== state.suggestReqId) return; // Ignore stale response

    state.suggestItems = items;
    state.suggestIndex = -1;
    cacheMediaList(items);
    dropdownEl.innerHTML = ui.renderSuggestDropdown(items, q, -1, false);
  }, 180);

  /* ---------------- Cmd+K Quick Search Palette ---------------- */
  function openCmdk() {
    openModal("cmdk-modal");
    const inp = $("#cmdk-input");
    inp.value = "";
    state.cmdkItems = [...state.trendingMovies.slice(0, 4), ...state.trendingSeries.slice(0, 4)];
    state.cmdkIndex = 0;
    cacheMediaList(state.cmdkItems);
    $("#cmdk-results").innerHTML = ui.renderCmdkResults(state.cmdkItems, state.cmdkIndex);
    setTimeout(() => inp.focus(), 40);
  }

  const runCmdkSearch = debounce(async (q) => {
    if (!q.trim()) {
      state.cmdkItems = [...state.trendingMovies.slice(0, 4), ...state.trendingSeries.slice(0, 4)];
      state.cmdkIndex = 0;
      $("#cmdk-results").innerHTML = ui.renderCmdkResults(state.cmdkItems, state.cmdkIndex);
      return;
    }
    $("#cmdk-results").innerHTML = `<p class="section-meta" style="padding:16px;text-align:center;">Searching...</p>`;
    const items = await api.searchQuickSuggestions(q);
    state.cmdkItems = items;
    state.cmdkIndex = 0;
    cacheMediaList(items);
    $("#cmdk-results").innerHTML = ui.renderCmdkResults(items, state.cmdkIndex);
  }, 220);

  /* ---------------- Full Detail Page ---------------- */
  async function openDetailPage(media, trackedItem = null) {
    if (!media && !trackedItem) return;
    const base = trackedItem ? { ...media, ...trackedItem } : { ...media };
    const existingReviews = storage.getReviewsForMedia(base.externalKey, base.imdbId);
    const myReview = existingReviews.find((r) => r.userId === state.user.id);

    state.detail = {
      media: base,
      itemId: trackedItem ? trackedItem.id : null,
      similar: [],
      draftRating: myReview ? myReview.rating : trackedItem?.userRating || 0,
      draftSpoiler: Boolean(myReview?.spoiler),
      selectedSeason: 1,
      loading: true,
    };

    switchView("detail");
    renderDetailPage();

    const [enriched, similar] = await Promise.all([
      api.enrichMediaDetails(base),
      api.getSimilarMedia(base),
    ]);
    if (!state.detail || state.detail.media.externalKey !== base.externalKey) return;

    state.detail.media = { ...state.detail.media, ...enriched };
    state.detail.similar = similar;
    state.detail.loading = false;
    state.mediaMap.set(enriched.externalKey, state.detail.media);
    cacheMediaList(similar);

    if (trackedItem) {
      const patch = {};
      if (enriched.seasonsSummary?.length) {
        const oldCount = (trackedItem.seasonsSummary || []).reduce((sum, s) => sum + s.total, 0);
        const newCount = enriched.seasonsSummary.reduce((sum, s) => sum + s.total, 0);
        if (newCount > oldCount || !trackedItem.seasonsSummary?.length) {
          patch.seasonsSummary = enriched.seasonsSummary;
          patch.totalEpisodes = newCount;
        }
      } else if (enriched.totalEpisodes > (trackedItem.totalEpisodes || 0)) {
        patch.totalEpisodes = enriched.totalEpisodes;
      }
      if (enriched.backdrop && !trackedItem.backdrop) patch.backdrop = enriched.backdrop;
      if (enriched.imdbId && !trackedItem.imdbId) patch.imdbId = enriched.imdbId;
      if (enriched.cast?.length && !trackedItem.cast?.length) patch.cast = enriched.cast;
      if (enriched.director?.length && !trackedItem.director?.length) patch.director = enriched.director;
      if (enriched.awards && !trackedItem.awards) patch.awards = enriched.awards;
      if (enriched.country && !trackedItem.country) patch.country = enriched.country;
      if (enriched.trailerUrl && !trackedItem.trailerUrl) patch.trailerUrl = enriched.trailerUrl;
      if (enriched.runtime > 0 && !trackedItem.runtime) patch.runtime = enriched.runtime;
      if (enriched.totalMinutes > 0) patch.totalMinutes = enriched.totalMinutes;
      if (enriched.nextEpisodeDate !== undefined) patch.nextEpisodeDate = enriched.nextEpisodeDate;
      if (enriched.nextEpisodeLabel !== undefined) patch.nextEpisodeLabel = enriched.nextEpisodeLabel;
      if (Object.keys(patch).length) storage.updateItem(state.user.id, trackedItem.id, patch);
    }

    renderDetailPage();
  }

  function renderDetailPage() {
    if (!state.detail || !state.user) return;
    const trackedItem = state.detail.itemId
      ? storage.getItem(state.user.id, state.detail.itemId)
      : storage.findByExternalId(state.user.id, state.detail.media.externalKey, state.detail.media.imdbId);
    const communityReviews = storage.getReviewsForMedia(
      state.detail.media.externalKey,
      state.detail.media.imdbId || trackedItem?.imdbId
    );
    $("#detail-page-content").innerHTML = ui.renderDetailPage({
      media: state.detail.media,
      trackedItem,
      similarItems: state.detail.similar,
      trackedMap: getTrackedMap(),
      communityReviews,
      revealedSpoilers: state.revealedSpoilers,
      currentUser: state.user,
      draftReviewRating: state.detail.draftRating,
      draftReviewSpoiler: state.detail.draftSpoiler,
      selectedSeason: state.detail.selectedSeason,
      isLoadingMeta: state.detail.loading,
    });
  }

  /* ---------------- Library (Titles / Lists / Diary) ---------------- */
  function switchLibTab(tab) {
    state.libTab = tab;
    $$("[data-lib-tab]").forEach((b) => b.classList.toggle("active", b.dataset.libTab === tab));
    $("#lib-panel-titles").classList.toggle("hidden", tab !== "titles");
    $("#lib-panel-lists").classList.toggle("hidden", tab !== "lists");
    $("#lib-panel-diary").classList.toggle("hidden", tab !== "diary");
    renderLibraryView();
  }

  function getFilteredLibrary() {
    let items = storage.getLibrary(state.user.id).slice();
    if (state.libFilterType !== "all") items = items.filter((it) => it.type === state.libFilterType);
    if (state.libFavoritesOnly) items = items.filter((it) => it.isFavorite);
    if (state.libStatus !== "all") items = items.filter((it) => it.status === state.libStatus);
    if (state.libSearch) {
      const q = state.libSearch.toLowerCase();
      items = items.filter((it) => it.title.toLowerCase().includes(q));
    }
    switch (state.libSort) {
      case "rating": items.sort((a, b) => (b.userRating || 0) - (a.userRating || 0) || a.title.localeCompare(b.title)); break;
      case "title": items.sort((a, b) => a.title.localeCompare(b.title)); break;
      case "year": items.sort((a, b) => (Number(b.year) || 0) - (Number(a.year) || 0)); break;
      case "progress":
        items.sort((a, b) => {
          const pa = a.type === "series" && a.totalEpisodes ? a.watchedEpisodes / a.totalEpisodes : a.status === "completed" ? 1 : 0;
          const pb = b.type === "series" && b.totalEpisodes ? b.watchedEpisodes / b.totalEpisodes : b.status === "completed" ? 1 : 0;
          return pb - pa;
        });
        break;
      default: items.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
    }
    return items;
  }

  function renderLibraryView() {
    if (!state.user) return;
    const allItems = storage.getLibrary(state.user.id);
    $("#library-stats").innerHTML = ui.renderStatsGrid(allItems).libraryHtml;
    updateNavBadge();

    if (state.libTab === "lists") {
      const byId = new Map(allItems.map((it) => [it.id, it]));
      $("#custom-lists-grid").innerHTML = ui.renderCustomLists(storage.getLists(state.user.id), byId);
      return;
    }

    if (state.libTab === "diary") {
      $("#watch-diary-container").innerHTML = ui.renderWatchDiary(storage.getDiary(state.user.id));
      return;
    }

    const filtered = getFilteredLibrary();
    const grid = $("#library-grid");
    if (!allItems.length) {
      grid.innerHTML = `<div class="empty-state"><h4>Your library is empty</h4><p>Explore trending movies &amp; series on Home to start tracking.</p><button type="button" class="btn btn-primary" data-nav="discover">Go to Home</button></div>`;
      return;
    }
    grid.innerHTML = filtered.length
      ? filtered.map((it) => ui.renderLibraryCard(it)).join("")
      : `<div class="empty-state"><h4>No matches for these filters</h4><p>Try clearing your search or switching status filters.</p></div>`;
  }

  /* ---------------- Profile ---------------- */
  function renderProfileView() {
    if (!state.user) return;
    const allItems = storage.getLibrary(state.user.id);
    const diary = storage.getDiary(state.user.id);
    const favMovies = storage.getFavorites(state.user.id, "movie");
    const favSeries = storage.getFavorites(state.user.id, "series");

    const header = $("#profile-header");
    header.classList.toggle("has-banner", Boolean(state.user.bannerUrl));
    header.innerHTML = ui.renderProfileHeader(state.user);

    $("#profile-stats").innerHTML = ui.renderStatsGrid(allItems).profileHtml;
    $("#profile-analytics").innerHTML = charts.renderAnalyticsDashboard(state.user, allItems, diary);

    $("#fav-movies-counter").textContent = `${favMovies.length} / ${CONFIG.MAX_FAV_MOVIES}`;
    $("#fav-series-counter").textContent = `${favSeries.length} / ${CONFIG.MAX_FAV_SERIES}`;
    $("#fav-movies-shelf").innerHTML = ui.renderFavoriteShelf(favMovies, "movie");
    $("#fav-series-shelf").innerHTML = ui.renderFavoriteShelf(favSeries, "series");

    $("#activity-feed-list").innerHTML = ui.renderActivityFeed(storage.getActivityFeed());
    $("#people-follow-list").innerHTML = ui.renderPeopleList(storage.getUsers(), state.user);
  }

  function refreshCurrentView() {
    updateNavBadge();
    if (state.view === "discover") {
      if (state.searchQuery) renderSearchResults();
      else renderHomeEditorial();
    } else if (state.view === "detail") renderDetailPage();
    else if (state.view === "library") renderLibraryView();
    else if (state.view === "profile") renderProfileView();
  }

  /* ---------------- Modals ---------------- */
  function openModal(id) {
    $(`#${id}`).classList.remove("hidden");
    document.body.style.overflow = "hidden";
  }

  function closeModal(id) {
    $(`#${id}`).classList.add("hidden");
    if ($$(".modal-backdrop:not(.hidden)").length === 0) document.body.style.overflow = "";
    if (id === "confirm-modal") pendingConfirmFn = null;
  }

  let pendingConfirmFn = null;
  function showConfirmModal({ title, message, confirmText = "Yes, Delete", onConfirm }) {
    $("#confirm-modal-title").textContent = title;
    $("#confirm-modal-message").textContent = message;
    $("#confirm-yes-btn").textContent = confirmText;
    pendingConfirmFn = onConfirm;
    openModal("confirm-modal");
  }

  async function handleAddMedia(externalKey, triggerBtn) {
    const media = state.mediaMap.get(externalKey) || (state.detail?.media?.externalKey === externalKey ? state.detail.media : null);
    if (!media || !state.user) return;
    if (triggerBtn) {
      triggerBtn.disabled = true;
      triggerBtn.textContent = "Adding...";
    }
    const enriched = await api.enrichMediaDetails(media);
    state.mediaMap.set(enriched.externalKey, enriched);
    const res = storage.addItem(state.user.id, enriched);
    if (state.detail && state.detail.media.externalKey === externalKey) {
      state.detail.itemId = res.item.id;
      state.detail.media = { ...state.detail.media, ...enriched };
    }
    showToast(
      res.alreadyExists ? `"${enriched.title}" is already in your library.` : `Added "${enriched.title}"${enriched.type === "series" && enriched.totalEpisodes ? ` (${enriched.totalEpisodes} eps)` : ""}`,
      res.alreadyExists ? "info" : "success"
    );
    refreshCurrentView();
  }

  function openEditProfileModal() {
    $("#edit-display-name").value = state.user.displayName;
    $("#edit-bio").value = state.user.bio || "";
    $("#edit-quote").value = state.user.quote || "";
    $("#edit-goal-year").textContent = String(new Date().getFullYear());
    $("#edit-goal").value = state.user.yearlyGoal || CONFIG.DEFAULT_YEARLY_GOAL;
    state.selectedAvatarColor = state.user.avatarColor;
    $("#avatar-color-picker").innerHTML = ui.renderColorSwatches(state.selectedAvatarColor);

    const candidates = storage.getLibrary(state.user.id).filter((it) => it.backdrop || it.poster);
    $("#edit-banner-select").innerHTML =
      `<option value="">None (Default Theme)</option>` +
      candidates
        .map((it) => {
          const url = it.backdrop || it.poster;
          return `<option value="${escapeHtml(url)}" ${state.user.bannerUrl === url ? "selected" : ""}>${escapeHtml(it.title)}</option>`;
        })
        .join("");

    openModal("profile-modal");
  }

  function openAddToListModal(itemId) {
    state.activeListItemId = itemId;
    const item = storage.getItem(state.user.id, itemId);
    if (!item) return;
    $("#add-list-subtitle").textContent = `Choose which lists include “${item.title}”.`;
    const lists = storage.getLists(state.user.id);
    $("#add-to-list-items").innerHTML = lists.length
      ? lists
          .map((l) => {
            const checked = (l.itemIds || []).includes(itemId);
            return `
              <button type="button" class="checklist-row ${checked ? "checked" : ""}" data-action="toggle-in-list" data-list-id="${escapeHtml(l.id)}">
                <span><strong>${escapeHtml(l.name)}</strong></span>
                <span>${checked ? "✓ Added" : "+ Add"}</span>
              </button>
            `;
          })
          .join("")
      : `<p class="section-meta" style="text-align:center;padding:12px;">No custom lists yet — create one below!</p>`;
    openModal("add-to-list-modal");
  }

  function openDiaryModal(itemId) {
    state.activeDiaryItemId = itemId;
    const item = storage.getItem(state.user.id, itemId);
    if (!item) return;
    $("#diary-modal-subtitle").textContent = `Log when you watched “${item.title}”.`;
    $("#diary-date-input").value = new Date().toISOString().slice(0, 10);
    $("#diary-rewatch-input").checked = false;
    $("#diary-note-input").value = "";

    const seasonGroup = $("#diary-season-group");
    const seasonSel = $("#diary-season-select");
    const seasons = item.type === "series" && Array.isArray(item.seasonsSummary) ? item.seasonsSummary : [];
    if (seasons.length) {
      seasonGroup.classList.remove("hidden");
      seasonSel.innerHTML =
        `<option value="">Full Series</option>` +
        seasons.map((s) => `<option value="Season ${s.season}">Season ${s.season} (${s.total} eps)</option>`).join("");
    } else {
      seasonGroup.classList.add("hidden");
      seasonSel.innerHTML = "";
    }

    openModal("diary-modal");
  }

  async function openShareCardModal() {
    openModal("share-card-modal");
    const canvas = $("#share-card-canvas");
    const favMovies = storage.getFavorites(state.user.id, "movie");
    const favSeries = storage.getFavorites(state.user.id, "series");
    await charts.drawShareCard(canvas, state.user, favMovies, favSeries);
  }

  function openFavPickerModal(type) {
    const limit = type === "movie" ? CONFIG.MAX_FAV_MOVIES : CONFIG.MAX_FAV_SERIES;
    const noun = type === "movie" ? "Movie" : "Series";
    const candidates = storage
      .getLibrary(state.user.id)
      .filter((it) => it.type === type && !it.isFavorite)
      .sort((a, b) => (b.userRating || 0) - (a.userRating || 0));
    $("#fav-picker-title").textContent = `Pick a Favorite ${noun}`;
    $("#fav-picker-subtitle").textContent = `Select from your tracked ${type === "movie" ? "movies" : "series"} (max ${limit} shown).`;
    $("#fav-picker-list").innerHTML = ui.renderFavPickerList(candidates);
    openModal("fav-picker-modal");
  }

  /* ---------------- Event Binding ---------------- */
  function bindEvents() {
    // Auth
    $$("[data-auth-tab]").forEach((btn) => btn.addEventListener("click", () => switchAuthTab(btn.dataset.authTab)));
    $$("[data-toggle-password]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const input = document.getElementById(btn.dataset.togglePassword);
        input.type = input.type === "password" ? "text" : "password";
      });
    });
    $("#quick-accounts-list").addEventListener("click", (e) => {
      const chip = e.target.closest("[data-quick-user]");
      if (!chip) return;
      switchAuthTab("login");
      $("#login-username").value = chip.dataset.quickUser;
      $("#login-password").focus();
    });
    $("#login-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      hideAuthError();
      const res = await storage.loginUser({ username: $("#login-username").value, password: $("#login-password").value });
      if (!res.ok) return showAuthError(res.error);
      e.target.reset();
      showToast(`Welcome back, ${res.user.displayName}!`, "success");
      enterApp(res.user);
    });
    $("#register-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      hideAuthError();
      const res = await storage.registerUser({
        displayName: $("#reg-name").value,
        username: $("#reg-username").value,
        password: $("#reg-password").value,
        confirmPassword: $("#reg-confirm").value,
      });
      if (!res.ok) return showAuthError(res.error);
      e.target.reset();
      showToast(`Account created! Welcome, ${res.user.displayName}.`, "success");
      enterApp(res.user);
    });

    // Header
    $("#theme-toggle-btn").addEventListener("click", () => storage.setTheme(storage.getTheme() === "dark" ? "light" : "dark"));
    $("#cmdk-trigger-btn").addEventListener("click", openCmdk);
    $("#user-menu-btn").addEventListener("click", (e) => {
      e.stopPropagation();
      const open = $("#user-dropdown").classList.toggle("hidden");
      $("#user-menu-btn").setAttribute("aria-expanded", String(!open));
    });
    document.addEventListener("click", (e) => {
      if (!e.target.closest(".user-menu-wrap")) {
        $("#user-dropdown").classList.add("hidden");
        $("#user-menu-btn").setAttribute("aria-expanded", "false");
      }
      if (!e.target.closest(".search-suggest-wrap") && !e.target.closest(".mobile-search-wrap")) {
        hideSuggestDropdowns();
      }
    });
    $("#logout-btn").addEventListener("click", () => {
      storage.clearSession();
      showToast("Signed out.", "info");
      showAuthView();
    });

    // Search Forms with Live Auto-Suggest Dropdown
    const headerInput = $("#header-search-input");
    const headerDrop = $("#header-suggest-dropdown");
    const mobileInput = $("#mobile-search-input");
    const mobileDrop = $("#mobile-suggest-dropdown");

    $("#header-search-form").addEventListener("submit", (e) => {
      e.preventDefault();
      hideSuggestDropdowns();
      runSearch(headerInput.value);
    });
    headerInput.addEventListener("input", (e) => {
      $("#header-search-clear").classList.toggle("hidden", !e.target.value);
      runLiveSuggest(e.target.value, headerDrop);
    });
    headerInput.addEventListener("focus", () => {
      if (headerInput.value.trim() && state.suggestItems.length) {
        headerDrop.classList.remove("hidden");
      }
    });
    headerInput.addEventListener("keydown", (e) => {
      if (headerDrop.classList.contains("hidden") || !state.suggestItems.length) return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        state.suggestIndex = (state.suggestIndex + 1) % state.suggestItems.length;
        headerDrop.innerHTML = ui.renderSuggestDropdown(state.suggestItems, headerInput.value.trim(), state.suggestIndex, false);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        state.suggestIndex = (state.suggestIndex - 1 + state.suggestItems.length) % state.suggestItems.length;
        headerDrop.innerHTML = ui.renderSuggestDropdown(state.suggestItems, headerInput.value.trim(), state.suggestIndex, false);
      } else if (e.key === "Enter" && state.suggestIndex >= 0) {
        e.preventDefault();
        const picked = state.suggestItems[state.suggestIndex];
        if (picked) {
          hideSuggestDropdowns();
          openDetailPage(picked, storage.findByExternalId(state.user.id, picked.externalKey, picked.imdbId));
        }
      } else if (e.key === "Escape") {
        hideSuggestDropdowns();
      }
    });
    $("#header-search-clear").addEventListener("click", () => {
      hideSuggestDropdowns();
      runSearch("");
      headerInput.focus();
    });
    $("#mobile-search-form").addEventListener("submit", (e) => {
      e.preventDefault();
      hideSuggestDropdowns();
      runSearch(mobileInput.value);
    });
    mobileInput.addEventListener("input", (e) => runLiveSuggest(e.target.value, mobileDrop));
    $("#back-to-home-btn").addEventListener("click", () => runSearch(""));
    $$("[data-search-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.searchFilter = btn.dataset.searchFilter;
        $$("[data-search-filter]").forEach((b) => b.classList.toggle("active", b === btn));
        if (state.searchQuery) runSearch(state.searchQuery);
      });
    });
    $$("[data-quick-search]").forEach((chip) => chip.addEventListener("click", () => runSearch(chip.dataset.quickSearch)));

    // Cmd+K Input + Keyboard Nav
    $("#cmdk-input").addEventListener("input", (e) => runCmdkSearch(e.target.value));
    $("#cmdk-input").addEventListener("keydown", (e) => {
      if (!state.cmdkItems.length) return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        state.cmdkIndex = (state.cmdkIndex + 1) % state.cmdkItems.length;
        $("#cmdk-results").innerHTML = ui.renderCmdkResults(state.cmdkItems, state.cmdkIndex);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        state.cmdkIndex = (state.cmdkIndex - 1 + state.cmdkItems.length) % state.cmdkItems.length;
        $("#cmdk-results").innerHTML = ui.renderCmdkResults(state.cmdkItems, state.cmdkIndex);
      } else if (e.key === "Enter") {
        e.preventDefault();
        const picked = state.cmdkItems[state.cmdkIndex];
        if (picked) {
          closeModal("cmdk-modal");
          const tracked = storage.findByExternalId(state.user.id, picked.externalKey, picked.imdbId);
          openDetailPage(picked, tracked);
        }
      }
    });

    // Hero hover pause
    const heroEl = $("#hero-spotlight");
    heroEl.addEventListener("mouseenter", stopHeroTimer);
    heroEl.addEventListener("mouseleave", startHeroTimer);

    // Library sub-tabs & filters
    $$("[data-lib-tab]").forEach((b) => b.addEventListener("click", () => switchLibTab(b.dataset.libTab)));
    $$("[data-lib-type]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.libFilterType = btn.dataset.libType;
        state.libFavoritesOnly = false;
        $$("[data-lib-type], [data-lib-fav]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        renderLibraryView();
      });
    });
    $$("[data-lib-fav]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.libFavoritesOnly = !state.libFavoritesOnly;
        btn.classList.toggle("active", state.libFavoritesOnly);
        if (state.libFavoritesOnly) {
          state.libFilterType = "all";
          $$("[data-lib-type]").forEach((b) => b.classList.remove("active"));
        } else $('[data-lib-type="all"]').classList.add("active");
        renderLibraryView();
      });
    });
    $("#lib-status-select").addEventListener("change", (e) => { state.libStatus = e.target.value; renderLibraryView(); });
    $("#lib-sort-select").addEventListener("change", (e) => { state.libSort = e.target.value; renderLibraryView(); });
    $("#lib-search-input").addEventListener("input", debounce((e) => { state.libSearch = e.target.value.trim(); renderLibraryView(); }, 150));

    // Profile Edit Form
    $("#avatar-color-picker").addEventListener("click", (e) => {
      const sw = e.target.closest("[data-color]");
      if (!sw) return;
      state.selectedAvatarColor = sw.dataset.color;
      $$("#avatar-color-picker .color-swatch").forEach((s) => s.classList.toggle("active", s === sw));
    });
    $("#profile-edit-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const updated = storage.updateUserProfile(state.user.id, {
        displayName: $("#edit-display-name").value,
        bio: $("#edit-bio").value,
        quote: $("#edit-quote").value,
        yearlyGoal: $("#edit-goal").value,
        bannerUrl: $("#edit-banner-select").value,
        avatarColor: state.selectedAvatarColor,
      });
      if (updated) {
        state.user = updated;
        updateHeaderUser();
        renderProfileView();
        closeModal("profile-modal");
        showToast("Profile updated!", "success");
      }
    });

    // Custom List Form
    $("#list-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const res = storage.saveList(state.user.id, {
        listId: $("#list-edit-id").value || null,
        name: $("#list-name-input").value,
        description: $("#list-desc-input").value,
      });
      if (!res.ok) return showToast(res.error, "warning");
      closeModal("list-modal");
      showToast(res.updated ? "List updated!" : "List created!", "success");
      if (!$("#add-to-list-modal").classList.contains("hidden") && state.activeListItemId) {
        openAddToListModal(state.activeListItemId);
      }
      if (state.view === "library") renderLibraryView();
    });

    // Diary Form
    $("#diary-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const item = storage.getItem(state.user.id, state.activeDiaryItemId);
      if (!item) return;
      storage.addDiaryEntry(state.user.id, item, {
        watchedDate: $("#diary-date-input").value,
        seasonLabel: $("#diary-season-select")?.value || "",
        rewatch: $("#diary-rewatch-input").checked,
        note: $("#diary-note-input").value,
      });
      closeModal("diary-modal");
      showToast(`Logged “${item.title}” in your Watch Diary!`, "success");
      if (state.view === "library" && state.libTab === "diary") renderLibraryView();
    });

    // Download Top 5 Card PNG
    $("#download-share-card-btn").addEventListener("click", () => {
      const canvas = $("#share-card-canvas");
      try {
        const link = document.createElement("a");
        link.download = `cineshelf-top5-${state.user.username}.png`;
        link.href = canvas.toDataURL("image/png");
        link.click();
        showToast("Downloaded Top 5 poster card!", "success");
      } catch {
        showToast("Some external posters blocked PNG export — try taking a screenshot.", "warning", 4000);
      }
    });

    // Review Form Submit
    document.addEventListener("submit", (e) => {
      if (e.target.id !== "review-form" || !state.detail || !state.user) return;
      e.preventDefault();
      const res = storage.saveReview(state.user, state.detail.media.externalKey, state.detail.media.imdbId, {
        rating: state.detail.draftRating,
        text: $("#review-text-input").value,
        spoiler: $("#review-spoiler-check")?.checked,
        title: state.detail.media.title,
      });
      if (!res.ok) return showToast(res.error, "warning");
      showToast(res.updated ? "Review updated!" : "Review posted!", "success");
      renderDetailPage();
    });

    // Custom Confirm Modal Yes button
    $("#confirm-yes-btn").addEventListener("click", () => {
      const fn = pendingConfirmFn;
      closeModal("confirm-modal");
      if (typeof fn === "function") fn();
    });

    // Modal close & Keyboard shortcuts
    $$(".modal-backdrop").forEach((b) => b.addEventListener("click", (e) => { if (e.target === b) closeModal(b.id); }));
    document.addEventListener("keydown", (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k" && state.user) {
        e.preventDefault();
        openCmdk();
      } else if (e.key === "Escape") {
        $$(".modal-backdrop:not(.hidden)").forEach((m) => closeModal(m.id));
      } else if (e.key === "/" && state.user && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) {
        e.preventDefault();
        openCmdk();
      }
    });

    // Global Delegated Clicks
    document.addEventListener("click", (e) => {
      const langTab = e.target.closest("[data-lang-tab]");
      if (langTab) return loadLanguageShelf(langTab.dataset.langTab);
      const moodTab = e.target.closest("[data-mood-tab]");
      if (moodTab) return loadMoodShelf(moodTab.dataset.moodTab);

      const closeBtn = e.target.closest("[data-close-modal]");
      if (closeBtn) closeModal(closeBtn.dataset.closeModal);

      const railScroll = e.target.closest("[data-rail-scroll]");
      if (railScroll) {
        const rail = document.getElementById(railScroll.dataset.railScroll);
        if (rail) rail.scrollBy({ left: Number(railScroll.dataset.dir) * 560, behavior: "smooth" });
        return;
      }

      const navBtn = e.target.closest("[data-nav]");
      if (navBtn && state.user) {
        switchView(navBtn.dataset.nav);
        return;
      }

      const actionEl = e.target.closest("[data-action]");
      if (!actionEl || !state.user) return;
      const { action, id, key, delta, rating, type, dir, ep, index, season, listId } = actionEl.dataset;

      switch (action) {
        case "hero-step":
          state.heroIndex = (state.heroIndex + Number(delta) + state.heroSlides.length) % state.heroSlides.length;
          renderHero();
          startHeroTimer();
          break;
        case "hero-dot":
          state.heroIndex = Number(index);
          renderHero();
          startHeroTimer();
          break;
        case "open-reader": {
          const article = state.cinemaReads.find((a) => a.id === id);
          if (article) {
            $("#reader-modal-body").innerHTML = ui.renderReaderModal(article);
            openModal("reader-modal");
          }
          break;
        }
        case "suggest-pick": {
          const picked = state.mediaMap.get(key);
          if (picked) {
            hideSuggestDropdowns();
            openDetailPage(picked, storage.findByExternalId(state.user.id, picked.externalKey, picked.imdbId));
          }
          break;
        }
        case "suggest-search-all": {
          const q = ($("#header-search-input").value || $("#mobile-search-input").value || "").trim();
          hideSuggestDropdowns();
          runSearch(q);
          break;
        }
        case "cmdk-pick": {
          const m = state.mediaMap.get(key);
          if (m) {
            closeModal("cmdk-modal");
            openDetailPage(m, storage.findByExternalId(state.user.id, m.externalKey, m.imdbId));
          }
          break;
        }
        case "add-media":
          handleAddMedia(key, actionEl);
          break;
        case "open-detail": {
          const media = state.mediaMap.get(key);
          if (!media) return;
          openDetailPage(media, storage.findByExternalId(state.user.id, media.externalKey, media.imdbId));
          break;
        }
        case "open-library-detail": {
          const item = storage.getItem(state.user.id, id);
          if (item) openDetailPage(item, item);
          break;
        }
        case "detail-back":
          switchView(state.previousView || "discover", { preserveDetailBack: true });
          break;
        case "select-season":
          if (state.detail) { state.detail.selectedSeason = Number(season); renderDetailPage(); }
          break;
        case "rate-review-draft":
          if (state.detail) {
            const clicked = Number(rating);
            state.detail.draftRating = state.detail.draftRating === clicked ? 0 : clicked;
            state.detail.draftSpoiler = Boolean($("#review-spoiler-check")?.checked);
            const curText = $("#review-text-input")?.value || "";
            renderDetailPage();
            const nextTa = $("#review-text-input");
            if (nextTa) nextTa.value = curText;
          }
          break;
        case "reveal-spoiler":
          state.revealedSpoilers.add(id);
          renderDetailPage();
          break;
        case "like-review":
          if (storage.toggleReviewLike(state.user.id, id)) renderDetailPage();
          break;
        case "delete-review":
          showConfirmModal({
            title: "Delete this review?",
            message: "Your review will be permanently removed.",
            confirmText: "Yes, Delete",
            onConfirm: () => {
              if (storage.deleteReview(state.user.id, id)) {
                showToast("Review deleted.", "info");
                renderDetailPage();
              }
            },
          });
          break;
        case "open-create-list":
          $("#list-modal-title").textContent = "Create Custom List";
          $("#list-edit-id").value = "";
          $("#list-name-input").value = "";
          $("#list-desc-input").value = "";
          openModal("list-modal");
          break;
        case "edit-list": {
          const l = storage.getLists(state.user.id).find((x) => x.id === id);
          if (!l) return;
          $("#list-modal-title").textContent = "Edit List";
          $("#list-edit-id").value = l.id;
          $("#list-name-input").value = l.name;
          $("#list-desc-input").value = l.description || "";
          openModal("list-modal");
          break;
        }
        case "delete-list": {
          const listObj = storage.getLists(state.user.id).find((x) => x.id === id);
          showConfirmModal({
            title: `Delete “${listObj ? listObj.name : "this list"}”?`,
            message: "The movies and series inside will stay in your Library.",
            confirmText: "Yes, Delete",
            onConfirm: () => {
              storage.deleteList(state.user.id, id);
              renderLibraryView();
              showToast("List deleted.", "info");
            },
          });
          break;
        }
        case "open-add-to-list":
          openAddToListModal(id);
          break;
        case "toggle-in-list": {
          const added = storage.toggleItemInList(state.user.id, listId, state.activeListItemId);
          showToast(added ? "Added to list!" : "Removed from list.", "info", 1800);
          openAddToListModal(state.activeListItemId);
          break;
        }
        case "open-diary-modal":
          openDiaryModal(id);
          break;
        case "delete-diary":
          showConfirmModal({
            title: "Remove diary entry?",
            message: "Are you sure you want to delete this Watch Diary log?",
            confirmText: "Yes, Delete",
            onConfirm: () => {
              storage.deleteDiaryEntry(state.user.id, id);
              renderLibraryView();
              showToast("Diary entry removed.", "info");
            },
          });
          break;
        case "open-share-card":
          openShareCardModal();
          break;
        case "toggle-follow": {
          const res = storage.toggleFollow(state.user.id, id);
          if (res) {
            state.user = res.user;
            showToast(res.isFollowing ? "Following!" : "Unfollowed.", "info", 1600);
            renderProfileView();
          }
          break;
        }
        case "ep-step":
          if (storage.stepEpisodes(state.user.id, id, Number(delta)).ok) refreshCurrentView();
          break;
        case "toggle-episode":
          if (storage.toggleEpisode(state.user.id, id, Number(season), Number(ep)).ok) refreshCurrentView();
          break;
        case "season-step":
          if (storage.stepSeasonEpisode(state.user.id, id, Number(season), Number(delta)).ok) refreshCurrentView();
          break;
        case "mark-season":
          if (storage.markSeasonWatched(state.user.id, id, Number(season), true).ok) {
            showToast(`Marked Season ${season} watched!`, "success");
            refreshCurrentView();
          }
          break;
        case "reset-season":
          if (storage.markSeasonWatched(state.user.id, id, Number(season), false).ok) {
            showToast(`Reset Season ${season}.`, "info");
            refreshCurrentView();
          }
          break;
        case "mark-all-eps": {
          const item = storage.getItem(state.user.id, id);
          if (item && item.totalEpisodes > 0) {
            storage.updateItem(state.user.id, id, { watchedEpisodes: item.totalEpisodes, status: "completed" });
            showToast(`Marked all ${item.totalEpisodes} episodes watched!`, "success");
            refreshCurrentView();
          }
          break;
        }
        case "jump-episode":
          storage.updateItem(state.user.id, id, { watchedEpisodes: Number(ep) });
          refreshCurrentView();
          break;
        case "toggle-movie-watched": {
          const item = storage.getItem(state.user.id, id);
          if (!item) return;
          const nextStatus = item.status === "completed" ? "plan" : "completed";
          storage.updateItem(state.user.id, id, { status: nextStatus });
          if (nextStatus === "completed") storage.addDiaryEntry(state.user.id, item, { rewatch: false, note: "" });
          refreshCurrentView();
          break;
        }
        case "rate": {
          const item = storage.getItem(state.user.id, id);
          if (!item) return;
          const clicked = Number(rating);
          storage.updateItem(state.user.id, id, { userRating: item.userRating === clicked ? 0 : clicked });
          refreshCurrentView();
          break;
        }
        case "toggle-fav": {
          const res = storage.toggleFavorite(state.user.id, id);
          if (!res.ok) showToast(res.error, "warning", 4200);
          else {
            showToast(res.isFavorite ? `Added "${res.item.title}" to Top 5!` : `Removed from favorites.`, res.isFavorite ? "fav" : "info");
            refreshCurrentView();
          }
          break;
        }
        case "fav-move":
          if (storage.reorderFavorite(state.user.id, id, Number(dir))) renderProfileView();
          break;
        case "open-edit-profile":
          openEditProfileModal();
          break;
        case "open-fav-picker":
          openFavPickerModal(type);
          break;
        case "pick-fav": {
          const res = storage.toggleFavorite(state.user.id, id);
          if (!res.ok) showToast(res.error, "warning", 4200);
          else {
            showToast(`Pinned "${res.item.title}" to your profile!`, "fav");
            closeModal("fav-picker-modal");
            renderProfileView();
          }
          break;
        }
        case "remove-item": {
          const item = storage.getItem(state.user.id, id);
          if (!item) return;
          showConfirmModal({
            title: `Remove “${item.title}”?`,
            message: `Do you really want to delete this ${item.type === "series" ? "series" : "movie"} from your library? Its rating, progress, and Top 5 slot (if pinned) will be removed.`,
            confirmText: "Yes, Delete",
            onConfirm: () => {
              storage.removeItem(state.user.id, id);
              showToast(`Removed “${item.title}” from your library.`, "info");
              if (state.view === "detail") switchView(state.previousView || "discover", { preserveDetailBack: true });
              else refreshCurrentView();
            },
          });
          break;
        }
      }
    });

    document.addEventListener("change", (e) => {
      const el = e.target;
      if (!el.dataset?.action || !state.user) return;
      const { action, id } = el.dataset;
      if (action === "change-status") { storage.updateItem(state.user.id, id, { status: el.value }); refreshCurrentView(); }
      else if (action === "set-watched-input") { storage.updateItem(state.user.id, id, { watchedEpisodes: Math.max(0, Math.floor(Number(el.value) || 0)) }); refreshCurrentView(); }
      else if (action === "set-total-input") { storage.updateItem(state.user.id, id, { totalEpisodes: Math.max(0, Math.floor(Number(el.value) || 0)) }); refreshCurrentView(); }
      else if (action === "save-notes") { storage.updateItem(state.user.id, id, { notes: el.value }); showToast("Note saved.", "success", 1800); }
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})(window.CineShelf);
