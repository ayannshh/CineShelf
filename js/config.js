/* ============================================================
   CineShelf Configuration & Constants
   ============================================================ */

window.CineShelf = window.CineShelf || {};

window.CineShelf.CONFIG = {
  APP_NAME: "CineShelf",
  MAX_FAV_MOVIES: 5,
  MAX_FAV_SERIES: 5,
  DEFAULT_YEARLY_GOAL: 50,

  STORAGE_KEYS: {
    USERS: "cineshelf_users_v1",
    SESSION: "cineshelf_session_v1",
    DATA_PREFIX: "cineshelf_data_v1_",
    REVIEWS: "cineshelf_reviews_v1",
    ACTIVITY: "cineshelf_activity_v1",
    THEME: "cineshelf_theme_v1",
  },

  AVATAR_COLORS: [
    "linear-gradient(135deg, #6374ff, #9b72ff)",
    "linear-gradient(135deg, #f45f7c, #ff8f70)",
    "linear-gradient(135deg, #27b887, #38bdf8)",
    "linear-gradient(135deg, #f59e0b, #ef4444)",
    "linear-gradient(135deg, #ec4899, #8b5cf6)",
    "linear-gradient(135deg, #14b8a6, #6366f1)",
    "linear-gradient(135deg, #64748b, #334155)",
    "linear-gradient(135deg, #eab308, #16a34a)",
  ],

  STATUS_LABELS: {
    watching: "Watching",
    completed: "Completed",
    plan: "Plan to Watch",
    on_hold: "On Hold",
    dropped: "Dropped",
  },

  LANGUAGE_SHELVES: [
    {
      id: "hindi",
      label: "Hindi",
      queries: ["3 Idiots", "Dangal", "Tumbbad", "Gangs of Wasseypur", "Drishyam", "Mirzapur", "Sacred Games", "Jawan", "Lagaan", "Andhadhun"],
    },
    {
      id: "bengali",
      label: "Bengali",
      queries: ["Pather Panchali", "Charulata", "Baishe Srabon", "Feluda", "Sonar Kella", "Apur Sansar", "Byomkesh", "Autograph", "Chokher Bali", "Kahaani"],
    },
    {
      id: "korean",
      label: "Korean",
      queries: ["Parasite", "Oldboy", "Train to Busan", "Squid Game", "Crash Landing on You", "All of Us Are Dead", "Memories of Murder", "Kingdom", "Vincenzo"],
    },
    {
      id: "anime",
      label: "Anime",
      queries: ["Spirited Away", "Attack on Titan", "Death Note", "Your Name", "Demon Slayer", "One Piece", "Jujutsu Kaisen", "Arcane", "Naruto"],
    },
    {
      id: "south",
      label: "Tamil / Malayalam",
      queries: ["RRR", "Kumbalangi Nights", "Vikram", "Kaithi", "Premam", "Manjummel Boys", "Jai Bhim", "Kantara", "Super Deluxe"],
    },
    {
      id: "hollywood",
      label: "Hollywood",
      queries: ["Inception", "Interstellar", "The Dark Knight", "Oppenheimer", "Dune", "Breaking Bad", "Stranger Things", "Fight Club", "The Godfather"],
    },
  ],

  MOOD_SHELVES: [
    { id: "thriller", label: "Thriller", genre: "Thriller", queries: ["Money Heist", "Se7en", "Gone Girl", "Shutter Island", "Drishyam", "Prisoners", "Dark", "Mindhunter"] },
    { id: "scifi", label: "Sci-Fi", genre: "Sci-Fi", queries: ["Interstellar", "Inception", "Blade Runner 2049", "Arrival", "The Matrix", "Dune", "Severance", "Black Mirror"] },
    { id: "crime", label: "Crime", genre: "Crime", queries: ["Breaking Bad", "The Godfather", "Goodfellas", "Peaky Blinders", "Narcos", "Mirzapur", "Better Call Saul", "Zodiac"] },
    { id: "comedy", label: "Comedy & Feel-Good", genre: "Comedy", queries: ["3 Idiots", "Ted Lasso", "The Bear", "Forrest Gump", "Little Miss Sunshine", "Zindagi Na Milegi Dobara", "La La Land"] },
    { id: "horror", label: "Horror", genre: "Horror", queries: ["Tumbbad", "Hereditary", "The Conjuring", "Get Out", "A Quiet Place", "Midnight Mass", "The Haunting of Hill House"] },
    { id: "romance", label: "Romance", genre: "Romance", queries: ["Your Name", "Past Lives", "Before Sunrise", "Eternal Sunshine", "Barfi!", "Jab We Met", "Normal People"] },
    { id: "action", label: "Action", genre: "Action", queries: ["The Dark Knight", "John Wick", "Mad Max: Fury Road", "Vikram", "RRR", "Pathaan", "Top Gun: Maverick"] },
  ],

  CINEMA_JOURNAL_TOPICS: [
    { wikiTitle: "Satyajit Ray", category: "Bengali Master" },
    { wikiTitle: "Pather Panchali", category: "World Classic" },
    { wikiTitle: "Parallel cinema (India)", category: "Film Movement" },
    { wikiTitle: "Bong Joon-ho", category: "Global Auteur" },
    { wikiTitle: "Studio Ghibli", category: "Animation" },
    { wikiTitle: "Cinema of West Bengal", category: "Regional Cinema" },
  ],
};
