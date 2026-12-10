export interface TextFragment {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Rebuilds reading order from positioned fragments: fragments on one baseline
 * form a line, wide horizontal gaps become column separators (tables), and tall
 * vertical gaps become paragraph breaks.
 */
export function layoutText(fragments: readonly TextFragment[]): string {
  const sorted = fragments
    .filter((f) => f.str.trim() !== '')
    .sort((a, b) => b.y - a.y || a.x - b.x);

  const lines: TextFragment[][] = [];
  for (const fragment of sorted) {
    const line = lines.at(-1);
    const anchor = line?.[0];
    if (line && anchor && Math.abs(anchor.y - fragment.y) <= anchor.height * 0.4) {
      line.push(fragment);
    } else lines.push([fragment]);
  }

  let out = '';
  let previous: TextFragment | undefined;
  for (const line of lines) {
    line.sort((a, b) => a.x - b.x);
    const anchor = line[0]!;
    if (previous) out += previous.y - anchor.y > anchor.height * 2 ? '\n\n' : '\n';
    let end: number | undefined;
    for (const f of line) {
      if (end !== undefined) {
        const gap = f.x - end;
        if (gap > f.height * 1.5) out += ' | ';
        else if (gap > f.height * 0.15 && !out.endsWith(' ') && !f.str.startsWith(' ')) out += ' ';
      }
      out += f.str;
      end = f.x + f.width;
    }
    previous = anchor;
  }
  return out;
}
