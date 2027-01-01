import engData from '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz?url';
import jpnData from '@tesseract.js-data/jpn/4.0.0_best_int/jpn.traineddata.gz?url';
import corePath from 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url';
import workerPath from 'tesseract.js/dist/worker.min.js?url';
import type { Worker } from 'tesseract.js';
import { MAIN_VALUE, SETS, SUB_VALUE } from '../data/master';
import { parseDisc, type ReadResult, type TextLine } from './discText';

// ディスクの画像から文字を読み取る。処理はすべてブラウザの中で行い、画像は外部に送らない

/** 使う文字だけに絞り、ゲーム独自の書体でも読み間違いを減らす */
const chars = (texts: string[]) => [...new Set(texts.join('').replace(/[()割合]/g, ''))].join('');
const STAT_CHARS = chars([...Object.keys(MAIN_VALUE), ...Object.keys(SUB_VALUE)]);
const SET_CHARS = chars(SETS.map((s) => s.name));
const NUMBER_CHARS = '0123456789.%+[]';

let workers: Promise<{ jpn: Worker; eng: Worker }> | null = null;

/** 文字認識の準備をする。データが大きいため、最初に使うときだけ読み込む */
function prepare() {
  workers ??= (async () => {
    const { createWorker, OEM, PSM } = await import('tesseract.js');
    const create = async (lang: string, url: string) => {
      const worker = await new Promise<Worker>((resolve, reject) => {
        createWorker(lang, OEM.LSTM_ONLY, {
          // ライブラリは「langPath/言語名.traineddata.gz」を取得する。末尾に付く分を「?」以降にして、urlをそのまま取得させる
          workerPath, corePath, langPath: `${url}?`, cacheMethod: 'none',
          // 準備に失敗したとき、待ち続けないようにする
          errorHandler: reject,
        }).then(resolve, reject);
      });
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE });
      return worker;
    };
    const [jpn, eng] = await Promise.all([create('jpn', jpnData), create('eng', engData)]);
    await eng.setParameters({ tessedit_char_whitelist: NUMBER_CHARS });
    return { jpn, eng };
  })();
  // 失敗したら、次に使うときにやり直せるようにする
  workers.catch(() => { workers = null; });
  return workers;
}

interface Range { from: number; to: number }
const size = (r: Range) => r.to - r.from + 1;

/** trueが続く範囲を取り出す。gap以下のすき間はつなげる */
function runs(length: number, filled: (i: number) => boolean, gap: number): Range[] {
  const list: Range[] = [];
  for (let i = 0; i < length; i++) {
    if (!filled(i)) continue;
    const last = list.at(-1);
    if (last && i - last.to - 1 <= gap) last.to = i;
    else list.push({ from: i, to: i });
  }
  return list;
}

interface Bright { data: Uint8Array; width: number; height: number }

/** 画素の明るさを取り出す。白とオレンジの文字を同じように扱うため、RGBの最大値を使う */
async function loadBright(image: Blob): Promise<Bright> {
  const bitmap = await createImageBitmap(image);
  // 大きすぎる画像は縮小する
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const { data: rgba, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
  const data = new Uint8Array(width * height);
  for (let i = 0; i < data.length; i++) data[i] = Math.max(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]);
  return { data, width, height };
}

// これより明るい画素を文字とみなす。灰色の見出し(「メインステータス」など)は対象外になる
const TEXT_BRIGHTNESS = 165;

/** 指定した範囲を、白地に黒文字の画像にして切り出す。repeat を指定すると、同じものを横に並べる */
function crop(src: Bright, x: Range, y: Range, textHeight: number, repeat = 1) {
  const part = document.createElement('canvas');
  part.width = size(x);
  part.height = size(y);
  const pc = part.getContext('2d')!;
  const pixels = pc.createImageData(part.width, part.height);
  for (let j = 0; j < part.height; j++) {
    for (let i = 0; i < part.width; i++) {
      const v = 255 - src.data[(y.from + j) * src.width + x.from + i];
      const p = (j * part.width + i) * 4;
      // 背景の模様を白く飛ばし、文字を濃くする
      pixels.data[p] = pixels.data[p + 1] = pixels.data[p + 2] = ((v - 60) * 255) / 195;
      pixels.data[p + 3] = 255;
    }
  }
  pc.putImageData(pixels, 0, 0);

  const margin = 20;
  const canvas = document.createElement('canvas');
  const scale = textHeight / part.height;
  const width = Math.round(part.width * scale);
  const step = width + Math.round(textHeight * 0.15);
  canvas.width = step * (repeat - 1) + width + margin * 2;
  canvas.height = textHeight + margin * 2;
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = 'high';
  for (let i = 0; i < repeat; i++) context.drawImage(part, margin + step * i, margin, width, textHeight);
  return canvas;
}

