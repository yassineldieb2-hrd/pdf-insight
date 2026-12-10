import type { PageText } from './api.ts';

/** Splits one oversized page at paragraph or line breaks so nothing is dropped. */
function splitPage(page: PageText, max: number): PageText[] {
  const pieces: PageText[] = [];
  let rest = page.text;
  while (rest.length > max) {
    const window = rest.slice(0, max);
    const breakAt = Math.max(window.lastIndexOf('\n'), window.lastIndexOf(' '));
    const cut = breakAt > max / 2 ? breakAt : max;
    pieces.push({ ...page, text: rest.slice(0, cut) });
    rest = rest.slice(cut);
  }
  pieces.push({ ...page, text: rest });
  return pieces;
}

/** Groups whole pages into chunks; page numbers travel with their text. */
export function chunkPages(pages: readonly PageText[], max: number): PageText[][] {
  const chunks: PageText[][] = [];
  let current: PageText[] = [];
  let size = 0;
  for (const piece of pages.flatMap((p) => splitPage(p, max))) {
    if (current.length && size + piece.text.length > max) {
      chunks.push(current);
      current = [];
      size = 0;
    }
    current.push(piece);
    size += piece.text.length;
  }
  if (current.length) chunks.push(current);
  return chunks;
}
