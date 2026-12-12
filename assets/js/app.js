// Afzala Shopping Storefront JS — Live Firebase Hero Slider + Trending Carousel + Quick View + Wishlist + COD + WhatsApp
import {
  db,
  collection,
  doc,
  getDoc,
  addDoc,
  onSnapshot,
  serverTimestamp,
  SETTINGS_DOC_ID,
  DEFAULT_SETTINGS,
  CATEGORY_MAP,
  STARTER_PRODUCTS
} from "./firebase-config.js";

const CART_KEY = "afzala_cart_v2";
const WISHLIST_KEY = "afzala_wishlist_v2";
const LOCAL_PRODUCTS_KEY = "afzala_products_cache_v2";
const LOCAL_SETTINGS_KEY = "afzala_settings_cache_v2";

let allProducts = [];
let storeSettings = { ...DEFAULT_SETTINGS };
let cart = JSON.parse(localStorage.getItem(CART_KEY) || "[]");
let wishlist = JSON.parse(localStorage.getItem(WISHLIST_KEY) || "[]");
let activeSubCategory = "All";
let activeHomeCategory = "All";

// Slider timers
let heroTimer = null;
let heroIndex = 0;
let heroItems = [];
let heroPaused = false;
let trendingTimer = null;

const PAKISTAN_CITIES = [
  "Karachi", "Lahore", "Islamabad", "Rawalpindi", "Faisalabad",
  "Hyderabad", "Multan", "Peshawar", "Quetta", "Gujranwala",
  "Sialkot", "Sukkur", "Bahawalpur", "Abbottabad", "Mardan",
  "Sargodha", "Larkana", "Mirpurkhas", "Other City"
];

function formatPKR(n) {
  return "Rs. " + Number(n || 0).toLocaleString("en-PK");
}

function showToast(msg) {
  let el = document.getElementById("as-toast");
  if (!el) {
    el = document.createElement("div");
    el.id = "as-toast";
    el.className = "toast";
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove("show"), 2600);
}

function matchCategory(prodCat, target) {
  if (!target || target === "All") return true;
  const a = (prodCat || "").toLowerCase().trim();
  const b = target.toLowerCase().trim();
  if (a === b) return true;
  if (b === "ladies" && (a.includes("ladies") || a.includes("women") || a.includes("suit"))) return true;
  if (b === "kids" && a.includes("kid") && !a.includes("toy")) return true;
  if (b === "gents" && (a.includes("gent") || a.includes("men"))) return true;
  if (b === "bed sheets" && a.includes("bed")) return true;
  if (b === "perfumes" && (a.includes("perfume") || a.includes("attar") || a.includes("fragrance"))) return true;
  if (b === "kids toys" && a.includes("toy")) return true;
  return false;
}

function normalizeProduct(docId, raw) {
  const name = raw.name || raw.title || "Afzala Product";
  const category = raw.category || "Ladies";
  const image = raw.image || raw.imageUrl || raw.img || "/assets/images/ladies-1.svg";
  const gallery = Array.isArray(raw.gallery) && raw.gallery.length ? raw.gallery : [image];
  const sizes = Array.isArray(raw.sizes) && raw.sizes.length
    ? raw.sizes
    : (Array.isArray(raw.variants) && raw.variants.length ? raw.variants : ["Standard"]);
  const slug = raw.slug || (name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") + "-" + docId.slice(0, 5));
  return {
    id: docId,
    slug,
    name,
    category,
    subCategory: raw.subCategory || raw.type || "Collection",
    price: Number(raw.price || 0),
    comparePrice: Number(raw.comparePrice || raw.oldPrice || 0),
    spec: raw.spec || raw.fabric || raw.material || "",
    sizes,
    image,
    gallery,
    description: raw.description || "",
    inStock: raw.inStock !== false,
    featured: raw.featured !== false,
    createdAt: Number(raw.createdAt || 0)
  };
}

function saveCart() {
  localStorage.setItem(CART_KEY, JSON.stringify(cart));
  updateCartUI();
}

function saveWishlist() {
  localStorage.setItem(WISHLIST_KEY, JSON.stringify(wishlist));
  updateWishlistUI();
}

function toggleWishlist(productId) {
  if (wishlist.includes(productId)) {
    wishlist = wishlist.filter((id) => id !== productId);
    showToast("Removed from Saved Items");
  } else {
    wishlist.push(productId);
    showToast("Saved to Wishlist ♡");
  }
  saveWishlist();
  document.querySelectorAll(`[data-wish-btn="${productId}"]`).forEach((btn) => {
    const active = wishlist.includes(productId);
    btn.classList.toggle("wish-active", active);
    btn.textContent = active ? "♥" : "♡";
  });
}

function updateWishlistUI() {
  document.querySelectorAll("[data-wish-count]").forEach((el) => {
    el.textContent = wishlist.length;
  });
}

function getCartSubtotal() {
  return cart.reduce((sum, item) => sum + item.price * item.qty, 0);
}

function getDeliveryFee(city, subtotal) {
  if (subtotal >= Number(storeSettings.freeShippingAbove || 5000)) return 0;
  return city === "Karachi"
    ? Number(storeSettings.karachiFee || 250)
    : Number(storeSettings.outstationFee || 300);
}

function maybeLoadAdSense(clientId) {
  if (!clientId || !clientId.startsWith("ca-pub-")) return;
  if (document.querySelector('script[src*="pagead2.googlesyndication.com"]')) return;
  const s = document.createElement("script");
  s.async = true;
  s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(clientId)}`;
  s.crossOrigin = "anonymous";
  document.head.appendChild(s);
}

function applySettingsToDOM() {
  const bar = document.getElementById("announcement-text");
  if (bar && storeSettings.announcement) bar.textContent = storeSettings.announcement;
  const num = (storeSettings.whatsappNumber || "923238798058").replace(/[^0-9]/g, "");
  document.querySelectorAll("[data-wa-support]").forEach((a) => {
    a.href = `https://wa.me/${num}?text=${encodeURIComponent("Assalam-o-Alaikum Afzala Shopping! Mujhe products ke baray mein maloomat chahiye.")}`;
  });
  document.querySelectorAll("[data-store-email]").forEach((el) => {
    el.textContent = storeSettings.email || DEFAULT_SETTINGS.email;
  });
  maybeLoadAdSense(storeSettings.adsenseClientId);
}

async function loadSettings() {
  const cached = localStorage.getItem(LOCAL_SETTINGS_KEY);
  if (cached) {
    try { storeSettings = { ...DEFAULT_SETTINGS, ...JSON.parse(cached) }; } catch {}
  }
  applySettingsToDOM();
  try {
    const snap = await getDoc(doc(db, "settings", SETTINGS_DOC_ID));
    if (snap.exists()) {
      storeSettings = { ...DEFAULT_SETTINGS, ...snap.data() };
      localStorage.setItem(LOCAL_SETTINGS_KEY, JSON.stringify(storeSettings));
      applySettingsToDOM();
    }
  } catch (err) {
    console.warn("Settings fallback:", err.message);
  }
}

function loadProducts(onReady) {
  const cached = localStorage.getItem(LOCAL_PRODUCTS_KEY);
  if (cached) {
    try {
      const parsed = JSON.parse(cached);
      if (Array.isArray(parsed) && parsed.length) allProducts = parsed;
    } catch {}
  }
  if (!allProducts.length) allProducts = [...STARTER_PRODUCTS];
  onReady();

  try {
    onSnapshot(
      collection(db, "products"),
      (snapshot) => {
        if (!snapshot.empty) {
          allProducts = snapshot.docs
            .map((d) => normalizeProduct(d.id, d.data()))
            .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
          localStorage.setItem(LOCAL_PRODUCTS_KEY, JSON.stringify(allProducts));
          onReady();
        }
      },
      (err) => console.warn("Firestore listener fallback:", err.message)
    );
  } catch (err) {
    console.warn("Firestore init fallback:", err.message);
  }
}

