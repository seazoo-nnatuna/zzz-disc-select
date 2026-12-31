import { describe, expect, it } from 'vitest';
import { isSameDisc, type NewDisc } from './master';

describe('登録重複チェック', () => {
  const base: NewDisc = { set: 'A', slot: 4, main: '会心率', subs: [{ stat: 'HP', hits: 2 }, { stat: '攻撃力', hits: 3 }] };

  it('サブステータスの並び順が違っても、同じディスクとみなす', () => {
    expect(isSameDisc(base, { ...base, subs: [...base.subs].reverse() })).toBe(true);
  });
  it.each<[string, Partial<NewDisc>]>([
    ['種類', { set: 'B' }],
    ['部位', { slot: 5 }],
    ['メインステータス', { main: '会心ダメージ' }],
    ['サブステータス', { subs: [{ stat: 'HP', hits: 2 }, { stat: '防御力', hits: 3 }] }],
    ['ヒット数', { subs: [{ stat: 'HP', hits: 2 }, { stat: '攻撃力', hits: 4 }] }],
    ['サブステータスの数', { subs: [{ stat: 'HP', hits: 2 }] }],
  ])('%sが違えば別のディスクとみなす', (_, patch) => {
    expect(isSameDisc(base, { ...base, ...patch })).toBe(false);
    expect(isSameDisc({ ...base, ...patch }, base)).toBe(false);
  });
});
