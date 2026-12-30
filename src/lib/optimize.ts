import { MAIN_VALUE, MAX_PRIORITY, SLOTS, SUB_VALUE, type Disc } from '../data/master';

export interface SetRequest { set: string; n: number }
/** 自動セットの条件。priorities は優先度1から順に並べる */
export interface Condition { req: SetRequest[]; priorities: string[] }

export const isPriority = (stat: string, cond?: Condition) => !!cond && cond.priorities.includes(stat);

/** ディスクの評価値。優先度1から順の上昇量と、最後に合計ヒット数を並べたもの */
type Score = number[];

function score(disc: Disc, cond: Condition): Score {
  // 小数の誤差で優劣が変わらないよう、10倍して整数で扱う
  const amount = (stat: string) => Math.round(10 * (
    (disc.main === stat ? MAIN_VALUE[stat] : 0)
    + disc.subs.reduce((t, s) => t + (s.stat === stat ? s.hits * SUB_VALUE[stat] : 0), 0)));
  // 優先ステータスがすべて同じときは合計ヒット数が多い方を選ぶ
  return [...cond.priorities.map(amount), disc.subs.reduce((t, s) => t + s.hits, 0)];
}

/** 優先度の高い順に比べ、aが優れていれば正の値を返す */
function compare(a: Score, b: Score) {
  const i = a.findIndex((v, j) => v !== b[j]);
  return i < 0 ? 0 : a[i] - b[i];
}

/**
 * 条件を満たす最良の6枚を返す。満たせないときは null。
 * 所持していない部位は null になる。
 */
export function optimize(discs: Disc[], cond: Condition): (Disc | null)[] | null {
  // 部位ごとに「各指定セットの最良」と「全体の最良」だけを候補にする
  const candidates = SLOTS.map((slot) => {
    const list = discs.filter((d) => d.slot === slot)
      .map((disc) => ({ disc, value: score(disc, cond) }))
      .sort((a, b) => compare(b.value, a.value));
    const picks = [...cond.req.map((r) => list.find((x) => x.disc.set === r.set)), list[0]];
    return [...new Set(picks.filter((x) => x !== undefined))];
  });

  let best: { total: Score; discs: (Disc | null)[] } | null = null;
  // 候補の組み合わせを全探索する(最大でも4の6乗通り)
  const search = (i: number, chosen: (Disc | null)[], total: Score) => {
    if (i === SLOTS.length) {
      const ok = cond.req.every((r) => chosen.filter((d) => d?.set === r.set).length >= r.n);
      if (ok && (!best || compare(total, best.total) > 0)) best = { total, discs: chosen };
      return;
    }
    if (!candidates[i].length) search(i + 1, [...chosen, null], total);
    for (const c of candidates[i]) search(i + 1, [...chosen, c.disc], total.map((v, j) => v + c.value[j]));
  };
  search(0, [], [...cond.priorities, ''].map(() => 0));
  return (best as { discs: (Disc | null)[] } | null)?.discs ?? null;
}

/** セット指定の空欄を詰め、合計6枚を超えた分を外して3行にそろえる */
export function normalizeRequests(rows: SetRequest[]): SetRequest[] {
  const kept: SetRequest[] = [];
  let used = 0;
  for (const r of rows) {
    const n = Math.min(r.n, 6 - used >= 4 ? 4 : 2);
    if (r.set && used + n <= 6) {
      kept.push({ set: r.set, n });
      used += n;
    }
  }
  while (kept.length < 3) kept.push({ set: '', n: kept.length ? 2 : 4 });
  return kept;
}

/** 優先ステータスの空欄を詰め、優先度1から順に並ぶようにする */
export function normalizePriorities(values: string[]): string[] {
  const kept = values.filter(Boolean);
  return Array.from({ length: MAX_PRIORITY }, (_, i) => kept[i] ?? '');
}