// =========================================================================
// LIVE AUTO-PLAYING HERO PRODUCT SLIDER (Homepage)
// Automatically showcases real Firebase products so visitors stay engaged!
// =========================================================================
function renderHeroSlider() {
  const track = document.getElementById("hero-slides-track");
  const thumbsWrap = document.getElementById("hero-slider-thumbs");
  const counterEl = document.getElementById("hero-slide-counter");
  if (!track) return;

  // Pick up to 8 best in-stock products (featured first, ensuring category variety)
  const inStockList = allProducts.filter((p) => p.inStock !== false);
  const source = inStockList.length ? inStockList : allProducts;
  const featured = source.filter((p) => p.featured);
  const rest = source.filter((p) => !p.featured);
  heroItems = [...featured, ...rest].slice(0, 8);
  if (!heroItems.length) return;
  if (heroIndex >= heroItems.length) heroIndex = 0;

  track.innerHTML = heroItems
    .map((p, idx) => {
      const hasDiscount = p.comparePrice && Number(p.comparePrice) > Number(p.price);
      const pct = hasDiscount ? Math.round(((p.comparePrice - p.price) / p.comparePrice) * 100) : 0;
      const pdpUrl = `/product?slug=${encodeURIComponent(p.slug || p.id)}`;
      return `
      <div class="hero-slide ${idx === heroIndex ? "active" : ""}" data-slide-idx="${idx}">
        <div class="hero-slide-content">
          <span class="hero-slide-eyebrow">✨ ${p.category} • ${p.subCategory}</span>
          <h2 class="hero-slide-title">${p.name}</h2>
          <p class="hero-slide-desc">${p.description || p.spec || "Curated family lifestyle essential available with fast Cash on Delivery across Karachi & Pakistan."}</p>
          <div class="hero-slide-price-row">
            <span class="hero-slide-price">${formatPKR(p.price)}</span>
            ${hasDiscount ? `<span class="hero-slide-old">${formatPKR(p.comparePrice)}</span>` : ""}
            ${hasDiscount ? `<span class="hero-slide-save">Save ${pct}%</span>` : ""}
          </div>
          <div class="hero-slide-actions">
            <button type="button" class="btn btn-primary" data-slide-add="${p.id}">Add to Bag — COD</button>
            <button type="button" class="btn btn-outline" data-slide-qv="${p.id}">Quick View</button>
            <a href="${pdpUrl}" class="btn btn-outline">Full Details →</a>
          </div>
          <div class="hero-slide-meta">
            <span>🚚 Karachi 1–2 Day COD</span>
            <span>✓ ${p.spec ? p.spec.slice(0, 42) : "Quality Checked"}</span>
          </div>
        </div>
        <div class="hero-slide-visual">
          <img src="${p.image || "/assets/images/ladies-1.svg"}" alt="${p.name} - Afzala Shopping" />
          <span class="hero-slide-float-tag">${hasDiscount ? `-${pct}% OFF` : "New Arrival"}</span>
        </div>
      </div>`;
    })
    .join("");

  if (thumbsWrap) {
    thumbsWrap.innerHTML = heroItems
      .map(
        (p, idx) => `
        <button type="button" class="slider-thumb-btn ${idx === heroIndex ? "active" : ""}" data-go-slide="${idx}">
          <img src="${p.image || "/assets/images/ladies-1.svg"}" alt="${p.name}" />
          <span>${p.name.length > 20 ? p.name.slice(0, 20) + "…" : p.name}</span>
        </button>`
      )
      .join("");
    thumbsWrap.querySelectorAll("[data-go-slide]").forEach((btn) => {
      btn.addEventListener("click", () => goToHeroSlide(Number(btn.dataset.goSlide)));
    });
  }

  track.querySelectorAll("[data-slide-add]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const prod = allProducts.find((x) => x.id === btn.dataset.slideAdd);
      if (prod) addToCart(prod, prod.sizes?.[0] || "Standard");
    });
  });
  track.querySelectorAll("[data-slide-qv]").forEach((btn) => {
    btn.addEventListener("click", () => openQuickView(btn.dataset.slideQv));
  });

  if (counterEl) counterEl.textContent = `${heroIndex + 1} / ${heroItems.length}`;
  restartHeroAutoplay();
}

function goToHeroSlide(nextIdx) {
  if (!heroItems.length) return;
  heroIndex = (nextIdx + heroItems.length) % heroItems.length;
  document.querySelectorAll(".hero-slide").forEach((el, i) => {
    el.classList.toggle("active", i === heroIndex);
  });
  document.querySelectorAll(".slider-thumb-btn").forEach((el, i) => {
    el.classList.toggle("active", i === heroIndex);
    if (i === heroIndex) {
      el.scrollIntoView({ behavior: "smooth", inline: "nearest", block: "nearest" });
    }
  });
  const counterEl = document.getElementById("hero-slide-counter");
  if (counterEl) counterEl.textContent = `${heroIndex + 1} / ${heroItems.length}`;
  restartHeroAutoplay();
}

function restartHeroAutoplay() {
  clearInterval(heroTimer);
  const bar = document.getElementById("hero-progress-fill");
  const DURATION = 4500;
  let elapsed = 0;
  const STEP = 100;
  heroTimer = setInterval(() => {
    if (heroPaused || heroItems.length <= 1) return;
    elapsed += STEP;
    if (bar) bar.style.width = Math.min(100, (elapsed / DURATION) * 100) + "%";
    if (elapsed >= DURATION) {
      elapsed = 0;
      if (bar) bar.style.width = "0%";
      goToHeroSlide(heroIndex + 1);
    }
  }, STEP);
}

function bindHeroControlsOnce() {
  const shell = document.getElementById("hero-slider-shell");
  if (!shell || shell.dataset.bound) return;
  shell.dataset.bound = "1";

  document.getElementById("hero-prev-btn")?.addEventListener("click", () => goToHeroSlide(heroIndex - 1));
  document.getElementById("hero-next-btn")?.addEventListener("click", () => goToHeroSlide(heroIndex + 1));

  shell.addEventListener("mouseenter", () => { heroPaused = true; });
  shell.addEventListener("mouseleave", () => { heroPaused = false; });

  // Mobile Touch Swipe support
  let touchStartX = 0;
  shell.addEventListener("touchstart", (e) => { touchStartX = e.changedTouches[0].clientX; }, { passive: true });
  shell.addEventListener("touchend", (e) => {
    const dx = e.changedTouches[0].clientX - touchStartX;
    if (Math.abs(dx) > 45) {
      goToHeroSlide(dx < 0 ? heroIndex + 1 : heroIndex - 1);
    }
  }, { passive: true });
}

// =========================================================================
// LIVE 6-CATEGORY VISUAL CARDS (Auto-pulls real Firebase photos per category)
// =========================================================================
function updateLiveCategoryCards() {
  const cards = document.querySelectorAll("[data-live-cat]");
  if (!cards.length) return;
  cards.forEach((card) => {
    const cat = card.dataset.liveCat;
    const matches = allProducts.filter((p) => matchCategory(p.category, cat));
    const countEl = card.querySelector("[data-live-cat-count]");
    if (countEl) {
      countEl.textContent = matches.length ? `${matches.length} item${matches.length === 1 ? "" : "s"}` : "Explore";
    }
    const imgEl = card.querySelector("img");
    if (imgEl && matches.length && matches[0].image) {
      imgEl.src = matches[0].image;
    }
  });
}

