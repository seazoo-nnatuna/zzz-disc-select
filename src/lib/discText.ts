import {
  formatStat, MAIN_BY_SLOT, MAIN_VALUE, MAX_HITS, MAX_HITS_ONE, SETS, SLOTS, SUB_VALUE, type Slot, type SubStat,
} from '../data/master';

// 画像から読み取った文字を、ディスクの情報に変換する。文字の読み間違いがある前提で、最も近い候補を選ぶ

/** 画像から読み取った1行。読み方を変えた結果を並べ、どれかが合っていればよい */
export interface TextLine {
  names: string[];
  /** 「+2」などの強化回数。表示がなければ null */
  plus: string[] | null;
  /** 右側の数値。数値のない行(ディスク名など)は null */
  values: string[] | null;
  /** 名前の文字数の目安(幅 ÷ 高さ) */
  length: number;
}

/** 読み取り結果。読み取れなかった項目は空にし、確認してほしいことを warnings に入れる */
export interface ReadResult { set: string; slot: Slot | ''; main: string; subs: SubStat[]; warnings: string[] }

/** 見間違えやすい文字と記号をそろえる */
const clean = (text: string) => text.normalize('NFKC').replace(/カ/g, '力').replace(/[一−―-]/g, 'ー').replace(/[\s・()[\]「」]/g, '');

/** 2つの文字列の近さ(1で完全一致)。編集距離から求める */
export function similarity(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 0; i < a.length; i++) {
    const next = [i + 1];
    for (let j = 0; j < b.length; j++) {
      next.push(Math.min(row[j] + (a[i] === b[j] ? 0 : 1), row[j + 1] + 1, next[j] + 1));
    }
    row = next;
  }
  return 1 - row[b.length] / Math.max(a.length, b.length, 1);
}

const nearest = (names: string[], target: string) =>
  Math.max(0, ...names.map((n) => similarity(clean(n), clean(target))));

const digits = (text: string) => text.replace(/\D/g, '');
/** 数字の並びが同じかどうか。小数点の読み落としは許す */
const sameValue = (values: string[], expected: string) => values.some((v) => {
  const text = v.replace(/,/g, '');
  return digits(text) !== '' && (digits(text) === digits(expected) || parseFloat(text) === parseFloat(expected));
});

/** ゲーム画面での表示名。割合かどうかは名前に出ず、数値の%で見分ける */
const shownName = (stat: string) => stat.replace('(割合)', '');

interface Choice { stat: string; hits: number; valueOk: boolean; near: number }

/** 名前の文字数。HPは英字で幅が狭い */
const nameLength = (stat: string) => (stat.startsWith('HP') ? 1.5 : shownName(stat).length);

/**
 * 名前を使わずに、数値と名前の長さが合うステータスを探す。サブステータスでは強化回数も使う。
 * 数値と長さの組み合わせはステータスごとにほぼ違うため、そろえば1つに決まる
 */
function chooseByValue(line: TextLine, stats: string[], valueOf: (stat: string) => number, plus: number | null): Choice | null {
  if (plus === null || !line.values) return null;
  const { values } = line;
  const gap = (stat: string) => Math.abs(line.length - nameLength(stat));
  const found = stats.filter((stat) => {
    const expected = formatStat(stat, valueOf(stat) * (plus + 1));
    return sameValue(values, expected) && values.some((v) => v.includes('%')) === expected.includes('%')
      && gap(stat) <= nameLength(stat) * 0.25;
  }).sort((x, y) => gap(x) - gap(y));
  // 長さの近い候補がほかにもあるときは、決めつけない
  const sure = found.length === 1 || (found.length > 1 && gap(found[1]) - gap(found[0]) >= 0.4);
  return sure ? { stat: found[0], hits: plus + 1, valueOk: true, near: 0 } : null;
}

/** 行に最も近いステータスを選ぶ。近い候補がなければ null */
function chooseStat(line: TextLine, stats: string[], valueOf: (stat: string) => number, maxHits: number, plus: number | null): Choice | null {
  const values = line.values ?? [];
  const percent = values.some((v) => v.includes('%'));
  let best: (Choice & { score: number }) | null = null;
  let rival = 0; // 名前の違う候補の中で、最も高い点
  for (const stat of stats) {
    const shown = shownName(stat);
    const near = nearest(line.names, shown);
    if (near < 0.3) continue;
    const length = nameLength(stat);
    // 文字を読み落としていても、名前の長さから見分ける
    const name = near - 0.2 * Math.min(1, Math.abs(line.length - length) / length);
    for (let hits = 1; hits <= maxHits; hits++) {
      const expected = formatStat(stat, valueOf(stat) * hits);
      const valueOk = sameValue(values, expected);
      const score = name * 2 + (valueOk ? 0.6 : 0) + (percent === expected.includes('%') ? 0.3 : 0) + (plus === hits - 1 ? 0.3 : 0);
      if (!best || score > best.score) {
        if (best && shownName(best.stat) !== shown) rival = Math.max(rival, best.score);
        best = { stat, hits, valueOk, near, score };
      } else if (shownName(best.stat) !== shown) rival = Math.max(rival, score);
    }
  }
  // 決め手がないときは、誤った値を入れずに空欄にする
  return best && best.score - rival >= 0.05 ? best : null;
}

