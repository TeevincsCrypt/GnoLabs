/**
 * Product branding. The hackathon rules restrict names using the "Gno" prefix,
 * so every user-facing product name is configurable at build time.
 */
export const BRAND = {
  product: process.env.NEXT_PUBLIC_PRODUCT_NAME || "GnoStudio",
  forge: process.env.NEXT_PUBLIC_FORGE_NAME || "GnoForge",
  lens: process.env.NEXT_PUBLIC_LENS_NAME || "GnoLens",
  /** Logo image path under public/ (or an absolute URL). */
  logo: process.env.NEXT_PUBLIC_LOGO_URL || "/brand/logo.png",
  tagline: "Build. Test. Inspect. Deploy.",
  disclaimer:
    "Independent developer tool. Not an official Gno.land or NewTendermint product.",
} as const;
