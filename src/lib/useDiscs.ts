import { useCallback, useEffect, useState } from 'react';
import type { Disc, NewDisc } from '../data/master';
import { deleteDiscs, fetchDiscs, insertDisc } from './discs';

/** 所持ディスクの読み込み・追加・削除を行う。失敗したら onFailure を呼ぶ */
export function useDiscs(onFailure: () => void) {
  const [discs, setDiscs] = useState<Disc[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  const load = useCallback(async () => {
    try {
      setDiscs(await fetchDiscs());
      setStatus('ready');
    } catch (e) {
      console.error('ディスクの読み込みに失敗しました', e);
      setStatus('error');
      onFailure();
    }
  }, [onFailure]);
  useEffect(() => { void load(); }, [load]);

  const retry = () => { setStatus('loading'); void load(); };

  const add = async (disc: NewDisc) => {
    const saved = await insertDisc(disc).catch((e) => { onFailure(); throw e; });
    setDiscs((list) => [...list, saved]);
    return saved;
  };

  const remove = async (ids: number[]) => {
    try {
      await deleteDiscs(ids);
    } catch (e) {
      // 一部だけ削除された可能性があるため、保存先の状態に合わせ直す
      // 読み直しにも失敗したら、今の一覧を残す
      await fetchDiscs().then(setDiscs, () => undefined);
      onFailure();
      throw e;
    }
    setDiscs((list) => list.filter((d) => !ids.includes(d.id)));
  };

  return { discs, status, retry, add, remove };
}
