// Curated exterior shade palette. Named shades produce far better, more
// predictable results in the image-generation prompt than raw hex values.

export interface Shade {
  name: string;
  hex: string;
}

export const SHADE_PALETTE: Shade[] = [
  { name: "Ivory White", hex: "#F4F1EA" },
  { name: "Warm Cream", hex: "#EEE3C4" },
  { name: "Sand Beige", hex: "#D8C4A0" },
  { name: "Terracotta", hex: "#C26B4E" },
  { name: "Brick Red", hex: "#9E4638" },
  { name: "Mustard Yellow", hex: "#D8A33C" },
  { name: "Sage Green", hex: "#9CA886" },
  { name: "Olive Green", hex: "#6B7444" },
  { name: "Sky Blue", hex: "#A7C7DC" },
  { name: "Slate Blue", hex: "#4F6D7A" },
  { name: "Stone Gray", hex: "#9A9A93" },
  { name: "Charcoal Gray", hex: "#3E4248" },
  { name: "Espresso Brown", hex: "#5A4632" },
  { name: "Blush Pink", hex: "#E4C3C0" },
];

/** Look up a shade by hex (case-insensitive). Returns undefined for custom colours. */
export function shadeByHex(hex: string): Shade | undefined {
  const h = hex.toLowerCase();
  return SHADE_PALETTE.find((s) => s.hex.toLowerCase() === h);
}

/**
 * Human-friendly label for a colour, for prompts and the report.
 * Uses the palette name when known, otherwise a generic "custom (hex)".
 */
export function colorLabel(color: { hex: string; name?: string }): string {
  if (color.name) return color.name;
  return shadeByHex(color.hex)?.name ?? `custom (${color.hex})`;
}
