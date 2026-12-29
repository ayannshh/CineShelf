/* ============================================================
   Unified Data Repository
   - Uses MongoDB (Mongoose) when connected via MONGODB_URI in .env
   - Uses data/cineshelf-db.json seamlessly when MONGODB_URI is blank
   ============================================================ */

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { getDbMode } = require("./db");
const models = require("./models");

const MAX_FAV_MOVIES = 5;
const MAX_FAV_SERIES = 5;
const DB_DIR = path.join(__dirname, "..", "data");
const DB_FILE = path.join(DB_DIR, "cineshelf-db.json");

function isMongo() {
  return getDbMode() === "mongodb";
}

function newId(prefix) {
  return `${prefix}_${crypto.randomBytes(6).toString("hex")}`;
}

function readLocalDb() {
  try {
    if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });
    if (!fs.existsSync(DB_FILE)) {
      const empty = { users: [], items: [], lists: [], diary: [], reviews: [], activity: [] };
      fs.writeFileSync(DB_FILE, JSON.stringify(empty, null, 2));
      return empty;
    }
    const parsed = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      items: Array.isArray(parsed.items) ? parsed.items : [],
      lists: Array.isArray(parsed.lists) ? parsed.lists : [],
      diary: Array.isArray(parsed.diary) ? parsed.diary : [],
      reviews: Array.isArray(parsed.reviews) ? parsed.reviews : [],
      activity: Array.isArray(parsed.activity) ? parsed.activity : [],
    };
  } catch {
    return { users: [], items: [], lists: [], diary: [], reviews: [], activity: [] };
  }
}

function writeLocalDb(db) {
  if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

function normDoc(doc) {
  if (!doc) return null;
  const obj = typeof doc.toObject === "function" ? doc.toObject() : { ...doc };
  if (obj._id && !obj.id) obj.id = String(obj._id);
  delete obj._id;
  delete obj.__v;
  return obj;
}

function sanitizeUser(u) {
  const obj = normDoc(u);
  if (!obj) return null;
  delete obj.passwordHash;
  return obj;
}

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
  if (!seasons.length || !count) return [];
  return buildAllEpKeys(seasons).slice(0, count);
}

function clampHalfStar(val) {
  const n = Math.min(5, Math.max(0, Number(val) || 0));
  return Math.round(n * 2) / 2;
}

/* ---------------- Activity ---------------- */
async function logActivity(user, text, externalKey = "", imdbId = "") {
  if (!user) return;
  const entry = {
    userId: user.id,
    username: user.username,
    displayName: user.displayName,
    avatarColor: user.avatarColor || "",
    text,
    externalKey,
    imdbId,
    createdAt: new Date().toISOString(),
  };
  if (isMongo()) {
    await models.Activity.create(entry);
  } else {
    const db = readLocalDb();
    db.activity.unshift({ id: newId("act"), ...entry });
    db.activity = db.activity.slice(0, 80);
    writeLocalDb(db);
  }
}

async function getActivityFeed() {
  if (isMongo()) {
    const docs = await models.Activity.find().sort({ createdAt: -1 }).limit(30);
    return docs.map(normDoc);
  }
  return readLocalDb().activity.slice(0, 30);
}

/* ---------------- Users ---------------- */
async function findUserByUsername(username) {
  const clean = String(username || "").trim().toLowerCase();
  if (isMongo()) return normDoc(await models.User.findOne({ username: clean }));
  return readLocalDb().users.find((u) => u.username === clean) || null;
}

async function findUserById(userId) {
  if (!userId) return null;
  if (isMongo()) {
    try { return normDoc(await models.User.findById(userId)); } catch { return null; }
  }
  return readLocalDb().users.find((u) => u.id === userId) || null;
}

async function listPublicUsers() {
  if (isMongo()) {
    const docs = await models.User.find().sort({ createdAt: -1 });
    return docs.map((d) => ({
      id: String(d._id),
      username: d.username,
      displayName: d.displayName,
      avatarColor: d.avatarColor,
      createdAt: d.createdAt,
    }));
  }
  return readLocalDb().users.map((u) => ({
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    avatarColor: u.avatarColor,
    createdAt: u.createdAt,
  }));
}

