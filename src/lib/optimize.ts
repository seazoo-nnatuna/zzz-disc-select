import { MAIN_VALUE, MAX_PRIORITY, MAX_TARGET, SLOTS, SUB_VALUE, type Disc, type Slot } from '../data/master';

export interface SetRequest { set: string; n: number }
/** 目標ステータス。required は「必須」のチェック */
export interface Target { stat: string; value: number; required: boolean }
/** 部位ごとに指定したメインステータス。空文字は指定なし */
export type MainRequest = Partial<Record<Slot, string>>;
/** 自動セットの条件。priorities は優先度1から順に並べる */
export interface Condition { req: SetRequest[]; mains: MainRequest; targets: Target[]; priorities: string[] }

export const isPriority = (stat: string, cond?: Condition) => !!cond && cond.priorities.includes(stat);

/** ディスク1枚に付いている、指定したステータスの合計値 */
export const amountOf = (disc: Disc, stat: string) =>
  (disc.main === stat ? MAIN_VALUE[stat] : 0)
  + disc.subs.reduce((t, s) => t + (s.stat === stat ? s.hits * SUB_VALUE[stat] : 0), 0);

// 小数の誤差で優劣が変わらないよう、10倍して整数で扱う
const toInt = (value: number) => Math.round(value * 10);

/** 選んだディスクの評価値。1枚分にも、途中まで選んだ合計にも使う */
interface State {
  /** 指定セットごとの枚数(必要な枚数で頭打ち) */
  counts: number[];
  /** 必須の目標、必須でない目標ごとの合計(目標値で頭打ち) */
  must: number[];
  want: number[];
  /** 優先度1から順の合計。目標もあるステータスは目標値で頭打ち */
  prio: number[];
  /** 目標のないステータスのヒット数 */
  hits: number;
  /** 目標のあるステータスのヒット数。目標に届いたあとの超過分は、最後にだけ比べる */
  targetHits: number;
  /** 選んだディスク。逆順につなげて持つ */
  disc: Disc | null;
  prev: State | null;
}

/** 前から順に比べ、aが優れていれば正の値を返す */
function compare(a: number[], b: number[]) {
  const i = a.findIndex((v, j) => v !== b[j]);
  return i < 0 ? 0 : a[i] - b[i];
}
const covers = (a: number[], b: number[]) => a.every((v, i) => v >= b[i]);

/** この先どのディスクを足しても、aがbに負けないかどうか。prioMax は頭打ちの値、prioRest はこの先に足せる最大値 */
function dominates(a: State, b: State, prioMax: number[], prioRest: number[]) {
  if (!covers(a.counts, b.counts) || !covers(a.must, b.must)) return false;
  for (let i = 0; i < prioMax.length; i++) {
    if (a.prio[i] < b.prio[i]) return false;
    // bが頭打ちまで届かないなら、差は最後まで残る
    // 届くなら、あとで追いつかれて次の優先度の勝負になるため、続きも調べる
    if (a.prio[i] > b.prio[i] && b.prio[i] + prioRest[i] < prioMax[i]) return true;
  }
  // ヒット数は頭打ちがないので、先に比べる方で勝っていれば十分
  return covers(a.want, b.want) && compare([a.hits, a.targetHits], [b.hits, b.targetHits]) >= 0;
}

/** 最良になる可能性のない候補を取り除く */
function prune(states: State[], prioMax: number[], prioRest: number[]): State[] {
  const sum = (v: number[]) => v.reduce((t, x) => t + x, 0);
  // 強い候補から調べると、早く取り除ける。並び順は結果に影響しない
  const sorted = states.map((s) => ({ s, power: sum(s.counts) * 1000 + sum(s.must) }))
    .sort((a, b) => b.power - a.power || compare(b.s.prio, a.s.prio) || sum(b.s.want) - sum(a.s.want) || b.s.hits - a.s.hits);
  const kept: State[] = [];
  for (const { s } of sorted) if (!kept.some((k) => dominates(k, s, prioMax, prioRest))) kept.push(s);
  return kept;
}

