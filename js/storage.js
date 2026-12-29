/* ============================================================
   CineShelf Storage — Accounts, Isolated Libraries,
   Custom Lists, Watch Diary, Half-Star Ratings,
   Community Reviews (Spoilers + Helpful Likes), Follows & Feed
   ============================================================ */

(function (CS) {
  "use strict";

  const { STORAGE_KEYS, AVATAR_COLORS, MAX_FAV_MOVIES, MAX_FAV_SERIES, DEFAULT_YEARLY_GOAL } = CS.CONFIG;
  const { createId, createSalt, hashPassword } = CS.utils;

  function readJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function writeJson(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  /* ---------------- Theme ---------------- */
  function getTheme() {
    return localStorage.getItem(STORAGE_KEYS.THEME) || "dark";
  }

  function setTheme(theme) {
    const valid = theme === "light" ? "light" : "dark";
    localStorage.setItem(STORAGE_KEYS.THEME, valid);
    document.documentElement.setAttribute("data-theme", valid);
    return valid;
  }

  /* ---------------- Activity Feed (Shared Across Accounts) ---------------- */
  function getActivityFeed() {
    const arr = readJson(STORAGE_KEYS.ACTIVITY, []);
    return Array.isArray(arr) ? arr : [];
  }

  function logActivity(user, text, externalKey = "", imdbId = "") {
    if (!user) return;
    const list = getActivityFeed();
    list.unshift({
      id: createId("act"),
      userId: user.id,
      username: user.username,
      displayName: user.displayName,
      avatarColor: user.avatarColor,
      text,
      externalKey,
      imdbId,
      createdAt: new Date().toISOString(),
    });
    writeJson(STORAGE_KEYS.ACTIVITY, list.slice(0, 60));
  }

  /* ---------------- Accounts ---------------- */
  function getUsers() {
    return readJson(STORAGE_KEYS.USERS, []);
  }

  function saveUsers(users) {
    writeJson(STORAGE_KEYS.USERS, users);
  }

  function getUserById(userId) {
    return getUsers().find((u) => u.id === userId) || null;
  }

  function getCurrentUser() {
    const session = readJson(STORAGE_KEYS.SESSION, null);
    if (!session || !session.userId) return null;
    return getUserById(session.userId);
  }

  function setSession(userId) {
    writeJson(STORAGE_KEYS.SESSION, { userId, loggedInAt: new Date().toISOString() });
  }

  function clearSession() {
    localStorage.removeItem(STORAGE_KEYS.SESSION);
  }

  async function registerUser({ displayName, username, password, confirmPassword }) {
    const cleanName = (displayName || "").trim();
    const cleanUser = (username || "").trim().toLowerCase();

    if (!cleanName) return { ok: false, error: "Please enter a display name." };
    if (!/^[a-z0-9_]{3,24}$/.test(cleanUser)) {
      return { ok: false, error: "Username must be 3–24 characters using letters, numbers, or underscores." };
    }
    if (!password || password.length < 4) {
      return { ok: false, error: "Password must be at least 4 characters long." };
    }
    if (password !== confirmPassword) {
      return { ok: false, error: "Passwords do not match." };
    }

    const users = getUsers();
    if (users.some((u) => u.username === cleanUser)) {
      return { ok: false, error: "That username is already taken. Try signing in instead." };
    }

    const salt = createSalt();
    const passwordHash = await hashPassword(password, salt);
    const color = AVATAR_COLORS[users.length % AVATAR_COLORS.length];

    const newUser = {
      id: createId("usr"),
      username: cleanUser,
      displayName: cleanName,
      bio: "",
      quote: "",
      bannerUrl: "",
      yearlyGoal: DEFAULT_YEARLY_GOAL,
      following: [],
      avatarColor: color,
      salt,
      passwordHash,
      createdAt: new Date().toISOString(),
    };

    users.push(newUser);
    saveUsers(users);
    writeJson(STORAGE_KEYS.DATA_PREFIX + newUser.id, { items: [], lists: [], diary: [] });
    setSession(newUser.id);
    logActivity(newUser, "joined CineShelf");
    return { ok: true, user: newUser };
  }

  async function loginUser({ username, password }) {
    const cleanUser = (username || "").trim().toLowerCase();
    if (!cleanUser || !password) return { ok: false, error: "Enter both your username and password." };
    const user = getUsers().find((u) => u.username === cleanUser);
    if (!user) return { ok: false, error: "No account found with that username." };
    const candidateHash = await hashPassword(password, user.salt);
    if (candidateHash !== user.passwordHash) return { ok: false, error: "Incorrect password. Please try again." };
    setSession(user.id);
    return { ok: true, user };
  }

  function updateUserProfile(userId, { displayName, bio, quote, bannerUrl, yearlyGoal, avatarColor }) {
    const users = getUsers();
    const idx = users.findIndex((u) => u.id === userId);
    if (idx === -1) return null;
    if (displayName && displayName.trim()) users[idx].displayName = displayName.trim().slice(0, 32);
    if (bio !== undefined) users[idx].bio = String(bio).trim().slice(0, 160);
    if (quote !== undefined) users[idx].quote = String(quote).trim().slice(0, 120);
    if (bannerUrl !== undefined) users[idx].bannerUrl = String(bannerUrl).trim();
    if (yearlyGoal !== undefined) {
      users[idx].yearlyGoal = Math.min(500, Math.max(1, Math.floor(Number(yearlyGoal) || DEFAULT_YEARLY_GOAL)));
    }
    if (avatarColor) users[idx].avatarColor = avatarColor;
    saveUsers(users);
    return users[idx];
  }

  function toggleFollow(currentUserId, targetUserId) {
    if (currentUserId === targetUserId) return null;
    const users = getUsers();
    const idx = users.findIndex((u) => u.id === currentUserId);
    if (idx === -1) return null;
    const following = Array.isArray(users[idx].following) ? users[idx].following : [];
    const exists = following.includes(targetUserId);
    users[idx].following = exists
      ? following.filter((id) => id !== targetUserId)
      : [...following, targetUserId];
    saveUsers(users);
    return { user: users[idx], isFollowing: !exists };
  }

  /* ---------------- Per-User Data Normalization ---------------- */
  function getUserData(userId) {
    const data = readJson(STORAGE_KEYS.DATA_PREFIX + userId, { items: [], lists: [], diary: [] });
    if (!Array.isArray(data.items)) data.items = [];
    if (!Array.isArray(data.lists)) data.lists = [];
    if (!Array.isArray(data.diary)) data.diary = [];
    return data;
  }

  function saveUserData(userId, data) {
    writeJson(STORAGE_KEYS.DATA_PREFIX + userId, data);
  }

  function getLibrary(userId) {
    return getUserData(userId).items;
  }

  function getItem(userId, itemId) {
    return getLibrary(userId).find((it) => it.id === itemId) || null;
  }

  function findByExternalId(userId, externalKey, imdbId = "") {
    const items = getLibrary(userId);
    return (
      items.find((it) => it.externalKey === externalKey) ||
      (imdbId ? items.find((it) => it.imdbId && it.imdbId === imdbId) : null) ||
      null
    );
  }

  function getFavorites(userId, type) {
    return getLibrary(userId)
      .filter((it) => it.isFavorite && it.type === type)
      .sort((a, b) => (a.favoriteOrder ?? 999) - (b.favoriteOrder ?? 999));
  }

  function normalizeFavoriteOrder(items, type) {
    const favs = items
      .filter((it) => it.isFavorite && it.type === type)
      .sort((a, b) => (a.favoriteOrder ?? 999) - (b.favoriteOrder ?? 999));
    favs.forEach((it, idx) => {
      it.favoriteOrder = idx;
    });
  }

  function clampHalfStar(val) {
    const num = Number(val) || 0;
    const clamped = Math.min(5, Math.max(0, num));
    return Math.round(clamped * 2) / 2;
  }

  /* ---------------- Season / Episode Key Helpers ---------------- */
  function makeEpKey(season, number) {
    return `S${Number(season)}E${Number(number)}`;
  }

  function buildAllEpKeys(seasonsSummary) {
    const keys = [];
    (seasonsSummary || []).forEach((s) => {
      for (let e = 1; e <= s.total; e++) keys.push(makeEpKey(s.season, e));
    });
    return keys;
  }

  function ensureWatchedKeys(item) {
    if (Array.isArray(item.watchedEpKeys)) return item.watchedEpKeys.slice();
    const seasons = Array.isArray(item.seasonsSummary) ? item.seasonsSummary : [];
    const count = Math.max(0, Math.floor(Number(item.watchedEpisodes) || 0));
    if (!seasons.length || count === 0) return [];
    return buildAllEpKeys(seasons).slice(0, count);
  }

  function getSeasonBreakdown(item) {
    const seasons = Array.isArray(item?.seasonsSummary) ? item.seasonsSummary : [];
    if (!seasons.length) {
      return { seasons: [], totalSeasons: 0, completedSeasons: 0, activeSeason: null, totalEpisodes: Number(item?.totalEpisodes) || 0, watchedEpisodes: Number(item?.watchedEpisodes) || 0 };
    }
    const keySet = new Set(ensureWatchedKeys(item));
    const breakdown = seasons.map((s) => {
      let watched = 0;
      for (let e = 1; e <= s.total; e++) {
        if (keySet.has(makeEpKey(s.season, e))) watched++;
      }
      const remaining = Math.max(0, s.total - watched);
      const pct = s.total > 0 ? Math.min(100, Math.round((watched / s.total) * 100)) : 0;
      return { season: s.season, total: s.total, watched, remaining, pct, completed: s.total > 0 && watched >= s.total };
    });
    const completedSeasons = breakdown.filter((s) => s.completed).length;
    const activeSeason = breakdown.find((s) => !s.completed) || breakdown[breakdown.length - 1];
    const totalEpisodes = breakdown.reduce((sum, s) => sum + s.total, 0);
    const watchedEpisodes = breakdown.reduce((sum, s) => sum + s.watched, 0);
    return { seasons: breakdown, totalSeasons: breakdown.length, completedSeasons, activeSeason, totalEpisodes, watchedEpisodes };
  }

  function addItem(userId, media) {
    const data = getUserData(userId);
    const existing = data.items.find(
      (it) =>
        it.externalKey === media.externalKey ||
        (media.imdbId && it.imdbId && it.imdbId === media.imdbId)
    );
    if (existing) return { ok: true, item: existing, alreadyExists: true };

    const totalEpisodes =
      media.type === "series" ? Math.max(0, Number(media.totalEpisodes) || 0) : 0;

    const item = {
      id: createId("itm"),
      externalKey: media.externalKey,
      imdbId: media.imdbId || "",
      source: media.source || "manual",
      sourceId: media.sourceId || null,
      type: media.type === "series" ? "series" : "movie",
      title: media.title,
      year: media.year || "",
      poster: media.poster || "",
      backdrop: media.backdrop || "",
      genres: Array.isArray(media.genres) ? media.genres.slice(0, 5) : [],
      summary: media.summary || "",
      runtime: media.runtime || 0,
      externalRating: media.externalRating || null,
      showStatus: media.showStatus || "",
      nextEpisodeDate: media.nextEpisodeDate || "",
      nextEpisodeLabel: media.nextEpisodeLabel || "",
      cast: Array.isArray(media.cast) ? media.cast.slice(0, 12) : [],
      director: Array.isArray(media.director) ? media.director.slice(0, 4) : [],
      country: media.country || "",
      awards: media.awards || "",
      trailerUrl: media.trailerUrl || "",
      totalEpisodes,
      seasonsSummary: media.type === "series" && Array.isArray(media.seasonsSummary) ? media.seasonsSummary : [],
      watchedEpKeys: [],
      watchedEpisodes: 0,
      status: "plan",
      userRating: 0,
      isFavorite: false,
      favoriteOrder: null,
      notes: "",
      addedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    data.items.unshift(item);
    saveUserData(userId, data);
    logActivity(getUserById(userId), `added ${item.title} to their library`, item.externalKey, item.imdbId);
    return { ok: true, item, alreadyExists: false };
  }

  function updateItem(userId, itemId, updates) {
    const data = getUserData(userId);
    const idx = data.items.findIndex((it) => it.id === itemId);
    if (idx === -1) return { ok: false, error: "Item not found." };

    const item = data.items[idx];
    const next = { ...item, ...updates, updatedAt: new Date().toISOString() };

    if (updates.userRating !== undefined) {
      next.userRating = clampHalfStar(updates.userRating);
    }

    if (next.type === "series") {
      next.totalEpisodes = Math.max(0, Math.floor(Number(next.totalEpisodes) || 0));
      next.watchedEpisodes = Math.max(0, Math.floor(Number(next.watchedEpisodes) || 0));
      if (next.totalEpisodes > 0 && next.watchedEpisodes > next.totalEpisodes) {
        next.watchedEpisodes = next.totalEpisodes;
      }
      if (Object.prototype.hasOwnProperty.call(updates, "watchedEpisodes") && !updates.status) {
        if (next.totalEpisodes > 0 && next.watchedEpisodes >= next.totalEpisodes) {
          next.status = "completed";
        } else if (next.watchedEpisodes > 0 && (item.status === "plan" || item.status === "completed")) {
          next.status = "watching";
        } else if (next.watchedEpisodes === 0 && item.status === "watching") {
          next.status = "plan";
        }
      }
    }

    const user = getUserById(userId);
    if (item.status !== "completed" && next.status === "completed") {
      next.completedAt = new Date().toISOString();
      logActivity(user, `finished watching ${next.title}`, next.externalKey, next.imdbId);
    } else if (updates.userRating !== undefined && next.userRating > 0 && next.userRating !== item.userRating) {
      logActivity(user, `rated ${next.title} ★ ${next.userRating}/5`, next.externalKey, next.imdbId);
    }

    data.items[idx] = next;
    saveUserData(userId, data);
    return { ok: true, item: next };
  }

  function toggleEpisode(userId, itemId, season, number) {
    const item = getItem(userId, itemId);
    if (!item || item.type !== "series") return { ok: false };
    const keySet = new Set(ensureWatchedKeys(item));
    const key = makeEpKey(season, number);
    const nowWatched = !keySet.has(key);
    if (nowWatched) keySet.add(key);
    else keySet.delete(key);
    const watchedEpKeys = Array.from(keySet);
    const nextTotal = (item.seasonsSummary || []).reduce((sum, s) => sum + s.total, 0) || item.totalEpisodes;
    const patch = { watchedEpKeys, watchedEpisodes: watchedEpKeys.length, totalEpisodes: nextTotal };
    const res = updateItem(userId, itemId, patch);
    return { ...res, watched: nowWatched };
  }

  function markSeasonWatched(userId, itemId, season, shouldWatch = true) {
    const item = getItem(userId, itemId);
    if (!item || item.type !== "series") return { ok: false };
    const sObj = (item.seasonsSummary || []).find((s) => Number(s.season) === Number(season));
    if (!sObj) return { ok: false };
    const keySet = new Set(ensureWatchedKeys(item));
    for (let e = 1; e <= sObj.total; e++) {
      const k = makeEpKey(sObj.season, e);
      if (shouldWatch) keySet.add(k);
      else keySet.delete(k);
    }
    const watchedEpKeys = Array.from(keySet);
    const nextTotal = (item.seasonsSummary || []).reduce((sum, s) => sum + s.total, 0) || item.totalEpisodes;
    const res = updateItem(userId, itemId, { watchedEpKeys, watchedEpisodes: watchedEpKeys.length, totalEpisodes: nextTotal });
    if (shouldWatch && res.ok) {
      logActivity(getUserById(userId), `finished Season ${season} of ${item.title}`, item.externalKey, item.imdbId);
    }
    return res;
  }

  function stepSeasonEpisode(userId, itemId, season, delta) {
    const item = getItem(userId, itemId);
    if (!item || item.type !== "series") return { ok: false };
    const sObj = (item.seasonsSummary || []).find((s) => Number(s.season) === Number(season));
    if (!sObj) return stepEpisodes(userId, itemId, delta);
    const keySet = new Set(ensureWatchedKeys(item));
    if (delta > 0) {
      for (let e = 1; e <= sObj.total; e++) {
        const k = makeEpKey(sObj.season, e);
        if (!keySet.has(k)) { keySet.add(k); break; }
      }
    } else if (delta < 0) {
      for (let e = sObj.total; e >= 1; e--) {
        const k = makeEpKey(sObj.season, e);
        if (keySet.has(k)) { keySet.delete(k); break; }
      }
    }
    const watchedEpKeys = Array.from(keySet);
    const nextTotal = (item.seasonsSummary || []).reduce((sum, s) => sum + s.total, 0) || item.totalEpisodes;
    return updateItem(userId, itemId, { watchedEpKeys, watchedEpisodes: watchedEpKeys.length, totalEpisodes: nextTotal });
  }

  function stepEpisodes(userId, itemId, delta) {
    const item = getItem(userId, itemId);
    if (!item || item.type !== "series") return { ok: false };
    const seasons = Array.isArray(item.seasonsSummary) ? item.seasonsSummary : [];
    if (seasons.length) {
      const allKeys = buildAllEpKeys(seasons);
      const keySet = new Set(ensureWatchedKeys(item));
      if (delta > 0) {
        const nextKey = allKeys.find((k) => !keySet.has(k));
        if (nextKey) keySet.add(nextKey);
      } else if (delta < 0) {
        const rev = [...allKeys].reverse();
        const lastKey = rev.find((k) => keySet.has(k));
        if (lastKey) keySet.delete(lastKey);
      }
      const watchedEpKeys = Array.from(keySet);
      return updateItem(userId, itemId, { watchedEpKeys, watchedEpisodes: watchedEpKeys.length, totalEpisodes: allKeys.length });
    }
    const nextWatched = Math.max(
      0,
      item.totalEpisodes > 0
        ? Math.min(item.totalEpisodes, item.watchedEpisodes + delta)
        : item.watchedEpisodes + delta
    );
    return updateItem(userId, itemId, { watchedEpisodes: nextWatched });
  }

  function toggleFavorite(userId, itemId) {
    const data = getUserData(userId);
    const item = data.items.find((it) => it.id === itemId);
    if (!item) return { ok: false, error: "Item not found." };

    if (item.isFavorite) {
      item.isFavorite = false;
      item.favoriteOrder = null;
      item.updatedAt = new Date().toISOString();
      normalizeFavoriteOrder(data.items, item.type);
      saveUserData(userId, data);
      return { ok: true, item, isFavorite: false };
    }

    const limit = item.type === "movie" ? MAX_FAV_MOVIES : MAX_FAV_SERIES;
    const currentFavs = data.items.filter((it) => it.isFavorite && it.type === item.type);
    if (currentFavs.length >= limit) {
      const label = item.type === "movie" ? "movies" : "series";
      return {
        ok: false,
        limitReached: true,
        error: `Limit reached: you can select up to ${limit} favorite ${label}. Remove one from your Profile to add another.`,
      };
    }

    item.isFavorite = true;
    item.favoriteOrder = currentFavs.length;
    item.updatedAt = new Date().toISOString();
    normalizeFavoriteOrder(data.items, item.type);
    saveUserData(userId, data);
    logActivity(getUserById(userId), `pinned ${item.title} to Top 5 favorites`, item.externalKey, item.imdbId);
    return { ok: true, item, isFavorite: true };
  }

  function reorderFavorite(userId, itemId, direction) {
    const data = getUserData(userId);
    const target = data.items.find((it) => it.id === itemId);
    if (!target || !target.isFavorite) return false;
    const favs = data.items
      .filter((it) => it.isFavorite && it.type === target.type)
      .sort((a, b) => (a.favoriteOrder ?? 999) - (b.favoriteOrder ?? 999));
    const idx = favs.findIndex((it) => it.id === itemId);
    const swapIdx = idx + direction;
    if (swapIdx < 0 || swapIdx >= favs.length) return false;
    [favs[idx], favs[swapIdx]] = [favs[swapIdx], favs[idx]];
    favs.forEach((it, i) => {
      it.favoriteOrder = i;
    });
    saveUserData(userId, data);
    return true;
  }

  function removeItem(userId, itemId) {
    const data = getUserData(userId);
    const target = data.items.find((it) => it.id === itemId);
    if (!target) return false;
    data.items = data.items.filter((it) => it.id !== itemId);
    data.lists.forEach((l) => {
      l.itemIds = (l.itemIds || []).filter((id) => id !== itemId);
    });
    normalizeFavoriteOrder(data.items, target.type);
    saveUserData(userId, data);
    return true;
  }

  /* ---------------- Custom Lists / Collections ---------------- */
  function getLists(userId) {
    return getUserData(userId).lists;
  }

  function saveList(userId, { listId, name, description }) {
    const cleanName = String(name || "").trim();
    if (!cleanName) return { ok: false, error: "List name is required." };
    const data = getUserData(userId);
    if (listId) {
      const target = data.lists.find((l) => l.id === listId);
      if (!target) return { ok: false, error: "List not found." };
      target.name = cleanName.slice(0, 48);
      target.description = String(description || "").trim().slice(0, 140);
      target.updatedAt = new Date().toISOString();
      saveUserData(userId, data);
      return { ok: true, list: target, updated: true };
    }
    const list = {
      id: createId("lst"),
      name: cleanName.slice(0, 48),
      description: String(description || "").trim().slice(0, 140),
      itemIds: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    data.lists.unshift(list);
    saveUserData(userId, data);
    return { ok: true, list, updated: false };
  }

  function deleteList(userId, listId) {
    const data = getUserData(userId);
    data.lists = data.lists.filter((l) => l.id !== listId);
    saveUserData(userId, data);
  }

  function toggleItemInList(userId, listId, itemId) {
    const data = getUserData(userId);
    const list = data.lists.find((l) => l.id === listId);
    if (!list) return null;
    if (!Array.isArray(list.itemIds)) list.itemIds = [];
    const exists = list.itemIds.includes(itemId);
    list.itemIds = exists
      ? list.itemIds.filter((id) => id !== itemId)
      : [...list.itemIds, itemId];
    list.updatedAt = new Date().toISOString();
    saveUserData(userId, data);
    return !exists;
  }

  /* ---------------- Watch Diary & Rewatches ---------------- */
  function getDiary(userId) {
    return getUserData(userId)
      .diary.slice()
      .sort((a, b) => String(b.watchedDate).localeCompare(String(a.watchedDate)) || String(b.createdAt).localeCompare(String(a.createdAt)));
  }

  function addDiaryEntry(userId, item, { watchedDate, seasonLabel, rewatch, note }) {
    if (!item) return { ok: false };
    const data = getUserData(userId);
    const entry = {
      id: createId("dry"),
      itemId: item.id,
      externalKey: item.externalKey,
      imdbId: item.imdbId || "",
      title: item.title,
      seasonLabel: seasonLabel ? String(seasonLabel).slice(0, 24) : "",
      type: item.type,
      poster: item.poster || "",
      rating: item.userRating || 0,
      watchedDate: watchedDate || new Date().toISOString().slice(0, 10),
      rewatch: Boolean(rewatch),
      note: String(note || "").trim().slice(0, 260),
      createdAt: new Date().toISOString(),
    };
    data.diary.unshift(entry);
    saveUserData(userId, data);
    logActivity(
      getUserById(userId),
      `${entry.rewatch ? "rewatched" : "logged"} ${item.title}${entry.seasonLabel ? ` (${entry.seasonLabel})` : ""} in Diary`,
      item.externalKey,
      item.imdbId
    );
    return { ok: true, entry };
  }

  function deleteDiaryEntry(userId, entryId) {
    const data = getUserData(userId);
    data.diary = data.diary.filter((d) => d.id !== entryId);
    saveUserData(userId, data);
  }

  /* ---------------- Community Reviews (Spoilers + Helpful Likes) ---------------- */
  function getAllReviews() {
    const arr = readJson(STORAGE_KEYS.REVIEWS, []);
    return Array.isArray(arr) ? arr : [];
  }

  function getReviewsForMedia(externalKey, imdbId = "") {
    return getAllReviews()
      .filter(
        (r) =>
          r.externalKey === externalKey ||
          (imdbId && r.imdbId && r.imdbId === imdbId)
      )
      .sort((a, b) => (b.likes?.length || 0) - (a.likes?.length || 0) || new Date(b.updatedAt) - new Date(a.updatedAt));
  }

  function saveReview(user, externalKey, imdbId, { rating, text, spoiler, title }) {
    const cleanText = String(text || "").trim();
    const cleanRating = clampHalfStar(rating);
    if (!cleanText) return { ok: false, error: "Write a short review before posting." };

    const reviews = getAllReviews();
    const existingIdx = reviews.findIndex(
      (r) =>
        r.userId === user.id &&
        (r.externalKey === externalKey || (imdbId && r.imdbId && r.imdbId === imdbId))
    );

    const now = new Date().toISOString();
    if (existingIdx !== -1) {
      reviews[existingIdx] = {
        ...reviews[existingIdx],
        rating: cleanRating,
        text: cleanText.slice(0, 1200),
        spoiler: Boolean(spoiler),
        authorName: user.displayName,
        authorUsername: user.username,
        avatarColor: user.avatarColor,
        updatedAt: now,
      };
      writeJson(STORAGE_KEYS.REVIEWS, reviews);
      return { ok: true, review: reviews[existingIdx], updated: true };
    }

    const review = {
      id: createId("rev"),
      userId: user.id,
      authorName: user.displayName,
      authorUsername: user.username,
      avatarColor: user.avatarColor,
      externalKey,
      imdbId: imdbId || "",
      rating: cleanRating,
      text: cleanText.slice(0, 1200),
      spoiler: Boolean(spoiler),
      likes: [],
      createdAt: now,
      updatedAt: now,
    };
    reviews.unshift(review);
    writeJson(STORAGE_KEYS.REVIEWS, reviews);
    logActivity(user, `reviewed ${title || "a title"}`, externalKey, imdbId);
    return { ok: true, review, updated: false };
  }

  function toggleReviewLike(userId, reviewId) {
    const reviews = getAllReviews();
    const target = reviews.find((r) => r.id === reviewId);
    if (!target) return null;
    if (!Array.isArray(target.likes)) target.likes = [];
    const liked = target.likes.includes(userId);
    target.likes = liked ? target.likes.filter((id) => id !== userId) : [...target.likes, userId];
    writeJson(STORAGE_KEYS.REVIEWS, reviews);
    return { liked: !liked, count: target.likes.length };
  }

  function deleteReview(userId, reviewId) {
    const reviews = getAllReviews();
    const target = reviews.find((r) => r.id === reviewId);
    if (!target || target.userId !== userId) return false;
    writeJson(STORAGE_KEYS.REVIEWS, reviews.filter((r) => r.id !== reviewId));
    return true;
  }

  CS.storage = {
    getTheme,
    setTheme,
    getActivityFeed,
    getUsers,
    getUserById,
    getCurrentUser,
    clearSession,
    registerUser,
    loginUser,
    updateUserProfile,
    toggleFollow,
    getLibrary,
    getItem,
    findByExternalId,
    getFavorites,
    addItem,
    updateItem,
    makeEpKey,
    ensureWatchedKeys,
    getSeasonBreakdown,
    toggleEpisode,
    markSeasonWatched,
    stepSeasonEpisode,
    stepEpisodes,
    toggleFavorite,
    reorderFavorite,
    removeItem,
    getLists,
    saveList,
    deleteList,
    toggleItemInList,
    getDiary,
    addDiaryEntry,
    deleteDiaryEntry,
    getReviewsForMedia,
    saveReview,
    toggleReviewLike,
    deleteReview,
  };
})(window.CineShelf);