async function createUser({ username, displayName, passwordHash, avatarColor }) {
  const now = new Date().toISOString();
  if (isMongo()) {
    const doc = await models.User.create({ username, displayName, passwordHash, avatarColor });
    const user = sanitizeUser(doc);
    await logActivity(user, "joined CineShelf");
    return user;
  }
  const db = readLocalDb();
  const user = {
    id: newId("usr"),
    username,
    displayName,
    passwordHash,
    bio: "",
    quote: "",
    bannerUrl: "",
    yearlyGoal: 50,
    following: [],
    avatarColor,
    createdAt: now,
    updatedAt: now,
  };
  db.users.push(user);
  writeLocalDb(db);
  const safe = sanitizeUser(user);
  await logActivity(safe, "joined CineShelf");
  return safe;
}

async function updateUser(userId, patch) {
  const clean = {};
  if (patch.displayName && String(patch.displayName).trim()) clean.displayName = String(patch.displayName).trim().slice(0, 32);
  if (patch.bio !== undefined) clean.bio = String(patch.bio).trim().slice(0, 160);
  if (patch.quote !== undefined) clean.quote = String(patch.quote).trim().slice(0, 120);
  if (patch.bannerUrl !== undefined) clean.bannerUrl = String(patch.bannerUrl).trim();
  if (patch.yearlyGoal !== undefined) clean.yearlyGoal = Math.min(500, Math.max(1, Math.floor(Number(patch.yearlyGoal) || 50)));
  if (patch.avatarColor) clean.avatarColor = String(patch.avatarColor);

  if (isMongo()) {
    return sanitizeUser(await models.User.findByIdAndUpdate(userId, clean, { new: true }));
  }
  const db = readLocalDb();
  const idx = db.users.findIndex((u) => u.id === userId);
  if (idx === -1) return null;
  db.users[idx] = { ...db.users[idx], ...clean, updatedAt: new Date().toISOString() };
  writeLocalDb(db);
  return sanitizeUser(db.users[idx]);
}

async function toggleFollow(userId, targetId) {
  const user = await findUserById(userId);
  if (!user || userId === targetId) return null;
  const following = Array.isArray(user.following) ? [...user.following] : [];
  const exists = following.includes(targetId);
  const next = exists ? following.filter((id) => id !== targetId) : [...following, targetId];
  if (isMongo()) {
    const updated = await models.User.findByIdAndUpdate(userId, { following: next }, { new: true });
    return { user: sanitizeUser(updated), isFollowing: !exists };
  }
  const db = readLocalDb();
  const idx = db.users.findIndex((u) => u.id === userId);
  if (idx === -1) return null;
  db.users[idx].following = next;
  writeLocalDb(db);
  return { user: sanitizeUser(db.users[idx]), isFollowing: !exists };
}

/* ---------------- Library ---------------- */
async function getLibrary(userId) {
  if (isMongo()) {
    const docs = await models.LibraryItem.find({ userId }).sort({ updatedAt: -1 });
    return docs.map(normDoc);
  }
  return readLocalDb()
    .items.filter((it) => it.userId === userId)
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
}

async function getLibraryItem(userId, itemId) {
  if (isMongo()) {
    try {
      const doc = await models.LibraryItem.findOne({ _id: itemId, userId });
      return normDoc(doc);
    } catch {
      return null;
    }
  }
  return readLocalDb().items.find((it) => it.id === itemId && it.userId === userId) || null;
}

