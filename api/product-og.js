// Vercel Serverless Function: Dynamic Open Graph Preview for Individual Products (WhatsApp / Facebook / X)
const PROJECT_ID = "afzalashopping";
const FIRESTORE_BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents`;

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .split('"').join("&quot;");
}

function slugify(s) {
  return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

function getField(fields, key) {
  if (!fields || !fields[key]) return "";
  const v = fields[key];
  if (v.stringValue !== undefined) return v.stringValue;
  if (v.integerValue !== undefined) return Number(v.integerValue);
  if (v.doubleValue !== undefined) return Number(v.doubleValue);
  if (v.booleanValue !== undefined) return v.booleanValue;
  return "";
}

function extractImage(fields) {
  const direct = getField(fields, "image") || getField(fields, "imageUrl") || getField(fields, "img");
  if (direct) return direct;
  const arr = fields && fields.gallery && fields.gallery.arrayValue && fields.gallery.arrayValue.values;
  if (Array.isArray(arr) && arr.length && arr[0].stringValue) return arr[0].stringValue;
  return "";
}

async function findProductDoc(slug) {
  if (!slug) return null;

  try {
    const qRes = await fetch(`${FIRESTORE_BASE}:runQuery`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: "products" }],
          where: {
            fieldFilter: {
              field: { fieldPath: "slug" },
              op: "EQUAL",
              value: { stringValue: slug }
            }
          },
          limit: 1
        }
      })
    });
    if (qRes.ok) {
      const rows = await qRes.json();
      if (Array.isArray(rows) && rows[0] && rows[0].document) {
        return rows[0].document;
      }
    }
  } catch (e) {}

  try {
    const dRes = await fetch(`${FIRESTORE_BASE}/products/${encodeURIComponent(slug)}`);
    if (dRes.ok) {
      const doc = await dRes.json();
      if (doc && doc.fields) return doc;
    }
  } catch (e) {}

  try {
    const lRes = await fetch(`${FIRESTORE_BASE}/products?pageSize=100`);
    if (lRes.ok) {
      const data = await lRes.json();
      const docs = Array.isArray(data.documents) ? data.documents : [];
      for (const doc of docs) {
        const docId = (doc.name || "").split("/").pop();
        const nm = getField(doc.fields, "name") || getField(doc.fields, "title");
        const genSlug = `${slugify(nm)}-${docId.slice(0, 5)}`;
        if (docId === slug || genSlug === slug || getField(doc.fields, "slug") === slug) {
          return doc;
        }
      }
    }
  } catch (e) {}

  return null;
}

module.exports = async function handler(req, res) {
  const host = req.headers["x-forwarded-host"] || req.headers.host || "afzalashopping.vercel.app";
  const slug = String((req.query && req.query.slug) || "").trim();
  const pageUrl = slug
    ? `https://${host}/product?slug=${encodeURIComponent(slug)}`
    : `https://${host}/`;

  let title = "Afzala Shopping Pakistan — Ladies, Kids, Gents, Bed Sheets, Perfumes & Toys";
  let description = "Shop online at Afzala Shopping with fast Cash on Delivery in Karachi (1-2 days) and nationwide across Pakistan.";
  let imageUrl = `https://${host}/assets/images/og-banner.jpg`;
  let isCustomPhoto = false;

  try {
    const doc = await findProductDoc(slug);
    if (doc && doc.fields) {
      const f = doc.fields;
      const name = getField(f, "name") || getField(f, "title") || "Afzala Shopping Product";
      const price = Number(getField(f, "price") || 0);
      const spec = getField(f, "spec") || getField(f, "fabric") || "";
      const rawDesc = getField(f, "description") || spec;
      const priceText = price > 0 ? `Rs. ${price.toLocaleString("en-PK")}` : "";

      title = priceText ? `${name} — ${priceText} | Afzala Shopping` : `${name} | Afzala Shopping`;
      description = `${priceText ? `Order now for ${priceText} (Cash on Delivery). ` : ""}${rawDesc || "Fast COD delivery in Karachi & all Pakistan."}`.slice(0, 220);

      const rawImg = extractImage(f);
      if (typeof rawImg === "string" && /^data:image\/(?:jpeg|jpg|png|webp);base64,/i.test(rawImg)) {
        imageUrl = `https://${host}/api/product-image?slug=${encodeURIComponent(slug)}`;
        isCustomPhoto = true;
      } else if (typeof rawImg === "string" && /^https?:\/\//i.test(rawImg) && !/\.svg(\?|$)/i.test(rawImg)) {
        imageUrl = rawImg;
        isCustomPhoto = true;
      }
    }
  } catch (err) {
    // Keep clean brand banner defaults
  }

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}" />
  <meta property="og:type" content="product" />
  <meta property="og:site_name" content="Afzala Shopping" />
  <meta property="og:url" content="${escapeHtml(pageUrl)}" />
  <meta property="og:title" content="${escapeHtml(title)}" />
  <meta property="og:description" content="${escapeHtml(description)}" />
  <meta property="og:image" content="${escapeHtml(imageUrl)}" />
  <meta property="og:image:secure_url" content="${escapeHtml(imageUrl)}" />
  <meta property="og:image:type" content="image/jpeg" />
  ${isCustomPhoto ? "" : '<meta property="og:image:width" content="1200" />\n  <meta property="og:image:height" content="630" />'}
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(title)}" />
  <meta name="twitter:description" content="${escapeHtml(description)}" />
  <meta name="twitter:image" content="${escapeHtml(imageUrl)}" />
</head>
<body>
  <h1>${escapeHtml(title)}</h1>
  <p>${escapeHtml(description)}</p>
</body>
</html>`;

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=300, s-maxage=300");
  return res.status(200).send(html);
};
