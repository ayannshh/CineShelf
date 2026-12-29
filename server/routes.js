/* ============================================================
   CineShelf REST API Routes (/api/*)
   ============================================================ */

const express = require("express");
const bcrypt = require("bcryptjs");
const repo = require("./repository");
const media = require("./mediaService");
const { signToken, setAuthCookie, clearAuthCookie, requireAuth, optionalAuth } = require("./middleware");

const router = express.Router();

const AVATAR_COLORS = [
  "linear-gradient(135deg, #6374ff, #9b72ff)",
  "linear-gradient(135deg, #f45f7c, #ff8f70)",
  "linear-gradient(135deg, #27b887, #38bdf8)",
  "linear-gradient(135deg, #f59e0b, #ef4444)",
  "linear-gradient(135deg, #ec4899, #8b5cf6)",
  "linear-gradient(135deg, #14b8a6, #6366f1)",
];

/* ---------------- Auth ---------------- */
router.post("/auth/register", async (req, res) => {
  try {
    const { displayName, username, password, confirmPassword } = req.body || {};
    const cleanName = String(displayName || "").trim();
    const cleanUser = String(username || "").trim().toLowerCase();

    if (!cleanName) return res.status(400).json({ ok: false, error: "Please enter a display name." });
    if (!/^[a-z0-9_]{3,24}$/.test(cleanUser)) {
      return res.status(400).json({ ok: false, error: "Username must be 3–24 chars (letters, numbers, underscores)." });
    }
    if (!password || password.length < 4) return res.status(400).json({ ok: false, error: "Password must be at least 4 characters." });
    if (password !== confirmPassword) return res.status(400).json({ ok: false, error: "Passwords do not match." });
    if (await repo.findUserByUsername(cleanUser)) return res.status(409).json({ ok: false, error: "That username is already taken." });

    const passwordHash = await bcrypt.hash(password, 10);
    const existing = await repo.listPublicUsers();
    const avatarColor = AVATAR_COLORS[existing.length % AVATAR_COLORS.length];
    const user = await repo.createUser({ username: cleanUser, displayName: cleanName, passwordHash, avatarColor });

    setAuthCookie(res, signToken(user.id));
    res.status(201).json({ ok: true, user });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, error: "Could not create account." });
  }
});

router.post("/auth/login", async (req, res) => {
  try {
    const { username, password } = req.body || {};
    const user = await repo.findUserByUsername(username);
    if (!user) return res.status(401).json({ ok: false, error: "No account found with that username." });
    const match = await bcrypt.compare(String(password || ""), user.passwordHash);
    if (!match) return res.status(401).json({ ok: false, error: "Incorrect password." });

    setAuthCookie(res, signToken(user.id));
    res.json({ ok: true, user: repo.sanitizeUser(user) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, error: "Login failed." });
  }
});

router.post("/auth/logout", (_req, res) => {
  clearAuthCookie(res);
  res.json({ ok: true });
});

router.get("/auth/me", optionalAuth, async (req, res) => {
  if (!req.userId) return res.json({ ok: true, user: null });
  const user = await repo.findUserById(req.userId);
  res.json({ ok: true, user: repo.sanitizeUser(user) });
});

router.get("/auth/accounts", async (_req, res) => {
  res.json({ ok: true, accounts: await repo.listPublicUsers() });
});

/* ---------------- Users & Activity ---------------- */
router.patch("/users/me", requireAuth, async (req, res) => {
  const user = await repo.updateUser(req.userId, req.body || {});
  if (!user) return res.status(404).json({ ok: false, error: "User not found." });
  res.json({ ok: true, user });
});

router.post("/users/:id/follow", requireAuth, async (req, res) => {
  const result = await repo.toggleFollow(req.userId, req.params.id);
  if (!result) return res.status(400).json({ ok: false, error: "Cannot follow user." });
  res.json({ ok: true, ...result });
});

router.get("/activity", requireAuth, async (_req, res) => {
  res.json({ ok: true, feed: await repo.getActivityFeed() });
});

/* ---------------- Library & Season Tracking ---------------- */
router.get("/library", requireAuth, async (req, res) => {
  res.json({ ok: true, items: await repo.getLibrary(req.userId) });
});

router.get("/library/:id", requireAuth, async (req, res) => {
  const item = await repo.getLibraryItem(req.userId, req.params.id);
  if (!item) return res.status(404).json({ ok: false, error: "Item not found." });
  res.json({ ok: true, item });
});

router.post("/library", requireAuth, async (req, res) => {
  const result = await repo.addLibraryItem(req.userId, req.body || {});
  res.status(result.alreadyExists ? 200 : 201).json({ ok: true, ...result });
});

router.patch("/library/:id", requireAuth, async (req, res) => {
  const item = await repo.updateLibraryItem(req.userId, req.params.id, req.body || {});
  if (!item) return res.status(404).json({ ok: false, error: "Item not found." });
  res.json({ ok: true, item });
});

router.delete("/library/:id", requireAuth, async (req, res) => {
  const ok = await repo.deleteLibraryItem(req.userId, req.params.id);
  if (!ok) return res.status(404).json({ ok: false, error: "Item not found." });
  res.json({ ok: true });
});

router.post("/library/:id/favorite", requireAuth, async (req, res) => {
  const result = await repo.toggleFavorite(req.userId, req.params.id);
  if (!result.ok) return res.status(result.limitReached ? 409 : 404).json(result);
  res.json(result);
});

router.post("/library/:id/favorite/move", requireAuth, async (req, res) => {
  const ok = await repo.reorderFavorite(req.userId, req.params.id, Number(req.body?.direction) || 0);
  res.json({ ok });
});