async function addLibraryItem(userId, media) {
  const items = await getLibrary(userId);
  const existing = items.find(
    (it) =>
      it.externalKey === media.externalKey ||
      (media.imdbId && it.imdbId && it.imdbId === media.imdbId)
  );
  if (existing) return { item: existing, alreadyExists: true };

  const type = media.type === "series" ? "series" : "movie";
  const seasonsSummary = type === "series" && Array.isArray(media.seasonsSummary) ? media.seasonsSummary : [];
  const totalEpisodes = type === "series"
    ? (seasonsSummary.reduce((sum, s) => sum + s.total, 0) || Math.max(0, Number(media.totalEpisodes) || 0))
    : 0;

  const payload = {
    userId,
    externalKey: media.externalKey,
    imdbId: media.imdbId || "",
    source: media.source || "cinemeta",
    sourceId: String(media.sourceId || ""),
    type,
    title: media.title || "Untitled",
    year: String(media.year || ""),
    poster: media.poster || "",
    backdrop: media.backdrop || "",
    genres: Array.isArray(media.genres) ? media.genres.slice(0, 5) : [],
    summary: media.summary || "",
    runtime: Number(media.runtime) || 0,
    totalMinutes: Number(media.totalMinutes) || 0,
    externalRating: media.externalRating ?? null,
    showStatus: media.showStatus || "",
    nextEpisodeDate: media.nextEpisodeDate || "",
    nextEpisodeLabel: media.nextEpisodeLabel || "",
    cast: Array.isArray(media.cast) ? media.cast.slice(0, 12) : [],
    director: Array.isArray(media.director) ? media.director.slice(0, 4) : [],
    country: media.country || "",
    awards: media.awards || "",
    trailerUrl: media.trailerUrl || "",
    totalEpisodes,
    seasonsSummary,
    watchedEpKeys: [],
    watchedEpisodes: 0,
    status: "plan",
    userRating: 0,
    isFavorite: false,
    favoriteOrder: null,
    notes: "",
    completedAt: null,
  };

  let created;
  if (isMongo()) {
    created = normDoc(await models.LibraryItem.create(payload));
  } else {
    const db = readLocalDb();
    const now = new Date().toISOString();
    created = { id: newId("itm"), ...payload, createdAt: now, updatedAt: now };
    db.items.unshift(created);
    writeLocalDb(db);
  }
  const user = await findUserById(userId);
  await logActivity(user, `added ${created.title} to their library`, created.externalKey, created.imdbId);
  return { item: created, alreadyExists: false };
}

async function updateLibraryItem(userId, itemId, updates) {
  const item = await getLibraryItem(userId, itemId);
  if (!item) return null;

  const patch = { ...updates };
  if (patch.userRating !== undefined) patch.userRating = clampHalfStar(patch.userRating);
  if (item.type === "series") {
    const tot = patch.totalEpisodes !== undefined ? Math.max(0, Math.floor(Number(patch.totalEpisodes) || 0)) : item.totalEpisodes;
    const wat = patch.watchedEpisodes !== undefined ? Math.max(0, Math.floor(Number(patch.watchedEpisodes) || 0)) : item.watchedEpisodes;
    patch.totalEpisodes = tot;
    patch.watchedEpisodes = tot > 0 ? Math.min(tot, wat) : wat;

    if (updates.watchedEpisodes !== undefined && !updates.status) {
      if (tot > 0 && patch.watchedEpisodes >= tot) patch.status = "completed";
      else if (patch.watchedEpisodes > 0 && (item.status === "plan" || item.status === "completed")) patch.status = "watching";
      else if (patch.watchedEpisodes === 0 && item.status === "watching") patch.status = "plan";
    }
  }

  const user = await findUserById(userId);
  if (item.status !== "completed" && patch.status === "completed") {
    patch.completedAt = new Date().toISOString();
    await logActivity(user, `finished watching ${item.title}`, item.externalKey, item.imdbId);
  } else if (updates.userRating !== undefined && patch.userRating > 0 && patch.userRating !== item.userRating) {
    await logActivity(user, `rated ${item.title} ★ ${patch.userRating}/5`, item.externalKey, item.imdbId);
  }

  if (isMongo()) {
    return normDoc(await models.LibraryItem.findOneAndUpdate({ _id: itemId, userId }, patch, { new: true }));
  }
  const db = readLocalDb();
  const idx = db.items.findIndex((it) => it.id === itemId && it.userId === userId);
  if (idx === -1) return null;
  db.items[idx] = { ...db.items[idx], ...patch, updatedAt: new Date().toISOString() };
  writeLocalDb(db);
  return db.items[idx];
}

