type Rgb = [number, number, number];

/**
 * The bar needs 3:1 against the card (WCAG 1.4.11), even at the brightest point of the background,
 * which is behind this column. Checked in `theme/contrast.test.ts`.
 */
export const MIN_LUMINANCE = 0.42;

function luminance(color: Rgb): number {
  const [r, g, b] = color.map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Colour of the bar of an event: the one of its calendar in Google, mixed with white only as much
 * as it takes to be seen on the dark card. The colours of the design stay as they are.
 */
export function barColor(hex: string): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const color: Rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  for (let white = 0; white <= 1; white += 0.05) {
    const mixed = color.map((c) => Math.round(c + (255 - c) * white)) as Rgb;
    if (luminance(mixed) >= MIN_LUMINANCE) return `rgb(${mixed.join(' ')})`;
  }
  return 'rgb(255 255 255)';
}
