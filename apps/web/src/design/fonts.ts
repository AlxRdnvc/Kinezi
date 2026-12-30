import manropelatin from "./manrope-latin.woff2?inline";
import manropelatinext from "./manrope-latin-ext.woff2?inline";
import manropecyrillic from "./manrope-cyrillic.woff2?inline";
import cormorantgaramondlatin from "./cormorant-garamond-latin.woff2?inline";
import cormorantgaramondlatinext from "./cormorant-garamond-latin-ext.woff2?inline";
import cormorantgaramondcyrillic from "./cormorant-garamond-cyrillic.woff2?inline";
// Inline local binary assets in the existing offline bundle.
export function bytes(uri: string) {
  return Uint8Array.from(atob(uri.slice(uri.indexOf(",") + 1)), (ch) => ch.charCodeAt(0));
}
load(
  "Manrope",
  manropelatin,
  "U+D, U+20-7E, U+A0-FF, U+131, U+152-153, U+2C6, U+2DA, U+2DC, U+2013-2014, U+2018-201A, U+201C-201E, U+2022, U+2026, U+2039-203A, U+2044, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215",
  "400 800",
);
load(
  "Manrope",
  manropelatinext,
  "U+D, U+20, U+A0, U+100-113, U+116-12B, U+12E-130, U+134-137, U+139-13E, U+141-148, U+14A-14D, U+150-151, U+154-17E, U+192, U+1A0-1A1, U+1AF-1B0, U+218-21B, U+259, U+2C7, U+2DD, U+1E80-1E85, U+1E9E, U+1EF2-1EF9, U+2020, U+20A3, U+20A9-20AB, U+20AE, U+20B1, U+20B4, U+20B9-20BA, U+20BD, U+20BF",
  "400 800",
);
load("Manrope", manropecyrillic, "U+D, U+20, U+A0, U+400-45F, U+490-491, U+2116", "400 800");
load(
  "Cormorant Garamond",
  cormorantgaramondlatin,
  "U+20-7E, U+A0-B4, U+B6-FF, U+131, U+152-153, U+1D5-1D8, U+1DB-1DC, U+1FA-1FB, U+2BB-2BC, U+2C6, U+2DA, U+2DC, U+300-304, U+308-30A, U+323, U+1EA0-1EA1, U+1EA4-1EAD, U+1EB8-1EB9, U+1EBE-1EC7, U+1ECC-1ECD, U+1ED0-1ED9, U+2002, U+2009, U+200B, U+2013-2014, U+2018-201A, U+201C-201E, U+2022, U+2026, U+2032-2033, U+2039-203A, U+2044, U+20AC, U+2122, U+2191, U+2193, U+2212, U+FEFF",
  "600 700",
);
load(
  "Cormorant Garamond",
  cormorantgaramondlatinext,
  "U+20, U+A0, U+100-130, U+132-151, U+154-17F, U+18F, U+192, U+197, U+1A0-1A1, U+1AF-1B0, U+1CD-1DC, U+1E2-1E3, U+1E6-1EB, U+1F8-21B, U+232-233, U+237, U+244, U+251, U+259, U+261, U+268, U+289, U+2BC, U+2BE-2BF, U+2C7-2C8, U+2CA-2CC, U+2DD, U+300-301, U+303-304, U+308-309, U+323, U+1DB0, U+1E0C-1E0F, U+1E20-1E21, U+1E24-1E25, U+1E2A-1E2B, U+1E30-1E31, U+1E36-1E3B, U+1E3E-1E4B, U+1E5A-1E63, U+1E6C-1E6F, U+1E80-1E85, U+1E8E-1E8F, U+1E92-1E93, U+1E97, U+1E9E, U+1EF2-1EF9, U+2020, U+20A1, U+20A4, U+20A6-20A7, U+20AA-20AB, U+20AE, U+20B1-20B2, U+20B4-20B5, U+20B8-20BA, U+20BD, U+2113, U+A729, U+A78B-A78C",
  "600 700",
);
load(
  "Cormorant Garamond",
  cormorantgaramondcyrillic,
  "U+20, U+A0, U+301, U+400-45F, U+490-491, U+4B0-4B1, U+2116",
  "600 700",
);
function load(name: string, data: string, unicodeRange: string, weight: string) {
  const face = new FontFace(name, bytes(data), { weight, unicodeRange, display: "swap" });
  document.fonts.add(face);
}