async function normalizeFavorites(userId, type) {
  const items = (await getLibrary(userId))
    .filter((it) => it.isFavorite && it.type === type)
    .sort((a, b) => (a.favoriteOrder ?? 999) - (b.favoriteOrder ?? 999));

  if (isMongo()) {
    await Promise.all(
      items.map((it, i) => models.LibraryItem.findByIdAndUpdate(it.id, { favoriteOrder: i }))
    );
  } else {
    const db = readLocalDb();
    items.forEach((it, i) => {
      const target = db.items.find((x) => x.id === it.id);
      if (target) target.favoriteOrder = i;
    });
    writeLocalDb(db);
  }
}

async function toggleFavorite(userId, itemId) {
  const item = await getLibraryItem(userId, itemId);
  if (!item) return { ok: false, error: "Item not found." };

  if (item.isFavorite) {
    const updated = await updateLibraryItem(userId, itemId, { isFavorite: false, favoriteOrder: null });
    await normalizeFavorites(userId, item.type);
    return { ok: true, item: updated, isFavorite: false };
  }

  const limit = item.type === "movie" ? MAX_FAV_MOVIES : MAX_FAV_SERIES;
  const favs = (await getLibrary(userId)).filter((it) => it.isFavorite && it.type === item.type);
  if (favs.length >= limit) {
    return {
      ok: false,
      limitReached: true,
      error: `Limit reached: you can select up to ${limit} favorite ${item.type === "movie" ? "movies" : "series"}. Remove one from your Profile to add another.`,
    };
  }

  const updated = await updateLibraryItem(userId, itemId, { isFavorite: true, favoriteOrder: favs.length });
  await normalizeFavorites(userId, item.type);
  await logActivity(await findUserById(userId), `pinned ${item.title} to Top 5 favorites`, item.externalKey, item.imdbId);
  return { ok: true, item: updated, isFavorite: true };
}

async function reorderFavorite(userId, itemId, direction) {
  const item = await getLibraryItem(userId, itemId);
  if (!item || !item.isFavorite) return false;
  const favs = (await getLibrary(userId))
    .filter((it) => it.isFavorite && it.type === item.type)
    .sort((a, b) => (a.favoriteOrder ?? 999) - (b.favoriteOrder ?? 999));
  const idx = favs.findIndex((it) => it.id === itemId);
  const swapIdx = idx + direction;
  if (swapIdx < 0 || swapIdx >= favs.length) return false;
  [favs[idx], favs[swapIdx]] = [favs[swapIdx], favs[idx]];

  if (isMongo()) {
    await Promise.all(favs.map((it, i) => models.LibraryItem.findByIdAndUpdate(it.id, { favoriteOrder: i })));
  } else {
    const db = readLocalDb();
    favs.forEach((it, i) => {
      const target = db.items.find((x) => x.id === it.id);
      if (target) target.favoriteOrder = i;
    });
    writeLocalDb(db);
  }
  return true;
}

async function deleteLibraryItem(userId, itemId) {
  const item = await getLibraryItem(userId, itemId);
  if (!item) return false;
  if (isMongo()) {
    await models.LibraryItem.deleteOne({ _id: itemId, userId });
    await models.CustomList.updateMany({ userId }, { $pull: { itemIds: itemId } });
  } else {
    const db = readLocalDb();
    db.items = db.items.filter((it) => !(it.id === itemId && it.userId === userId));
    db.lists.forEach((l) => {
      if (l.userId === userId) l.itemIds = (l.itemIds || []).filter((id) => id !== itemId);
    });
    writeLocalDb(db);
  }
  await normalizeFavorites(userId, item.type);
  return true;
}

/* ---------------- Season & Episode Tracking ---------------- */
async function stepEpisode(userId, itemId, delta) {
  const item = await getLibraryItem(userId, itemId);
  if (!item || item.type !== "series") return null;
  const seasons = Array.isArray(item.seasonsSummary) ? item.seasonsSummary : [];
  if (seasons.length) {
    const allKeys = buildAllEpKeys(seasons);
    const keySet = new Set(ensureWatchedKeys(item));
    if (delta > 0) {
      const next = allKeys.find((k) => !keySet.has(k));
      if (next) keySet.add(next);
    } else if (delta < 0) {
      const last = [...allKeys].reverse().find((k) => keySet.has(k));
      if (last) keySet.delete(last);
    }
    const watchedEpKeys = Array.from(keySet);
    return updateLibraryItem(userId, itemId, { watchedEpKeys, watchedEpisodes: watchedEpKeys.length, totalEpisodes: allKeys.length });
  }
  const nextCount = Math.max(0, item.totalEpisodes > 0 ? Math.min(item.totalEpisodes, item.watchedEpisodes + delta) : item.watchedEpisodes + delta);
  return updateLibraryItem(userId, itemId, { watchedEpisodes: nextCount });
}

