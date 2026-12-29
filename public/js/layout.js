/* ============================================================
   Shared Layout, Header, Auto-Suggest, Cmd+K, Auth Guard,
   Confirm Modal & Theme for Every Separate Page
   ============================================================ */

(function (CS) {
  "use strict";
  const { escapeHtml, getInitials, debounce, detailUrl, showToast, runPendingConfirm } = CS.utils;

  let suggestItems = [];
  let suggestIdx = -1;
  let suggestReq = 0;
  let cmdkItems = [];
  let cmdkIdx = 0;

  function applyTheme() {
    const saved = localStorage.getItem("cineshelf_theme_v1") || "dark";
    document.documentElement.setAttribute("data-theme", saved);
  }

  async function initPage(activeNav) {
    applyTheme();
    const res = await CS.api.me();
    if (!res.user) {
      window.location.href = "/login";
      return null;
    }
    const user = res.user;
    CS.currentUser = user;

    // Populate Library badge count
    const libRes = await CS.api.library();
    CS.libraryItems = libRes.ok ? libRes.items : [];
    const libCount = CS.libraryItems.length;

    const headerMount = document.getElementById("site-header");
    if (headerMount) {
      headerMount.innerHTML = `
        <header class="app-header">
          <div class="header-inner">
            <a href="/" class="brand-lockup brand-btn" style="text-decoration:none;color:inherit;">
              <div class="brand-mark"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="4" width="20" height="16" rx="3"/><path d="M2 9h20M7 4v5M17 4v5"/><polygon points="10,12 15.5,14.75 10,17.5" fill="currentColor" stroke="none"/></svg></div>
              <span class="brand-name">CineShelf</span>
            </a>

            <nav class="main-nav" aria-label="Primary navigation">
              <a href="/" class="nav-link ${activeNav === "home" ? "active" : ""}" style="text-decoration:none;">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
                <span>Home</span>
              </a>
              <a href="/library" class="nav-link ${activeNav === "library" ? "active" : ""}" style="text-decoration:none;">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>
                <span>Library</span>
                <span id="nav-library-count" class="nav-badge">${libCount}</span>
              </a>
              <a href="/profile" class="nav-link ${activeNav === "profile" ? "active" : ""}" style="text-decoration:none;">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                <span>Profile</span>
              </a>
            </nav>

            <div class="search-suggest-wrap">
              <form id="header-search-form" class="header-search" role="search">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
                <input id="header-search-input" type="search" placeholder="Search any movie or series..." autocomplete="off" />
                <button type="button" id="cmdk-trigger-btn" class="kbd-hint" title="Quick search (Cmd/Ctrl + K)">⌘K</button>
              </form>
              <div id="header-suggest-dropdown" class="suggest-dropdown hidden" role="listbox"></div>
            </div>

            <div class="header-actions">
              <button type="button" id="theme-toggle-btn" class="icon-btn" aria-label="Switch theme">
                <svg class="icon-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2m-7.07-14.93 1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2m-14.93 7.07 1.41-1.41m11.32-11.32 1.41-1.41"/></svg>
                <svg class="icon-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>
              </button>
              <div class="user-menu-wrap">
                <button type="button" id="user-menu-btn" class="user-pill">
                  <span class="avatar-circle avatar-sm" style="background:${escapeHtml(user.avatarColor)}">${escapeHtml(getInitials(user.displayName))}</span>
                  <span class="user-pill-name">${escapeHtml(user.displayName)}</span>
                </button>
                <div id="user-dropdown" class="dropdown-menu hidden">
                  <div class="dropdown-header">
                    <div class="dropdown-name">${escapeHtml(user.displayName)}</div>
                    <div class="dropdown-handle">@${escapeHtml(user.username)}</div>
                  </div>
                  <a href="/profile" class="dropdown-item" style="display:block;text-decoration:none;">My Profile &amp; Favorites</a>
                  <a href="/library?tab=lists" class="dropdown-item" style="display:block;text-decoration:none;">My Lists</a>
                  <a href="/library?tab=diary" class="dropdown-item" style="display:block;text-decoration:none;">Watch Diary</a>
                  <div class="dropdown-divider"></div>
                  <button type="button" class="dropdown-item text-danger" id="logout-btn">Sign Out / Switch Account</button>
                </div>
              </div>
            </div>
          </div>
        </header>
      `;
    }

    // Mobile Nav + Shared Modals (Cmd+K, Confirm, Toast)
    const shellExtras = document.createElement("div");
    shellExtras.innerHTML = `
      <nav class="mobile-nav">
        <a href="/" class="mobile-nav-btn ${activeNav === "home" ? "active" : ""}" style="text-decoration:none;"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg><span>Home</span></a>
        <a href="/library" class="mobile-nav-btn ${activeNav === "library" ? "active" : ""}" style="text-decoration:none;"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg><span>Library</span></a>
        <a href="/profile" class="mobile-nav-btn ${activeNav === "profile" ? "active" : ""}" style="text-decoration:none;"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg><span>Profile</span></a>
      </nav>

      <div id="cmdk-modal" class="modal-backdrop hidden">
        <div class="cmdk-card">
          <div class="cmdk-input-wrap">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
            <input id="cmdk-input" type="search" placeholder="Jump to any movie or series... (↑↓ Enter)" autocomplete="off" />
            <button type="button" class="kbd-hint" data-close-modal="cmdk-modal">ESC</button>
          </div>
          <div id="cmdk-results" class="cmdk-results"></div>
        </div>
      </div>

      <div id="confirm-modal" class="modal-backdrop hidden" role="alertdialog" aria-modal="true">
        <div class="modal-card modal-sm confirm-card">
          <div class="confirm-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg></div>
          <h3 id="confirm-modal-title" class="modal-title" style="text-align:center;">Remove title?</h3>
          <p id="confirm-modal-message" class="modal-subtitle" style="text-align:center;margin-bottom:20px;"></p>
          <div class="confirm-actions">
            <button type="button" class="btn btn-secondary" data-close-modal="confirm-modal">Cancel</button>
            <button type="button" id="confirm-yes-btn" class="btn btn-danger-solid">Yes, Delete</button>
          </div>
        </div>
      </div>
      <div id="toast-container" class="toast-container"></div>
    `;
    document.body.appendChild(shellExtras);

    bindLayoutEvents();
    return user;
  }

  function renderSuggest(drop, items, q, activeIdx = -1, loading = false) {
    if (loading) {
      drop.innerHTML = `<div class="section-meta" style="padding:12px 14px;">Searching titles starting with “${escapeHtml(q)}”...</div>`;
      return;
    }
    if (!items.length) {
      drop.innerHTML = `<div class="section-meta" style="padding:12px 14px;">No quick matches for “${escapeHtml(q)}”. Press Enter for full search.</div>`;
      return;
    }
    drop.innerHTML =
      items.map((it, idx) => `
        <a href="${detailUrl(it)}" class="suggest-item ${idx === activeIdx ? "active" : ""}" style="text-decoration:none;">
          ${it.poster ? `<img class="suggest-thumb" src="${escapeHtml(it.poster)}" alt="" />` : `<div class="suggest-thumb"></div>`}
          <div class="suggest-info">
            <div class="suggest-title">${escapeHtml(it.title)}</div>
            <div class="suggest-meta">${[it.year, it.externalRating ? `★ ${it.externalRating}` : ""].filter(Boolean).join(" · ") || "World Title"}</div>
          </div>
          <span class="suggest-type ${it.type === "series" ? "series" : "movie"}">${it.type === "series" ? "Series" : "Movie"}</span>
        </a>
      `).join("") +
      `<a href="/search?q=${encodeURIComponent(q)}" class="suggest-footer" style="display:block;text-decoration:none;">See all results for “${escapeHtml(q)}” →</a>`;
  }

  function renderCmdk(items, idx) {
    const el = document.getElementById("cmdk-results");
    if (!el) return;
    if (!items.length) { el.innerHTML = `<p class="section-meta" style="padding:18px;text-align:center;">Type a movie or series name...</p>`; return; }
    el.innerHTML = items.map((it, i) => `
      <a href="${detailUrl(it)}" class="cmdk-item ${i === idx ? "active" : ""}" style="text-decoration:none;">
        ${it.poster ? `<img class="cmdk-thumb" src="${escapeHtml(it.poster)}" alt="" />` : `<div class="cmdk-thumb"></div>`}
        <div><div class="cmdk-title">${escapeHtml(it.title)}</div><div class="cmdk-meta">${it.type === "series" ? "Series" : "Movie"}${it.year ? ` · ${escapeHtml(it.year)}` : ""}</div></div>
      </a>
    `).join("");
  }

  function bindLayoutEvents() {
    document.getElementById("theme-toggle-btn")?.addEventListener("click", () => {
      const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      localStorage.setItem("cineshelf_theme_v1", next);
      document.documentElement.setAttribute("data-theme", next);
    });

    document.getElementById("user-menu-btn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      document.getElementById("user-dropdown")?.classList.toggle("hidden");
    });

    document.getElementById("logout-btn")?.addEventListener("click", async () => {
      await CS.api.logout();
      window.location.href = "/login";
    });

    document.getElementById("confirm-yes-btn")?.addEventListener("click", runPendingConfirm);

    // Header search + live auto-suggest
    const form = document.getElementById("header-search-form");
    const input = document.getElementById("header-search-input");
    const drop = document.getElementById("header-suggest-dropdown");

    const doSuggest = debounce(async (val) => {
      const q = val.trim();
      if (!q) { drop.classList.add("hidden"); suggestItems = []; return; }
      const id = ++suggestReq;
      drop.classList.remove("hidden");
      renderSuggest(drop, [], q, -1, true);
      const res = await CS.api.mediaSuggest(q);
      if (id !== suggestReq) return;
      suggestItems = res.items || [];
      suggestIdx = -1;
      renderSuggest(drop, suggestItems, q, -1, false);
    }, 180);

    form?.addEventListener("submit", (e) => {
      e.preventDefault();
      const q = input.value.trim();
      if (q) window.location.href = `/search?q=${encodeURIComponent(q)}`;
    });
    input?.addEventListener("input", (e) => doSuggest(e.target.value));
    input?.addEventListener("keydown", (e) => {
      if (drop.classList.contains("hidden") || !suggestItems.length) return;
      if (e.key === "ArrowDown") { e.preventDefault(); suggestIdx = (suggestIdx + 1) % suggestItems.length; renderSuggest(drop, suggestItems, input.value.trim(), suggestIdx); }
      else if (e.key === "ArrowUp") { e.preventDefault(); suggestIdx = (suggestIdx - 1 + suggestItems.length) % suggestItems.length; renderSuggest(drop, suggestItems, input.value.trim(), suggestIdx); }
      else if (e.key === "Enter" && suggestIdx >= 0) { e.preventDefault(); window.location.href = detailUrl(suggestItems[suggestIdx]); }
      else if (e.key === "Escape") drop.classList.add("hidden");
    });

    // Cmd+K Palette
    const openCmdk = () => {
      const m = document.getElementById("cmdk-modal");
      m.classList.remove("hidden");
      document.body.style.overflow = "hidden";
      const inp = document.getElementById("cmdk-input");
      inp.value = "";
      cmdkItems = [];
      renderCmdk([], 0);
      setTimeout(() => inp.focus(), 30);
    };
    document.getElementById("cmdk-trigger-btn")?.addEventListener("click", openCmdk);
    const runCmdk = debounce(async (val) => {
      const res = await CS.api.mediaSuggest(val.trim());
      cmdkItems = res.items || [];
      cmdkIdx = 0;
      renderCmdk(cmdkItems, cmdkIdx);
    }, 180);
    document.getElementById("cmdk-input")?.addEventListener("input", (e) => runCmdk(e.target.value));
    document.getElementById("cmdk-input")?.addEventListener("keydown", (e) => {
      if (!cmdkItems.length) return;
      if (e.key === "ArrowDown") { e.preventDefault(); cmdkIdx = (cmdkIdx + 1) % cmdkItems.length; renderCmdk(cmdkItems, cmdkIdx); }
      else if (e.key === "ArrowUp") { e.preventDefault(); cmdkIdx = (cmdkIdx - 1 + cmdkItems.length) % cmdkItems.length; renderCmdk(cmdkItems, cmdkIdx); }
      else if (e.key === "Enter") { e.preventDefault(); window.location.href = detailUrl(cmdkItems[cmdkIdx]); }
    });

    document.addEventListener("click", (e) => {
      if (!e.target.closest(".user-menu-wrap")) document.getElementById("user-dropdown")?.classList.add("hidden");
      if (!e.target.closest(".search-suggest-wrap")) drop?.classList.add("hidden");
      const closeBtn = e.target.closest("[data-close-modal]");
      if (closeBtn) {
        document.getElementById(closeBtn.dataset.closeModal)?.classList.add("hidden");
        document.body.style.overflow = "";
      }
      if (e.target.classList.contains("modal-backdrop")) {
        e.target.classList.add("hidden");
        document.body.style.overflow = "";
      }
      // Universal Quick Add-to-Library button handler on discover/search/similar cards
      const addBtn = e.target.closest('[data-action="add-media"]');
      if (addBtn && addBtn.dataset.media) {
        e.preventDefault();
        addBtn.disabled = true;
        addBtn.textContent = "Adding...";
        const media = JSON.parse(addBtn.dataset.media);
        CS.api.addToLibrary(media).then((res) => {
          if (res.ok) {
            showToast(res.alreadyExists ? `“${media.title}” is already in your library.` : `Added “${media.title}” to your library!`, "success");
            addBtn.outerHTML = `<a href="${detailUrl(media)}" class="btn btn-secondary btn-sm btn-block" style="text-decoration:none;">✓ Tracked · Open</a>`;
            const badge = document.getElementById("nav-library-count");
            if (badge && !res.alreadyExists) badge.textContent = Number(badge.textContent || 0) + 1;
          } else {
            addBtn.disabled = false;
            addBtn.textContent = "+ Add to List";
            showToast(res.error || "Could not add.", "error");
          }
        });
      }
    });

    document.addEventListener("keydown", (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); openCmdk(); }
      else if (e.key === "Escape") {
        document.querySelectorAll(".modal-backdrop:not(.hidden)").forEach((m) => m.classList.add("hidden"));
        document.body.style.overflow = "";
      }
    });
  }

  function updateNavCount(n) {
    const b = document.getElementById("nav-library-count");
    if (b) b.textContent = n;
  }

  CS.layout = { initPage, applyTheme, updateNavCount };
})(window.CineShelf);
