import { useRef, useState } from 'react';
import {
  formatMain, formatSub, isSameDisc, MAIN_BY_SLOT, MAX_HITS, MAX_HITS_ONE, SETS, SLOTS, slotLabel, SUB_VALUE,
  type Disc, type NewDisc, type Slot, type SubStat,
} from '../data/master';
import type { ReadResult } from '../lib/discText';
import { DiscCard, DiscIcon, Ring } from './Disc';
import { ImageInput } from './ImageInput';
import { Modal } from './Modal';
import { Select, SelectField, toOptions } from './Select';

interface Form { set: string; slot: Slot | ''; main: string; subs: SubStat[] }
const emptySub = (): SubStat => ({ stat: '', hits: 1 });
const emptyForm = (): Form => ({ set: '', slot: '', main: '', subs: [0, 1, 2, 3].map(emptySub) });

/** メインを変更する。未選択ならサブをすべて空にし、メインと重複したサブも外す */
const withMain = (form: Form, main: string): Form =>
  ({ ...form, main, subs: form.subs.map((s) => (!main || s.stat === main ? emptySub() : s)) });

/** 部位を変更する。1〜3番はメインステータスを自動で固定する */
function withSlot(form: Form, slot: Slot | ''): Form {
  const list = slot ? MAIN_BY_SLOT[slot] : [];
  const main = list.length === 1 ? list[0] : list.includes(form.main) ? form.main : '';
  return withMain({ ...form, slot }, main);
}

/** 画像から読み取った内容を入力欄の形にする */
const fromImage = ({ set, slot, main, subs }: ReadResult): Form =>
  ({ set, slot, main, subs: emptyForm().subs.map((s, i) => (main && subs[i]) || s) });

interface Props {
  discs: Disc[];
  onAdd: (disc: NewDisc) => Promise<Disc>;
  notify: (text: string) => void;
}