async function toggleEpisode(userId, itemId, season, number) {
  const item = await getLibraryItem(userId, itemId);
  if (!item || item.type !== "series") return null;
  const keySet = new Set(ensureWatchedKeys(item));
  const key = makeEpKey(season, number);
  if (keySet.has(key)) keySet.delete(key);
  else keySet.add(key);
  const watchedEpKeys = Array.from(keySet);
  const total = (item.seasonsSummary || []).reduce((s, x) => s + x.total, 0) || item.totalEpisodes;
  return updateLibraryItem(userId, itemId, { watchedEpKeys, watchedEpisodes: watchedEpKeys.length, totalEpisodes: total });
}

async function markSeason(userId, itemId, season, watched) {
  const item = await getLibraryItem(userId, itemId);
  if (!item || item.type !== "series") return null;
  const sObj = (item.seasonsSummary || []).find((s) => Number(s.season) === Number(season));
  if (!sObj) return null;
  const keySet = new Set(ensureWatchedKeys(item));
  for (let e = 1; e <= sObj.total; e++) {
    const k = makeEpKey(sObj.season, e);
    if (watched) keySet.add(k);
    else keySet.delete(k);
  }
  const watchedEpKeys = Array.from(keySet);
  const total = (item.seasonsSummary || []).reduce((s, x) => s + x.total, 0) || item.totalEpisodes;
  const updated = await updateLibraryItem(userId, itemId, { watchedEpKeys, watchedEpisodes: watchedEpKeys.length, totalEpisodes: total });
  if (watched && updated) {
    await logActivity(await findUserById(userId), `finished Season ${season} of ${item.title}`, item.externalKey, item.imdbId);
  }
  return updated;
}

async function stepSeasonEpisode(userId, itemId, season, delta) {
  const item = await getLibraryItem(userId, itemId);
  if (!item || item.type !== "series") return null;
  const sObj = (item.seasonsSummary || []).find((s) => Number(s.season) === Number(season));
  if (!sObj) return stepEpisode(userId, itemId, delta);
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
  const total = (item.seasonsSummary || []).reduce((s, x) => s + x.total, 0) || item.totalEpisodes;
  return updateLibraryItem(userId, itemId, { watchedEpKeys, watchedEpisodes: watchedEpKeys.length, totalEpisodes: total });
}

/* ---------------- Custom Lists ---------------- */
async function getLists(userId) {
  if (isMongo()) return (await models.CustomList.find({ userId }).sort({ updatedAt: -1 })).map(normDoc);
  return readLocalDb().lists.filter((l) => l.userId === userId);
}

async function createList(userId, { name, description }) {
  const cleanName = String(name || "").trim().slice(0, 48);
  const cleanDesc = String(description || "").trim().slice(0, 140);
  if (isMongo()) return normDoc(await models.CustomList.create({ userId, name: cleanName, description: cleanDesc, itemIds: [] }));
  const db = readLocalDb();
  const now = new Date().toISOString();
  const list = { id: newId("lst"), userId, name: cleanName, description: cleanDesc, itemIds: [], createdAt: now, updatedAt: now };
  db.lists.unshift(list);
  writeLocalDb(db);
  return list;
}

async function updateList(userId, listId, { name, description }) {
  const patch = {
    name: String(name || "").trim().slice(0, 48),
    description: String(description || "").trim().slice(0, 140),
  };
  if (isMongo()) return normDoc(await models.CustomList.findOneAndUpdate({ _id: listId, userId }, patch, { new: true }));
  const db = readLocalDb();
  const l = db.lists.find((x) => x.id === listId && x.userId === userId);
  if (!l) return null;
  l.name = patch.name;
  l.description = patch.description;
  l.updatedAt = new Date().toISOString();
  writeLocalDb(db);
  return l;
}

