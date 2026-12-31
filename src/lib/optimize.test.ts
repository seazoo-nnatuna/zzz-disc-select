import { describe, expect, it } from 'vitest';
import { MAIN_BY_SLOT, PRIORITY, SLOTS, type Disc, type Slot } from '../data/master';
import {
  amountOf, normalizePriorities, normalizeRequests, normalizeTargets, optimize, parseTarget, toTargets,
  type Condition, type Target,
} from './optimize';

let id = 0;
const disc = (set: string, slot: Slot, hits = 1, stat = '会心率', main = MAIN_BY_SLOT[slot][0]): Disc =>
  ({ id: ++id, set, slot, main, subs: [{ stat, hits }] });
const cond = (req: Condition['req'], priorities = ['会心率'], targets: Target[] = [], mains: Condition['mains'] = {}): Condition =>
  ({ req, mains, targets, priorities });
const count = (r: (Disc | null)[] | null, set: string) => r?.filter((d) => d?.set === set).length;

describe('自動セット', () => {
  it('指定した枚数を満たしながら、残りは最良のディスクを選ぶ', () => {
    const discs = SLOTS.flatMap((s) => [disc('A', s, s), disc('B', s, 4)]);
    const result = optimize(discs, cond([{ set: 'A', n: 4 }]));
    // Aが必要な4枚は、Bとの差が小さい3〜6番から選ばれる
    expect(result?.map((d) => d?.set)).toEqual(['B', 'B', 'A', 'A', 'A', 'A']);
  });
  it('4枚+2枚の組み合わせを満たす', () => {
    const discs = SLOTS.flatMap((s) => [disc('A', s), disc('B', s), disc('C', s, 6)]);
    const result = optimize(discs, cond([{ set: 'A', n: 4 }, { set: 'B', n: 2 }]));
    expect([count(result, 'A'), count(result, 'B')]).toEqual([4, 2]);
  });
  it('枚数が足りなければ null を返す', () => {
    expect(optimize([disc('A', 1), disc('A', 2), disc('A', 2)], cond([{ set: 'A', n: 4 }]))).toBeNull();
  });
  it('所持していない部位は空のまま提案する', () => {
    const result = optimize([disc('A', 1), disc('A', 4)], cond([{ set: 'A', n: 2 }]));
    expect(result?.map((d) => !!d)).toEqual([true, false, false, true, false, false]);
  });
  it('4番のメインステータスも優先度に含める', () => {
    const good = disc('A', 4, 1, 'HP', '会心ダメージ');
    const discs = [disc('A', 1), disc('A', 4, 6, '会心ダメージ', '会心率'), good];
    expect(optimize(discs, cond([{ set: 'A', n: 2 }], ['会心ダメージ']))?.[3]).toBe(good);
  });
  it('優先ステータスが未選択でも提案する', () => {
    expect(optimize([disc('A', 1), disc('A', 2)], cond([{ set: 'A', n: 2 }], []))).not.toBeNull();
  });
  it('優先度の数値が低いステータスから順に比べる', () => {
    const rate = disc('A', 1, 2, '会心率');
    const damage = disc('A', 1, 5, '会心ダメージ');
    const discs = [rate, damage, disc('A', 2)];
    const req = [{ set: 'A', n: 2 }];
    expect(optimize(discs, cond(req, ['会心率', '会心ダメージ']))?.[0]).toBe(rate);
    expect(optimize(discs, cond(req, ['会心ダメージ', '会心率']))?.[0]).toBe(damage);
  });
  it('優先度1が同じなら優先度2で決める', () => {
    const both = disc('A', 1, 2, '会心率');
    both.subs.push({ stat: '会心ダメージ', hits: 1 });
    const other = disc('A', 1, 2, '会心率');
    other.subs.push({ stat: 'HP', hits: 6 });
    expect(optimize([other, both, disc('A', 2)], cond([{ set: 'A', n: 2 }], ['会心率', '会心ダメージ']))?.[0]).toBe(both);
  });
  it('割合のステータスを優先しても、実数値は数えない', () => {
    const ratio = disc('A', 1, 1, '攻撃力(割合)');
    const discs = [disc('A', 1, 6, '攻撃力'), ratio, disc('A', 2)];
    expect(optimize(discs, cond([{ set: 'A', n: 2 }], ['攻撃力(割合)']))?.[0]).toBe(ratio);
  });
  it.each(['攻撃力', '防御力', 'HP', '貫通値'])('実数値の%sを優先すると、割合ではなく実数値で選ぶ', (stat) => {
    const flat = disc('A', 4, 1, stat, '会心率');
    const ratio = disc('A', 4, 6, stat === '貫通値' ? '会心ダメージ' : `${stat}(割合)`, '会心率');
    expect(optimize([ratio, flat, disc('A', 1)], cond([{ set: 'A', n: 2 }], [stat]))?.[3]).toBe(flat);
  });
});