// =========================================================================
// TRENDING AUTO-GLIDE HORIZONTAL PRODUCT CAROUSEL
// =========================================================================
function renderTrendingCarousel() {
  const track = document.getElementById("trending-track");
  if (!track) return;
  const list = allProducts.slice(0, 12);
  track.innerHTML = list.map(createProductCardHTML).join("");
  bindCardInteractiveEvents(track);

  if (!track.dataset.bound) {
    track.dataset.bound = "1";
    document.getElementById("trend-prev")?.addEventListener("click", () => {
      track.scrollBy({ left: -300, behavior: "smooth" });
    });
    document.getElementById("trend-next")?.addEventListener("click", () => {
      if (track.scrollLeft + track.clientWidth >= track.scrollWidth - 20) {
        track.scrollTo({ left: 0, behavior: "smooth" });
      } else {
        track.scrollBy({ left: 300, behavior: "smooth" });
      }
    });

    let trendPaused = false;
    track.addEventListener("mouseenter", () => { trendPaused = true; });
    track.addEventListener("mouseleave", () => { trendPaused = false; });
    track.addEventListener("touchstart", () => { trendPaused = true; }, { passive: true });

    clearInterval(trendingTimer);
    trendingTimer = setInterval(() => {
      if (trendPaused) return;
      if (track.scrollLeft + track.clientWidth >= track.scrollWidth - 20) {
        track.scrollTo({ left: 0, behavior: "smooth" });
      } else {
        track.scrollBy({ left: 280, behavior: "smooth" });
      }
    }, 3800);
  }
}

// =========================================================================
// PRODUCT CARD RENDERER (with Quick View & Wishlist Heart)
// =========================================================================
function createProductCardHTML(p) {
  const hasDiscount = p.comparePrice && Number(p.comparePrice) > Number(p.price);
  const pct = hasDiscount ? Math.round(((p.comparePrice - p.price) / p.comparePrice) * 100) : 0;
  const sizesText = Array.isArray(p.sizes) && p.sizes.length ? p.sizes.join(", ") : "Standard";
  const pdpUrl = `/product?slug=${encodeURIComponent(p.slug || p.id)}`;
  const isWished = wishlist.includes(p.id);

  return `
    <article class="product-card">
      <div class="product-img-wrap">
        <a href="${pdpUrl}" aria-label="${p.name}" style="display:block;width:100%;height:100%;">
          <img src="${p.image || "/assets/images/ladies-1.svg"}" alt="${p.name} - Afzala Shopping Pakistan" loading="lazy" />
        </a>
        ${hasDiscount ? `<span class="badge-discount">-${pct}%</span>` : ""}
        <div class="card-overlay-tools">
          <button type="button" class="card-mini-btn ${isWished ? "wish-active" : ""}" data-wish-btn="${p.id}" title="Save to Wishlist">${isWished ? "♥" : "♡"}</button>
          <button type="button" class="card-mini-btn" data-qv-btn="${p.id}" title="Quick View">👁</button>
        </div>
        ${p.inStock === false ? `<div class="badge-out">OUT OF STOCK</div>` : ""}
      </div>
      <div class="product-body">
        <div class="product-meta">${p.category} • ${p.subCategory}</div>
        <a href="${pdpUrl}" class="product-title">${p.name}</a>
        <div class="product-price-row">
          <span class="price-now">${formatPKR(p.price)}</span>
          ${hasDiscount ? `<span class="price-old">${formatPKR(p.comparePrice)}</span>` : ""}
        </div>
        <div class="product-sizes">Options: ${sizesText}</div>
        <div class="product-actions">
          <button class="btn btn-primary btn-sm" ${p.inStock === false ? "disabled" : ""} data-add-cart="${p.id}">
            ${p.inStock === false ? "Sold Out" : "Add to Bag"}
          </button>
          <button type="button" class="btn btn-outline btn-sm" data-qv-btn="${p.id}" title="Quick View">Quick</button>
        </div>
      </div>
    </article>
  `;
}

function bindCardInteractiveEvents(rootEl) {
  rootEl.querySelectorAll("[data-add-cart]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const prod = allProducts.find((x) => x.id === btn.dataset.addCart);
      if (!prod) return;
      const defaultOpt = Array.isArray(prod.sizes) && prod.sizes.length ? prod.sizes[0] : "Standard";
      addToCart(prod, defaultOpt);
    });
  });
  rootEl.querySelectorAll("[data-qv-btn]").forEach((btn) => {
    btn.addEventListener("click", () => openQuickView(btn.dataset.qvBtn));
  });
  rootEl.querySelectorAll("[data-wish-btn]").forEach((btn) => {
    btn.addEventListener("click", () => toggleWishlist(btn.dataset.wishBtn));
  });
}

// =========================================================================
// QUICK VIEW MODAL (Keeps Visitors Exploring Without Leaving Page)
// =========================================================================
function openQuickView(productId) {
  const p = allProducts.find((x) => x.id === productId);
  if (!p) return;
  const modal = document.getElementById("as-qv-modal");
  const body = document.getElementById("as-qv-body");
  if (!modal || !body) return;

  const sizes = Array.isArray(p.sizes) && p.sizes.length ? p.sizes : ["Standard"];
  let chosen = sizes[0];
  const hasDiscount = p.comparePrice && Number(p.comparePrice) > Number(p.price);
  const pdpUrl = `/product?slug=${encodeURIComponent(p.slug || p.id)}`;

  body.innerHTML = `
    <div class="qv-grid">
      <img class="qv-img" src="${p.image || "/assets/images/ladies-1.svg"}" alt="${p.name}" />
      <div>
        <div class="product-meta" style="margin-bottom:4px;">${p.category} • ${p.subCategory}</div>
        <h3 style="margin:0 0 8px;font-size:22px;line-height:1.25;">${p.name}</h3>
        <div class="product-price-row" style="margin-bottom:10px;">
          <span class="price-now" style="font-size:21px;">${formatPKR(p.price)}</span>
          ${hasDiscount ? `<span class="price-old">${formatPKR(p.comparePrice)}</span>` : ""}
        </div>
        <p style="font-size:14px;color:#50544D;margin:0 0 14px;">${p.description || p.spec || ""}</p>
        <div style="font-size:12.5px;font-weight:700;margin-bottom:6px;">Select Option / Size:</div>
        <div class="size-selector" id="qv-sizes">
          ${sizes.map((s, i) => `<button type="button" class="size-btn ${i === 0 ? "active" : ""}" data-qv-size="${s}">${s}</button>`).join("")}
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
          <button id="qv-add-btn" class="btn btn-primary" style="flex:1;" ${p.inStock === false ? "disabled" : ""}>${p.inStock === false ? "Sold Out" : "Add to Bag"}</button>
          <button id="qv-buy-btn" class="btn btn-outline" ${p.inStock === false ? "disabled" : ""}>Buy Now (COD)</button>
        </div>
        <button id="qv-wa-btn" class="btn btn-whatsapp btn-block btn-sm" style="margin-bottom:10px;">Order on WhatsApp</button>
        <a href="${pdpUrl}" style="display:inline-block;font-size:13px;font-weight:600;color:#9C5E58;text-decoration:underline;">View Complete Product Page →</a>
      </div>
    </div>
  `;

  body.querySelectorAll("[data-qv-size]").forEach((b) => {
    b.addEventListener("click", () => {
      chosen = b.dataset.qvSize;
      body.querySelectorAll("[data-qv-size]").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
    });
  });

  document.getElementById("qv-add-btn")?.addEventListener("click", () => {
    modal.classList.remove("open");
    addToCart(p, chosen);
  });
  document.getElementById("qv-buy-btn")?.addEventListener("click", () => {
    modal.classList.remove("open");
    addToCart(p, chosen, false);
    openCheckoutModal();
  });
  document.getElementById("qv-wa-btn")?.addEventListener("click", () => {
    const num = (storeSettings.whatsappNumber || "923238798058").replace(/[^0-9]/g, "");
    const msg = [
      "Assalam-o-Alaikum Afzala Shopping! Main yeh item order karna chahta/chahti hoon:",
      "",
      `• Item: ${p.name}`,
      `• Option/Size: ${chosen}`,
      `• Price: ${formatPKR(p.price)}`,
      `• Link: ${window.location.origin}${pdpUrl}`
    ].join("\n");
    window.open(`https://wa.me/${num}?text=${encodeURIComponent(msg)}`, "_blank");
  });

  modal.classList.add("open");
}