async function deleteList(userId, listId) {
  if (isMongo()) {
    await models.CustomList.deleteOne({ _id: listId, userId });
    return true;
  }
  const db = readLocalDb();
  db.lists = db.lists.filter((x) => !(x.id === listId && x.userId === userId));
  writeLocalDb(db);
  return true;
}

async function toggleListItem(userId, listId, itemId) {
  if (isMongo()) {
    const l = await models.CustomList.findOne({ _id: listId, userId });
    if (!l) return null;
    const exists = l.itemIds.includes(itemId);
    l.itemIds = exists ? l.itemIds.filter((id) => id !== itemId) : [...l.itemIds, itemId];
    await l.save();
    return { added: !exists, list: normDoc(l) };
  }
  const db = readLocalDb();
  const l = db.lists.find((x) => x.id === listId && x.userId === userId);
  if (!l) return null;
  if (!Array.isArray(l.itemIds)) l.itemIds = [];
  const exists = l.itemIds.includes(itemId);
  l.itemIds = exists ? l.itemIds.filter((id) => id !== itemId) : [...l.itemIds, itemId];
  l.updatedAt = new Date().toISOString();
  writeLocalDb(db);
  return { added: !exists, list: l };
}

/* ---------------- Watch Diary ---------------- */
async function getDiary(userId) {
  if (isMongo()) return (await models.DiaryEntry.find({ userId }).sort({ watchedDate: -1, createdAt: -1 })).map(normDoc);
  return readLocalDb()
    .diary.filter((d) => d.userId === userId)
    .sort((a, b) => String(b.watchedDate).localeCompare(String(a.watchedDate)) || String(b.createdAt).localeCompare(String(a.createdAt)));
}

async function addDiaryEntry(userId, payload) {
  const entryData = {
    userId,
    itemId: payload.itemId || "",
    externalKey: payload.externalKey || "",
    imdbId: payload.imdbId || "",
    title: payload.title || "Untitled",
    seasonLabel: String(payload.seasonLabel || "").slice(0, 24),
    type: payload.type === "series" ? "series" : "movie",
    poster: payload.poster || "",
    rating: clampHalfStar(payload.rating),
    watchedDate: payload.watchedDate || new Date().toISOString().slice(0, 10),
    rewatch: Boolean(payload.rewatch),
    note: String(payload.note || "").trim().slice(0, 260),
  };
  let created;
  if (isMongo()) {
    created = normDoc(await models.DiaryEntry.create(entryData));
  } else {
    const db = readLocalDb();
    const now = new Date().toISOString();
    created = { id: newId("dry"), ...entryData, createdAt: now, updatedAt: now };
    db.diary.unshift(created);
    writeLocalDb(db);
  }
  await logActivity(
    await findUserById(userId),
    `${created.rewatch ? "rewatched" : "logged"} ${created.title}${created.seasonLabel ? ` (${created.seasonLabel})` : ""} in Diary`,
    created.externalKey,
    created.imdbId
  );
  return created;
}

async function deleteDiaryEntry(userId, entryId) {
  if (isMongo()) {
    await models.DiaryEntry.deleteOne({ _id: entryId, userId });
    return true;
  }
  const db = readLocalDb();
  db.diary = db.diary.filter((d) => !(d.id === entryId && d.userId === userId));
  writeLocalDb(db);
  return true;
}

/* ---------------- Community Reviews ---------------- */
async function getReviews(externalKey, imdbId = "") {
  if (isMongo()) {
    const filter = imdbId ? { $or: [{ externalKey }, { imdbId }] } : { externalKey };
    return (await models.Review.find(filter).sort({ updatedAt: -1 })).map(normDoc);
  }
  return readLocalDb()
    .reviews.filter((r) => r.externalKey === externalKey || (imdbId && r.imdbId && r.imdbId === imdbId))
    .sort((a, b) => (b.likes?.length || 0) - (a.likes?.length || 0) || new Date(b.updatedAt) - new Date(a.updatedAt));
}

