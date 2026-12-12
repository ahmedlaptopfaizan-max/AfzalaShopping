// Afzala Shopping Live Firebase Configuration (Project: afzalashopping)
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAnalytics } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-analytics.js";
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

export const firebaseConfig = {
  apiKey: "AIzaSyDYLpbbaod-AVT2jeIlIP2G1-SKKgRkg_c",
  authDomain: "afzalashopping.firebaseapp.com",
  projectId: "afzalashopping",
  storageBucket: "afzalashopping.firebasestorage.app",
  messagingSenderId: "429640698808",
  appId: "1:429640698808:web:acd18e34ced73f10d9dd4d",
  measurementId: "G-SL6KRN2G89"
};

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
try {
  getAnalytics(app);
} catch (e) {
  // Analytics may be skipped in private/ad-blocked browsers
}

export {
  collection,
  doc,
  getDoc,
  getDocs,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  serverTimestamp
};

export const SETTINGS_DOC_ID = "afzalaStoreConfig";

export const DEFAULT_SETTINGS = {
  brandName: "Afzala Shopping",
  whatsappNumber: "923238798058",
  email: "support@afzalashopping.pk",
  city: "Karachi, Pakistan",
  karachiFee: 250,
  outstationFee: 300,
  freeShippingAbove: 5000,
  announcement: "Karachi Express COD (1-2 Days) • Nationwide Pakistan Delivery • Free Shipping above Rs. 5,000",
  adminPassword: "Ahmed123###",
  adsenseClientId: ""
};

export const CATEGORY_MAP = {
  Ladies: {
    url: "/ladies-dresses",
    subCategories: ["Unstitched", "Stitched", "Pret", "Party Wear", "Abaya / Dupatta", "Winter Wear"],
    variants: ["Unstitched", "XS", "S", "M", "L", "XL"]
  },
  Kids: {
    url: "/kids-dresses",
    subCategories: ["Girls Frocks", "Girls Jumpsuits", "Kids Festive", "Boys Kurta", "Boys Casual", "Baby Wear"],
    variants: ["2-3Y", "4-5Y", "6-7Y", "8-9Y", "10-11Y", "12-13Y"]
  },
  Gents: {
    url: "/gents-wear",
    subCategories: ["Shalwar Kameez", "Cotton Kurta", "Wash & Wear", "Waistcoat", "Casual Shirts", "Festive Wear"],
    variants: ["S", "M", "L", "XL", "XXL"]
  },
  "Bed Sheets": {
    url: "/bed-sheets",
    subCategories: ["Cotton Printed", "Satin / Stripe", "Bridal Set", "Fitted Sheet", "Kids Bed Sheet", "Comforter Set"],
    variants: ["Single", "Double", "Queen Size", "King Size"]
  },
  Perfumes: {
    url: "/perfumes",
    subCategories: ["Ladies Perfume", "Gents Perfume", "Unisex Oud", "Attar / Oil", "Body Mist", "Gift Set"],
    variants: ["12ml Attar", "30ml", "50ml", "100ml", "Gift Set"]
  },
  "Kids Toys": {
    url: "/kids-toys",
    subCategories: ["Educational Toys", "RC Cars & Vehicles", "Dolls & Plush", "Building Blocks", "Baby & Toddler", "Outdoor Play"],
    variants: ["1-3 Years", "3-6 Years", "6-10 Years", "Standard"]
  }
};