/** 「ディスク追加」タブ:手持ちのディスクを登録する */
export function AddTab({ discs, onAdd, notify }: Props) {
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [reading, setReading] = useState(false);
  /** 保存するたびに増やし、読み取り済みの画像を消す */
  const [imageKey, setImageKey] = useState(0);
  const busy = saving || reading;
  /** 登録済みのディスク。値があるときに登録済モーダルを表示する */
  const [registered, setRegistered] = useState<Disc | null>(null);
  const [lastId, setLastId] = useState<number | null>(null);

  const mains = form.slot ? MAIN_BY_SLOT[form.slot] : [];
  const fixed = mains.length === 1;
  // 新しく保存したものを先頭に表示する
  const list = discs.filter((d) => !form.slot || d.slot === form.slot).reverse();

  const changeSub = (i: number, patch: Partial<SubStat>) =>
    setForm({ ...form, subs: form.subs.map((s, j) => (j === i ? { ...s, ...patch } : s)) });

  const changeReading = (on: boolean) => {
    setReading(on);
    // 読み取れなかったときに、前のディスクの内容を保存してしまわないようにする
    if (on) setForm(emptyForm());
  };

  const save = async () => {
    if (!form.set || !form.slot || !form.main) return;
    const disc: NewDisc = { set: form.set, slot: form.slot, main: form.main, subs: form.subs.filter((s) => s.stat) };
    const same = discs.find((d) => isSameDisc(d, disc));
    if (same) {
      setRegistered(same);
      return;
    }
    setSaving(true);
    try {
      const saved = await onAdd(disc);
      setLastId(saved.id);
      setForm(emptyForm());
      setImageKey((k) => k + 1);
      notify(`${saved.set}(${slotLabel(saved.slot)})を保存しました`);
    } catch (e) {
      // 入力内容は残し、もう一度保存できるようにする
      console.error('ディスクの保存に失敗しました', e);
      notify('保存できませんでした。通信状態を確認して、もう一度押してください');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="board add">
      <section>
        <h2>部位を選ぶ</h2>
        <Ring sets={SLOTS.map((s) => (s === form.slot ? form.set : undefined))} selected={form.slot}
          onSelect={(slot) => !busy && setForm(withSlot(form, slot))}>
          {form.slot ? <><strong>{form.slot}</strong>選択中</> : <>盤面から<br />選べます</>}
        </Ring>
      </section>

      <section className="panel">
        <h2>ディスクを追加</h2>
        <ImageInput key={imageKey} disabled={saving} onBusy={changeReading} onRead={(r) => setForm(fromImage(r))} />
        {/* 保存中と画像の読み取り中は、入力を変えられないようにする */}
        <fieldset className="stack" disabled={busy}>
          <SelectField label="ディスク" value={form.set} onChange={(set) => setForm({ ...form, set })}
            options={[{ value: '', label: 'ディスクを選択' }, ...toOptions(SETS.map((s) => s.name))]} />
          <SelectField label="部位" value={form.slot}
            onChange={(v) => setForm(withSlot(form, (Number(v) || '') as Slot | ''))}
            options={[{ value: '', label: '部位を選択' }, ...SLOTS.map((s) => ({ value: s, label: slotLabel(s) }))]} />
          <SelectField label="メインステータス" caption={`メインステータス${fixed ? '(固定)' : ''}`}
            value={form.main} disabled={!form.slot || fixed} onChange={(main) => setForm(withMain(form, main))}
            options={[
              ...(fixed ? [] : [{ value: '', label: form.slot ? 'ステータスを選択' : '先に部位を選択' }]),
              ...mains.map((m) => ({ value: m, label: `${m} ${formatMain(m)}` })),
            ]} />
          <p className="note">
            {form.main ? `右の数字はヒット数です。1枚の合計は${MAX_HITS}までです。` : 'メインステータスを決めると、サブステータスを選べます。'}
          </p>
          {form.subs.map((sub, i) => {
            const others = form.subs.filter((s, j) => j !== i && s.stat);
            const room = MAX_HITS - others.reduce((t, s) => t + s.hits, 0);
            const choices = Object.keys(SUB_VALUE).filter((k) => k !== form.main && !others.some((s) => s.stat === k));
            return (
              <div className="field" key={i}>
                <span>サブステータス{i + 1}</span>
                <div className="row">
                  <Select label={`サブステータス${i + 1}`} value={sub.stat} disabled={!form.main || (!sub.stat && room < 1)}
                    onChange={(stat) => changeSub(i, stat ? { stat } : emptySub())}
                    options={[{ value: '', label: '選択なし' }, ...toOptions(choices)]} />
                  <Select label={`ヒット数${i + 1}`} value={sub.hits} disabled={!sub.stat}
                    onChange={(hits) => changeSub(i, { hits: Number(hits) })}
                    options={Array.from({ length: MAX_HITS_ONE }, (_, k) => ({ value: k + 1, label: String(k + 1), disabled: k + 1 > room }))} />
                </div>
              </div>
            );
          })}
          <button type="button" className="primary" disabled={!form.set || !form.slot || !form.main} onClick={save}>
            {saving ? '保存中…' : '保存'}
          </button>
        </fieldset>
      </section>

      <section className="panel wide">
        <h2>所持ディスク{form.slot && `(${slotLabel(form.slot)})`} {list.length}枚</h2>
        {list.length
          ? <div className="cards">{list.map((d) => <DiscCard key={d.id} disc={d} isNew={d.id === lastId} />)}</div>
          : <p className="empty">保存したディスクがここに表示されます。</p>}
      </section>
      {registered && <RegisteredModal disc={registered} onClose={() => setRegistered(null)} />}
    </div>
  );
}

/** 登録済モーダル。入力内容は残すので、閉じたあとに直して保存できる */
function RegisteredModal({ disc, onClose }: { disc: Disc; onClose: () => void }) {
  const ok = useRef<HTMLButtonElement>(null);
  return (
    <Modal titleId="registered-title" focus={ok} onClose={onClose}>
      <h2 id="registered-title">このディスクは既に登録済</h2>
      <ul>
        <li>
          <DiscIcon set={disc.set} slot={disc.slot} />
          <div>
            <b>{disc.set}</b>{disc.main} {formatMain(disc.main)}
            <small>{disc.subs.map((s) => `${s.stat} ${formatSub(s)}`).join('、')}</small>
          </div>
        </li>
      </ul>
      <div className="modal-actions single">
        <button type="button" className="primary" ref={ok} onClick={onClose}>OK</button>
      </div>
    </Modal>
  );
}
