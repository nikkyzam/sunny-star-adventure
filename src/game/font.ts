/**
 * font.ts — the game's lettering: Fredoka, a round, friendly face that ships with the game (src/fonts, SIL Open
 * Font License), so every device shows the same. index.css uses it for the pages; signs, name tags,
 * certificates and photos drawn on a canvas use this list.
 */
export const UI_FONT = '"Fredoka", ui-rounded, "Segoe UI", system-ui, sans-serif';

/** Wait for the lettering (signs are painted once, so it has to be there first), but never for long. */
export function fontsReady(): Promise<unknown> {
  if (!("fonts" in document)) return Promise.resolve();
  const all = Promise.all([500, 600, 700].map((w) => document.fonts.load(`${w} 20px Fredoka`))).catch(() => undefined);
  return Promise.race([all, new Promise((r) => setTimeout(r, 2500))]);
}