async function upsertReview(user, { externalKey, imdbId, rating, text, spoiler, title }) {
  const cleanText = String(text || "").trim().slice(0, 1200);
  const cleanRating = clampHalfStar(rating);
  if (isMongo()) {
    const filter = imdbId
      ? { userId: user.id, $or: [{ externalKey }, { imdbId }] }
      : { userId: user.id, externalKey };
    const existing = await models.Review.findOne(filter);
    if (existing) {
      existing.rating = cleanRating;
      existing.text = cleanText;
      existing.spoiler = Boolean(spoiler);
      existing.authorName = user.displayName;
      existing.authorUsername = user.username;
      existing.avatarColor = user.avatarColor;
      await existing.save();
      return { review: normDoc(existing), updated: true };
    }
    const doc = await models.Review.create({
      userId: user.id,
      authorName: user.displayName,
      authorUsername: user.username,
      avatarColor: user.avatarColor,
      externalKey,
      imdbId: imdbId || "",
      rating: cleanRating,
      text: cleanText,
      spoiler: Boolean(spoiler),
      likes: [],
    });
    await logActivity(user, `reviewed ${title || "a title"}`, externalKey, imdbId || "");
    return { review: normDoc(doc), updated: false };
  }

  const db = readLocalDb();
  const idx = db.reviews.findIndex(
    (r) => r.userId === user.id && (r.externalKey === externalKey || (imdbId && r.imdbId && r.imdbId === imdbId))
  );
  const now = new Date().toISOString();
  if (idx !== -1) {
    db.reviews[idx] = {
      ...db.reviews[idx],
      rating: cleanRating,
      text: cleanText,
      spoiler: Boolean(spoiler),
      authorName: user.displayName,
      authorUsername: user.username,
      avatarColor: user.avatarColor,
      updatedAt: now,
    };
    writeLocalDb(db);
    return { review: db.reviews[idx], updated: true };
  }
  const rev = {
    id: newId("rev"),
    userId: user.id,
    authorName: user.displayName,
    authorUsername: user.username,
    avatarColor: user.avatarColor,
    externalKey,
    imdbId: imdbId || "",
    rating: cleanRating,
    text: cleanText,
    spoiler: Boolean(spoiler),
    likes: [],
    createdAt: now,
    updatedAt: now,
  };
  db.reviews.unshift(rev);
  writeLocalDb(db);
  await logActivity(user, `reviewed ${title || "a title"}`, externalKey, imdbId || "");
  return { review: rev, updated: false };
}

async function toggleReviewLike(userId, reviewId) {
  if (isMongo()) {
    const r = await models.Review.findById(reviewId);
    if (!r) return null;
    const liked = r.likes.includes(userId);
    r.likes = liked ? r.likes.filter((id) => id !== userId) : [...r.likes, userId];
    await r.save();
    return { liked: !liked, count: r.likes.length };
  }
  const db = readLocalDb();
  const r = db.reviews.find((x) => x.id === reviewId);
  if (!r) return null;
  if (!Array.isArray(r.likes)) r.likes = [];
  const liked = r.likes.includes(userId);
  r.likes = liked ? r.likes.filter((id) => id !== userId) : [...r.likes, userId];
  writeLocalDb(db);
  return { liked: !liked, count: r.likes.length };
}

async function deleteReview(userId, reviewId) {
  if (isMongo()) {
    const res = await models.Review.deleteOne({ _id: reviewId, userId });
    return res.deletedCount > 0;
  }
  const db = readLocalDb();
  const target = db.reviews.find((r) => r.id === reviewId);
  if (!target || target.userId !== userId) return false;
  db.reviews = db.reviews.filter((r) => r.id !== reviewId);
  writeLocalDb(db);
  return true;
}

module.exports = {
  sanitizeUser,
  findUserByUsername,
  findUserById,
  listPublicUsers,
  createUser,
  updateUser,
  toggleFollow,
  getActivityFeed,
  getLibrary,
  getLibraryItem,
  addLibraryItem,
  updateLibraryItem,
  toggleFavorite,
  reorderFavorite,
  deleteLibraryItem,
  stepEpisode,
  toggleEpisode,
  markSeason,
  stepSeasonEpisode,
  getLists,
  createList,
  updateList,
  deleteList,
  toggleListItem,
  getDiary,
  addDiaryEntry,
  deleteDiaryEntry,
  getReviews,
  upsertReview,
  toggleReviewLike,
  deleteReview,
};
