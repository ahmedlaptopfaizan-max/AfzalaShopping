// Afzala Shopping Storefront JS — Live Firebase Firestore + COD + WhatsApp + SEO Schema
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
const LOCAL_PRODUCTS_KEY = "afzala_products_cache_v2";
const LOCAL_SETTINGS_KEY = "afzala_settings_cache_v2";

let allProducts = [];
let storeSettings = { ...DEFAULT_SETTINGS };
let cart = JSON.parse(localStorage.getItem(CART_KEY) || "[]");
let activeSubCategory = "All";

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

// Normalize both new and legacy Firestore product documents safely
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
      (err) => console.warn("Firestore products listener fallback:", err.message)
    );
  } catch (err) {
    console.warn("Firestore init fallback:", err.message);
  }
}

function createProductCardHTML(p) {
  const hasDiscount = p.comparePrice && Number(p.comparePrice) > Number(p.price);
  const pct = hasDiscount ? Math.round(((p.comparePrice - p.price) / p.comparePrice) * 100) : 0;
  const sizesText = Array.isArray(p.sizes) && p.sizes.length ? p.sizes.join(", ") : "Standard";
  const pdpUrl = `/product?slug=${encodeURIComponent(p.slug || p.id)}`;

  return `
    <article class="product-card">
      <a href="${pdpUrl}" class="product-img-wrap" aria-label="${p.name}">
        <img src="${p.image || "/assets/images/ladies-1.svg"}" alt="${p.name} - Afzala Shopping Pakistan" loading="lazy" />
        ${hasDiscount ? `<span class="badge-discount">-${pct}%</span>` : ""}
        ${p.inStock === false ? `<div class="badge-out">OUT OF STOCK</div>` : ""}
      </a>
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
          <a href="${pdpUrl}" class="btn btn-outline btn-sm">View</a>
        </div>
      </div>
    </article>
  `;
}

function initCatalogPage() {
  const grid = document.getElementById("product-grid");
  if (!grid) return;

  const pageCategory = grid.dataset.category || "All";
  const searchInput = document.getElementById("catalog-search");
  const sizeSelect = document.getElementById("filter-size");
  const sortSelect = document.getElementById("filter-sort");
  const subcatWrap = document.getElementById("subcat-pills");
  const countEl = document.getElementById("catalog-count");

  function matchCategory(prodCat, target) {
    if (target === "All") return true;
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

  function buildSubCatPills() {
    if (!subcatWrap) return;
    const base = allProducts.filter((p) => matchCategory(p.category, pageCategory));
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
    const q = (searchInput?.value || "").trim().toLowerCase();
    const size = sizeSelect?.value || "All";
    const sort = sortSelect?.value || "featured";

    let list = allProducts.filter((p) => {
      if (!matchCategory(p.category, pageCategory)) return false;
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
      grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:42px 16px;color:#6E6A65;background:#FFFFFF;border:1px dashed #D9C6BE;border-radius:12px;">No items matched this filter. Try clearing the search or choosing another option.</div>`;
      return;
    }

    grid.innerHTML = list.map(createProductCardHTML).join("");
    grid.querySelectorAll("[data-add-cart]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const prod = allProducts.find((x) => x.id === btn.dataset.addCart);
        if (!prod) return;
        const defaultOpt = Array.isArray(prod.sizes) && prod.sizes.length ? prod.sizes[0] : "Standard";
        addToCart(prod, defaultOpt);
      });
    });
  }

  searchInput?.addEventListener("input", renderGrid);
  sizeSelect?.addEventListener("change", renderGrid);
  sortSelect?.addEventListener("change", renderGrid);

  loadProducts(() => {
    buildSubCatPills();
    renderGrid();
  });
}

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
      relGrid.querySelectorAll("[data-add-cart]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const prod = allProducts.find((x) => x.id === btn.dataset.addCart);
          if (prod) addToCart(prod, prod.sizes?.[0] || "Standard");
        });
      });
    }
  });
}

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
  document.getElementById("open-checkout-btn").addEventListener("click", () => {
    if (!cart.length) return showToast("Your shopping bag is empty.");
    closeCartDrawer();
    openCheckoutModal();
  });
  document.getElementById("close-checkout-btn").addEventListener("click", closeCheckoutModal);
  document.getElementById("cod-done-btn").addEventListener("click", closeCheckoutModal);
  document.getElementById("cod-city").addEventListener("change", updateCheckoutSummary);
  document.getElementById("cod-checkout-form").addEventListener("submit", handleCheckoutSubmit);

  document.querySelectorAll("[data-open-cart]").forEach((btn) => {
    btn.addEventListener("click", openCartDrawer);
  });

  updateCartUI();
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

document.addEventListener("DOMContentLoaded", () => {
  injectCartAndCheckoutUI();
  loadSettings();
  initCatalogPage();
  initProductDetailPage();
  initContactForm();
});
