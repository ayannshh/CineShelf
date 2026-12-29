(async function (CS) {
  "use strict";
  const { escapeHtml, getInitials } = CS.utils;
  const savedTheme = localStorage.getItem("cineshelf_theme_v1") || "dark";
  document.documentElement.setAttribute("data-theme", savedTheme);

  // Redirect home if already logged in
  const me = await CS.api.me();
  if (me.user) { window.location.href = "/"; return; }

  const errBox = document.getElementById("auth-error");
  const showErr = (m) => { errBox.textContent = m; errBox.classList.remove("hidden"); };
  const hideErr = () => errBox.classList.add("hidden");

  document.querySelectorAll("[data-auth-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      hideErr();
      const tab = btn.dataset.authTab;
      document.querySelectorAll("[data-auth-tab]").forEach((b) => b.classList.toggle("active", b === btn));
      document.getElementById("login-form").classList.toggle("hidden", tab !== "login");
      document.getElementById("register-form").classList.toggle("hidden", tab !== "register");
    });
  });

  document.querySelectorAll("[data-toggle-password]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const inp = document.getElementById(btn.dataset.togglePassword);
      inp.type = inp.type === "password" ? "text" : "password";
    });
  });

  document.getElementById("login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    hideErr();
    const res = await CS.api.login({
      username: document.getElementById("login-username").value,
      password: document.getElementById("login-password").value,
    });
    if (!res.ok) return showErr(res.error);
    window.location.href = "/";
  });

  document.getElementById("register-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    hideErr();
    const res = await CS.api.register({
      displayName: document.getElementById("reg-name").value,
      username: document.getElementById("reg-username").value,
      password: document.getElementById("reg-password").value,
      confirmPassword: document.getElementById("reg-confirm").value,
    });
    if (!res.ok) return showErr(res.error);
    window.location.href = "/";
  });

  const accRes = await CS.api.accounts();
  const accounts = accRes.accounts || [];
  if (accounts.length) {
    document.getElementById("quick-accounts-wrap").classList.remove("hidden");
    const list = document.getElementById("quick-accounts-list");
    list.innerHTML = accounts.map((u) => `<button type="button" class="quick-account-chip" data-user="${escapeHtml(u.username)}"><span class="quick-account-dot" style="background:${escapeHtml(u.avatarColor)}">${escapeHtml(getInitials(u.displayName))}</span><span>@${escapeHtml(u.username)}</span></button>`).join("");
    list.addEventListener("click", (e) => {
      const chip = e.target.closest("[data-user]");
      if (!chip) return;
      document.querySelector('[data-auth-tab="login"]').click();
      document.getElementById("login-username").value = chip.dataset.user;
      document.getElementById("login-password").focus();
    });
  }
})(window.CineShelf);