router.post("/library/:id/episodes/step", requireAuth, async (req, res) => {
  const item = await repo.stepEpisode(req.userId, req.params.id, Number(req.body?.delta) || 0);
  if (!item) return res.status(404).json({ ok: false, error: "Series not found." });
  res.json({ ok: true, item });
});

router.post("/library/:id/episodes/toggle", requireAuth, async (req, res) => {
  const item = await repo.toggleEpisode(req.userId, req.params.id, Number(req.body?.season), Number(req.body?.number));
  if (!item) return res.status(404).json({ ok: false, error: "Series not found." });
  res.json({ ok: true, item });
});

router.post("/library/:id/seasons/:season/mark", requireAuth, async (req, res) => {
  const item = await repo.markSeason(req.userId, req.params.id, Number(req.params.season), Boolean(req.body?.watched));
  if (!item) return res.status(404).json({ ok: false, error: "Season not found." });
  res.json({ ok: true, item });
});

router.post("/library/:id/seasons/:season/step", requireAuth, async (req, res) => {
  const item = await repo.stepSeasonEpisode(req.userId, req.params.id, Number(req.params.season), Number(req.body?.delta) || 0);
  if (!item) return res.status(404).json({ ok: false, error: "Season not found." });
  res.json({ ok: true, item });
});

/* ---------------- Custom Lists ---------------- */
router.get("/lists", requireAuth, async (req, res) => {
  res.json({ ok: true, lists: await repo.getLists(req.userId) });
});

router.post("/lists", requireAuth, async (req, res) => {
  if (!String(req.body?.name || "").trim()) return res.status(400).json({ ok: false, error: "List name required." });
  res.status(201).json({ ok: true, list: await repo.createList(req.userId, req.body) });
});

router.patch("/lists/:id", requireAuth, async (req, res) => {
  const list = await repo.updateList(req.userId, req.params.id, req.body || {});
  if (!list) return res.status(404).json({ ok: false, error: "List not found." });
  res.json({ ok: true, list });
});

router.delete("/lists/:id", requireAuth, async (req, res) => {
  await repo.deleteList(req.userId, req.params.id);
  res.json({ ok: true });
});

router.post("/lists/:id/items/:itemId", requireAuth, async (req, res) => {
  const result = await repo.toggleListItem(req.userId, req.params.id, req.params.itemId);
  if (!result) return res.status(404).json({ ok: false, error: "List not found." });
  res.json({ ok: true, ...result });
});

/* ---------------- Watch Diary ---------------- */
router.get("/diary", requireAuth, async (req, res) => {
  res.json({ ok: true, diary: await repo.getDiary(req.userId) });
});

router.post("/diary", requireAuth, async (req, res) => {
  res.status(201).json({ ok: true, entry: await repo.addDiaryEntry(req.userId, req.body || {}) });
});

router.delete("/diary/:id", requireAuth, async (req, res) => {
  await repo.deleteDiaryEntry(req.userId, req.params.id);
  res.json({ ok: true });
});

/* ---------------- Community Reviews ---------------- */
router.get("/reviews", async (req, res) => {
  res.json({ ok: true, reviews: await repo.getReviews(String(req.query.key || ""), String(req.query.imdbId || "")) });
});

router.post("/reviews", requireAuth, async (req, res) => {
  const user = await repo.findUserById(req.userId);
  if (!String(req.body?.text || "").trim()) return res.status(400).json({ ok: false, error: "Write a review before posting." });
  const result = await repo.upsertReview(user, req.body);
  res.json({ ok: true, ...result });
});

router.post("/reviews/:id/like", requireAuth, async (req, res) => {
  const result = await repo.toggleReviewLike(req.userId, req.params.id);
  if (!result) return res.status(404).json({ ok: false, error: "Review not found." });
  res.json({ ok: true, ...result });
});

router.delete("/reviews/:id", requireAuth, async (req, res) => {
  const ok = await repo.deleteReview(req.userId, req.params.id);
  if (!ok) return res.status(403).json({ ok: false, error: "Not authorized to delete this review." });
  res.json({ ok: true });
});

/* ---------------- External Worldwide Media Proxy ---------------- */
router.get("/media/home", async (_req, res) => {
  try {
    res.json({ ok: true, ...(await media.getHomeData()) });
  } catch (err) {
    console.error(err);
    res.status(502).json({ ok: false, error: "Could not load home catalog." });
  }
});

router.get("/media/search", async (req, res) => {
  try {
    const items = await media.searchAll(req.query.q || "", req.query.type || "all");
    res.json({ ok: true, items });
  } catch (err) {
    console.error(err);
    res.status(502).json({ ok: false, error: "Search failed." });
  }
});

router.get("/media/suggest", async (req, res) => {
  try {
    res.json({ ok: true, items: await media.quickSuggest(req.query.q || "") });
  } catch {
    res.json({ ok: true, items: [] });
  }
});

router.get("/media/collection", async (req, res) => {
  try {
    const items = await media.getCollection(req.query.kind || "lang", req.query.id || "hindi");
    res.json({ ok: true, items });
  } catch {
    res.json({ ok: true, items: [] });
  }
});

router.get("/media/details", async (req, res) => {
  try {
    const detail = await media.getFullDetails({
      externalKey: req.query.key || "",
      type: req.query.type || "movie",
      sourceId: req.query.id || "",
      imdbId: req.query.imdb || "",
      title: req.query.title || "",
      year: req.query.year || "",
    });
    res.json({ ok: true, detail });
  } catch (err) {
    console.error(err);
    res.status(502).json({ ok: false, error: "Could not load title details." });
  }
});

module.exports = router;
