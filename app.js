/* ============================================================
   CineShelf — Express + MongoDB Multi-Page Backend Entry Point
   Run: npm install && npm start
   ============================================================ */

require("dotenv").config();

const path = require("path");
const express = require("express");
const cookieParser = require("cookie-parser");
const { connectDatabase, getDbMode } = require("./server/db");
const apiRoutes = require("./server/routes");

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, "public");

// Middleware
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// API Routes
app.use("/api", apiRoutes);

// Health check
app.get("/health", (_req, res) => {
  res.json({ ok: true, db: getDbMode(), timestamp: new Date().toISOString() });
});

// Clean multi-page HTML routes
const PAGE_ROUTES = {
  "/": "index.html",
  "/home": "index.html",
  "/login": "login.html",
  "/search": "search.html",
  "/detail": "detail.html",
  "/library": "library.html",
  "/profile": "profile.html",
};

Object.entries(PAGE_ROUTES).forEach(([routePath, fileName]) => {
  app.get(routePath, (_req, res) => {
    res.sendFile(path.join(PUBLIC_DIR, fileName));
  });
});

// Serve static assets (css, js, direct .html files)
app.use(express.static(PUBLIC_DIR));

// Fallback for unknown routes
app.use((req, res) => {
  if (req.path.startsWith("/api/")) {
    return res.status(404).json({ ok: false, error: "API route not found" });
  }
  return res.status(404).sendFile(path.join(PUBLIC_DIR, "index.html"));
});

// Global error handler
app.use((err, _req, res, _next) => {
  console.error("[Server Error]", err);
  res.status(500).json({ ok: false, error: "Internal server error" });
});

async function start() {
  await connectDatabase();
  app.listen(PORT, () => {
    console.log(`\n  CineShelf running at http://localhost:${PORT}`);
    console.log(`  Database mode: ${getDbMode()}`);
    console.log(`  Press Ctrl+C to stop.\n`);
  });
}

start();
