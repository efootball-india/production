import { leagueSheet } from './league';
import { available, parseReport } from './report';

export async function frame(source: HTMLVideoElement | HTMLImageElement) {
  const [w, h] =
    source instanceof HTMLVideoElement
      ? [source.videoWidth, source.videoHeight]
      : [source.naturalWidth, source.naturalHeight];
  if (!w || !h) throw new Error('Empty frame');
  const scale = Math.min(2, 2000 / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export async function loadPhoto(file: File) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return await frame(img);
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Sparse recognition can split one visual row across many text blocks.
function rowsFromTSV(tsv: string) {
  const rows: { y: number; words: { x: number; value: string }[] }[] = [];
  for (const line of tsv.split('\n')) {
    const fields = line.split('\t');
    if (fields[0] !== '5' || !fields[11]?.trim()) continue;
    const x = +fields[6],
      height = +fields[9],
      y = +fields[7] + height / 2;
    let row = rows.find((r) => Math.abs(r.y - y) < Math.max(6, height * 0.65));
    if (!row) {
      row = { y, words: [] };
      rows.push(row);
    }
    row.words.push({ x, value: fields[11] });
  }
  return rows
    .sort((a, b) => a.y - b.y)
    .map((r) =>
      r.words
        .sort((a, b) => a.x - b.x)
        .map((w) => w.value)
        .join(' '),
    )
    .join('\n');
}

export async function recognise(
  canvas: HTMLCanvasElement,
  signal: AbortSignal,
  progress: (n: number) => void,
) {
  const { createWorker, OEM, PSM } = await import('tesseract.js');
  signal.throwIfAborted();
  let base = 0,
    span = 0.48;
  const path = location.origin + '/ocr';
  const worker = await createWorker('eng', OEM.LSTM_ONLY, {
    workerPath: path + '/worker.min.js',
    corePath: path,
    langPath: path,
    workerBlobURL: false,
    errorHandler: () => {}, // Errors are handled by the caller via rejected jobs.
    logger: (message) => {
      if (!signal.aborted && message.status === 'recognizing text')
        progress(base + message.progress * span);
    },
  });
  const stop = () => {
    void worker.terminate();
  };
  signal.addEventListener('abort', stop, { once: true });
  try {
    signal.throwIfAborted();
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
    const sheet = leagueSheet(canvas);
    let summary = null;
    if (sheet) {
      span = 0.32;
      const attempt = await worker.recognize(sheet, {}, { text: true });
      signal.throwIfAborted();
      summary = parseReport(attempt.data.text);
      if (summary && available(summary).length === 13 && summary.score.every((v) => v !== null))
        return summary;
      base = 0.33;
    }
    const { data } = await worker.recognize(
      canvas,
      { rotateAuto: true },
      { text: true, tsv: true },
    );
    const reports = [summary, parseReport(data.text), parseReport(rowsFromTSV(data.tsv ?? ''))];
    if (!reports.some((r) => r && available(r).length >= 6)) {
      base = sheet ? 0.66 : 0.5;
      signal.throwIfAborted();
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
      const retry = await worker.recognize(canvas, {}, { tsv: true });
      reports.push(parseReport(rowsFromTSV(retry.data.tsv ?? '')));
    }
    const weight = (r: (typeof reports)[number]) =>
      r ? available(r).length * 2 + Number(r.mode !== null) + Number(r.score[0] !== null) : 0;
    return reports.sort((a, b) => weight(b) - weight(a))[0];
  } finally {
    signal.removeEventListener('abort', stop);
    stop();
  }
}
