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
  /** 優先度1から順の合計 */
  prio: number[];
  hits: number;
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

/** この先どのディスクを足しても、aがbに負けないかどうか */
function dominates(a: State, b: State) {
  if (!covers(a.counts, b.counts) || !covers(a.must, b.must)) return false;
  const c = compare(a.prio, b.prio);
  return c > 0 || (c === 0 && covers(a.want, b.want) && a.hits >= b.hits);
}

/** 最良になる可能性のない候補を取り除く */
function prune(states: State[]): State[] {
  const sum = (v: number[]) => v.reduce((t, x) => t + x, 0);
  // 強い候補から調べると、早く取り除ける。並び順は結果に影響しない
  const sorted = states.map((s) => ({ s, power: sum(s.counts) * 1000 + sum(s.must) }))
    .sort((a, b) => b.power - a.power || compare(b.s.prio, a.s.prio) || sum(b.s.want) - sum(a.s.want) || b.s.hits - a.s.hits);
  const kept: State[] = [];
  for (const { s } of sorted) if (!kept.some((k) => dominates(k, s))) kept.push(s);
  return kept;
}

/**
 * 条件を満たす最良の6枚を返す。満たせないときは null。
 * 所持していない部位と、指定したメインステータスのディスクがない部位は null になる。
 * 比べる順は「必須の目標 → 優先ステータス → 必須でない目標 → 合計ヒット数」。
 */
export function optimize(discs: Disc[], cond: Condition): (Disc | null)[] | null {
  const need = cond.req.map((r) => r.n);
  const must = cond.targets.filter((t) => t.required);
  const want = cond.targets.filter((t) => !t.required);
  const mustMax = must.map((t) => toInt(t.value));
  const wantMax = want.map((t) => toInt(t.value));
  // 頭打ちにしながら足す。目標を超えた分は評価しない
  const addUpTo = (a: number[], b: number[], max: number[]) => a.map((v, i) => Math.min(v + b[i], max[i]));
  const add = (a: State, b: State): State => ({
    counts: addUpTo(a.counts, b.counts, need),
    must: addUpTo(a.must, b.must, mustMax),
    want: addUpTo(a.want, b.want, wantMax),
    prio: a.prio.map((v, i) => v + b.prio[i]),
    hits: a.hits + b.hits, disc: b.disc, prev: a,
  });

  const empty: State = {
    counts: need.map(() => 0), must: must.map(() => 0), want: want.map(() => 0),
    prio: cond.priorities.map(() => 0), hits: 0, disc: null, prev: null,
  };
  const toState = (disc: Disc): State => add(empty, {
    counts: cond.req.map((r) => (r.set === disc.set ? 1 : 0)),
    must: must.map((t) => toInt(amountOf(disc, t.stat))),
    want: want.map((t) => toInt(amountOf(disc, t.stat))),
    prio: cond.priorities.map((p) => toInt(amountOf(disc, p))),
    hits: disc.subs.reduce((t, s) => t + s.hits, 0), disc, prev: null,
  });

  // 部位を1つずつ増やし、見込みのない組み合わせを捨てながら調べる
  let states = [empty];
  SLOTS.forEach((slot, i) => {
    const main = cond.mains[slot];
    const list = prune(discs.filter((d) => d.slot === slot && (!main || d.main === main)).map(toState));
    const rest = SLOTS.length - i - 1;
    states = prune(states.flatMap((s) => (list.length ? list : [empty]).map((d) => add(s, d)))
      // 残りの部位をすべて使っても枚数が足りないものは外す
      .filter((s) => need.reduce((t, n, j) => t + n - s.counts[j], 0) <= rest));
  });

  // 目標にどれだけ近いか。単位が違っても比べられるよう、目標値に対する割合で合計する
  const closeness = (got: number[], max: number[]) =>
    Math.round(got.reduce((t, v, i) => t + v / max[i], 0) * 1e9);
  const rank = (s: State) => [closeness(s.must, mustMax), ...s.prio, closeness(s.want, wantMax), s.hits];
  if (!states.length) return null;
  const best = states.reduce((a, b) => (compare(rank(b), rank(a)) > 0 ? b : a));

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