/** 画像を行に分け、名前・強化回数・数値を別々に読み取る */
async function readLines(image: Blob): Promise<TextLine[]> {
  const src = await loadBright(image);
  const { jpn, eng } = await prepare();
  const isText = (x: number, y: number) => src.data[y * src.width + x] > TEXT_BRIGHTNESS;
  const inRow = (y: number) => { for (let x = 0; x < src.width; x++) if (isText(x, y)) return true; return false; };

  // 文字の大きさで結果が変わるため、何通りかの高さで読む
  const read = async (worker: Worker, x: Range, y: Range, heights = [28, 44]) => {
    const texts: string[] = [];
    for (const h of heights) texts.push((await worker.recognize(crop(src, x, y, h))).data.text.trim());
    return texts;
  };

  /** 1文字だけの数字を読む。1文字では認識に失敗しやすいため、並べてから読み、いちばん多い数字を選ぶ */
  const readDigit = async (x: Range, y: Range) => {
    const count = new Map<string, number>();
    for (const h of [28, 44]) {
      const { text } = (await eng.recognize(crop(src, x, y, h, 4))).data;
      for (const d of text.match(/\d/g) ?? []) count.set(d, (count.get(d) ?? 0) + 1);
    }
    const digit = [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
    // S級で%の付かない1桁の値は、貫通値と異常マスタリーの「9」だけ。それ以外は読み間違いとみなす
    // 6と3はA級・B級の値なので、そのまま返して数値が違うことを知らせる
    return ['6', '3'].includes(digit) ? [digit] : ['9'];
  };

  const lines: TextLine[] = [];
  for (const y of runs(src.height, inRow, Math.round(src.height / 300))) {
    const h = size(y);
    if (h < 8) continue; // 小さなゴミを除く
    const inColumn = (x: number) => { for (let j = y.from; j <= y.to; j++) if (isText(x, j)) return true; return false; };
    const parts = runs(src.width, inColumn, h * 0.35);
    // いちばん広いすき間で、名前と数値に分ける
    let split = 0;
    let widest = h * 1.5;
    for (let i = 1; i < parts.length; i++) {
      const gap = parts[i].from - parts[i - 1].to;
      if (gap > widest) { widest = gap; split = i; }
    }
    const left = split ? parts.slice(0, split) : parts;
    const last = left.at(-1)!;
    let name: Range = { from: left[0].from, to: last.to };
    let plus: string[] | null = null;
    let values: string[] | null = null;
    if (split) {
      const value: Range = { from: parts[split].from, to: parts.at(-1)!.to };
      values = size(value) < h * 0.9 ? await readDigit(value, y) : await read(eng, value, y);
      if (left.length > 1 && size(last) < h * 2.5) {
        const texts = await read(eng, last, y);
        if (texts.some((t) => /\d/.test(t))) {
          plus = texts;
          name = { from: name.from, to: left.at(-2)!.to };
        }
      }
    }
    await jpn.setParameters({ tessedit_char_whitelist: split ? STAT_CHARS : SET_CHARS });
    // 「貫通率」「貫通値」は、ゲームの書体だと小さめの高さでしか読めない
    const names = await read(jpn, name, y, [20, 28, 44]);
    // ディスク名の行は、後ろの「[6]」を数字用の設定でも読む
    if (!split) names.push(...await read(eng, name, y), ...await read(eng, { from: Math.max(name.from, name.to - h * 2), to: name.to }, y));
    lines.push({ names, plus, values, length: size(name) / h });
  }
  return lines;
}

// 認識の設定を切り替えながら使うため、同時に2枚は処理しない
let queue: Promise<unknown> = Promise.resolve();

/** 画像からディスクの情報を読み取る。ディスクの画像でなければ null */
export function readDisc(image: Blob): Promise<ReadResult | null> {
  const task = queue.then(async () => parseDisc(await readLines(image)));
  queue = task.catch(() => undefined);
  return task;
}
