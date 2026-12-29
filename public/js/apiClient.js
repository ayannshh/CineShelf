(function (CS) {
  "use strict";

  async function req(url, options = {}) {
    const res = await fetch(url, {
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", ...(options.headers || {}) },
      ...options,
      body: options.body && typeof options.body !== "string" ? JSON.stringify(options.body) : options.body,
    });
    const data = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
    return { status: res.status, ...data };
  }

  CS.api = {
    // Auth
    me: () => req("/api/auth/me"),
    accounts: () => req("/api/auth/accounts"),
    login: (body) => req("/api/auth/login", { method: "POST", body }),
    register: (body) => req("/api/auth/register", { method: "POST", body }),
    logout: () => req("/api/auth/logout", { method: "POST" }),

    // Users & Activity
    updateProfile: (body) => req("/api/users/me", { method: "PATCH", body }),
    toggleFollow: (id) => req(`/api/users/${encodeURIComponent(id)}/follow`, { method: "POST" }),
    activity: () => req("/api/activity"),

    // Library & Season Tracking
    library: () => req("/api/library"),
    addToLibrary: (body) => req("/api/library", { method: "POST", body }),
    updateItem: (id, body) => req(`/api/library/${encodeURIComponent(id)}`, { method: "PATCH", body }),
    deleteItem: (id) => req(`/api/library/${encodeURIComponent(id)}`, { method: "DELETE" }),
    toggleFavorite: (id) => req(`/api/library/${encodeURIComponent(id)}/favorite`, { method: "POST" }),
    moveFavorite: (id, direction) => req(`/api/library/${encodeURIComponent(id)}/favorite/move`, { method: "POST", body: { direction } }),
    stepEpisode: (id, delta) => req(`/api/library/${encodeURIComponent(id)}/episodes/step`, { method: "POST", body: { delta } }),
    toggleEpisode: (id, season, number) => req(`/api/library/${encodeURIComponent(id)}/episodes/toggle`, { method: "POST", body: { season, number } }),
    markSeason: (id, season, watched) => req(`/api/library/${encodeURIComponent(id)}/seasons/${season}/mark`, { method: "POST", body: { watched } }),
    stepSeason: (id, season, delta) => req(`/api/library/${encodeURIComponent(id)}/seasons/${season}/step`, { method: "POST", body: { delta } }),

    // Lists
    lists: () => req("/api/lists"),
    createList: (body) => req("/api/lists", { method: "POST", body }),
    updateList: (id, body) => req(`/api/lists/${encodeURIComponent(id)}`, { method: "PATCH", body }),
    deleteList: (id) => req(`/api/lists/${encodeURIComponent(id)}`, { method: "DELETE" }),
    toggleListItem: (listId, itemId) => req(`/api/lists/${encodeURIComponent(listId)}/items/${encodeURIComponent(itemId)}`, { method: "POST" }),

    // Diary
    diary: () => req("/api/diary"),
    addDiary: (body) => req("/api/diary", { method: "POST", body }),
    deleteDiary: (id) => req(`/api/diary/${encodeURIComponent(id)}`, { method: "DELETE" }),

    // Reviews
    reviews: (key, imdbId = "") => req(`/api/reviews?key=${encodeURIComponent(key)}&imdbId=${encodeURIComponent(imdbId)}`),
    saveReview: (body) => req("/api/reviews", { method: "POST", body }),
    likeReview: (id) => req(`/api/reviews/${encodeURIComponent(id)}/like`, { method: "POST" }),
    deleteReview: (id) => req(`/api/reviews/${encodeURIComponent(id)}`, { method: "DELETE" }),

    // Worldwide Media API (proxied through Express backend!)
    mediaHome: () => req("/api/media/home"),
    mediaSearch: (q, type = "all") => req(`/api/media/search?q=${encodeURIComponent(q)}&type=${encodeURIComponent(type)}`),
    mediaSuggest: (q) => req(`/api/media/suggest?q=${encodeURIComponent(q)}`),
    mediaCollection: (kind, id) => req(`/api/media/collection?kind=${encodeURIComponent(kind)}&id=${encodeURIComponent(id)}`),
    mediaDetails: (params) => req(`/api/media/details?${new URLSearchParams(params).toString()}`),
  };
})(window.CineShelf);
