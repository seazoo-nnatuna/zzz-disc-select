import { describe, expect, it } from 'vitest';
import { MAIN_BY_SLOT, PRIORITY, SLOTS, type Disc, type Slot } from '../data/master';
import { normalizePriorities, normalizeRequests, optimize, type Condition } from './optimize';

let id = 0;
const disc = (set: string, slot: Slot, hits = 1, stat = '会心率', main = MAIN_BY_SLOT[slot][0]): Disc =>
  ({ id: ++id, set, slot, main, subs: [{ stat, hits }] });
const cond = (req: Condition['req'], priorities = ['会心率']): Condition => ({ req, priorities });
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
