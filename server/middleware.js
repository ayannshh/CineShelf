/* ============================================================
   JWT Cookie Auth Middleware
   ============================================================ */

const jwt = require("jsonwebtoken");
const crypto = require("crypto");

// Uses JWT_SECRET from .env (falls back to ephemeral secret only if missing)
const FALLBACK_SECRET = crypto.randomBytes(32).toString("hex");
function getJwtSecret() {
  return (process.env.JWT_SECRET || "").trim() || FALLBACK_SECRET;
}

const COOKIE_NAME = "cineshelf_token";

function signToken(userId) {
  return jwt.sign({ userId }, getJwtSecret(), { expiresIn: "30d" });
}

function setAuthCookie(res, token) {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 30 * 24 * 60 * 60 * 1000,
  });
}

function clearAuthCookie(res) {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
}

function extractToken(req) {
  return req.cookies?.[COOKIE_NAME] || null;
}

function requireAuth(req, res, next) {
  const token = extractToken(req);
  if (!token) {
    return res.status(401).json({ ok: false, error: "Please sign in first." });
  }
  try {
    const payload = jwt.verify(token, getJwtSecret());
    req.userId = payload.userId;
    next();
  } catch {
    clearAuthCookie(res);
    return res.status(401).json({ ok: false, error: "Session expired. Please sign in again." });
  }
}

function optionalAuth(req, _res, next) {
  const token = extractToken(req);
  if (token) {
    try {
      const payload = jwt.verify(token, getJwtSecret());
      req.userId = payload.userId;
    } catch {
      req.userId = null;
    }
  }
  next();
}

module.exports = {
  signToken,
  setAuthCookie,
  clearAuthCookie,
  requireAuth,
  optionalAuth,
};