export const STARTER_PRODUCTS = [
  {
    id: "as-starter-1",
    slug: "blush-rose-3pc-embroidered-lawn-suit",
    name: "Blush Rose 3-Piece Embroidered Lawn Suit",
    category: "Ladies",
    subCategory: "Unstitched",
    price: 3650,
    comparePrice: 4400,
    spec: "Premium 90/70 Airjet Lawn with Chiffon Dupatta",
    sizes: ["Unstitched", "S", "M", "L"],
    image: "/assets/images/ladies-1.svg",
    gallery: ["/assets/images/ladies-1.svg"],
    description: "Soft pastel dusty-rose summer lawn 3-piece suit with delicate neckline embroidery. Airy, comfortable, and tailored for Karachi and nationwide Pakistani summers.",
    inStock: true,
    featured: true,
    createdAt: 1734048000012
  },
  {
    id: "as-starter-2",
    slug: "ivory-stitched-cotton-pret-kurti",
    name: "Ivory Cream Stitched Cotton Pret Kurti",
    category: "Ladies",
    subCategory: "Stitched",
    price: 2290,
    comparePrice: 2800,
    spec: "100% Combed Summer Cotton",
    sizes: ["XS", "S", "M", "L", "XL"],
    image: "/assets/images/ladies-2.svg",
    gallery: ["/assets/images/ladies-2.svg"],
    description: "Clean modern boutique kurti in soft cream cotton with neat overlocked stitching—ideal for office, university, and everyday wear.",
    inStock: true,
    featured: true,
    createdAt: 1734048000011
  },
  {
    id: "as-starter-3",
    slug: "girls-blush-floral-cotton-summer-frock",
    name: "Girls Blush Floral Cotton Summer Frock",
    category: "Kids",
    subCategory: "Girls Frocks",
    price: 1690,
    comparePrice: 2150,
    spec: "Soft 100% Breathable Pure Cotton",
    sizes: ["2-3Y", "4-5Y", "6-7Y", "8-9Y", "10-11Y"],
    image: "/assets/images/kids-1.svg",
    gallery: ["/assets/images/kids-1.svg"],
    description: "Gentle skin-friendly cotton frock for girls with smooth inner seams and breathable flare designed for warm Pakistani weather.",
    inStock: true,
    featured: true,
    createdAt: 1734048000010
  },
  {
    id: "as-starter-4",
    slug: "boys-sage-cotton-kurta-shalwar-set",
    name: "Boys Sage Cotton Kurta Shalwar Set",
    category: "Kids",
    subCategory: "Boys Kurta",
    price: 1950,
    comparePrice: 2400,
    spec: "Soft Blended Summer Cotton",
    sizes: ["2-3Y", "4-5Y", "6-7Y", "8-9Y", "10-11Y", "12-13Y"],
    image: "/assets/images/kids-2.svg",
    gallery: ["/assets/images/kids-2.svg"],
    description: "Smart boys cotton kurta with soft mandarin collar and comfortable elastic waistband shalwar for Jumma, Eid, and family dinners.",
    inStock: true,
    featured: true,
    createdAt: 1734048000009
  },
  {
    id: "as-starter-5",
    slug: "gents-warm-sand-wash-and-wear-shalwar-kameez",
    name: "Warm Sand Grace Wash & Wear Shalwar Kameez",
    category: "Gents",
    subCategory: "Shalwar Kameez",
    price: 3750,
    comparePrice: 4500,
    spec: "Fall-Finish Wrinkle-Resistant Wash & Wear",
    sizes: ["S", "M", "L", "XL", "XXL"],
    image: "/assets/images/gents-1.svg",
    gallery: ["/assets/images/gents-1.svg"],
    description: "Tailored men's shalwar kameez in warm sand tone with smooth drape, crisp collar bukram, and easy-care finish for year-round wear.",
    inStock: true,
    featured: true,
    createdAt: 1734048000008
  },
  {
    id: "as-starter-6",
    slug: "gents-olive-karachi-cotton-kurta",
    name: "Olive Slate Karachi Summer Cotton Kurta",
    category: "Gents",
    subCategory: "Cotton Kurta",
    price: 2290,
    comparePrice: 2750,
    spec: "100% Pure Breathable Cotton",
    sizes: ["S", "M", "L", "XL"],
    image: "/assets/images/gents-2.svg",
    gallery: ["/assets/images/gents-2.svg"],
    description: "Lightweight pure cotton kurta specially made for Karachi's warm climate. Pairs cleanly with white shalwar or casual trousers.",
    inStock: true,
    featured: true,
    createdAt: 1734048000007
  },
  {
    id: "as-starter-7",
    slug: "blush-floral-cotton-king-bed-sheet-set",
    name: "Blush Floral 100% Cotton King Bed Sheet Set",
    category: "Bed Sheets",
    subCategory: "Cotton Printed",
    price: 2650,
    comparePrice: 3250,
    spec: "Export-Quality Cotton • 1 King Sheet + 2 Pillow Covers",
    sizes: ["Double", "Queen Size", "King Size"],
    image: "/assets/images/bedsheet-1.svg",
    gallery: ["/assets/images/bedsheet-1.svg"],
    description: "Colorfast soft Pakistani cotton bed sheet set with 2 matching pillow covers. Cool, breathable, and lint-free after repeated washes.",
    inStock: true,
    featured: true,
    createdAt: 1734048000006
  },
  {
    id: "as-starter-8",
    slug: "cream-hotel-stripe-satin-cotton-bed-sheet",
    name: "Cream Hotel-Stripe Satin Cotton Bed Sheet",
    category: "Bed Sheets",
    subCategory: "Satin / Stripe",
    price: 3150,
    comparePrice: 3800,
    spec: "300 Thread Count Cotton Satin • 1 Sheet + 2 Pillow Covers",
    sizes: ["Single", "Queen Size", "King Size"],
    image: "/assets/images/bedsheet-2.svg",
    gallery: ["/assets/images/bedsheet-2.svg"],
    description: "Hotel-style cream satin stripe bed sheet that brings calm boutique elegance to your bedroom while staying cool in summer.",
    inStock: true,
    featured: false,
    createdAt: 1734048000005
  },
  {
    id: "as-starter-9",
    slug: "velvet-rose-oud-eau-de-parfum-100ml",
    name: "Velvet Rose & Oud Eau De Parfum",
    category: "Perfumes",
    subCategory: "Unisex Oud",
    price: 2450,
    comparePrice: 3100,
    spec: "EDP Concentration • 8-10 Hours Lasting in Humid Weather",
    sizes: ["50ml", "100ml"],
    image: "/assets/images/perfume-1.svg",
    gallery: ["/assets/images/perfume-1.svg"],
    description: "Signature floral-woody Eau De Parfum blending Damascus rose with soft amber and smooth oud—crafted to last in Pakistan's warm climate.",
    inStock: true,
    featured: true,
    createdAt: 1734048000004
  },
  {
    id: "as-starter-10",
    slug: "royal-amber-musk-concentrated-attar-12ml",
    name: "Royal Amber & White Musk Attar Oil",
    category: "Perfumes",
    subCategory: "Attar / Oil",
    price: 1350,
    comparePrice: 1750,
    spec: "100% Alcohol-Free Concentrated Roll-On Oil",
    sizes: ["12ml Attar", "Gift Set"],
    image: "/assets/images/perfume-2.svg",
    gallery: ["/assets/images/perfume-2.svg"],
    description: "Clean, long-lasting alcohol-free attar with warm amber and fresh musk notes suitable for daily wear and Jumma.",
    inStock: true,
    featured: false,
    createdAt: 1734048000003
  },
  {
    id: "as-starter-11",
    slug: "wooden-montessori-building-blocks-set",
    name: "Wooden Montessori Educational Blocks Set",
    category: "Kids Toys",
    subCategory: "Educational Toys",
    price: 1850,
    comparePrice: 2300,
    spec: "Smooth Non-Toxic Finish • Safe Rounded Edges",
    sizes: ["1-3 Years", "3-6 Years"],
    image: "/assets/images/toys-1.svg",
    gallery: ["/assets/images/toys-1.svg"],
    description: "Screen-free Montessori wooden building blocks that encourage creativity, color recognition, and motor skills safely.",
    inStock: true,
    featured: true,
    createdAt: 1734048000002
  },
  {
    id: "as-starter-12",
    slug: "kids-smart-creative-learning-play-kit",
    name: "Kids Creative STEM Learning Play Kit",
    category: "Kids Toys",
    subCategory: "Building Blocks",
    price: 2190,
    comparePrice: 2650,
    spec: "BPA-Free Durable ABS • 60+ Interlocking Pieces",
    sizes: ["3-6 Years", "6-10 Years", "Standard"],
    image: "/assets/images/toys-2.svg",
    gallery: ["/assets/images/toys-2.svg"],
    description: "Engaging interlocking builder toy kit ideal for birthday gifts and screen-free afternoon play for boys and girls.",
    inStock: true,
    featured: false,
    createdAt: 1734048000001
  }
];
