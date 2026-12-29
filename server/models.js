/* ============================================================
   Mongoose Models for MongoDB Mode
   ============================================================ */

const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, unique: true, lowercase: true, trim: true },
    displayName: { type: String, required: true, trim: true, maxlength: 32 },
    passwordHash: { type: String, required: true },
    bio: { type: String, default: "", maxlength: 160 },
    quote: { type: String, default: "", maxlength: 120 },
    bannerUrl: { type: String, default: "" },
    yearlyGoal: { type: Number, default: 50, min: 1, max: 500 },
    following: { type: [String], default: [] },
    avatarColor: { type: String, default: "linear-gradient(135deg, #ff4757, #9b72ff)" },
  },
  { timestamps: true }
);

const seasonSummarySchema = new mongoose.Schema(
  {
    season: { type: Number, required: true },
    total: { type: Number, required: true },
  },
  { _id: false }
);

const libraryItemSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    externalKey: { type: String, required: true },
    imdbId: { type: String, default: "", index: true },
    source: { type: String, default: "cinemeta" },
    sourceId: { type: String, default: "" },
    type: { type: String, enum: ["movie", "series"], default: "movie" },
    title: { type: String, required: true },
    year: { type: String, default: "" },
    poster: { type: String, default: "" },
    backdrop: { type: String, default: "" },
    genres: { type: [String], default: [] },
    summary: { type: String, default: "" },
    runtime: { type: Number, default: 0 },
    totalMinutes: { type: Number, default: 0 },
    externalRating: { type: Number, default: null },
    showStatus: { type: String, default: "" },
    nextEpisodeDate: { type: String, default: "" },
    nextEpisodeLabel: { type: String, default: "" },
    cast: { type: [String], default: [] },
    director: { type: [String], default: [] },
    country: { type: String, default: "" },
    awards: { type: String, default: "" },
    trailerUrl: { type: String, default: "" },
    totalEpisodes: { type: Number, default: 0 },
    seasonsSummary: { type: [seasonSummarySchema], default: [] },
    watchedEpKeys: { type: [String], default: [] },
    watchedEpisodes: { type: Number, default: 0 },
    status: { type: String, enum: ["watching", "completed", "plan", "on_hold", "dropped"], default: "plan" },
    userRating: { type: Number, default: 0, min: 0, max: 5 },
    isFavorite: { type: Boolean, default: false },
    favoriteOrder: { type: Number, default: null },
    notes: { type: String, default: "", maxlength: 500 },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true }
);
libraryItemSchema.index({ userId: 1, externalKey: 1 }, { unique: true });

const customListSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    name: { type: String, required: true, maxlength: 48 },
    description: { type: String, default: "", maxlength: 140 },
    itemIds: { type: [String], default: [] },
  },
  { timestamps: true }
);

const diaryEntrySchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    itemId: { type: String, default: "" },
    externalKey: { type: String, required: true },
    imdbId: { type: String, default: "" },
    title: { type: String, required: true },
    seasonLabel: { type: String, default: "" },
    type: { type: String, enum: ["movie", "series"], default: "movie" },
    poster: { type: String, default: "" },
    rating: { type: Number, default: 0 },
    watchedDate: { type: String, required: true },
    rewatch: { type: Boolean, default: false },
    note: { type: String, default: "", maxlength: 260 },
  },
  { timestamps: true }
);

const reviewSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    authorName: { type: String, required: true },
    authorUsername: { type: String, required: true },
    avatarColor: { type: String, default: "" },
    externalKey: { type: String, required: true, index: true },
    imdbId: { type: String, default: "", index: true },
    rating: { type: Number, default: 0, min: 0, max: 5 },
    text: { type: String, required: true, maxlength: 1200 },
    spoiler: { type: Boolean, default: false },
    likes: { type: [String], default: [] },
  },
  { timestamps: true }
);

const activitySchema = new mongoose.Schema(
  {
    userId: { type: String, required: true },
    username: { type: String, required: true },
    displayName: { type: String, required: true },
    avatarColor: { type: String, default: "" },
    text: { type: String, required: true },
    externalKey: { type: String, default: "" },
    imdbId: { type: String, default: "" },
  },
  { timestamps: true }
);

module.exports = {
  User: mongoose.models.User || mongoose.model("User", userSchema),
  LibraryItem: mongoose.models.LibraryItem || mongoose.model("LibraryItem", libraryItemSchema),
  CustomList: mongoose.models.CustomList || mongoose.model("CustomList", customListSchema),
  DiaryEntry: mongoose.models.DiaryEntry || mongoose.model("DiaryEntry", diaryEntrySchema),
  Review: mongoose.models.Review || mongoose.model("Review", reviewSchema),
  Activity: mongoose.models.Activity || mongoose.model("Activity", activitySchema),
};
