import { useEffect, useRef, useState } from 'react';
import { formatMain, formatSub, type Disc } from '../data/master';
import { DiscCard, DiscIcon } from './Disc';

interface Props {
  discs: Disc[];
  onRemove: (ids: number[]) => Promise<void>;
  notify: (text: string) => void;
}

/** 「ディスク削除」タブ:チェックしたディスクをまとめて削除する */
export function DeleteTab({ discs, onRemove, notify }: Props) {
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [confirming, setConfirming] = useState(false);

  const list = [...discs].reverse();
  const targets = list.filter((d) => checked.has(d.id));

  const toggle = (id: number, on: boolean) => {
    const next = new Set(checked);
    if (on) next.add(id); else next.delete(id);
    setChecked(next);
  };
  const remove = async () => {
    await onRemove(targets.map((d) => d.id));
    setConfirming(false);
    setChecked(new Set());
    notify(`${targets.length}枚のディスクを削除しました`);
  };

  if (!discs.length && !confirming) {
    return <p className="empty">所持しているディスクはありません。「ディスク追加」で登録できます。</p>;
  }
  return (
    <section className="panel">
      <h2>所持ディスク {discs.length}枚</h2>
      <div className="cards">
        {list.map((d) => (
          <DiscCard key={d.id} disc={d} check={{ checked: checked.has(d.id), onChange: (on) => toggle(d.id, on) }} />
        ))}
      </div>
      <div className="delbar">
        <span className={targets.length ? '' : 'note'}>
          {targets.length ? `${targets.length}枚を選択中` : '削除するディスクを選んでください'}
        </span>
        <button type="button" className="primary" disabled={!targets.length} onClick={() => setConfirming(true)}>削除</button>
      </div>
      {confirming && <ConfirmModal targets={targets} onOk={remove} onClose={() => setConfirming(false)} />}
    </section>
  );
}

/** 削除確認モーダル */
function ConfirmModal({ targets, onOk, onClose }: { targets: Disc[]; onOk: () => Promise<void>; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    // 誤って削除しないよう、最初は「キャンセル」を選んでおく
    cancel.current?.focus();
    return () => el?.close();
  }, []);

  const ok = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await onOk();
    } catch (e) {
      console.error('ディスクの削除に失敗しました', e);
      setFailed(true);
      setBusy(false);
    }
  };
  const close = () => { if (!busy) onClose(); };

  return (
    <dialog ref={dialog} aria-labelledby="confirm-title"
      // Escキーで閉じる操作。開閉はReact側で管理する
      onCancel={(e) => { e.preventDefault(); close(); }}
      // モーダルの外側(背景)を押したら閉じる
      onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="modal">
        <h2 id="confirm-title">{targets.length}枚のディスクを削除しますか?</h2>
        <ul tabIndex={0} aria-label="削除するディスク">
          {targets.map((d) => (
            <li key={d.id}>
              <DiscIcon set={d.set} slot={d.slot} />
              <div>
                <b>{d.set}</b>{d.main} {formatMain(d.main)}
                <small>{d.subs.map((s) => `${s.stat} ${formatSub(s)}`).join('、')}</small>
              </div>
            </li>
          ))}
        </ul>
        {failed && <p className="warn" role="alert">削除できませんでした。通信状態を確認して、もう一度押してください。</p>}
        <div className="modal-actions">
          <button type="button" className="primary" disabled={busy || !targets.length} onClick={ok}>{busy ? '削除中…' : 'OK'}</button>
          <button type="button" className="secondary" ref={cancel} disabled={busy} onClick={close}>キャンセル</button>
        </div>
      </div>
    </dialog>
  );
}