function openWishlistModal() {
  const modal = document.getElementById("as-qv-modal");
  const body = document.getElementById("as-qv-body");
  if (!modal || !body) return;
  const saved = allProducts.filter((p) => wishlist.includes(p.id));
  if (!saved.length) {
    body.innerHTML = `<div style="text-align:center;padding:24px 8px;"><h3>Your Saved Items (0)</h3><p style="color:#6E6A65;">Tap the ♡ icon on any dress, bed sheet, perfume, or toy to save it here.</p></div>`;
  } else {
    body.innerHTML = `
      <h3 style="margin:0 0 14px;">Your Saved Items (${saved.length})</h3>
      <div style="display:flex;flex-direction:column;gap:10px;max-height:60vh;overflow-y:auto;">
        ${saved.map((p) => `
          <div style="display:flex;gap:12px;align-items:center;border:1px solid #E8DCD5;border-radius:10px;padding:10px;background:#FAF5F0;">
            <img src="${p.image}" alt="${p.name}" style="width:54px;height:66px;object-fit:cover;border-radius:6px;" />
            <div style="flex:1;">
              <strong style="font-size:14px;display:block;">${p.name}</strong>
              <span style="font-size:13px;color:#9C5E58;font-weight:700;">${formatPKR(p.price)}</span>
            </div>
            <button type="button" class="btn btn-primary btn-sm" data-wl-add="${p.id}">Add</button>
            <button type="button" class="btn btn-outline btn-sm" data-wl-rm="${p.id}">✕</button>
          </div>
        `).join("")}
      </div>
    `;
    body.querySelectorAll("[data-wl-add]").forEach((b) => {
      b.addEventListener("click", () => {
        const prod = allProducts.find((x) => x.id === b.dataset.wlAdd);
        if (prod) { modal.classList.remove("open"); addToCart(prod, prod.sizes?.[0] || "Standard"); }
      });
    });
    body.querySelectorAll("[data-wl-rm]").forEach((b) => {
      b.addEventListener("click", () => { toggleWishlist(b.dataset.wlRm); openWishlistModal(); });
    });
  }
  modal.classList.add("open");
}