describe('セット指定の整理', () => {
  it('合計6枚を超えた行を外し、空欄を詰める', () => {
    expect(normalizeRequests([{ set: 'A', n: 4 }, { set: 'B', n: 2 }, { set: 'C', n: 2 }]).map((r) => r.set)).toEqual(['A', 'B', '']);
    expect(normalizeRequests([{ set: '', n: 4 }, { set: 'B', n: 2 }, { set: 'C', n: 2 }]).map((r) => r.set)).toEqual(['B', 'C', '']);
  });
});

describe('優先ステータスの整理', () => {
  it('選択肢は20種類で重複しない', () => {
    expect(new Set(PRIORITY).size).toBe(20);
    expect(PRIORITY).toHaveLength(20);
  });
  it('途中の空欄を詰めて6枠にそろえる', () => {
    expect(normalizePriorities(['会心率', '', '貫通率'])).toEqual(['会心率', '貫通率', '', '', '', '']);
  });
});

describe('メインステータス指定', () => {
  const req = [{ set: 'A', n: 2 }];
  const rate = disc('A', 4, 1, 'HP', '会心率');
  const damage = disc('A', 4, 6, 'HP', '会心ダメージ');
  const discs = [disc('A', 1), disc('A', 2), rate, damage];

  it('優先ステータスや必須の目標より、指定したメインステータスを守る', () => {
    const must = [{ stat: '会心ダメージ', value: 48, required: true }];
    expect(optimize(discs, cond(req, ['会心ダメージ'], must, { 4: '会心率' }))?.[3]).toBe(rate);
  });
  it('指定なしなら、優先ステータスで選ぶ', () => {
    expect(optimize(discs, cond(req, ['会心ダメージ'], [], { 4: '' }))?.[3]).toBe(damage);
  });
  it('指定したディスクがない部位は空にし、枚数が足りなければ null を返す', () => {
    expect(optimize(discs, cond(req, [], [], { 4: '異常マスタリー' }))?.[3]).toBeNull();
    expect(optimize(discs, cond([{ set: 'A', n: 4 }], [], [], { 4: '異常マスタリー' }))).toBeNull();
  });
});

