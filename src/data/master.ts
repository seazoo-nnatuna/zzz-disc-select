// ゲーム内のデータ(ディスク・ステータス)をまとめたファイル

export type Slot = 1 | 2 | 3 | 4 | 5 | 6;
export interface DiscSet { name: string; effect: string; color: string }
export interface SubStat { stat: string; hits: number }
/** 保存前のディスク */
export interface NewDisc { set: string; slot: Slot; main: string; subs: SubStat[] }
/** 保存済みのディスク */
export interface Disc extends NewDisc { id: number }

// [名前, 2セット効果, 表示色]
const SET_ROWS: [string, string, string][] = [
  ['ウッドペッカー・エレクトロ', '会心率+8%', '#ff7a45'],
  ['折枝の刀歌', '会心ダメージ+16%', '#8fd3ff'],
  ['ホルモン・パンク', '攻撃力+10%', '#ff5c8a'],
  ['パファー・エレクトロ', '貫通率+8%', '#c792ff'],
  ['フリーダム・ブルース', '異常マスタリー+30', '#5aa9ff'],
  ['ケイオス・ジャズ', '異常マスタリー+30', '#3fd9b0'],
  ['極地のヘヴィメタル', '氷属性ダメージ+10%', '#a8ecff'],
  ['炎獄のヘヴィメタル', '炎属性ダメージ+10%', '#ff6a3d'],
  ['霹靂のヘヴィメタル', '電気属性ダメージ+10%', '#7c9bff'],
  ['混沌のヘヴィメタル', 'エーテル属性ダメージ+10%', '#ff6fc4'],
  ['獣牙のヘヴィメタル', '物理属性ダメージ+10%', '#e5b45a'],
  ['スイング・ジャズ', 'エネルギー自動回復+20%', '#8be36b'],
  ['ショックスター・ディスコ', '衝撃力+6%', '#ffb02e'],
  ['ソウル・ロック', '防御力+16%', '#c9a27a'],
  ['プロト・パンク', 'シールド生成量+15%', '#9fb4c0'],
  ['静寂のアストラ', '攻撃力+10%', '#f3a6ff'],
  ['シャドウハーモニー', '追加攻撃とダッシュ攻撃の与ダメージ+15%', '#8d86ff'],
  ['「パエトーン」の歌', '異常掌握+8%', '#5fe0e0'],
  ['雲嶽は我に似たり', 'HP+10%', '#d8c690'],
  ['大山を統べる者', '攻撃の与えるブレイク値+6%', '#e08a5a'],
  ['暁に咲く花', '通常攻撃の与ダメージ+15%', '#ff9d9d'],
  ['月光騎士の讃歌', 'エネルギー自動回復+20%', '#c4d0ff'],
  ['純白の行歌', '物理属性ダメージ+10%', '#e8e8e8'],
  ['流光のアリア', 'エーテル属性ダメージ+10%', '#ffa3dc'],
  ['雪うさぎワンダーランド', 'HP+10%', '#cfeaff'],
  ['獄中の手記', '氷属性ダメージ+10%', '#86b8d6'],
  ['風鳴りのサロン', '風属性ダメージ+10%', '#8fe8c0'],
  ['夜明けの紀行', 'エーテル属性ダメージ+10%', '#ffc27a'],
  ['契る翼の運命', '異常マスタリー+30', '#b9a5ff'],
  ['棘まとう薔薇', '防御力+16%', '#f06a7e'],
  ['星の碑', '防御力+16%', '#b7bfd9'],
  ['紅き翼の夜想曲', 'エネルギー自動回復+20%', '#e85a5a'],
];
export const SETS: DiscSet[] = SET_ROWS.map(([name, effect, color]) => ({ name, effect, color }));
/** 名前からセット情報を引く。データにない名前でも表示が壊れないようにする */
export const setOf = (name: string): DiscSet =>
  SETS.find((s) => s.name === name) ?? { name, effect: '', color: '#777777' };

