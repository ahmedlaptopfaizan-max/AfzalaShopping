// Vercel Serverless Function: Serves live Firebase product image for WhatsApp & Facebook previews
const PROJECT_ID = "afzalashopping";
const FIRESTORE_BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents`;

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

  // 1. Exact slug query via Firestore REST runQuery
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

  // 2. Direct document ID lookup
  try {
    const dRes = await fetch(`${FIRESTORE_BASE}/products/${encodeURIComponent(slug)}`);
    if (dRes.ok) {
      const doc = await dRes.json();
      if (doc && doc.fields) return doc;
    }
  } catch (e) {}

  // 3. Fallback scan for legacy products without stored slug field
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
  const fallbackBanner = `https://${host}/assets/images/og-banner.jpg`;
  const slug = String((req.query && req.query.slug) || "").trim();

  try {
    const doc = await findProductDoc(slug);
    const img = doc && doc.fields ? extractImage(doc.fields) : "";

    // Base64 uploaded image from Admin Panel -> decode and serve as real JPEG/PNG bytes
    const dataMatch = typeof img === "string" && img.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,(.+)$/i);
    if (dataMatch) {
      const mime = dataMatch[1].toLowerCase() === "image/jpg" ? "image/jpeg" : dataMatch[1].toLowerCase();
      const buf = Buffer.from(dataMatch[2], "base64");
      res.setHeader("Content-Type", mime);
      res.setHeader("Content-Length", String(buf.length));
      res.setHeader("Cache-Control", "public, max-age=3600, s-maxage=3600");
      return res.status(200).send(buf);
    }

    // External HTTPS raster image URL
    if (typeof img === "string" && /^https?:\/\//i.test(img) && !/\.svg(\?|$)/i.test(img)) {
      res.setHeader("Cache-Control", "public, max-age=1800, s-maxage=1800");
      return res.redirect(302, img);
    }
  } catch (err) {
    // Graceful fallback below
  }

  res.setHeader("Cache-Control", "public, max-age=1800, s-maxage=1800");
  return res.redirect(302, fallbackBanner);
};
