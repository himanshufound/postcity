/**
 * Poster store catalog — the single source of truth for what we sell.
 *
 * This module is intentionally self-contained (no `@/` imports) so it can be
 * shared verbatim by BOTH the browser UI and the backend server. The server
 * treats the prices and product UIDs here as authoritative — the client price
 * is never trusted at checkout.
 *
 * ⚠️  BEFORE GOING LIVE: replace every `gelatoProductUid` below with a REAL
 *     product UID copied from your Gelato dashboard (Catalogue → the exact
 *     size / paper / frame combination). Do NOT guess the string format — the
 *     UID encodes size, orientation, paper and framing. Checkout is blocked for
 *     any variant whose UID still starts with PLACEHOLDER_UID_PREFIX.
 */

export const CURRENCY = "USD";
export const CM_PER_INCH = 2.54;

/** Gelato's absolute minimum printable resolution. Below this we hard-block. */
export const MIN_ACCEPTABLE_DPI = 150;
/** At/above this we call the quality "good"; ≥300 is "excellent". */
export const GOOD_DPI = 200;
export const EXCELLENT_DPI = 300;

/** Largest poster dimension postcity's UI allows (see core/config.ts). */
export const MAX_DESIGN_CM = 45;

/** "w:h", e.g. "2:3". Free-form so odd print ratios (photo sizes, etc.) fit too. */
export type AspectRatio = string;
export type FrameId = "none" | "black";

export interface FrameOption {
  id: FrameId;
  label: string;
}

export const FRAMES: FrameOption[] = [
  { id: "none", label: "No frame (print only)" },
  { id: "black", label: "Black wooden frame" },
];

export interface PosterSize {
  id: string;
  label: string;
  ratio: AspectRatio;
  /** Physical print dimensions in centimetres (what the customer receives). */
  widthCm: number;
  heightCm: number;
}

export const SIZES: PosterSize[] = [
  // 13×18cm (5R photo print) — a REAL Gelato product, wired in so you can run
  // one genuine end-to-end order today (Phase 1's "prove the pipe works"
  // step). It's a small photo print, not a poster — replace/expand once you
  // pick real poster-size productUids from your Gelato catalogue.
  { id: "13x18", label: "13 × 18 cm (test print)", ratio: "13:18", widthCm: 13, heightCm: 18 },
  { id: "20x30", label: "20 × 30 cm", ratio: "2:3", widthCm: 20, heightCm: 30 },
  { id: "30x40", label: "30 × 40 cm", ratio: "3:4", widthCm: 30, heightCm: 40 },
  { id: "30x45", label: "30 × 45 cm", ratio: "2:3", widthCm: 30, heightCm: 45 },
];

export interface ProductVariant {
  sizeId: string;
  frame: FrameId;
  /** REAL Gelato product UID goes here — see the warning at the top of the file. */
  gelatoProductUid: string;
  /** Retail price charged to the customer, in minor units (cents). */
  priceCents: number;
}

export const PLACEHOLDER_UID_PREFIX = "REPLACE_ME";

/**
 * Size × frame price + fulfilment table. Prices are placeholders — set them
 * from (Gelato cost + your margin + expected shipping). One row per variant we
 * actually sell.
 */
export const VARIANTS: ProductVariant[] = [
  {
    sizeId: "13x18",
    frame: "none",
    gelatoProductUid: "flat_130x180-mm-5r_170-gsm-65lb-coated-silk_4-0_ver",
    priceCents: 900,
  },
  { sizeId: "20x30", frame: "none", gelatoProductUid: `${PLACEHOLDER_UID_PREFIX}_poster_20x30_matte`, priceCents: 2900 },
  { sizeId: "20x30", frame: "black", gelatoProductUid: `${PLACEHOLDER_UID_PREFIX}_poster_20x30_black_frame`, priceCents: 5900 },
  { sizeId: "30x40", frame: "none", gelatoProductUid: `${PLACEHOLDER_UID_PREFIX}_poster_30x40_matte`, priceCents: 3900 },
  { sizeId: "30x40", frame: "black", gelatoProductUid: `${PLACEHOLDER_UID_PREFIX}_poster_30x40_black_frame`, priceCents: 7900 },
  { sizeId: "30x45", frame: "none", gelatoProductUid: `${PLACEHOLDER_UID_PREFIX}_poster_30x45_matte`, priceCents: 3900 },
  { sizeId: "30x45", frame: "black", gelatoProductUid: `${PLACEHOLDER_UID_PREFIX}_poster_30x45_black_frame`, priceCents: 7900 },
];

/**
 * Countries we're willing to ship to, shared by the address form (UI) and the
 * server (validation) so they can never drift apart.
 */
