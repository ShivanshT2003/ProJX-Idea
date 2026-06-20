/* =========================================================
   ProJ.X — script.js  (v2)
   Changes: sticky nav scroll handler + progress bar,
            N/A stat display, alternating spotlight colors
            handled by CSS :nth-child (no JS needed for that)
========================================================= */

(() => {
  "use strict";

  const $  = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));

  const STORAGE_KEY_PROFILES  = "projx-profiles";
  const STORAGE_KEY_COMPANIES = "projx-companies";

  const DAY_MS    = 24 * 60 * 60 * 1000;
  const BOOST_DAYS = 30;

  /* Demo fallback profiles */
  const DEMO_SPOTLIGHT = [
    { letter:"A", name:"Abc",  role:"UI/UX Design",    badge:"Fresher",      stat:"+12 projects", demo:true },
    { letter:"N", name:"Nop", role:"Full-Stack Dev",  badge:"Featured",     stat:"6 mo exp",     demo:true },
    { letter:"R", name:"Rst", role:"Content & SEO",   badge:"Open to work", stat:"40+ articles", demo:true },
    { letter:"K", name:"Klm", role:"Data Analytics",  badge:"Fresher",      stat:"3 internships",demo:true },
  ];
  const DEMO_BIOS = {
    A: "Junior product designer focused on clean onboarding flows. Open to freelance UI work.",
    N: "Builds full-stack apps with React and Node. Looking for a first full-time role.",
    R: "Writes SEO-driven content for SaaS brands. Available for freelance contracts.",
    K: "Turns spreadsheets into dashboards. Three internships, zero full-time offers — yet.",
  };

  /* ---------- safe storage ---------- */
  async function storageGetArray(key) {
    try {
      const res = await window.storage.get(key, true);
      if (!res || !res.value) return [];
      const parsed = JSON.parse(res.value);
      return Array.isArray(parsed) ? parsed : [];
    } catch { return []; }
  }

  async function storageSetArray(key, arr) {
    try {
      const res = await window.storage.set(key, JSON.stringify(arr), true);
      return !!res;
    } catch (err) {
      console.error("ProJ.X storage error:", err);
      return false;
    }
  }

  function uid() {
    return Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
  }

  /* ---------- toast ---------- */
  let toastTimer = null;
  function showToast(msg) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 3200);
  }

  /* =========================================================
     NAV — sticky + scrollspy + progress bar
  ========================================================= */
  function initNav() {
    const topbar      = $("#topbar");
    const progress    = $("#navProgress");
    const sections    = $$(".section[id]");
    const navLinks    = $$(".mainnav a[data-nav]");

    /* ── Sticky: add .scrolled class + progress bar ── */
    function onScroll() {
      const scrollY  = window.scrollY;
      const docH     = document.documentElement.scrollHeight - window.innerHeight;
      const pct      = docH > 0 ? (scrollY / docH) * 100 : 0;

      topbar.classList.toggle("scrolled", scrollY > 10);
      progress.style.width = pct + "%";
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll(); // run once on load

    /* ── Scrollspy ── */
    if ("IntersectionObserver" in window) {
      const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const id = entry.target.id;
            navLinks.forEach((l) => l.classList.toggle("active", l.dataset.nav === id));
          }
        });
      }, { rootMargin: "-40% 0px -50% 0px", threshold: 0 });
      sections.forEach((s) => observer.observe(s));
    }

    /* ── Mobile hamburger ── */
    const hamburger  = $("#hamburger");
    const mobileMenu = $("#mobileMenu");

    hamburger.addEventListener("click", () => {
      const open = mobileMenu.classList.toggle("open");
      hamburger.setAttribute("aria-expanded", open);
    });

    $$("#mobileMenu a").forEach((a) =>
      a.addEventListener("click", () => {
        mobileMenu.classList.remove("open");
        hamburger.setAttribute("aria-expanded", "false");
      })
    );

    /* Close mobile menu on outside click */
    document.addEventListener("click", (e) => {
      if (!mobileMenu.contains(e.target) && !hamburger.contains(e.target)) {
        mobileMenu.classList.remove("open");
        hamburger.setAttribute("aria-expanded", "false");
      }
    });

    /* ── Get-started dropdown ── */
    const getStartedBtn  = $("#getStartedBtn");
    const getStartedMenu = $("#getStartedMenu");

    getStartedBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const open = getStartedMenu.classList.toggle("open");
      getStartedBtn.setAttribute("aria-expanded", open ? "true" : "false");
    });

    document.addEventListener("click", () => {
      getStartedMenu.classList.remove("open");
      getStartedBtn.setAttribute("aria-expanded", "false");
    });
  }

  /* =========================================================
     MODALS
  ========================================================= */
  function showModal(id) {
    const overlay = $("#" + id);
    if (!overlay) return;
    overlay.classList.add("open");
    resetModalViews(overlay);
    document.body.style.overflow = "hidden";
  }
  function hideModal(overlay) {
    overlay.classList.remove("open");
    document.body.style.overflow = "";
  }
  function resetModalViews(overlay) {
    $$(".modal-view", overlay).forEach((v, i) => (v.hidden = i !== 0));
  }
  function switchView(overlay, viewName) {
    $$(".modal-view", overlay).forEach((v) => {
      v.hidden = v.dataset.view !== viewName;
    });
  }

  function initModalShell() {
    $$("[data-open]").forEach((trigger) => {
      trigger.addEventListener("click", () => {
        const target = trigger.dataset.open;
        $("#mobileMenu").classList.remove("open");
        $("#getStartedMenu").classList.remove("open");
        if (target === "individual") showModal("modalIndividual");
        if (target === "company")    showModal("modalCompany");
      });
    });

    $$(".modal-overlay").forEach((overlay) => {
      overlay.addEventListener("click", (e) => {
        if (e.target === overlay) hideModal(overlay);
      });
      $$("[data-close]", overlay).forEach((btn) =>
        btn.addEventListener("click", () => hideModal(overlay))
      );
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") $$(".modal-overlay.open").forEach(hideModal);
    });
  }

  /* =========================================================
     INDIVIDUAL REGISTRATION
  ========================================================= */
  let lastRegisteredProfileId = null;

  function initIndividualForm() {
    const form    = $("#formIndividual");
    const overlay = $("#modalIndividual");

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const data  = new FormData(form);
      const name  = data.get("name").trim();
      const role  = data.get("role").trim();
      const bio   = data.get("bio").trim();
      const email = data.get("email").trim();
      const link  = data.get("link").trim();

      if (!name || !role || !bio || !email) {
        showToast("Please fill in all required fields.");
        return;
      }

      const btn = $(".modal-submit", form);
      btn.disabled = true;
      btn.textContent = "Creating…";

      const profiles = await storageGetArray(STORAGE_KEY_PROFILES);
      const profile = {
        id: uid(), name, role, bio, email, link,
        featured: false, featuredUntil: null,
        createdAt: Date.now(),
      };
      profiles.push(profile);
      const ok = await storageSetArray(STORAGE_KEY_PROFILES, profiles);

      btn.disabled = false;
      btn.textContent = "Create free profile";

      if (!ok) {
        showToast("Something went wrong. Please try again.");
        return;
      }

      lastRegisteredProfileId = profile.id;
      form.reset();

      $("#boostOfferName").textContent = name + "'s profile";
      switchView(overlay, "boostOffer");

      await refreshAllDynamicContent();
      showToast("Profile created — you're live in Browse Talent.");
    });
  }

  /* =========================================================
     BOOST OFFER (after individual registration)
  ========================================================= */
  function initBoostOfferInModal() {
    const overlay = $("#modalIndividual");
    $("#confirmBoostFromOffer").addEventListener("click", async () => {
      if (!lastRegisteredProfileId) return;
      const btn = $("#confirmBoostFromOffer");
      btn.disabled = true;
      btn.textContent = "Processing…";
      await boostProfileById(lastRegisteredProfileId);
      btn.disabled = false;
      btn.textContent = "Boost my profile — $3";

      $("#doneTitle").textContent = "You're boosted.";
      $("#doneSub").textContent   = "Your profile will appear in Spotlight for 30 days.";
      switchView(overlay, "done");
      await refreshAllDynamicContent();
    });
  }

  /* =========================================================
     COMPANY REGISTRATION
  ========================================================= */
  let pendingCompany = null;

  function initCompanyForm() {
    const form    = $("#formCompany");
    const overlay = $("#modalCompany");

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const data     = new FormData(form);
      const company  = data.get("company").trim();
      const email    = data.get("email").trim();
      const industry = data.get("industry");

      if (!company || !email || !industry) {
        showToast("Please fill in all required fields.");
        return;
      }

      pendingCompany = { company, email, industry };
      $("#payCompanyName").textContent = company;
      switchView(overlay, "pay");
    });

    $("#backToCompanyForm").addEventListener("click", () => switchView(overlay, "form"));

    $("#confirmCompanyPay").addEventListener("click", async () => {
      if (!pendingCompany) return;
      const btn = $("#confirmCompanyPay");
      btn.disabled = true;
      btn.textContent = "Processing…";

      const companies = await storageGetArray(STORAGE_KEY_COMPANIES);
      companies.push({
        id: uid(),
        ...pendingCompany,
        registeredAt: Date.now(),
        expiresAt:    Date.now() + 365 * DAY_MS,
      });
      await storageSetArray(STORAGE_KEY_COMPANIES, companies);

      btn.disabled = false;
      btn.textContent = "Pay $5 & register (demo)";

      switchView(overlay, "done");
      form.reset();
      pendingCompany = null;
      showToast("Company registered for one year.");
      await refreshAllDynamicContent();
    });
  }

  /* =========================================================
     BOOST (standalone, from Browse Talent row)
  ========================================================= */
  let standaloneBoostId = null;

  function initStandaloneBoostModal() {
    const overlay = $("#modalBoost");
    $("#confirmStandaloneBoost").addEventListener("click", async () => {
      if (!standaloneBoostId) return;
      const btn = $("#confirmStandaloneBoost");
      btn.disabled = true;
      btn.textContent = "Processing…";
      await boostProfileById(standaloneBoostId);
      btn.disabled = false;
      btn.textContent = "Boost — $3 (demo)";
      switchView(overlay, "done");
      await refreshAllDynamicContent();
    });
  }

  function openStandaloneBoost(profileId, profileName) {
    standaloneBoostId = profileId;
    $("#boostName").textContent = "\u201C" + profileName + "\u201D";
    showModal("modalBoost");
  }

  async function boostProfileById(id) {
    const profiles = await storageGetArray(STORAGE_KEY_PROFILES);
    const idx = profiles.findIndex((p) => p.id === id);
    if (idx === -1) return;
    profiles[idx].featured      = true;
    profiles[idx].featuredUntil = Date.now() + BOOST_DAYS * DAY_MS;
    await storageSetArray(STORAGE_KEY_PROFILES, profiles);
  }

  /* =========================================================
     RENDER: Numbers
     N/A is shown until real data loads. Once loaded, show count.
  ========================================================= */
  async function renderNumbers(profiles, companies) {
    const statEl   = $("#statProfiles");
    const snapshot = $("#numbersSnapshot");

    if (profiles.length === 0) {
      statEl.textContent = "N/A";
    } else {
      statEl.textContent = profiles.length.toLocaleString() + "+";
    }

    snapshot.textContent =
      profiles.length === 0 && companies.length === 0
        ? "No data yet"
        : `${profiles.length} joined here · ${companies.length} companies live`;
  }

  /* =========================================================
     RENDER: Spotlight
     CSS handles alternating black/red via :nth-child(odd/even).
     No extra class needed here for color — just render the cards.
     .is-featured adds a glow ring for real boosted profiles.
  ========================================================= */
  function activeFeatured(profiles) {
    const now = Date.now();
    return profiles
      .filter((p) => p.featured && p.featuredUntil && p.featuredUntil > now)
      .sort((a, b) => b.featuredUntil - a.featuredUntil);
  }

  function letterFor(name) {
    return (name || "?").trim().charAt(0).toUpperCase();
  }

  async function renderSpotlight(profiles) {
    const grid  = $("#spotlightGrid");
    const featured   = activeFeatured(profiles).slice(0, 4);
    const demoNeeded = 4 - featured.length;
    const demoSlice  = DEMO_SPOTLIGHT.slice(0, demoNeeded);

    grid.innerHTML = "";

    /* Real boosted profiles */
    featured.forEach((p) => {
      grid.insertAdjacentHTML("beforeend", `
        <div class="spot-card is-featured">
          <span class="spot-badge">Featured</span>
          <span class="spot-letter">${letterFor(p.name)}</span>
          <span class="spot-stat">$3 boost</span>
          <div class="spot-name">${escapeHTML(p.name)}</div>
          <div class="spot-role">${escapeHTML(p.role)}</div>
          <div class="spot-bio">${escapeHTML(p.bio)}</div>
        </div>
      `);
    });

    /* Demo fallback */
    demoSlice.forEach((d) => {
      grid.insertAdjacentHTML("beforeend", `
        <div class="spot-card">
          <span class="spot-badge">${d.badge}</span>
          <span class="spot-letter">${d.letter}</span>
          <span class="spot-stat">${d.stat}</span>
          <div class="spot-name">${d.name}</div>
          <div class="spot-role">${d.role}</div>
          <div class="spot-bio">${DEMO_BIOS[d.letter]}</div>
        </div>
      `);
    });
  }

  /* =========================================================
     RENDER: Browse Talent
  ========================================================= */
  function escapeHTML(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  let allProfilesCache = [];

  function renderTalentList(filterText = "") {
    const list = $("#talentList");
    const now  = Date.now();
    const term = filterText.trim().toLowerCase();

    const filtered = allProfilesCache
      .filter((p) => !term || p.name.toLowerCase().includes(term) || p.role.toLowerCase().includes(term))
      .sort((a, b) => b.createdAt - a.createdAt);

    if (filtered.length === 0) {
      list.innerHTML = `<p class="talent-empty">${
        allProfilesCache.length === 0
          ? "No one has registered yet — be the first."
          : "No profiles match that search."
      }</p>`;
      return;
    }

    list.innerHTML = filtered.map((p) => {
      const isFeatured = p.featured && p.featuredUntil && p.featuredUntil > now;
      const linkBtn    = p.link
        ? `<a class="talent-btn primary" href="${escapeHTML(p.link)}" target="_blank" rel="noopener">View work</a>`
        : `<a class="talent-btn primary" href="mailto:${escapeHTML(p.email)}">Message</a>`;
      const boostBtn   = isFeatured
        ? `<span class="talent-btn featured-tag">★ Featured</span>`
        : `<button class="talent-btn boost" data-boost-id="${p.id}" data-boost-name="${escapeHTML(p.name)}">Boost — $3</button>`;

      return `
        <div class="talent-row">
          <div class="talent-info">
            <div class="talent-avatar">${letterFor(p.name)}</div>
            <div>
              <div class="talent-name">${escapeHTML(p.name)}</div>
              <div class="talent-role">${escapeHTML(p.role)}</div>
            </div>
          </div>
          <div class="talent-actions">
            ${linkBtn}
            ${boostBtn}
          </div>
        </div>
      `;
    }).join("");

    $$("[data-boost-id]", list).forEach((btn) => {
      btn.addEventListener("click", () => {
        openStandaloneBoost(btn.dataset.boostId, btn.dataset.boostName);
      });
    });
  }

  function initTalentSearch() {
    const input = $("#talentSearch");
    if (!input) return;
    input.addEventListener("input", () => renderTalentList(input.value));
  }

  /* =========================================================
     MASTER REFRESH
  ========================================================= */
  async function refreshAllDynamicContent() {
    const [profiles, companies] = await Promise.all([
      storageGetArray(STORAGE_KEY_PROFILES),
      storageGetArray(STORAGE_KEY_COMPANIES),
    ]);
    allProfilesCache = profiles;
    await renderNumbers(profiles, companies);
    await renderSpotlight(profiles);
    renderTalentList($("#talentSearch") ? $("#talentSearch").value : "");
  }

  /* =========================================================
     INIT
  ========================================================= */
  document.addEventListener("DOMContentLoaded", () => {
    initNav();
    initModalShell();
    initIndividualForm();
    initBoostOfferInModal();
    initCompanyForm();
    initStandaloneBoostModal();
    initTalentSearch();

    renderSpotlight([]);      // show demo cards immediately
    refreshAllDynamicContent(); // then load real data
  });
})();
