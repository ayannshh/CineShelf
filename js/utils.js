/* ============================================================
   CineShelf Utilities — Escaping, Crypto Hashing, Formatters, Toast
   ============================================================ */

(function (CS) {
  "use strict";

  function escapeHtml(value) {
    if (value === null || value === undefined) return "";
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function stripHtml(html) {
    if (!html) return "";
    const tmp = document.createElement("div");
    tmp.innerHTML = String(html);
    return (tmp.textContent || tmp.innerText || "").trim();
  }

  function sanitizeUrl(url) {
    if (!url) return "";
    const trimmed = String(url).trim();
    if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
      return trimmed.replace(/^http:\/\//i, "https://");
    }
    return "";
  }

  function createId(prefix = "id") {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function createSalt() {
    if (window.crypto && window.crypto.getRandomValues) {
      const arr = new Uint8Array(16);
      window.crypto.getRandomValues(arr);
      return Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
    }
    return `${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
  }

  async function hashPassword(password, salt) {
    const input = `${salt}:${password}`;
    if (window.crypto && window.crypto.subtle) {
      const enc = new TextEncoder().encode(input);
      const buf = await window.crypto.subtle.digest("SHA-256", enc);
      return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
    }
    // Fallback hash for non-secure contexts
    let h1 = 0xdeadbeef ^ input.length;
    let h2 = 0x41c6ce57 ^ input.length;
    for (let i = 0; i < input.length; i++) {
      const ch = input.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
  }

  function formatDate(isoString) {
    if (!isoString) return "";
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString(undefined, { month: "short", year: "numeric" });
  }

  function formatRuntime(minutes) {
    const m = Math.round(Number(minutes) || 0);
    if (!m || m <= 0) return "";
    const hrs = Math.floor(m / 60);
    const rem = m % 60;
    if (!hrs) return `${rem}m`;
    return rem ? `${hrs}h ${rem}m` : `${hrs}h`;
  }

  function formatTotalDuration(totalMinutes) {
    const m = Math.round(Number(totalMinutes) || 0);
    if (!m || m <= 0) return "";
    const days = Math.floor(m / 1440);
    const remAfterDays = m % 1440;
    const hrs = Math.floor(remAfterDays / 60);
    const mins = remAfterDays % 60;

    const parts = [];
    if (days > 0) parts.push(`${days} ${days === 1 ? "day" : "days"}`);
    if (hrs > 0) parts.push(`${hrs} ${hrs === 1 ? "hr" : "hrs"}`);
    if (days === 0 && mins > 0) parts.push(`${mins} min`);
    if (days > 0 && hrs === 0 && mins > 0) parts.push(`${mins} min`);
    return parts.join(" ");
  }

  function getInitials(name) {
    const clean = (name || "U").trim();
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return clean.slice(0, 2).toUpperCase();
  }

  function showToast(message, type = "info", duration = 3200) {
    const container = document.getElementById("toast-container");
    if (!container) return;

    const el = document.createElement("div");
    el.className = `toast ${type}`;
    el.innerHTML = `<span class="toast-dot"></span><span>${escapeHtml(message)}</span>`;
    container.appendChild(el);

    setTimeout(() => {
      el.classList.add("leaving");
      setTimeout(() => el.remove(), 240);
    }, duration);
  }

  function normalizeTitle(str) {
    return String(str || "")
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function computeRelevanceScore(item, query) {
    const q = normalizeTitle(query);
    const t = normalizeTitle(item.title);
    if (!q) return item.popularity || 0;
    let score = 0;
    if (t === q) score += 1000;
    else if (t.startsWith(q)) score += 600;
    else if (t.includes(q)) score += 350;
    else {
      const words = q.split(" ").filter(Boolean);
      const matches = words.filter((w) => t.includes(w)).length;
      score += (matches / Math.max(words.length, 1)) * 220;
    }
    if (item.poster) score += 45;
    if (item.externalRating) score += Number(item.externalRating) * 8;
    if (item.popularity) score += Math.min(item.popularity, 100) * 0.4;
    return score;
  }

  function debounce(fn, delay = 220) {
    let timer;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), delay);
    };
  }

  CS.utils = {
    escapeHtml,
    stripHtml,
    sanitizeUrl,
    createId,
    createSalt,
    hashPassword,
    formatDate,
    formatRuntime,
    formatTotalDuration,
    getInitials,
    showToast,
    normalizeTitle,
    computeRelevanceScore,
    debounce,
  };
})(window.CineShelf);
