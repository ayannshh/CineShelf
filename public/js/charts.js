(function (CS) {
  "use strict";
  const { escapeHtml } = CS.utils;

  function computeAnalytics(user, items, diary) {
    const yearNow = new Date().getFullYear();
    const goal = Number(user.yearlyGoal) || CS.CONFIG.DEFAULT_YEARLY_GOAL;
    let totalMinutes = 0;
    const genreCounts = new Map();
    const ratingBuckets = [0, 0, 0, 0, 0];
    let completedThisYear = 0;

    items.forEach((it) => {
      if (it.type === "movie" && it.status === "completed") totalMinutes += Number(it.runtime) > 0 ? Number(it.runtime) : 115;
      else if (it.type === "series") totalMinutes += (Number(it.watchedEpisodes) || 0) * (Number(it.runtime) > 0 ? Number(it.runtime) : 45);
      (it.genres || []).forEach((g) => { if (g) genreCounts.set(g, (genreCounts.get(g) || 0) + 1); });
      if (it.userRating > 0) ratingBuckets[Math.min(4, Math.max(0, Math.round(it.userRating) - 1))]++;
      if (it.status === "completed") {
        const s = it.completedAt || it.updatedAt || "";
        if (!s || new Date(s).getFullYear() === yearNow) completedThisYear++;
      }
    });

    const diaryThisYear = (diary || []).filter((d) => String(d.watchedDate || "").startsWith(String(yearNow)));
    const goalDone = Math.max(completedThisYear, diaryThisYear.length);
    return {
      yearNow, goal, goalDone,
      goalPct: Math.min(100, Math.round((goalDone / Math.max(goal, 1)) * 100)),
      hours: Math.round(totalMinutes / 60),
      days: (totalMinutes / 1440).toFixed(1),
      ratingBuckets,
      topGenres: Array.from(genreCounts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5),
    };
  }

  function renderAnalyticsDashboard(user, items, diary) {
    const a = computeAnalytics(user, items, diary);
    const r = 36;
    const c = 2 * Math.PI * r;
    const off = c - (a.goalPct / 100) * c;
    const maxB = Math.max(1, ...a.ratingBuckets);
    const maxG = a.topGenres.length ? a.topGenres[0][1] : 1;

    return `
      <div class="analytics-card">
        <div class="analytics-title">${a.yearNow} Watch Goal</div>
        <div class="goal-ring-wrap">
          <svg class="goal-ring-svg" viewBox="0 0 88 88"><circle class="goal-ring-bg" cx="44" cy="44" r="${r}"></circle><circle class="goal-ring-fg" cx="44" cy="44" r="${r}" stroke-dasharray="${c}" stroke-dashoffset="${off}"></circle><text x="44" y="49" text-anchor="middle" fill="currentColor" font-size="16" font-weight="800" font-family="Outfit,sans-serif">${a.goalPct}%</text></svg>
          <div>
            <div class="goal-big">${a.goalDone} <span style="color:var(--text-muted);font-size:1rem;">/ ${a.goal}</span></div>
            <div class="section-meta">${a.hours}h watched (~${a.days} days)</div>
            <button type="button" class="btn btn-ghost btn-sm" style="margin-top:8px;" data-action="open-edit-profile">Adjust Goal</button>
          </div>
        </div>
      </div>
      <div class="analytics-card">
        <div class="analytics-title">Rating Breakdown (out of 5)</div>
        <div class="rating-bars">${a.ratingBuckets.map((cnt, i) => `<div class="rating-bar-col" title="${cnt} title(s)"><div class="rating-bar-fill" style="height:${Math.max(cnt ? 12 : 4, Math.round((cnt / maxB) * 100))}%;"></div><span class="rating-bar-label">${i + 1}★</span></div>`).join("")}</div>
      </div>
      <div class="analytics-card">
        <div class="analytics-title">Top Genres</div>
        ${a.topGenres.length ? `<div class="genre-bar-list">${a.topGenres.map(([n, cnt]) => `<div class="genre-bar-row"><div class="genre-bar-top"><span>${escapeHtml(n)}</span><span>${cnt}</span></div><div class="genre-bar-track"><div class="genre-bar-fill" style="width:${Math.round((cnt / maxG) * 100)}%"></div></div></div>`).join("")}</div>` : `<p class="section-meta" style="margin:auto 0;">Add movies &amp; series to see your favorite genres.</p>`}
      </div>
    `;
  }

  function loadImg(url) {
    return new Promise((res) => {
      if (!url) return res(null);
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => res(img);
      img.onerror = () => res(null);
      img.src = url;
    });
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  async function drawShareCard(canvas, user, favMovies, favSeries) {
    const ctx = canvas.getContext("2d");
    const W = canvas.width, H = canvas.height;
    ctx.fillStyle = "#08090c";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#ff4757"; ctx.font = "800 26px Outfit, sans-serif"; ctx.fillText("CINESHELF · TOP 5 SHOWCASE", 64, 92);
    ctx.fillStyle = "#f4f5f8"; ctx.font = "800 58px Outfit, sans-serif"; ctx.fillText(user.displayName, 64, 160);
    ctx.fillStyle = "#8a93a8"; ctx.font = "600 26px sans-serif"; ctx.fillText(`@${user.username}`, 64, 202);
    if (user.quote) { ctx.fillStyle = "#f5b942"; ctx.font = "italic 23px sans-serif"; ctx.fillText(`“${user.quote.slice(0, 58)}”`, 64, 250); }

    async function shelf(title, items, sy) {
      ctx.fillStyle = "#eef1f8"; ctx.font = "800 28px Outfit, sans-serif"; ctx.fillText(title, 64, sy);
      const gap = 20, cw = Math.floor((W - 128 - gap * 4) / 5), ch = Math.floor(cw * 1.5), y = sy + 24;
      for (let i = 0; i < 5; i++) {
        const x = 64 + i * (cw + gap), it = items[i];
        ctx.save(); roundRect(ctx, x, y, cw, ch, 8); ctx.clip();
        if (it) {
          const img = await loadImg(it.poster);
          if (img) ctx.drawImage(img, x, y, cw, ch);
          else { ctx.fillStyle = "#171a24"; ctx.fillRect(x, y, cw, ch); }
          const sc = ctx.createLinearGradient(x, y + ch * 0.5, x, y + ch);
          sc.addColorStop(0, "rgba(0,0,0,0)"); sc.addColorStop(1, "rgba(0,0,0,0.9)");
          ctx.fillStyle = sc; ctx.fillRect(x, y, cw, ch);
          ctx.fillStyle = "#ff4757"; ctx.fillRect(x, y, 42, 28);
          ctx.fillStyle = "#fff"; ctx.font = "800 16px Outfit, sans-serif"; ctx.fillText(`#${i + 1}`, x + 10, y + 20);
          ctx.fillStyle = "#fff"; ctx.font = "700 16px Outfit, sans-serif"; ctx.fillText(it.title.slice(0, 16), x + 10, y + ch - 26);
          if (it.userRating) { ctx.fillStyle = "#f5b942"; ctx.font = "700 14px sans-serif"; ctx.fillText(`★ ${it.userRating}/5`, x + 10, y + ch - 9); }
        } else {
          ctx.fillStyle = "#101218"; ctx.fillRect(x, y, cw, ch);
          ctx.strokeStyle = "rgba(255,255,255,0.2)"; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, cw - 2, ch - 2);
          ctx.fillStyle = "#697184"; ctx.font = "700 18px sans-serif"; ctx.fillText(`#${i + 1}`, x + cw / 2 - 12, y + ch / 2 + 6);
        }
        ctx.restore();
      }
      return y + ch;
    }

    const end1 = await shelf("FAVORITE MOVIES", favMovies, 326);
    await shelf("FAVORITE SERIES", favSeries, end1 + 74);
    ctx.fillStyle = "rgba(255,255,255,0.4)"; ctx.font = "600 20px sans-serif"; ctx.fillText("Made with CineShelf", 64, H - 54);
  }

  CS.charts = { computeAnalytics, renderAnalyticsDashboard, drawShareCard };
})(window.CineShelf);