// =========================================================================
// CATALOG CONTROLLER (Homepage + All 6 Dedicated SEO Category Pages)
// =========================================================================
function initCatalogPage() {
  const grid = document.getElementById("product-grid");
  const isHomeSliderPage = Boolean(document.getElementById("hero-slides-track"));
  if (!grid && !isHomeSliderPage) return;

  const pageCategory = grid?.dataset.category || "All";
  const searchInput = document.getElementById("catalog-search");
  const sizeSelect = document.getElementById("filter-size");
  const sortSelect = document.getElementById("filter-sort");
  const subcatWrap = document.getElementById("subcat-pills");
  const countEl = document.getElementById("catalog-count");
  const homeTabsWrap = document.getElementById("home-cat-tabs");

  if (homeTabsWrap) {
    homeTabsWrap.querySelectorAll("[data-home-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeHomeCategory = btn.dataset.homeCat;
        activeSubCategory = "All";
        homeTabsWrap.querySelectorAll("[data-home-cat]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        buildSubCatPills();
        renderGrid();
      });
    });
  }

  function currentCat() {
    return pageCategory === "All" ? activeHomeCategory : pageCategory;
  }

  function buildSubCatPills() {
    if (!subcatWrap) return;
    const base = allProducts.filter((p) => matchCategory(p.category, currentCat()));
    const subs = ["All", ...new Set(base.map((p) => p.subCategory).filter(Boolean))];
    subcatWrap.innerHTML = subs
      .map(
        (s) =>
          `<button type="button" class="pill-btn ${activeSubCategory === s ? "active" : ""}" data-subcat="${s}">${s}</button>`
      )
      .join("");
    subcatWrap.querySelectorAll("[data-subcat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeSubCategory = btn.dataset.subcat;
        renderGrid();
        buildSubCatPills();
      });
    });
  }

  function renderGrid() {
    if (!grid) return;
    const q = (searchInput?.value || "").trim().toLowerCase();
    const size = sizeSelect?.value || "All";
    const sort = sortSelect?.value || "featured";
    const targetCat = currentCat();

    let list = allProducts.filter((p) => {
      if (!matchCategory(p.category, targetCat)) return false;
      if (activeSubCategory !== "All" && p.subCategory !== activeSubCategory) return false;
      if (size !== "All" && (!Array.isArray(p.sizes) || !p.sizes.includes(size))) return false;
      if (q) {
        const hay = `${p.name} ${p.category} ${p.subCategory} ${p.spec || ""} ${p.description || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sort === "price-asc") list.sort((a, b) => Number(a.price) - Number(b.price));
    else if (sort === "price-desc") list.sort((a, b) => Number(b.price) - Number(a.price));
    else if (sort === "featured") list.sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0));

    if (countEl) countEl.textContent = `${list.length} item${list.length === 1 ? "" : "s"} available`;

    if (!list.length) {
      grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:42px 16px;color:#6E6A65;background:#FFFFFF;border:1px dashed #D9C6BE;border-radius:12px;">No items matched this filter. Try clearing the search or selecting another category.</div>`;
      return;
    }

    grid.innerHTML = list.map(createProductCardHTML).join("");
    bindCardInteractiveEvents(grid);
  }

  searchInput?.addEventListener("input", renderGrid);
  sizeSelect?.addEventListener("change", renderGrid);
  sortSelect?.addEventListener("change", renderGrid);

  bindHeroControlsOnce();

  loadProducts(() => {
    renderHeroSlider();
    updateLiveCategoryCards();
    renderTrendingCarousel();
    buildSubCatPills();
    renderGrid();
  });
}

// =========================================================================
// PRODUCT DETAIL PAGE (/product?slug=...)
// =========================================================================
function initProductDetailPage() {
  const container = document.getElementById("pdp-container");
  if (!container) return;

  const params = new URLSearchParams(window.location.search);
  const slug = params.get("slug");

  loadProducts(() => {
    const p = allProducts.find((item) => item.slug === slug || item.id === slug) || allProducts[0];
    if (!p) {
      container.innerHTML = `<p>Item not found. <a href="/" style="text-decoration:underline;">Return to Afzala Shopping</a></p>`;
      return;
    }

    document.title = `${p.name} | Buy Online in Pakistan — Afzala Shopping`;
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) {
      metaDesc.content = `Order ${p.name} (${formatPKR(p.price)}) online from Afzala Shopping Pakistan. ${p.spec || ""} with fast Cash on Delivery in Karachi & nationwide.`;
    }
    const imgUrl = p.image && p.image.startsWith("http") ? p.image : (window.location.origin + (p.image || "/assets/images/ladies-1.svg"));
    const schema = {
      "@context": "https://schema.org/",
      "@type": "Product",
      name: p.name,
      image: [imgUrl],
      description: p.description || p.name,
      brand: { "@type": "Brand", name: "Afzala Shopping" },
      offers: {
        "@type": "Offer",
        url: window.location.href,
        priceCurrency: "PKR",
        price: Number(p.price),
        availability: p.inStock === false ? "https://schema.org/OutOfStock" : "https://schema.org/InStock",
        itemCondition: "https://schema.org/NewCondition"
      }
    };
    let ld = document.getElementById("dynamic-product-schema");
    if (!ld) {
      ld = document.createElement("script");
      ld.id = "dynamic-product-schema";
      ld.type = "application/ld+json";
      document.head.appendChild(ld);
    }
    ld.textContent = JSON.stringify(schema);

    const catInfo = CATEGORY_MAP[p.category] || { url: "/" };
    const bc = document.getElementById("pdp-breadcrumb");
    if (bc) {
      bc.innerHTML = `<a href="/">Home</a> › <a href="${catInfo.url}">${p.category}</a> › <span>${p.name}</span>`;
    }

    const gallery = Array.isArray(p.gallery) && p.gallery.length ? p.gallery : [p.image];
    const sizes = Array.isArray(p.sizes) && p.sizes.length ? p.sizes : ["Standard"];
    let selectedSize = sizes[0];
    const hasDiscount = p.comparePrice && Number(p.comparePrice) > Number(p.price);

    container.innerHTML = `
      <div class="pdp-grid">
        <div>
          <img id="pdp-main-img" class="pdp-main-img" src="${gallery[0]}" alt="${p.name} - Afzala Shopping" />
          ${
            gallery.length > 1
              ? `<div class="pdp-thumbs">${gallery
                  .map(
                    (img, i) =>
                      `<img src="${img}" class="${i === 0 ? "active" : ""}" data-thumb="${img}" alt="${p.name} photo ${i + 1}" />`
                  )
                  .join("")}</div>`
              : ""
          }
        </div>
        <div>
          <div class="product-meta" style="margin-bottom:6px;">${p.category} • ${p.subCategory}</div>
          <h1 style="margin:0 0 10px;font-size:clamp(24px,3vw,30px);line-height:1.25;">${p.name}</h1>
          <div class="product-price-row" style="margin-bottom:14px;">
            <span class="price-now" style="font-size:24px;">${formatPKR(p.price)}</span>
            ${hasDiscount ? `<span class="price-old" style="font-size:15px;">${formatPKR(p.comparePrice)}</span>` : ""}
          </div>
          <p style="color:#4E534B;font-size:15px;margin-bottom:18px;">${p.description || ""}</p>

          <div style="font-size:13px;font-weight:700;color:#3D433A;">Select Size / Variant:</div>
          <div class="size-selector" id="pdp-sizes">
            ${sizes.map((s, idx) => `<button type="button" class="size-btn ${idx === 0 ? "active" : ""}" data-size="${s}">${s}</button>`).join("")}
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:10px;">
            <button id="pdp-add-btn" class="btn btn-primary" style="flex:1;" ${p.inStock === false ? "disabled" : ""}>
              ${p.inStock === false ? "Out of Stock" : "Add to Bag — COD"}
            </button>
            <button id="pdp-buy-now" class="btn btn-outline" ${p.inStock === false ? "disabled" : ""}>
              Buy Now (COD)
            </button>
          </div>
          <button id="pdp-wa-order" class="btn btn-whatsapp btn-block" style="margin-top:10px;">
            Order Directly on WhatsApp
          </button>

          <ul class="pdp-specs">
            <li><strong>Details / Fabric / Spec:</strong> ${p.spec || "Premium Quality Guaranteed"}</li>
            <li><strong>Payment Method:</strong> Cash on Delivery (COD) all over Pakistan</li>
            <li><strong>Karachi Delivery:</strong> 1–2 working days (${formatPKR(storeSettings.karachiFee)})</li>
            <li><strong>Nationwide Delivery:</strong> 3–5 working days (${formatPKR(storeSettings.outstationFee)})</li>
            <li><strong>Free Delivery:</strong> Orders above ${formatPKR(storeSettings.freeShippingAbove)}</li>
            <li><strong>Exchange Policy:</strong> 7-day easy exchange (<a href="/shipping-policy" style="text-decoration:underline;color:#9C5E58;">Read Policy</a>)</li>
          </ul>
        </div>
      </div>
    `;

    container.querySelectorAll("[data-thumb]").forEach((img) => {
      img.addEventListener("click", () => {
        document.getElementById("pdp-main-img").src = img.dataset.thumb;
        container.querySelectorAll("[data-thumb]").forEach((t) => t.classList.remove("active"));
        img.classList.add("active");
      });
    });

    container.querySelectorAll("[data-size]").forEach((btn) => {
      btn.addEventListener("click", () => {
        selectedSize = btn.dataset.size;
        container.querySelectorAll("[data-size]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
      });
    });

    document.getElementById("pdp-add-btn")?.addEventListener("click", () => addToCart(p, selectedSize));
    document.getElementById("pdp-buy-now")?.addEventListener("click", () => {
      addToCart(p, selectedSize, false);
      openCheckoutModal();
    });
    document.getElementById("pdp-wa-order")?.addEventListener("click", () => {
      const num = (storeSettings.whatsappNumber || "923238798058").replace(/[^0-9]/g, "");
      const msg = [
        "Assalam-o-Alaikum Afzala Shopping! Main yeh item order karna chahta/chahti hoon:",
        "",
        `• Item: ${p.name}`,
        `• Option/Size: ${selectedSize}`,
        `• Price: ${formatPKR(p.price)}`,
        `• Link: ${window.location.href}`
      ].join("\n");
      window.open(`https://wa.me/${num}?text=${encodeURIComponent(msg)}`, "_blank");
    });

    const relGrid = document.getElementById("related-products-grid");
    if (relGrid) {
      let related = allProducts.filter((x) => x.category === p.category && x.id !== p.id).slice(0, 4);
      if (related.length < 4) {
        const extra = allProducts.filter((x) => x.id !== p.id && !related.some((r) => r.id === x.id)).slice(0, 4 - related.length);
        related = related.concat(extra);
      }
      relGrid.innerHTML = related.map(createProductCardHTML).join("");
      bindCardInteractiveEvents(relGrid);
    }
  });
}

// =========================================================================
// CART, QUICK VIEW SHELL & COD CHECKOUT
// =========================================================================
function addToCart(product, size, openDrawer = true) {
  const existing = cart.find((item) => item.id === product.id && item.size === size);
  if (existing) existing.qty += 1;
  else {
    cart.push({
      id: product.id,
      name: product.name,
      price: Number(product.price),
      image: product.image,
      size,
      qty: 1
    });
  }
  saveCart();
  showToast(`Added "${product.name}" (${size}) to Bag`);
  if (openDrawer) openCartDrawer();
}

function injectCartAndCheckoutUI() {
  if (document.getElementById("as-cart-drawer")) return;

  const wrapper = document.createElement("div");
  wrapper.innerHTML = `
    <div id="as-drawer-backdrop" class="drawer-backdrop"></div>
    <aside id="as-cart-drawer" class="cart-drawer" aria-label="Shopping Bag">
      <div class="drawer-header">
        <h3>Your Shopping Bag</h3>
        <button id="close-cart-btn" class="icon-btn" type="button">✕</button>
      </div>
      <div id="cart-items-list" class="drawer-body"></div>
      <div class="drawer-footer">
        <div style="display:flex;justify-content:space-between;font-weight:700;margin-bottom:6px;">
          <span>Subtotal</span>
          <span id="cart-subtotal-el">Rs. 0</span>
        </div>
        <div style="font-size:12px;color:#6E6A65;margin-bottom:12px;">Cash on Delivery charges calculated at checkout.</div>
        <button id="open-checkout-btn" class="btn btn-primary btn-block" type="button">Proceed to COD Checkout</button>
      </div>
    </aside>

    <div id="as-qv-modal" class="modal-overlay" role="dialog" aria-modal="true">
      <div class="modal-box qv-modal-box">
        <div style="display:flex;justify-content:flex-end;margin-bottom:8px;">
          <button id="close-qv-btn" class="icon-btn" type="button">✕</button>
        </div>
        <div id="as-qv-body"></div>
      </div>
    </div>

    <div id="as-checkout-modal" class="modal-overlay" role="dialog" aria-modal="true">
      <div class="modal-box">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
          <h3 style="margin:0;">Cash on Delivery (COD) Checkout</h3>
          <button id="close-checkout-btn" class="icon-btn" type="button">✕</button>
        </div>

        <form id="cod-checkout-form">
          <div class="form-group">
            <label for="cod-name">Full Name *</label>
            <input id="cod-name" class="form-control" type="text" required placeholder="e.g. Ayesha Siddiqui" />
          </div>
          <div class="form-group">
            <label for="cod-phone">Mobile / WhatsApp Number *</label>
            <input id="cod-phone" class="form-control" type="tel" required placeholder="e.g. 0300-1234567" />
          </div>
          <div class="form-group">
            <label for="cod-city">City *</label>
            <select id="cod-city" class="form-control" required>
              ${PAKISTAN_CITIES.map((c) => `<option value="${c}">${c}</option>`).join("")}
            </select>
          </div>
          <div class="form-group">
            <label for="cod-address">Complete Delivery Address *</label>
            <textarea id="cod-address" class="form-control" rows="2" required placeholder="House/Flat #, Street, Area/Block, Landmark"></textarea>
          </div>
          <div class="form-group">
            <label for="cod-notes">Order Notes (Optional)</label>
            <input id="cod-notes" class="form-control" type="text" placeholder="Delivery timing or special instruction..." />
          </div>

          <div style="background:#FAF5F0;border:1px solid #E8DCD5;border-radius:10px;padding:12px;margin-bottom:14px;font-size:13.5px;">
            <div style="display:flex;justify-content:space-between;margin-bottom:4px;"><span>Items Subtotal:</span><strong id="co-subtotal">Rs. 0</strong></div>
            <div style="display:flex;justify-content:space-between;margin-bottom:6px;"><span>COD Delivery Fee:</span><strong id="co-delivery">Rs. 250</strong></div>
            <div style="display:flex;justify-content:space-between;font-size:16px;border-top:1px solid #E8DCD5;padding-top:6px;"><span>Total Payable (COD):</span><strong id="co-total">Rs. 0</strong></div>
          </div>

          <button id="submit-cod-btn" type="submit" class="btn btn-primary btn-block">Confirm COD Order</button>
        </form>

        <div id="cod-success-view" style="display:none;text-align:center;padding:12px 0;">
          <div style="font-size:40px;margin-bottom:8px;">✅</div>
          <h3 style="margin:0 0 6px;">Order Confirmed!</h3>
          <p id="cod-order-summary" style="font-size:14px;color:#50544D;margin-bottom:16px;"></p>
          <a id="cod-wa-confirm-link" href="#" target="_blank" rel="noopener" class="btn btn-whatsapp btn-block" style="margin-bottom:10px;">Send Order Details on WhatsApp</a>
          <button id="cod-done-btn" type="button" class="btn btn-outline btn-block">Continue Shopping</button>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(wrapper);

  document.getElementById("close-cart-btn").addEventListener("click", closeCartDrawer);
  document.getElementById("as-drawer-backdrop").addEventListener("click", closeCartDrawer);
  document.getElementById("close-qv-btn").addEventListener("click", () => document.getElementById("as-qv-modal").classList.remove("open"));
  document.getElementById("as-qv-modal").addEventListener("click", (e) => {
    if (e.target.id === "as-qv-modal") e.target.classList.remove("open");
  });
  document.getElementById("open-checkout-btn").addEventListener("click", () => {
    if (!cart.length) return showToast("Your shopping bag is empty.");
    closeCartDrawer();
    openCheckoutModal();
  });
  document.getElementById("close-checkout-btn").addEventListener("click", closeCheckoutModal);
  document.getElementById("cod-done-btn").addEventListener("click", closeCheckoutModal);
  document.getElementById("cod-city").addEventListener("change", updateCheckoutSummary);
  document.getElementById("cod-checkout-form").addEventListener("submit", handleCheckoutSubmit);

  document.querySelectorAll("[data-open-cart]").forEach((btn) => btn.addEventListener("click", openCartDrawer));
  document.querySelectorAll("[data-open-wishlist]").forEach((btn) => btn.addEventListener("click", openWishlistModal));

  updateCartUI();
  updateWishlistUI();
}

function openCartDrawer() {
  document.getElementById("as-drawer-backdrop")?.classList.add("open");
  document.getElementById("as-cart-drawer")?.classList.add("open");
}
function closeCartDrawer() {
  document.getElementById("as-drawer-backdrop")?.classList.remove("open");
  document.getElementById("as-cart-drawer")?.classList.remove("open");
}
function openCheckoutModal() {
  document.getElementById("cod-checkout-form").style.display = "block";
  document.getElementById("cod-success-view").style.display = "none";
  updateCheckoutSummary();
  document.getElementById("as-checkout-modal")?.classList.add("open");
}
function closeCheckoutModal() {
  document.getElementById("as-checkout-modal")?.classList.remove("open");
}

function updateCheckoutSummary() {
  const city = document.getElementById("cod-city")?.value || "Karachi";
  const sub = getCartSubtotal();
  const fee = getDeliveryFee(city, sub);
  document.getElementById("co-subtotal").textContent = formatPKR(sub);
  document.getElementById("co-delivery").textContent = fee === 0 ? "FREE" : formatPKR(fee);
  document.getElementById("co-total").textContent = formatPKR(sub + fee);
}

function updateCartUI() {
  const count = cart.reduce((s, i) => s + i.qty, 0);
  document.querySelectorAll("[data-cart-count]").forEach((el) => (el.textContent = count));

  const listEl = document.getElementById("cart-items-list");
  const subEl = document.getElementById("cart-subtotal-el");
  if (!listEl) return;

  if (subEl) subEl.textContent = formatPKR(getCartSubtotal());
  if (!cart.length) {
    listEl.innerHTML = `<p style="text-align:center;color:#6E6A65;margin-top:42px;">Your shopping bag is empty. Explore Ladies, Kids, Gents, Bed Sheets, Perfumes &amp; Toys!</p>`;
    return;
  }

  listEl.innerHTML = cart
    .map(
      (item, idx) => `
      <div class="cart-item">
        <img src="${item.image || "/assets/images/ladies-1.svg"}" alt="${item.name}" />
        <div class="cart-item-info">
          <h4>${item.name}</h4>
          <div style="font-size:12px;color:#6E6A65;">Option: ${item.size} • ${formatPKR(item.price)}</div>
          <div class="qty-row">
            <button type="button" class="qty-btn" data-qty-dec="${idx}">-</button>
            <span style="font-size:13px;font-weight:700;">${item.qty}</span>
            <button type="button" class="qty-btn" data-qty-inc="${idx}">+</button>
            <button type="button" style="margin-left:auto;border:none;background:none;color:#B91C1C;font-size:12px;cursor:pointer;" data-qty-del="${idx}">Remove</button>
          </div>
        </div>
      </div>`
    )
    .join("");

  listEl.querySelectorAll("[data-qty-inc]").forEach((b) =>
    b.addEventListener("click", () => { cart[b.dataset.qtyInc].qty += 1; saveCart(); })
  );
  listEl.querySelectorAll("[data-qty-dec]").forEach((b) =>
    b.addEventListener("click", () => {
      const i = Number(b.dataset.qtyDec);
      if (cart[i].qty > 1) cart[i].qty -= 1;
      else cart.splice(i, 1);
      saveCart();
    })
  );
  listEl.querySelectorAll("[data-qty-del]").forEach((b) =>
    b.addEventListener("click", () => { cart.splice(Number(b.dataset.qtyDel), 1); saveCart(); })
  );
}

async function handleCheckoutSubmit(e) {
  e.preventDefault();
  if (!cart.length) return;

  const btn = document.getElementById("submit-cod-btn");
  btn.disabled = true;
  btn.textContent = "Placing Order...";

  const customerName = document.getElementById("cod-name").value.trim();
  const phone = document.getElementById("cod-phone").value.trim();
  const city = document.getElementById("cod-city").value;
  const address = document.getElementById("cod-address").value.trim();
  const notes = document.getElementById("cod-notes").value.trim();

  const subtotal = getCartSubtotal();
  const delivery = getDeliveryFee(city, subtotal);
  const total = subtotal + delivery;
  const orderId = "#AS-" + Math.floor(1000 + Math.random() * 9000);

  const orderData = {
    orderId,
    customerName,
    phone,
    city,
    address,
    notes,
    items: cart.map((i) => ({ id: i.id, name: i.name, size: i.size, qty: i.qty, price: i.price })),
    subtotal,
    delivery,
    total,
    paymentMethod: "Cash on Delivery (COD)",
    status: "Pending",
    createdAt: Date.now()
  };

  try {
    await addDoc(collection(db, "orders"), { ...orderData, serverTime: serverTimestamp() });
  } catch (err) {
    console.warn("Order local fallback:", err.message);
    const localOrders = JSON.parse(localStorage.getItem("afzala_local_orders_v2") || "[]");
    localOrders.unshift(orderData);
    localStorage.setItem("afzala_local_orders_v2", JSON.stringify(localOrders));
  }

  const itemsText = orderData.items
    .map((i) => `• ${i.name} (${i.size}) x${i.qty} = ${formatPKR(i.price * i.qty)}`)
    .join("\n");
  const waLines = [
    "Assalam-o-Alaikum Afzala Shopping!",
    `*New COD Order: ${orderId}*`,
    "",
    itemsText,
    "",
    `Subtotal: ${formatPKR(subtotal)}`,
    `Delivery (${city}): ${delivery === 0 ? "FREE" : formatPKR(delivery)}`,
    `*Total Payable: ${formatPKR(total)}*`,
    "",
    `Name: ${customerName}`,
    `Phone: ${phone}`,
    `Address: ${address}, ${city}`
  ];
  if (notes) waLines.push(`Notes: ${notes}`);
  const waMsg = waLines.join("\n");
  const num = (storeSettings.whatsappNumber || "923238798058").replace(/[^0-9]/g, "");

  document.getElementById("cod-order-summary").textContent = `Thank you ${customerName}! Order ${orderId} (${formatPKR(total)} COD) has been saved. Tap below to confirm on WhatsApp.`;
  document.getElementById("cod-wa-confirm-link").href = `https://wa.me/${num}?text=${encodeURIComponent(waMsg)}`;

  cart = [];
  saveCart();
  document.getElementById("cod-checkout-form").style.display = "none";
  document.getElementById("cod-success-view").style.display = "block";
  btn.disabled = false;
  btn.textContent = "Confirm COD Order";
}

function initContactForm() {
  const form = document.getElementById("as-contact-form");
  if (!form) return;
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = form.querySelector("button[type=submit]");
    btn.disabled = true;
    btn.textContent = "Sending...";
    const data = {
      name: form.querySelector("#c-name").value.trim(),
      phone: form.querySelector("#c-phone").value.trim(),
      email: form.querySelector("#c-email").value.trim(),
      subject: form.querySelector("#c-subject").value.trim(),
      message: form.querySelector("#c-message").value.trim(),
      createdAt: Date.now()
    };
    try {
      await addDoc(collection(db, "inquiries"), { ...data, serverTime: serverTimestamp() });
      showToast("Message sent! Our Karachi support team will reply shortly.");
      form.reset();
    } catch (err) {
      showToast("Message noted! You can also reach us directly on WhatsApp.");
    }
    btn.disabled = false;
    btn.textContent = "Send Message";
  });
}


