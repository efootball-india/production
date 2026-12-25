// Serve the worker, WASM and English model from this origin, including in offline demos.
import { copyFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename } from 'node:path';

const require = createRequire(import.meta.url);
const target = new URL('../public/ocr/', import.meta.url);
mkdirSync(target, { recursive: true });
for (const asset of [
  'tesseract.js/dist/worker.min.js',
  'tesseract.js-core/tesseract-core-lstm.wasm.js',
  'tesseract.js-core/tesseract-core-simd-lstm.wasm.js',
  '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
]) {
  copyFileSync(require.resolve(asset), new URL(basename(asset), target));
}
