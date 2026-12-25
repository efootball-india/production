// The league summary has 13 fixed rows separated by 12 narrow yellow rules.
// Locate the rules in the photo instead of assuming a screen size or aspect ratio.
export const leagueRows = [
  'possession',
  'shots',
  'onTarget',
  'fouls',
  'offsides',
  'corners',
  'freeKicks',
  'passes',
  'completed',
  'crosses',
  'interceptions',
  'tackles',
  'saves',
] as const;

export function leagueSheet(source: HTMLCanvasElement) {
  const { width: w, height: h } = source;
  const pixels = source.getContext('2d')!.getImageData(0, 0, w, h).data;
  const ink = new Uint8Array(w * h);
  for (let i = 0; i < ink.length; i++) {
    const r = pixels[4 * i],
      g = pixels[4 * i + 1],
      b = pixels[4 * i + 2];
    if (Math.min(r, g) > b + 45 && Math.min(r, g) > 100) ink[i] = 1;
  }
  for (const slope of [
    0, 0.01, -0.01, 0.02, -0.02, 0.03, -0.03, 0.04, -0.04, 0.05, -0.05, 0.06, -0.06, 0.07, -0.07,
    0.08, -0.08,
  ]) {
    const sample = (x: number, y: number) =>
      ink[Math.round(y + slope * (x - w / 2)) * w + Math.round(x)];
    const centers: number[] = [];
    let start = -1;
    for (let y = 0; y < h; y++) {
      let count = 0;
      for (let i = -16; i <= 16; i++) if (sample(w * (0.5 + i * 0.004), y)) count++;
      if (count >= 26) {
        if (start < 0) start = y;
      } else if (start >= 0) {
        if (y - start < Math.max(4, h * 0.012)) centers.push((start + y - 1) / 2);
        start = -1;
      }
    }
    for (let i = centers.length - 12; i >= 0; i--) {
      const dividers = centers.slice(i, i + 12);
      const gap = (dividers[11] - dividers[0]) / 11;
      if (gap < 10 || dividers.some((y, j) => Math.abs(y - dividers[0] - gap * j) > gap * 0.115))
        continue;
      // A rule can touch a yellow background motif, so only use pixels bordered by blue.
      const edges = (direction: number) => {
        const ends = dividers.map((y) => {
          let last = w / 2;
          for (let x = w / 2; x >= 0 && x < w; x += direction) {
            const bright = sample(x, y) || sample(x, y + 1) || sample(x, y - 1);
            if (bright && !(sample(x, y - gap * 0.2) && sample(x, y + gap * 0.2))) last = x;
            if (Math.abs(x - last) > gap * 1.5) break;
          }
          return last;
        });
        return ends.sort((a, b) => a - b)[5];
      };
      const left = edges(-1),
        right = edges(1),
        cx = (left + right) / 2,
        unit = (right - left) / 16.5;
      if (unit < gap * 0.7 || unit > gap * 1.35) continue;
      const top = dividers[0] - gap;
      const canvas = document.createElement('canvas');
      canvas.width = 1280;
      canvas.height = 14 * 68;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const out = ctx.getImageData(0, 0, canvas.width, canvas.height);
      function cell(
        x: number,
        y: number,
        width: number,
        height: number,
        dx: number,
        dy: number,
        scale: number,
        invert = false,
        stretch = 1,
      ) {
        const ww = Math.round(width * scale * stretch),
          hh = Math.round(height * scale);
        for (let v = 0; v < hh; v++)
          for (let u = 0; u < ww; u++) {
            const offset = x + (u - ww / 2) / scale / stretch;
            const sx = Math.round(cx + offset * unit),
              sy = top + (y + (v - hh / 2) / scale) * gap;
            if (sx < 0 || sx >= w || sy < 0 || sy >= h || Boolean(sample(sx, sy)) === invert)
              continue;
            const p =
              ((dy + v - Math.floor(hh / 2)) * canvas.width + dx + u - Math.floor(ww / 2)) * 4;
            out.data[p] = out.data[p + 1] = out.data[p + 2] = 0;
          }
      }
      for (let j = 0; j < 13; j++) {
        const center = (dividers[Math.min(j, 11)] - top) / gap + (j === 12 ? 0.5 : -0.5);
        cell(0, center, 9, 0.83, 640, 102 + 68 * j, 60);
        for (const side of [-1, 1]) {
          // Narrow pairs with a trailing 1 can collapse to one glyph in the league font.
          const runs: number[] = [];
          let length = 0;
          for (let x = -Math.round(unit); x <= unit; x++) {
            let filled = 0;
            for (let v = -Math.round(gap * 0.32); v <= gap * 0.32; v++)
              if (sample(cx + 6.05 * side * unit + x, top + center * gap + v)) filled++;
            if (filled >= gap * 0.055) length++;
            else if (length) {
              if (length >= unit * 0.1) runs.push(length);
              length = 0;
            }
          }
          const stretch =
            runs.length === 2 && runs[1] < unit * 0.3
              ? 1.55
              : runs.length === 3 && runs[0] < unit * 0.34 && runs[1] < unit * 0.34
                ? 1.25
                : 1;
          cell(6.05 * side, center, 2.7, 0.83, 640 + side * 409, 102 + 68 * j, 60, false, stretch);
        }
      }
      cell(-9, -1.92, 12.3, 1.34, 355, 34, 36);
      cell(9, -1.92, 12.3, 1.34, 925, 34, 36);
      for (const side of [-1, 1])
        cell(1.81 * side, -1.92, 1.51, 1.38, 640 + side * 33, 34, 36, true);
      ctx.putImageData(out, 0, 0);
      return canvas;
    }
  }
  return null;
}
