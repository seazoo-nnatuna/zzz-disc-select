import { describe, expect, it } from 'vitest';
import { MAIN_BY_SLOT, SLOTS, type Disc, type Slot } from '../data/master';
import { normalizeRequests, optimize, type Condition } from './optimize';

let id = 0;
const disc = (set: string, slot: Slot, hits = 1, stat = '会心率', main = MAIN_BY_SLOT[slot][0]): Disc =>
  ({ id: ++id, set, slot, main, subs: [{ stat, hits }] });
const cond = (req: Condition['req'], main = '会心率', subs: string[] = []): Condition => ({ req, main, subs });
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
    expect(optimize(discs, cond([{ set: 'A', n: 2 }], '会心ダメージ'))?.[3]).toBe(good);
  });
  it('優先ステータスが未選択でも提案する', () => {
    expect(optimize([disc('A', 1), disc('A', 2)], cond([{ set: 'A', n: 2 }], ''))).not.toBeNull();
  });
});

describe('セット指定の整理', () => {
  it('合計6枚を超えた行を外し、空欄を詰める', () => {
    expect(normalizeRequests([{ set: 'A', n: 4 }, { set: 'B', n: 2 }, { set: 'C', n: 2 }]).map((r) => r.set)).toEqual(['A', 'B', '']);
    expect(normalizeRequests([{ set: '', n: 4 }, { set: 'B', n: 2 }, { set: 'C', n: 2 }]).map((r) => r.set)).toEqual(['B', 'C', '']);
  });
});
