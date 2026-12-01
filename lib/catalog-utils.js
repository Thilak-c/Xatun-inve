export const DEFAULT_CATEGORIES = [
  { slug: "ladies-bags", name: "Ladies Bags", subcategories: [] },
  { slug: "belts", name: "Belts", subcategories: ["Men", "Women"] },
  { slug: "mens-footwear", name: "Men Footwear", subcategories: [] },
  { slug: "womens-footwear", name: "Women Footwear", subcategories: ["Flats", "Sneakers", "Heels"] },
  {
    slug: "men-clothing",
    name: "Men Clothing",
    subcategories: ["T-Shirts", "Polo", "Hoodies", "Jackets", "Sweatshirts", "Winterwear"],
  },
  {
    slug: "women-clothing",
    name: "Women Clothing",
    subcategories: ["T-Shirts", "Shirts", "Coord Set", "Jeans", "Shorts", "Winterwear"],
  },
  {
    slug: "jewellery",
    name: "Jewellery",
    subcategories: ["Bracelets", "Earrings", "Necklace", "Brooch", "Hair Clips"],
  },
  { slug: "caps", name: "Caps", subcategories: [] },
  { slug: "stoles", name: "Stoles", subcategories: ["Summer Stoles", "Winter Stoles"] },
  { slug: "sunglasses", name: "Sunglasses", subcategories: ["Eyeglasses", "Sunglasses"] },
  { slug: "laptop-bags", name: "Laptop Bags", subcategories: [] },
  { slug: "wallets", name: "Wallets", subcategories: [] },
  { slug: "backpacks", name: "Backpacks", subcategories: [] },
  { slug: "duffles", name: "Duffles", subcategories: [] },
  { slug: "messenger-bags", name: "Messenger Bags", subcategories: [] },
];

export const SIZE_PRESETS = {
  clothing: ["XS", "S", "M", "L", "XL", "XXL", "XXXL"],
  footwear: ["36", "37", "38", "39", "40", "41", "42", "43", "44", "45"],
  belts: ["85", "90", "95", "100", "105", "110", "115"],
  jeans: ["28", "30", "32", "34", "36", "38"],
  general: ["Free Size"],
};

const CLOTHING_SIZE_ORDER = ["xs", "s", "m", "l", "xl", "xxl", "xxxl", "xxxxl", "xxxxxl", "xxxxxxl"];

export function slugify(value) {
  return String(value ?? "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

/**
 * Sort sizes consistently: standard clothing sizes (XS..6XL) in logical order,
 * numeric/other sizes via natural collation, and "Free Size" always last.
 */
export function sortSizes(list) {
  return [...new Set((list || []).map((s) => String(s).trim()).filter(Boolean))].sort((a, b) => {
    const aLower = a.toLowerCase();
    const bLower = b.toLowerCase();

    if (aLower.includes("free") && !bLower.includes("free")) return 1;
    if (bLower.includes("free") && !aLower.includes("free")) return -1;

    const aRank = CLOTHING_SIZE_ORDER.indexOf(aLower);
    const bRank = CLOTHING_SIZE_ORDER.indexOf(bLower);

    if (aRank !== -1 && bRank !== -1) return aRank - bRank;
    if (aRank !== -1) return -1;
    if (bRank !== -1) return 1;

    return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
  });
}

export function formatUpdatedTimestamp(isoString) {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}