export const SHIPPING_COUNTRIES: { code: string; label: string }[] = [
  { code: "US", label: "United States" },
  { code: "CA", label: "Canada" },
  { code: "GB", label: "United Kingdom" },
  { code: "IE", label: "Ireland" },
  { code: "DE", label: "Germany" },
  { code: "FR", label: "France" },
  { code: "ES", label: "Spain" },
  { code: "IT", label: "Italy" },
  { code: "NL", label: "Netherlands" },
  { code: "SE", label: "Sweden" },
  { code: "NO", label: "Norway" },
  { code: "DK", label: "Denmark" },
  { code: "FI", label: "Finland" },
  { code: "AU", label: "Australia" },
  { code: "NZ", label: "New Zealand" },
  { code: "IN", label: "India" },
  { code: "SG", label: "Singapore" },
  { code: "AE", label: "United Arab Emirates" },
];

export interface ShippingAddress {
  name: string;
  email: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  state?: string;
  postalCode: string;
  /** ISO 3166-1 alpha-2, e.g. "US". */
  country: string;
}

export function isSupportedShippingCountry(code: string): boolean {
  return SHIPPING_COUNTRIES.some((c) => c.code === code.toUpperCase());
}

/** Minimal shape validation — good enough to block obviously-broken submits. */
export function validateShippingAddress(a: ShippingAddress): string | null {
  if (!a.name.trim()) return "Name is required.";
  if (!/^\S+@\S+\.\S+$/.test(a.email.trim())) return "A valid email is required.";
  if (!a.line1.trim()) return "Address line 1 is required.";
  if (!a.city.trim()) return "City is required.";
  if (!a.postalCode.trim()) return "Postal code is required.";
  if (!isSupportedShippingCountry(a.country)) return "We don't ship to that country yet.";
  return null;
}

/* ────────── Pure lookups & helpers (safe on client and server) ────────── */

export function getSize(sizeId: string): PosterSize | undefined {
  return SIZES.find((s) => s.id === sizeId);
}

export function getVariant(
  sizeId: string,
  frame: FrameId,
): ProductVariant | undefined {
  return VARIANTS.find((v) => v.sizeId === sizeId && v.frame === frame);
}

export function isPlaceholderUid(uid: string): boolean {
  return uid.startsWith(PLACEHOLDER_UID_PREFIX);
}

export function ratioValue(ratio: AspectRatio): number {
  const [w, h] = ratio.split(":").map(Number);
  return w / h;
}

export function formatPrice(cents: number, currency = CURRENCY): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
  }).format(cents / 100);
}

/**
 * The design-canvas dimensions (cm) postcity should use for a given print
 * size. We lock the design to the product's exact aspect ratio (so the live
 * preview is WYSIWYG with the print) and scale it up to postcity's max so the
 * export hits its full pixel budget regardless of the physical print size.
 */
export function designDimensionsForSize(size: PosterSize): {
  widthCm: number;
  heightCm: number;
} {
  const r = size.widthCm / size.heightCm;
  if (r <= 1) {
    // Portrait / square: pin the long (height) side to the max.
    return { widthCm: round2(MAX_DESIGN_CM * r), heightCm: MAX_DESIGN_CM };
  }
  return { widthCm: MAX_DESIGN_CM, heightCm: round2(MAX_DESIGN_CM / r) };
}

export type QualityTier = "excellent" | "good" | "acceptable" | "poor";

export interface DpiAssessment {
  dpi: number;
  tier: QualityTier;
  /** false → checkout must be blocked. */
  printable: boolean;
  message: string;
}

/**
 * Effective print resolution for an exported image of `pxWidth × pxHeight`
 * printed at the given physical size. Uses the limiting (smaller) axis.
 */
export function assessDpi(
  pxWidth: number,
  pxHeight: number,
  size: PosterSize,
): DpiAssessment {
  const dpiW = pxWidth / (size.widthCm / CM_PER_INCH);
  const dpiH = pxHeight / (size.heightCm / CM_PER_INCH);
  const dpi = Math.floor(Math.min(dpiW, dpiH));

  if (dpi < MIN_ACCEPTABLE_DPI) {
    return {
      dpi,
      tier: "poor",
      printable: false,
      message: `Too low-res for ${size.label} (${dpi} DPI). Pick a smaller size or zoom out less.`,
    };
  }
  if (dpi >= EXCELLENT_DPI) {
    return { dpi, tier: "excellent", printable: true, message: `Excellent quality (${dpi} DPI).` };
  }
  if (dpi >= GOOD_DPI) {
    return { dpi, tier: "good", printable: true, message: `Great quality (${dpi} DPI).` };
  }
  return {
    dpi,
    tier: "acceptable",
    printable: true,
    message: `Good enough to print (${dpi} DPI), sharper at a smaller size.`,
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