export const SLOTS: Slot[] = [1, 2, 3, 4, 5, 6];
export const slotLabel = (slot: Slot) => `ディスク${slot}`;

/** メインステータスの最大値(S級・Lv15) */
export const MAIN_VALUE: Record<string, number> = {
  'HP': 2200, '攻撃力': 316, '防御力': 184, '攻撃力(割合)': 30, '防御力(割合)': 48, 'HP(割合)': 30,
  '会心率': 24, '会心ダメージ': 48, '貫通率': 24, '異常マスタリー': 92, '異常掌握': 30, '衝撃力': 18, 'エネルギー自動回復': 60,
  '物理属性ダメージボーナス': 30, '炎属性ダメージボーナス': 30, '氷属性ダメージボーナス': 30,
  '電気属性ダメージボーナス': 30, 'エーテル属性ダメージボーナス': 30, '風属性ダメージボーナス': 30,
};

/** 部位ごとに選べるメインステータス(1〜3番は固定) */
const RATIO = ['攻撃力(割合)', '防御力(割合)', 'HP(割合)'];
const ELEMENT_DAMAGE = ['物理', '炎', '氷', '電気', 'エーテル', '風'].map((e) => e + '属性ダメージボーナス');
export const MAIN_BY_SLOT: Record<Slot, string[]> = {
  1: ['HP'], 2: ['攻撃力'], 3: ['防御力'],
  4: [...RATIO, '会心率', '会心ダメージ', '異常マスタリー'],
  5: [...RATIO, '貫通率', ...ELEMENT_DAMAGE],
  6: [...RATIO, '異常掌握', '衝撃力', 'エネルギー自動回復'],
};

/** サブステータスの1ヒットあたりの上昇値(S級) */
export const SUB_VALUE: Record<string, number> = {
  '攻撃力(割合)': 3, '攻撃力': 19, '防御力(割合)': 4.8, '防御力': 15, 'HP(割合)': 3, 'HP': 112,
  '会心ダメージ': 4.8, '会心率': 2.4, '貫通値': 9, '異常マスタリー': 9,
};

/** 優先ステータスと目標ステータスの選択肢 */
export const PRIORITY = [
  '会心ダメージ', '会心率', '貫通率', '貫通値',
  '攻撃力(割合)', '攻撃力', '防御力(割合)', '防御力', 'HP(割合)', 'HP',
  '異常掌握', '異常マスタリー', '衝撃力', 'エネルギー自動回復',
  ...ELEMENT_DAMAGE,
];
/** 優先ステータスを選べる数 */
export const MAX_PRIORITY = 6;
/** 目標ステータスを設定できる数 */
export const MAX_TARGET = 3;

/** 自動セットでメインステータスを指定できる部位(1〜3番は固定なので対象外) */
export const MAIN_SLOTS = [4, 5, 6] as const;

/** 種類・部位・メイン・サブ・ヒット数がすべて同じディスクかどうか。サブの並び順は問わない */
export const isSameDisc = (a: NewDisc, b: NewDisc) =>
  a.set === b.set && a.slot === b.slot && a.main === b.main && a.subs.length === b.subs.length
  && a.subs.every((s) => b.subs.some((x) => x.stat === s.stat && x.hits === s.hits));

// 初期4枠+強化5回なので、1枚の合計は9ヒット、1枠は6ヒットが上限
export const MAX_HITS = 9;
export const MAX_HITS_ONE = 6;

const FLAT_STATS = ['HP', '攻撃力', '防御力', '貫通値', '異常マスタリー'];
/** 値を%で表すステータスかどうか */
export const isPercent = (stat: string) => !FLAT_STATS.includes(stat);
export const formatStat = (stat: string, value: number) =>
  !isPercent(stat) ? String(Math.round(value)) : `${Math.round(value * 10) / 10}%`;
export const formatMain = (stat: string) => formatStat(stat, MAIN_VALUE[stat] ?? 0);
export const formatSub = (s: SubStat) => formatStat(s.stat, s.hits * (SUB_VALUE[s.stat] ?? 0));