// =========================================================================
// 15 FIVE-STAR CUSTOMER REVIEWS (English, Roman Urdu & Urdu + Live Firebase)
// =========================================================================
const DEFAULT_REVIEWS = [
  // English Reviews (5)
  {
    name: "Mahnoor Fatima",
    city: "Karachi",
    lang: "en",
    stars: 5,
    text: "Absolutely loved my outfit! The fabric quality is amazing and the design is even more beautiful in person. Will definitely shop again!"
  },
  {
    name: "Bilal Ahmed",
    city: "Lahore",
    lang: "en",
    stars: 5,
    text: "Great quality and excellent value for money. The product arrived just as shown on the website. Really happy with my purchase!"
  },
  {
    name: "Iqra Shah",
    city: "Islamabad",
    lang: "en",
    stars: 5,
    text: "I am so happy with my order. The material feels premium and the stitching is perfect. Highly recommended!"
  },
  {
    name: "Danish Khan",
    city: "Rawalpindi",
    lang: "en",
    stars: 5,
    text: "Amazing shopping experience! Loved the product quality and the overall design. Definitely worth buying!"
  },
  {
    name: "Zainab Malik",
    city: "Karachi",
    lang: "en",
    stars: 5,
    text: "Beautiful outfit with excellent quality. Everything was perfect, from the fabric to the finishing. I absolutely love it!"
  },
  // Roman Urdu Reviews (5)
  {
    name: "Ayesha Khan",
    city: "Karachi",
    lang: "roman",
    stars: 5,
    text: "Maine yahan se dress order ki thi aur mujhe bohat pasand aayi. Quality aur stitching dono zabardast hain. Bohat achha experience raha!"
  },
  {
    name: "Muhammad Hamza",
    city: "Lahore",
    lang: "roman",
    stars: 5,
    text: "Product bilkul pictures jaisa mila. Fabric quality bohat achi hai aur price bhi reasonable hai. Definitely recommended!"
  },
  {
    name: "Hira Ahmed",
    city: "Hyderabad",
    lang: "roman",
    stars: 5,
    text: "Mujhe apna parcel mil gaya hai aur dress bohat pyari hai. Fabric soft hai aur fitting bhi perfect hai. Thank you!"
  },
  {
    name: "Usman Ali",
    city: "Faisalabad",
    lang: "roman",
    stars: 5,
    text: "First time order kiya tha aur experience bohat acha raha. Quality expectations se bhi better thi. Highly recommended!"
  },
  {
    name: "Sana Malik",
    city: "Karachi",
    lang: "roman",
    stars: 5,
    text: "Bohat hi beautiful collection hai. Jo dress order ki thi woh bilkul waisi hi mili jaisi website par dekhi thi. Loved it!"
  },
  // Urdu Script Reviews (5)
  {
    name: "فاطمہ نور",
    city: "کراچی",
    lang: "ur",
    stars: 5,
    text: "میں نے یہاں سے سوٹ آرڈر کیا تھا اور مجھے بہت پسند آیا۔ کپڑے کا معیار بہت اچھا ہے اور ڈیزائن بھی بہت خوبصورت ہے۔"
  },
  {
    name: "محمد احمد",
    city: "لاہور",
    lang: "ur",
    stars: 5,
    text: "بہت زبردست کوالٹی ہے۔ جو پروڈکٹ آرڈر کی تھی وہ بالکل ویسی ہی ملی جیسی تصویر میں تھی۔ بہت اچھا تجربہ رہا۔"
  },
  {
    name: "عائشہ صدیقی",
    city: "کراچی",
    lang: "ur",
    stars: 5,
    text: "مجھے اپنا آرڈر مل گیا ہے اور ڈریس بہت پیاری ہے۔ کپڑا بھی اچھا ہے اور سلائی بھی بہترین ہے۔ بہت شکریہ!"
  },
  {
    name: "علی حسن",
    city: "اسلام آباد",
    lang: "ur",
    stars: 5,
    text: "پہلی بار آرڈر کیا تھا لیکن تجربہ بہت اچھا رہا۔ پروڈکٹ کی کوالٹی اور قیمت دونوں بہترین ہیں۔ دوبارہ ضرور خریداری کروں گا۔"
  },
  {
    name: "مریم خان",
    city: "ملتان",
    lang: "ur",
    stars: 5,
    text: "بہت خوبصورت کلیکشن ہے۔ مجھے اپنا سوٹ بہت پسند آیا۔ کوالٹی بھی زبردست ہے اور پیکنگ بھی اچھی تھی۔"
  }
];

