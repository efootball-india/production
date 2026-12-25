import { leagueRows } from './league';
import { metrics } from './report';
import type { Entry } from '../insights/engine';

// A clean, fictional scoreboard for camera tests. Same two columns, row order
// and colour contrast as the photographed league summary. No club artwork.
export function drawFixture(canvas: HTMLCanvasElement, match: Entry, number: number) {
  const { names, score, stats } = match.data;
  canvas.width = 1600;
  canvas.height = 800;
  const ctx = canvas.getContext('2d')!;
  const navy = '#080c45',
    golden = '#fcf30c',
    accent = '#65efbf';
  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  function label(
    t: string,
    x: number,
    y: number,
    sz: number,
    color = golden,
    align: CanvasTextAlign = 'center',
    font = 'Arial',
  ) {
    ctx.textAlign = align;
    ctx.fillStyle = color;
    ctx.font = 'bold ' + sz + 'px ' + font;
    ctx.fillText(t, x, y);
  }
  rect(0, 0, 1600, 800, '#070b27');
  rect(0, 78, 1600, 642, navy);
  label('eFTBL  /  MATCH LAB', 48, 48, 23, 'white', 'left');
  label(
    'SIMULATED    •    ' + String(number).padStart(2, '0') + ' / 50',
    1552,
    48,
    20,
    accent,
    'right',
  );
  for (const side of [-1, 1]) {
    const n = side === -1 ? 0 : 1;
    const x = 800 + side * 537;
    ctx.save();
    ctx.translate(x, 458);
    ctx.rotate(-0.26);
    for (let j = -3; j <= 3; j++) rect(j * 58 - 21, -181, 42, 362, j === 0 ? '#212967' : '#141a54');
    ctx.restore();
    ctx.beginPath();
    ctx.arc(x, 457, 106, 0, Math.PI * 2);
    ctx.fillStyle = navy;
    ctx.fill();
    ctx.strokeStyle = n === match.self ? accent : '#b3bbee';
    ctx.lineWidth = 4;
    ctx.stroke();
    label(names[n].slice(0, 2).toUpperCase(), x, 487, 88, n === match.self ? accent : '#b3bbee');
    label(names[n], 800 + side * 138, 142, 43, golden, n === 0 ? 'right' : 'left');
    rect(800 + side * 72 - 36, 88, 72, 70, golden);
    label(String(score[n]), 800 + side * 72, 141, 48, navy);
  }
  label('–', 800, 139, 46);
  rect(0, 158, 1600, 42, golden);
  label('1v1   /   MATCH STATS', 800, 188, 25, navy);
  leagueRows.forEach((key, i) => {
    const y = 200 + i * 40;
    if (i) rect(470, y - 1, 660, 2, golden);
    label(
      metrics[key].replace(/\b\w/g, (c) => c.toUpperCase()),
      800,
      y + 29,
      26,
    );
    for (let n = 0; n < 2; n++)
      label(
        String(stats[key]![n]) + (key === 'possession' ? '%' : ''),
        n === 0 ? 558 : 1042,
        y + 29,
        26,
      );
  });
  label('ATLAS FC    /    ' + (match.self === 0 ? 'LEFT' : 'RIGHT'), 48, 768, 20, accent, 'left');
  label(match.playedOn + '    /    10 MIN', 1552, 768, 20, 'white', 'right');
}
