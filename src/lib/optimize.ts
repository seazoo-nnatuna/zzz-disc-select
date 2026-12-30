import { baseStat, MAIN_VALUE, SLOTS, SUB_VALUE, type Disc } from '../data/master';

export interface SetRequest { set: string; n: number }
/** 自動セットの条件 */
export interface Condition { req: SetRequest[]; main: string; subs: string[] }

export const isPriority = (stat: string, cond?: Condition) =>
  !!cond && (baseStat(stat) === cond.main || cond.subs.includes(baseStat(stat)));

/** 優先ステータスの重み(メイン1、サブ0.5) */
function weight(stat: string, cond: Condition) {
  const base = baseStat(stat);
  const w = base === cond.main ? 1 : cond.subs.includes(base) ? 0.5 : 0;
  // 実数値は割合より伸びが小さいため割り引く
  return w * (['攻撃力', '防御力', 'HP'].includes(stat) ? 0.4 : 1);
}

function score(disc: Disc, cond: Condition) {
  // メインステータスはサブ何ヒット分かに換算して比べる(1〜3番は固定なので対象外)
  const perHit = SUB_VALUE[disc.main];
  const mainHits = disc.slot > 3 && perHit ? MAIN_VALUE[disc.main] / perHit : 0;
  // 同点のときは合計ヒット数が多い方を選ぶ
  return weight(disc.main, cond) * mainHits
    + disc.subs.reduce((t, s) => t + s.hits * (weight(s.stat, cond) + 0.001), 0);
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
      .sort((a, b) => b.value - a.value);
    const picks = [...cond.req.map((r) => list.find((x) => x.disc.set === r.set)), list[0]];
    return [...new Set(picks.filter((x) => x !== undefined))];
  });

  let best: { total: number; discs: (Disc | null)[] } | null = null;
  // 候補の組み合わせを全探索する(最大でも4の6乗通り)
  const search = (i: number, chosen: (Disc | null)[], total: number) => {
    if (i === SLOTS.length) {
      const ok = cond.req.every((r) => chosen.filter((d) => d?.set === r.set).length >= r.n);
      if (ok && (!best || total > best.total)) best = { total, discs: chosen };
      return;
    }
    if (!candidates[i].length) search(i + 1, [...chosen, null], total);
    for (const c of candidates[i]) search(i + 1, [...chosen, c.disc], total + c.value);
  };
  search(0, [], 0);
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