let allReviews = [...DEFAULT_REVIEWS];
let activeReviewLang = "all";
let reviewsAutoTimer = null;

function initReviewsSection() {
  const track = document.getElementById("reviews-track");
  if (!track) return;

  injectReviewModal();

  function renderReviews() {
    const filtered = activeReviewLang === "all"
      ? allReviews
      : allReviews.filter((r) => r.lang === activeReviewLang);

    const totalEl = document.getElementById("rev-total-count");
    if (totalEl) totalEl.textContent = allReviews.length;

    const langLabels = { en: "English", roman: "Roman Urdu", ur: "اردو" };

    track.innerHTML = filtered
      .map((r) => {
        const isUr = r.lang === "ur";
        const initial = (r.name || "A").trim().charAt(0).toUpperCase();
        const starsStr = "★".repeat(Math.min(5, Math.max(1, Number(r.stars || 5))));
        return `
        <article class="review-card" ${isUr ? 'lang="ur"' : ""}>
          <div>
            <div class="review-top-row">
              <div class="review-stars" style="margin:0;">${starsStr}</div>
              <span class="review-lang-pill">${langLabels[r.lang] || "Verified"}</span>
            </div>
            <p class="${isUr ? "review-text-ur" : ""}">"${r.text}"</p>
          </div>
          <div class="review-author-row" ${isUr ? 'dir="rtl"' : ""}>
            <div class="review-avatar">${initial}</div>
            <div>
              <div class="review-author">${r.name} • <span class="review-city">${r.city || "Pakistan"}</span></div>
              <div class="review-verified">✓ 5-Star Customer Feedback</div>
            </div>
          </div>
        </article>`;
      })
      .join("");
  }

  document.querySelectorAll("[data-rev-lang]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeReviewLang = btn.dataset.revLang;
      document.querySelectorAll("[data-rev-lang]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      track.scrollTo({ left: 0, behavior: "smooth" });
      renderReviews();
    });
  });

  document.getElementById("rev-prev")?.addEventListener("click", () => {
    track.scrollBy({ left: -346, behavior: "smooth" });
  });
  document.getElementById("rev-next")?.addEventListener("click", () => {
    if (track.scrollLeft + track.clientWidth >= track.scrollWidth - 20) {
      track.scrollTo({ left: 0, behavior: "smooth" });
    } else {
      track.scrollBy({ left: 346, behavior: "smooth" });
    }
  });

  let revPaused = false;
  track.addEventListener("mouseenter", () => { revPaused = true; });
  track.addEventListener("mouseleave", () => { revPaused = false; });
  track.addEventListener("touchstart", () => { revPaused = true; }, { passive: true });

  clearInterval(reviewsAutoTimer);
  reviewsAutoTimer = setInterval(() => {
    if (revPaused) return;
    if (track.scrollLeft + track.clientWidth >= track.scrollWidth - 20) {
      track.scrollTo({ left: 0, behavior: "smooth" });
    } else {
      track.scrollBy({ left: 346, behavior: "smooth" });
    }
  }, 4200);

  renderReviews();

  // Also load any new live customer reviews submitted via Firebase
  try {
    onSnapshot(collection(db, "reviews"), (snap) => {
      const liveRevs = snap.docs
        .map((d) => d.data())
        .filter((r) => r && r.name && r.text)
        .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
      allReviews = [...liveRevs, ...DEFAULT_REVIEWS];
      const allBtn = document.querySelector('[data-rev-lang="all"]');
      if (allBtn) allBtn.textContent = `All (${allReviews.length})`;
      renderReviews();
    });
  } catch (err) {
    console.warn("Reviews Firebase listener skipped:", err.message);
  }
}