describe('目標ステータス', () => {
  const req = [{ set: 'A', n: 2 }];
  const target = (stat: string, value: number, required = false): Target => ({ stat, value, required });
  // 1番だけ選択の余地があり、会心率と会心ダメージのどちらを取るかで比べる
  const rate = disc('A', 1, 4, '会心率');
  const damage = disc('A', 1, 4, '会心ダメージ');
  const discs = [rate, damage, disc('A', 2, 1, 'HP')];

  it('必須でない目標より、優先ステータスを優先する', () => {
    expect(optimize(discs, cond(req, ['会心ダメージ'], [target('会心率', 9)]))?.[0]).toBe(damage);
  });
  it('必須の目標は、優先ステータスより優先する', () => {
    expect(optimize(discs, cond(req, ['会心ダメージ'], [target('会心率', 9, true)]))?.[0]).toBe(rate);
  });
  it('優先ステータスがなければ、必須でない目標に近づける', () => {
    expect(optimize(discs, cond(req, [], [target('会心率', 9)]))?.[0]).toBe(rate);
    expect(optimize(discs, cond(req, [], [target('会心ダメージ', 9)]))?.[0]).toBe(damage);
  });
  it('目標に届いたら、超えた分より優先ステータスを取る', () => {
    const over = disc('A', 1, 6, '会心率');
    const just = disc('A', 1, 2, '会心率');
    just.subs.push({ stat: '会心ダメージ', hits: 1 });
    const list = [over, just, disc('A', 2, 1, 'HP')];
    expect(optimize(list, cond(req, ['会心ダメージ'], [target('会心率', 4.8, true)]))?.[0]).toBe(just);
  });
  it.each([true, false])('優先度1でも、目標に届いたら超えた分より優先度2を取る(必須: %s)', (required) => {
    const over = disc('A', 1, 6, '会心率');
    const just = disc('A', 1, 2, '会心率');
    just.subs.push({ stat: '会心ダメージ', hits: 1 });
    const list = [over, just, disc('A', 2, 1, 'HP')];
    const prio = ['会心率', '会心ダメージ'];
    expect(optimize(list, cond(req, prio, [target('会心率', 4.8, required)]))?.[0]).toBe(just);
    // 目標に届かないうちは、これまでどおり近づける
    expect(optimize(list, cond(req, prio, [target('会心率', 14.4, required)]))?.[0]).toBe(over);
  });
  it('目標に届いたら、超えた分よりほかのステータスのヒット数を取る', () => {
    const over = disc('A', 1, 6, '会心率');
    const other = disc('A', 1, 2, '会心率');
    other.subs.push({ stat: 'HP', hits: 1 });
    expect(optimize([over, other, disc('A', 2, 1, 'HP')], cond(req, ['会心率'], [target('会心率', 4.8, true)]))?.[0]).toBe(other);
  });
  it('届かない目標でも、いちばん近い組み合わせを提案する', () => {
    expect(optimize(discs, cond(req, [], [target('会心率', 999, true)]))?.[0]).toBe(rate);
  });

  it('総当たりの結果と一致する', () => {
    // 毎回同じ結果になるよう、固定の種から乱数を作る
    let seed = 7;
    const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const stats = ['会心率', '会心ダメージ', '攻撃力(割合)', '貫通値', 'HP'];
    const int = (v: number) => Math.round(v * 10);
    for (let k = 0; k < 150; k++) {
      const own = SLOTS.flatMap((slot) => Array.from({ length: 3 }, (): Disc => ({
        id: ++id, set: 'ABC'[rnd(3)], slot, main: MAIN_BY_SLOT[slot][rnd(MAIN_BY_SLOT[slot].length)],
        subs: stats.filter(() => rnd(2)).map((stat) => ({ stat, hits: 1 + rnd(4) })),
      })));
      const c = cond([{ set: 'A', n: 2 }, ...(rnd(2) ? [{ set: 'B', n: 2 }] : [])],
        stats.filter(() => rnd(2)),
        stats.slice(0, 3).map((s) => target(s, s === '会心率' ? 5 + rnd(40) : 5 + rnd(70), !rnd(2))).slice(0, 1 + rnd(3)));
      const rank = (set: Disc[]) => {
        const total = (stat: string) => int(set.reduce((t, d) => t + amountOf(d, stat), 0));
        const near = (must: boolean) => Math.round(1e6 * c.targets.filter((t) => t.required === must)
          .reduce((t, x) => t + Math.min(total(x.stat) / int(x.value), 1), 0));
        const goal = (stat: string) => c.targets.find((t) => t.stat === stat);
        const hits = (targeted: boolean) => set.flatMap((d) => d.subs)
          .filter((s) => !!goal(s.stat) === targeted).reduce((t, s) => t + s.hits, 0);
        const capped = (stat: string) => Math.min(total(stat), goal(stat) ? int(goal(stat)!.value) : Infinity);
        return [near(true), ...c.priorities.map(capped), near(false), hits(false), hits(true)];
      };
      let best: number[] | null = null;
      for (let n = 0; n < 3 ** 6; n++) {
        const set = SLOTS.map((_, i) => own[i * 3 + (Math.floor(n / 3 ** i) % 3)]);
        if (!c.req.every((r) => set.filter((d) => d.set === r.set).length >= r.n)) continue;
        const r = rank(set);
        const i = best ? r.findIndex((v, j) => v !== best![j]) : 0;
        if (!best || (i >= 0 && r[i] > best[i])) best = r;
      }
      const result = optimize(own, c);
      expect(result && rank(result as Disc[])).toEqual(best);
    }
  });
});

describe('目標ステータスの入力', () => {
  const row = (stat: string, value: string) => ({ stat, value, required: false });
  it('全角や記号付きの数字を読み取り、数字以外は受け付けない', () => {
    expect(['50', '５０．５', '4.8%', '3,000'].map(parseTarget)).toEqual([50, 50.5, 4.8, 3000]);
    expect(['', '0', '-5', 'abc', '1.2.3'].map(parseTarget)).toEqual([null, null, null, null, null]);
  });
  it('入力が済んでいない行から後ろは計算に使わない', () => {
    expect(toTargets([row('会心率', '50'), row('HP', ''), row('攻撃力', '300')]).map((t) => t.stat)).toEqual(['会心率']);
  });
  it('空欄を詰めて3行にそろえる', () => {
    expect(normalizeTargets([row('', ''), row('HP', '1')]).map((t) => t.stat)).toEqual(['HP', '', '']);
  });
});
