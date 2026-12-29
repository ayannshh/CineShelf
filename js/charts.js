/* ============================================================
   CineShelf Analytics Charts & Shareable Top-5 Canvas Card
   ============================================================ */

(function (CS) {
  "use strict";

  const { escapeHtml } = CS.utils;

  /* ---------------- Compute Time Watched & Stats ---------------- */
  function computeAnalytics(user, items, diary) {
    const yearNow = new Date().getFullYear();
    const goal = Number(user.yearlyGoal) || CS.CONFIG.DEFAULT_YEARLY_GOAL;

    let totalMinutes = 0;
    const genreCounts = new Map();
    const ratingBuckets = [0, 0, 0, 0, 0]; // 1, 2, 3, 4, 5 (half-stars grouped into ceiling or closest)
    let completedThisYear = 0;

    items.forEach((it) => {
      if (it.type === "movie" && it.status === "completed") {
        totalMinutes += Number(it.runtime) > 0 ? Number(it.runtime) : 115;
      } else if (it.type === "series") {
        const epLen = Number(it.runtime) > 0 ? Number(it.runtime) : 45;
        totalMinutes += (Number(it.watchedEpisodes) || 0) * epLen;
      }

      (it.genres || []).forEach((g) => {
        if (g) genreCounts.set(g, (genreCounts.get(g) || 0) + 1);
      });

      if (it.userRating > 0) {
        const idx = Math.min(4, Math.max(0, Math.round(it.userRating) - 1));
        ratingBuckets[idx]++;
      }

      if (it.status === "completed") {
        const stamp = it.completedAt || it.updatedAt || "";
        if (!stamp || new Date(stamp).getFullYear() === yearNow) completedThisYear++;
      }
    });

    // Also include diary rewatches logged this year
    const diaryThisYear = (diary || []).filter((d) => String(d.watchedDate || "").startsWith(String(yearNow)));
    const goalDone = Math.max(completedThisYear, diaryThisYear.length);
    const goalPct = Math.min(100, Math.round((goalDone / Math.max(goal, 1)) * 100));

    const hours = Math.round(totalMinutes / 60);
    const days = (totalMinutes / 1440).toFixed(1);

    const topGenres = Array.from(genreCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    return { yearNow, goal, goalDone, goalPct, hours, days, ratingBuckets, topGenres };
  }

  /* ---------------- Render SVG Analytics Grid ---------------- */
  function renderAnalyticsDashboard(user, items, diary) {
    const a = computeAnalytics(user, items, diary);
    const radius = 36;
    const circ = 2 * Math.PI * radius;
    const offset = circ - (a.goalPct / 100) * circ;

    const maxBucket = Math.max(1, ...a.ratingBuckets);
    const maxGenre = a.topGenres.length ? a.topGenres[0][1] : 1;

    return `
      <div class="analytics-card">
        <div class="analytics-title">${a.yearNow} Watch Goal</div>
        <div class="goal-ring-wrap">
          <svg class="goal-ring-svg" viewBox="0 0 88 88" aria-label="${a.goalPct}% of yearly goal">
            <circle class="goal-ring-bg" cx="44" cy="44" r="${radius}"></circle>
            <circle class="goal-ring-fg" cx="44" cy="44" r="${radius}" stroke-dasharray="${circ}" stroke-dashoffset="${offset}"></circle>
            <text x="44" y="49" text-anchor="middle" fill="currentColor" font-size="16" font-weight="800" font-family="Outfit,sans-serif">${a.goalPct}%</text>
          </svg>
          <div>
            <div class="goal-big">${a.goalDone} <span style="color:var(--text-muted);font-size:1rem;">/ ${a.goal}</span></div>
            <div class="section-meta">${a.hours}h watched (~${a.days} days)</div>
            <button type="button" class="btn btn-ghost btn-sm" style="margin-top:8px;" data-action="open-edit-profile">Adjust Goal</button>
          </div>
        </div>
      </div>

      <div class="analytics-card">
        <div class="analytics-title">Rating Breakdown (out of 5)</div>
        <div class="rating-bars">
          ${a.ratingBuckets
            .map((cnt, i) => {
              const h = Math.round((cnt / maxBucket) * 100);
              return `
                <div class="rating-bar-col" title="${cnt} title(s)">
                  <div class="rating-bar-fill" style="height:${Math.max(cnt ? 12 : 4, h)}%;"></div>
                  <span class="rating-bar-label">${i + 1}★</span>
                </div>
              `;
            })
            .join("")}
        </div>
      </div>

      <div class="analytics-card">
        <div class="analytics-title">Top Genres</div>
        ${
          a.topGenres.length
            ? `<div class="genre-bar-list">
                ${a.topGenres
                  .map(
                    ([name, count]) => `
                    <div class="genre-bar-row">
                      <div class="genre-bar-top"><span>${escapeHtml(name)}</span><span>${count}</span></div>
                      <div class="genre-bar-track"><div class="genre-bar-fill" style="width:${Math.round((count / maxGenre) * 100)}%"></div></div>
                    </div>
                  `
                  )
                  .join("")}
              </div>`
            : `<p class="section-meta" style="margin:auto 0;">Add movies &amp; series to see your favorite genres.</p>`
        }
      </div>
    `;
  }

  /* ---------------- Canvas Shareable Top-5 Poster Card ---------------- */
  function loadImageCors(url) {
    return new Promise((resolve) => {
      if (!url) return resolve(null);
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = url;
    });
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  async function drawShareCard(canvas, user, favMovies, favSeries) {
    const ctx = canvas.getContext("2d");
    const W = canvas.width;
    const H = canvas.height;

    // Background gradient
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#0b0e18");
    bg.addColorStop(0.5, "#151a2e");
    bg.addColorStop(1, "#1e1226");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle glow orbs
    const g1 = ctx.createRadialGradient(200, 180, 10, 200, 180, 420);
    g1.addColorStop(0, "rgba(124,140,255,0.28)");
    g1.addColorStop(1, "rgba(124,140,255,0)");
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, W, H);

    const g2 = ctx.createRadialGradient(880, 1120, 10, 880, 1120, 420);
    g2.addColorStop(0, "rgba(244,95,124,0.24)");
    g2.addColorStop(1, "rgba(244,95,124,0)");
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, W, H);

    // Header
    ctx.fillStyle = "#7c8cff";
    ctx.font = "700 28px Outfit, sans-serif";
    ctx.fillText("CINESHELF · TOP 5 SHOWCASE", 64, 92);

    ctx.fillStyle = "#f4f6fc";
    ctx.font = "800 58px Outfit, sans-serif";
    ctx.fillText(user.displayName, 64, 162);

    ctx.fillStyle = "#9aa5be";
    ctx.font = "500 28px 'Plus Jakarta Sans', sans-serif";
    ctx.fillText(`@${user.username}`, 64, 206);

    if (user.quote) {
      ctx.fillStyle = "#f5b942";
      ctx.font = "italic 24px 'Plus Jakarta Sans', sans-serif";
      ctx.fillText(`“${user.quote.slice(0, 60)}”`, 64, 258);
    }

    async function drawShelf(title, items, startY) {
      ctx.fillStyle = "#eef1f8";
      ctx.font = "700 32px Outfit, sans-serif";
      ctx.fillText(title, 64, startY);

      const gap = 22;
      const cardW = Math.floor((W - 128 - gap * 4) / 5);
      const cardH = Math.floor(cardW * 1.5);
      const y = startY + 26;

      for (let i = 0; i < 5; i++) {
        const x = 64 + i * (cardW + gap);
        const it = items[i];
        ctx.save();
        roundRect(ctx, x, y, cardW, cardH, 16);
        ctx.clip();

        if (it) {
          const img = await loadImageCors(it.poster);
          if (img) {
            ctx.drawImage(img, x, y, cardW, cardH);
          } else {
            const fb = ctx.createLinearGradient(x, y, x + cardW, y + cardH);
            fb.addColorStop(0, "#242c47");
            fb.addColorStop(1, "#121728");
            ctx.fillStyle = fb;
            ctx.fillRect(x, y, cardW, cardH);
            ctx.fillStyle = "#fff";
            ctx.font = "700 20px Outfit, sans-serif";
            ctx.fillText(it.title.slice(0, 14), x + 14, y + cardH / 2);
          }
          // Subtle bottom gradient
          const scrim = ctx.createLinearGradient(x, y + cardH * 0.5, x, y + cardH);
          scrim.addColorStop(0, "rgba(0,0,0,0)");
          scrim.addColorStop(1, "rgba(0,0,0,0.88)");
          ctx.fillStyle = scrim;
          ctx.fillRect(x, y, cardW, cardH);

          // Rank pill
          ctx.fillStyle = "rgba(0,0,0,0.7)";
          roundRect(ctx, x + 10, y + 10, 44, 28, 14);
          ctx.fill();
          ctx.fillStyle = "#fff";
          ctx.font = "700 18px Outfit, sans-serif";
          ctx.fillText(`#${i + 1}`, x + 20, y + 30);

          // Title
          ctx.fillStyle = "#fff";
          ctx.font = "700 17px Outfit, sans-serif";
          ctx.fillText(it.title.slice(0, 16), x + 12, y + cardH - 28);
          if (it.userRating) {
            ctx.fillStyle = "#f5b942";
            ctx.font = "600 15px sans-serif";
            ctx.fillText(`★ ${it.userRating}/5`, x + 12, y + cardH - 10);
          }
        } else {
          ctx.fillStyle = "rgba(255,255,255,0.05)";
          ctx.fillRect(x, y, cardW, cardH);
          ctx.strokeStyle = "rgba(255,255,255,0.18)";
          ctx.lineWidth = 2;
          roundRect(ctx, x + 1, y + 1, cardW - 2, cardH - 2, 16);
          ctx.stroke();
          ctx.fillStyle = "#707a91";
          ctx.font = "600 18px sans-serif";
          ctx.fillText(`#${i + 1}`, x + cardW / 2 - 10, y + cardH / 2 + 6);
        }
        ctx.restore();
      }
      return y + cardH;
    }

    const endY1 = await drawShelf("FAVORITE MOVIES", favMovies, 330);
    await drawShelf("FAVORITE SERIES", favSeries, endY1 + 78);

    ctx.fillStyle = "rgba(255,255,255,0.45)";
    ctx.font = "500 22px 'Plus Jakarta Sans', sans-serif";
    ctx.fillText("Made with CineShelf", 64, H - 56);
  }

  CS.charts = {
    computeAnalytics,
    renderAnalyticsDashboard,
    drawShareCard,
  };
})(window.CineShelf);
