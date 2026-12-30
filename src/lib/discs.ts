import type { Disc, NewDisc, Slot, SubStat } from '../data/master';
import { requireNeon } from './neon';

// discsテーブルの読み書きをまとめたファイル

interface DiscRow { id: number; disc_set: string; slot: Slot; main_stat: string; subs: SubStat[] }
const COLUMNS = 'id, disc_set, slot, main_stat, subs';
const toDisc = (r: DiscRow): Disc =>
  ({ id: r.id, set: r.disc_set, slot: r.slot, main: r.main_stat, subs: r.subs });

/** ログイン中の利用者のディスクだけが対象になる(Neon側の行単位の権限で制限) */
const table = () => requireNeon().from('discs');

/** 所持ディスクをすべて取得する */
export async function fetchDiscs(): Promise<Disc[]> {
  const PAGE = 1000; // 1回に取得する件数
  const discs: Disc[] = [];
  for (;;) {
    const { data, error } = await table().select(COLUMNS).order('id')
      .range(discs.length, discs.length + PAGE - 1).overrideTypes<DiscRow[], { merge: false }>();
    if (error) throw error;
    if (!data.length) return discs;
    discs.push(...data.map(toDisc));
  }
}

export async function insertDisc(d: NewDisc): Promise<Disc> {
  const { data, error } = await table()
    .insert({ disc_set: d.set, slot: d.slot, main_stat: d.main, subs: d.subs })
    .select(COLUMNS).single().overrideTypes<DiscRow, { merge: false }>();
  if (error) throw error;
  return toDisc(data);
}

export async function deleteDiscs(ids: number[]): Promise<void> {
  // URLが長くなりすぎないように分けて送る
  for (let i = 0; i < ids.length; i += 200) {
    const { error } = await table().delete().in('id', ids.slice(i, i + 200));
    if (error) throw error;
  }
}
