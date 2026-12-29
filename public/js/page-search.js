(async function (CS) {
  "use strict";
  const user = await CS.layout.initPage("home");
  if (!user) return;

  const { escapeHtml, renderSkeletons, renderDiscoverCard } = CS.utils;
  const params = new URLSearchParams(window.location.search);
  let q = (params.get("q") || "").trim();
  let type = params.get("type") || "all";

  const trackedMap = new Map();
  (CS.libraryItems || []).forEach((it) => {
    trackedMap.set(it.externalKey, it);
    if (it.imdbId) trackedMap.set(`imdb:${it.imdbId}`, it);
  });

  const inp = document.getElementById("header-search-input");
  if (inp) inp.value = q;

  async function run() {
    document.querySelectorAll("[data-type]").forEach((b) => b.classList.toggle("active", b.dataset.type === type));
    document.getElementById("search-title").textContent = q ? `Results for “${q}”` : "Search Worldwide Cinema";
    document.title = q ? `${q} — Search · CineShelf` : "Search — CineShelf";
    if (!q) {
      document.getElementById("search-meta").textContent = "Type any Hindi, Bengali, English, or global movie/series in the search bar above.";
      document.getElementById("search-grid").innerHTML = "";
      return;
    }
    document.getElementById("search-meta").textContent = "Searching worldwide catalogs...";
    document.getElementById("search-grid").innerHTML = renderSkeletons(10);
    const res = await CS.api.mediaSearch(q, type);
    const items = res.items || [];
    document.getElementById("search-meta").textContent = `${items.length} worldwide ${items.length === 1 ? "result" : "results"} — click any title for details, seasons & reviews`;
    document.getElementById("search-grid").innerHTML = items.length
      ? items.map((m) => renderDiscoverCard(m, trackedMap.get(m.externalKey) || (m.imdbId ? trackedMap.get(`imdb:${m.imdbId}`) : null))).join("")
      : `<div class="empty-state"><h4>No titles found for “${escapeHtml(q)}”</h4><p>Try checking the spelling or switching between All, Movies, and Series.</p></div>`;
  }

  document.querySelectorAll("[data-type]").forEach((btn) => {
    btn.addEventListener("click", () => {
      type = btn.dataset.type;
      const np = new URLSearchParams({ q, type });
      history.replaceState(null, "", `/search?${np.toString()}`);
      run();
    });
  });

  run();
})(window.CineShelf);
