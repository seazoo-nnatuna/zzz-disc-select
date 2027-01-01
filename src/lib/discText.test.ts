import { describe, expect, it } from 'vitest';
import { parseDisc, type TextLine } from './discText';

const head = (...names: string[]): TextLine => ({ names, plus: null, values: null, length: 7 });
const stat = (name: string, length: number, value: string, plus: string | null = null): TextLine =>
  ({ names: [name], plus: plus === null ? null : [plus], values: [value], length });

// 実際の画面を読み取ったときの結果(読み間違いを含む)
const sample = [
  head('大山を統べる者」', '[6]'),
  stat('', 3, ''),
  stat('エネルギー自動回復', 9.8, '60%'),
  stat('会', 3.2, '7.2%', '+2'),
  stat('攻撃', 3, '6%', '+1'),
  stat('攻撃', 3.2, '19'),
  stat('会ダダメージ', 6.3, '14.4%', '+2'),
];

describe('画像の文字からディスクの情報を作る', () => {
  it('文字の読み間違いがあっても、正しい内容にする', () => {
    expect(parseDisc(sample)).toEqual({
      set: '大山を統べる者', slot: 6, main: 'エネルギー自動回復', warnings: [],
      subs: [{ stat: '会心率', hits: 3 }, { stat: '攻撃力(割合)', hits: 2 }, { stat: '攻撃力', hits: 1 }, { stat: '会心ダメージ', hits: 3 }],
    });
  });
  // 「貫通」をまったく読めなかった実際の画像の読み取り結果
  const jazz = [
    head('スイコグ・ジャズ', '10[5]', '[5]'),
    stat('', 5.42, '[] 7'),
    stat('', 3.22, '24%'),
    stat('', 3.22, '18', '+1'),
    stat('異常スリー', 7.29, '18', '+1'),
    stat('会', 3.22, '4.8%', '+1'),
    stat('攻撃', 3.04, '6%', '+1'),
  ];
  it('メインステータスの名前を読めなくても、部位・数値・名前の長さから特定する', () => {
    expect(parseDisc(jazz)).toEqual({
      set: 'スイング・ジャズ', slot: 5, main: '貫通率', warnings: [],
      subs: [{ stat: '貫通値', hits: 2 }, { stat: '異常マスタリー', hits: 2 }, { stat: '会心率', hits: 2 }, { stat: '攻撃力(割合)', hits: 2 }],
    });
  });
  it('メインの行がないとき、サブステータスをメインと取り違えない', () => {
    const result = parseDisc([...jazz.slice(0, 2), ...jazz.slice(3)]);
    expect(result).toMatchObject({ slot: 5, main: '' });
    expect(result?.subs).toHaveLength(4);
    expect(result?.warnings).toEqual(['メインステータスを読み取れませんでした。']);
  });
  it('読めた部位とメインステータスが合わなければ、直したことを知らせる', () => {
    const result = parseDisc([head('大山を統べる者', '[5]'), ...sample.slice(1)]);
    expect(result).toMatchObject({ slot: 6, main: 'エネルギー自動回復' });
    expect(result?.warnings).toHaveLength(1);
  });
  it('部位を読めなくても、メインステータスから分かれば補う', () => {
    expect(parseDisc([head('大山を統べる者'), ...sample.slice(1)])?.slot).toBe(6);
  });
  it('部位もメインステータスからも分からなければ、空欄にして知らせる', () => {
    const result = parseDisc([head('大山を統べる者'), stat('攻撃力', 3, '30%')]);
    expect(result).toMatchObject({ slot: '', main: '' });
    expect(result?.warnings).toContain('部位を読み取れませんでした。');
  });
  it('名前を読めない行や足りない行があれば知らせる', () => {
    const unread = parseDisc([...sample.slice(0, 3), stat('', 3, '7.8%', '+2'), ...sample.slice(4)]);
    expect(unread?.subs).toHaveLength(3);
    expect(unread?.warnings).toEqual(['サブステータス1を読み取れませんでした。']);
    expect(parseDisc(sample.slice(0, 6))?.warnings).toEqual(['サブステータスが3つしか見つかりませんでした。']);
  });
  it('名前を読み違えても、数値・強化回数・名前の長さから特定する', () => {
    const result = parseDisc([...sample.slice(0, 3),
      stat('攻通値', 3.1, '27', '+2'), stat('', 7, '9'), stat('', 3.1, '4.8%', '+1'), stat('', 6.2, '4.8%')]);
    expect(result?.subs).toEqual([
      { stat: '貫通値', hits: 3 }, { stat: '異常マスタリー', hits: 1 }, { stat: '会心率', hits: 2 }, { stat: '会心ダメージ', hits: 1 },
    ]);
    expect(result?.warnings).toEqual([]);
  });
  it('数値を読めない行も捨てず、名前が分かれば入力して知らせる', () => {
    const result = parseDisc([...sample.slice(0, 6), stat('貫通値', 3, '')]);
    expect(result?.subs[3]).toEqual({ stat: '貫通値', hits: 1 });
    expect(result?.warnings).toHaveLength(1);
  });
  it('数値と強化回数が合わなければ知らせる', () => {
    const result = parseDisc([...sample.slice(0, 3), stat('会心率', 3, '7.8%', '+2'), ...sample.slice(4)]);
    expect(result?.subs[0]).toEqual({ stat: '会心率', hits: 3 });
    expect(result?.warnings).toHaveLength(1);
  });
  it('S級・Lv.15の数値でなければ知らせる', () => {
    const result = parseDisc([sample[0], stat('エネルギー自動回復', 9.8, '40%'), ...sample.slice(3)]);
    expect(result?.main).toBe('エネルギー自動回復');
    expect(result?.warnings).toHaveLength(1);
  });
  it('見分けられないディスク名は、推測せず空欄にする', () => {
    expect(parseDisc([head('のヘヴィメタル', '[6]'), ...sample.slice(2)])?.set).toBe('');
  });
  it('ディスクの画像でなければ null を返す', () => {
    expect(parseDisc([])).toBeNull();
    expect(parseDisc([head('こんにちは'), stat('合計', 2, '1200')])).toBeNull();
  });
});