/** 手早く良い組み合わせを見つけるときに、残しておく候補の数 */
const QUICK_WIDTH = 300;

/**
 * 条件を満たす最良の6枚を返す。満たせないときは null。
 * 所持していない部位と、指定したメインステータスのディスクがない部位は null になる。
 * 比べる順は「必須の目標 → 優先ステータス → 必須でない目標 → 合計ヒット数」。
 * 目標に届いたステータスは、優先度が高くても超えた分を追わず、ほかのステータスを優先する。
 */
export function optimize(discs: Disc[], cond: Condition): (Disc | null)[] | null {
  const need = cond.req.map((r) => r.n);
  const must = cond.targets.filter((t) => t.required);
  const want = cond.targets.filter((t) => !t.required);
  const mustMax = must.map((t) => toInt(t.value));
  const wantMax = want.map((t) => toInt(t.value));
  const prioMax = cond.priorities.map((p) => {
    const target = cond.targets.find((t) => t.stat === p);
    return target ? toInt(target.value) : Infinity;
  });
  const hitsOf = (disc: Disc, targeted: boolean) => disc.subs
    .filter((s) => cond.targets.some((t) => t.stat === s.stat) === targeted).reduce((t, s) => t + s.hits, 0);
  // 頭打ちにしながら足す。目標を超えた分は評価しない
  const addUpTo = (a: number[], b: number[], max: number[]) => a.map((v, i) => Math.min(v + b[i], max[i]));
  const add = (a: State, b: State): State => ({
    counts: addUpTo(a.counts, b.counts, need),
    must: addUpTo(a.must, b.must, mustMax),
    want: addUpTo(a.want, b.want, wantMax),
    prio: addUpTo(a.prio, b.prio, prioMax),
    hits: a.hits + b.hits, targetHits: a.targetHits + b.targetHits, disc: b.disc, prev: a,
  });

  const empty: State = {
    counts: need.map(() => 0), must: must.map(() => 0), want: want.map(() => 0),
    prio: cond.priorities.map(() => 0), hits: 0, targetHits: 0, disc: null, prev: null,
  };
  const toState = (disc: Disc): State => add(empty, {
    counts: cond.req.map((r) => (r.set === disc.set ? 1 : 0)),
    must: must.map((t) => toInt(amountOf(disc, t.stat))),
    want: want.map((t) => toInt(amountOf(disc, t.stat))),
    prio: cond.priorities.map((p) => toInt(amountOf(disc, p))),
    hits: hitsOf(disc, false), targetHits: hitsOf(disc, true), disc, prev: null,
  });

  // 目標にどれだけ近いか。単位が違っても比べられるよう、目標値に対する割合で合計する
  const closeness = (got: number[], max: number[]) =>
    Math.round(got.reduce((t, v, i) => t + v / max[i], 0) * 1e9);
  const rank = (s: State) => [closeness(s.must, mustMax), ...s.prio, closeness(s.want, wantMax), s.hits, s.targetHits];

  const slots = SLOTS.map((slot) => {
    const main = cond.mains[slot];
    const list = discs.filter((d) => d.slot === slot && (!main || d.main === main)).map(toState);
    return list.length ? list : [empty];
  });
  // 部位ごとに、その先の部位で足せる最大値を求めておく
  const most = (key: 'counts' | 'must' | 'want' | 'prio', list: State[]) =>
    empty[key].map((_, i) => Math.max(...list.map((s) => s[key][i])));
  const rests: State[] = [empty];
  for (const list of slots.slice(1).reverse()) {
    const r = rests[0];
    const plus = (key: 'counts' | 'must' | 'want' | 'prio') => most(key, list).map((v, i) => v + r[key][i]);
    rests.unshift({
      ...empty, counts: plus('counts'), must: plus('must'), want: plus('want'), prio: plus('prio'),
      hits: r.hits + Math.max(...list.map((s) => s.hits)),
      targetHits: r.targetHits + Math.max(...list.map((s) => s.targetHits)),
    });
  }
  // 1枚のディスクですべての目標を同時には伸ばせないため、目標への近さの合計でも、その先の最大値を求めておく
  const nearRest = (key: 'must' | 'want', max: number[]) => slots.map((_, i) => slots.slice(i + 1)
    .reduce((t, list) => t + Math.max(...list.map((s) => closeness(s[key], max) + 1)), 0));
  const mustNear = nearRest('must', mustMax);
  const wantNear = nearRest('want', wantMax);
  const lists = slots.map((list) => prune(list, prioMax, prioMax.map(() => Infinity)));

  // 部位を1つ増やす。残りの部位をすべて使っても枚数が足りないものは外す
  const grow = (states: State[], i: number) => states.flatMap((s) => lists[i].map((d) => add(s, d)))
    .filter((s) => need.reduce((t, n, j) => t + n - s.counts[j], 0) <= SLOTS.length - i - 1
      && need.every((n, j) => n - s.counts[j] <= rests[i].counts[j]));
  // この先がすべてうまくいったときの順位。実際の結果がこれを上回ることはない
  const hope = (s: State, i: number) => {
    const h = rank(add(s, rests[i]));
    const w = 1 + s.prio.length; // 必須でない目標の位置
    h[0] = Math.min(h[0], closeness(s.must, mustMax) + mustNear[i]);
    h[w] = Math.min(h[w], closeness(s.want, wantMax) + wantNear[i]);
    return h;
  };
  const bestOf = (states: State[]) =>
    states.reduce<State | null>((a, b) => (!a || compare(rank(b), rank(a)) > 0 ? b : a), null);

  // まず見込みのある候補だけで手早く探し、その結果を上回る見込みのないものを捨てながら、すべてを調べる
  let quick = [empty];
  SLOTS.forEach((_, i) => {
    quick = grow(quick, i).map((s) => ({ s, h: hope(s, i) })).sort((a, b) => compare(b.h, a.h))
      .slice(0, QUICK_WIDTH).map((x) => x.s);
  });
  const found = bestOf(quick);
  const goal = found && rank(found);
  let states = [empty];
  SLOTS.forEach((_, i) => {
    states = prune(grow(states, i).filter((s) => !goal || compare(hope(s, i), goal) >= 0), prioMax, rests[i].prio);
  });
  const best = bestOf(states);
  if (!best) return null;

  const result: (Disc | null)[] = [];
  for (let s: State | null = best; s?.prev; s = s.prev) result.unshift(s.disc);
  return result;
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

/** 目標ステータスの入力欄1行分。value は入力中の文字をそのまま持つ */
export interface TargetRow { stat: string; value: string; required: boolean }

/** 入力した目標値を数値にする。全角や「%」「,」も受け付け、正の数でなければ null を返す */
export function parseTarget(text: string): number | null {
  const s = text.normalize('NFKC').replace(/[,%\s]/g, '');
  const value = /^\d+(\.\d+)?$/.test(s) ? Number(s) : 0;
  return toInt(value) > 0 ? value : null;
}

/** 目標ステータスの空欄を詰めて3行にそろえる */
export function normalizeTargets(rows: TargetRow[]): TargetRow[] {
  const kept = rows.filter((r) => r.stat);
  return Array.from({ length: MAX_TARGET }, (_, i) => kept[i] ?? { stat: '', value: '', required: false });
}

/** 計算に使う目標を取り出す。入力が済んでいない行があれば、その手前までを使う */
export function toTargets(rows: TargetRow[]): Target[] {
  const targets: Target[] = [];
  for (const { stat, value, required } of rows) {
    const n = parseTarget(value);
    if (!stat || n === null) break;
    targets.push({ stat, value: n, required });
  }
  return targets;
}