function injectReviewModal() {
  if (document.getElementById("as-review-modal")) return;
  const div = document.createElement("div");
  div.innerHTML = `
    <div id="as-review-modal" class="modal-overlay" role="dialog" aria-modal="true">
      <div class="modal-box">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <h3 style="margin:0;">Share Your Review</h3>
          <button id="close-review-modal" class="icon-btn" type="button">✕</button>
        </div>
        <form id="customer-review-form">
          <div class="form-group">
            <label for="rev-name">Your Name *</label>
            <input id="rev-name" class="form-control" required placeholder="e.g. Ayesha Khan" />
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <div class="form-group">
              <label for="rev-city">City *</label>
              <input id="rev-city" class="form-control" required value="Karachi" />
            </div>
            <div class="form-group">
              <label for="rev-lang">Language</label>
              <select id="rev-lang" class="form-control">
                <option value="roman">Roman Urdu</option>
                <option value="en">English</option>
                <option value="ur">اردو (Urdu)</option>
              </select>
            </div>
          </div>
          <div class="form-group">
            <label>Rating</label>
            <div class="star-picker" id="rev-star-picker">
              <button type="button" class="star-pick-btn active" data-star="5">★★★★★</button>
            </div>
            <input type="hidden" id="rev-stars" value="5" />
          </div>
          <div class="form-group">
            <label for="rev-text">Your Feedback *</label>
            <textarea id="rev-text" class="form-control" rows="3" required placeholder="Tell us about fabric quality, stitching, or delivery..."></textarea>
          </div>
          <button id="submit-rev-btn" type="submit" class="btn btn-primary btn-block">Publish Review</button>
        </form>
      </div>
    </div>
  `;
  document.body.appendChild(div);

  const modal = document.getElementById("as-review-modal");
  document.getElementById("open-review-modal-btn")?.addEventListener("click", () => modal.classList.add("open"));
  document.getElementById("close-review-modal")?.addEventListener("click", () => modal.classList.remove("open"));
  modal.addEventListener("click", (e) => { if (e.target.id === "as-review-modal") modal.classList.remove("open"); });

  document.getElementById("customer-review-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = document.getElementById("submit-rev-btn");
    btn.disabled = true;
    btn.textContent = "Publishing...";
    const payload = {
      name: document.getElementById("rev-name").value.trim(),
      city: document.getElementById("rev-city").value.trim() || "Pakistan",
      lang: document.getElementById("rev-lang").value,
      stars: Number(document.getElementById("rev-stars").value || 5),
      text: document.getElementById("rev-text").value.trim(),
      createdAt: Date.now()
    };
    try {
      await addDoc(collection(db, "reviews"), { ...payload, serverTime: serverTimestamp() });
      showToast("Shukriya! Your review is now live.");
      e.target.reset();
      modal.classList.remove("open");
    } catch (err) {
      allReviews.unshift(payload);
      showToast("Review submitted! Thank you.");
      e.target.reset();
      modal.classList.remove("open");
    }
    btn.disabled = false;
    btn.textContent = "Publish Review";
  });
}

document.addEventListener("DOMContentLoaded", () => {
  injectCartAndCheckoutUI();
  loadSettings();
  initCatalogPage();
  initProductDetailPage();
  initReviewsSection();
  initContactForm();
});