/** ディスク名を選ぶ。2行に分かれた名前にも対応する */
function chooseSet(lines: TextLine[]) {
  const texts = lines.flatMap((l, i) => [
    ...l.names, ...(lines[i + 1] ? l.names.flatMap((a) => lines[i + 1].names.map((b) => a + b)) : []),
  ]);
  const ranked = SETS.map((s) => ({ name: s.name, near: nearest(texts, s.name) })).sort((a, b) => b.near - a.near);
  return ranked[0].near >= 0.4 && ranked[0].near - ranked[1].near >= 0.05 ? ranked[0].name : '';
}

/** 読み取った行をディスクの情報に変換する。ディスクの画像でなければ null */
export function parseDisc(lines: TextLine[]): ReadResult | null {
  const allMains = Object.keys(MAIN_VALUE);
  const allSubs = Object.keys(SUB_VALUE);
  const allStats = [...new Set([...allMains, ...allSubs])];
  const mainValue = (stat: string) => MAIN_VALUE[stat];
  const subValue = (stat: string) => SUB_VALUE[stat];
  const isStat = (l: TextLine) => !!l.values?.some((v) => digits(v)) && (
    allStats.some((s) => nearest(l.names, shownName(s)) >= 0.3)
    || allMains.some((s) => chooseByValue(l, [s], mainValue, 0)) || l.plus !== null);
  const first = lines.findIndex(isStat);
  if (first < 0) return null;
  const heads = lines.slice(0, first);
  // メインステータスに強化回数は付かない。最初の行がサブステータスなら、メインの行は読めていない
  // メインの「24%」とサブの「2.4%」を取り違えないよう、小数点まで一致するかで見分ける
  const asSub = chooseByValue(lines[first], allSubs, subValue, 0);
  const isSub = lines[first].plus !== null || (asSub !== null && lines[first].values!
    .some((v) => parseFloat(v.replace(/,/g, '')) === SUB_VALUE[asSub.stat]));
  const mainLine = isSub ? null : lines[first];
  // 名前や数値を読めない行も残す。抜けたことに気付けるようにするため
  const subLines = lines.slice(mainLine ? first + 1 : first).filter((l) => l.values);
  const warnings: string[] = [];

  const set = chooseSet(heads);
  if (!set) warnings.push('ディスクの種類を読み取れませんでした。');

  // 部位はディスク名の後ろの「[6]」から読む
  const bracket = heads.flatMap((l) => l.names).map((n) => /\[([1-6])\]?/.exec(n)?.[1]).find(Boolean);
  let slot = (Number(bracket) || '') as Slot | '';
  const pickMain = (stats: string[]) => (mainLine ? chooseStat(mainLine, stats, mainValue, 1, null) : null);
  let main = slot ? pickMain(MAIN_BY_SLOT[slot]) : null;
  if (!main?.valueOk) {
    // 部位を読めないか、その部位のメインステータスと合わないときは、メインステータスから部位を決める
    const any = pickMain(allMains);
    const slots = any?.valueOk ? SLOTS.filter((s) => MAIN_BY_SLOT[s].includes(any.stat)) : [];
    if (slots.length === 1) {
      if (slot) warnings.push(`部位を確認してください。画像では「${slot}」と読めましたが、メインステータスに合わせました。`);
      [slot] = slots;
      main = any;
    } else if (slot && mainLine && !(main && main.near >= 0.75)) {
      // 名前をはっきり読めないときは、数値と名前の長さで決める
      main = chooseByValue(mainLine, MAIN_BY_SLOT[slot], mainValue, 0) ?? main;
    }
  }
  if (!slot) warnings.push('部位を読み取れませんでした。');
  // 部位が決まらないとメインステータスを選べないため、警告は部位の分だけ出す
  else if (!main) warnings.push('メインステータスを読み取れませんでした。');
  if (main && !main.valueOk) warnings.push('メインステータスの数値がS級・Lv.15の値と違います。このツールではS級・Lv.15として計算します。');

  const subs: SubStat[] = [];
  subLines.slice(0, 4).forEach((line, i) => {
    const read = line.plus?.map(digits).find((d) => d.length === 1);
    // 「+2」の表示がなければ強化なし。表示があるのに読めなければ null
    const plus = line.plus ? (read ? Number(read) : null) : 0;
    const used = [main?.stat, ...subs.map((s) => s.stat)];
    const stats = allSubs.filter((s) => !used.includes(s));
    const named = chooseStat(line, stats, subValue, MAX_HITS_ONE, plus);
    // 名前がはっきり読めず、数値とも合わないときは、名前以外の手がかりで決める
    const sub = named && (named.valueOk || named.near >= 0.75) ? named : chooseByValue(line, stats, subValue, plus) ?? named;
    if (!sub) {
      warnings.push(`サブステータス${i + 1}を読み取れませんでした。`);
      return;
    }
    subs.push({ stat: sub.stat, hits: sub.hits });
    if (!sub.valueOk || (plus !== null && plus !== sub.hits - 1)) {
      warnings.push(`「${sub.stat}」のヒット数を確認してください。数値と強化回数が合いません。`);
    }
  });
  // S級・Lv.15なら必ず4つある
  if (subLines.length < 4) warnings.push(`サブステータスが${subLines.length}つしか見つかりませんでした。`);
  if (subs.reduce((t, s) => t + s.hits, 0) > MAX_HITS) warnings.push(`ヒット数の合計が${MAX_HITS}を超えています。`);
  return { set, slot, main: slot && main ? main.stat : '', subs, warnings };
}
