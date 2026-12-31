import { useState } from 'react';
import { formatStat, isPercent, MAIN_BY_SLOT, MAIN_SLOTS, MAIN_VALUE, PRIORITY, setOf, SETS, slotLabel, SUB_VALUE, type Disc, type Slot } from '../data/master';
import {
  amountOf, isPriority, normalizePriorities, normalizeRequests, normalizeTargets, optimize, parseTarget, toTargets,
  type Condition, type MainRequest, type SetRequest, type TargetRow,
} from '../lib/optimize';
import { DiscCard, Ring } from './Disc';
import { Select, SelectField, toOptions } from './Select';

interface Result {
  cond: Condition;
  discs: (Disc | null)[] | null;
  /** 計算したときに所持していたディスク。あとから追加されたかを調べるために使う */
  known: Set<number>;
}

/** 「ディスクセット」タブ:条件に合う最良の6枚を提案する */
export function SetTab({ discs }: { discs: Disc[] }) {
  const [req, setReq] = useState<SetRequest[]>(() => normalizeRequests([]));
  const [mains, setMains] = useState<MainRequest>({ 4: '', 5: '', 6: '' });
  const [targets, setTargets] = useState<TargetRow[]>(() => normalizeTargets([]));
  const [priorities, setPriorities] = useState<string[]>(() => normalizePriorities([]));
  const [slot, setSlot] = useState<Slot>(1);
  const [lastResult, setResult] = useState<Result | null>(null);

  const cond: Condition = {
    req: req.filter((r) => r.set), mains, targets: toTargets(targets), priorities: priorities.filter(Boolean),
  };
  const canRun = cond.req.length > 0;

  // 提案中のディスクが削除されたら、提案を取り消す
  const result = lastResult?.discs?.some((d) => d && !discs.some((x) => x.id === d.id)) ? null : lastResult;
  // 条件が変わったか、ディスクが追加されたら、提案が古いことを知らせる
  const stale = !!result && (JSON.stringify(result.cond) !== JSON.stringify(cond)
    || discs.some((d) => !result.known.has(d.id)));

  const changeReq = (i: number, patch: Partial<SetRequest>) =>
    setReq(normalizeRequests(req.map((r, j) => (j === i ? { ...r, ...patch } : r))));
  const changeTarget = (i: number, patch: Partial<TargetRow>) =>
    setTargets(normalizeTargets(targets.map((t, j) => (j === i ? { ...t, ...patch } : t))));
  // 途中の優先度を未選択に戻したら、後ろの優先度を繰り上げる
  const changePriority = (i: number, value: string) =>
    setPriorities(normalizePriorities(priorities.map((p, j) => (j === i ? value : p))));
  const run = () => setResult({ cond, discs: optimize(discs, cond), known: new Set(discs.map((d) => d.id)) });

  const chosen = result?.discs ?? null;
  const current = chosen?.[slot - 1];

  return (
    <div className="board">
      <section className="panel">
        <h2>セット条件</h2>
        <h3>セットするディスク</h3>
        <RequestRows req={req} discs={discs} onChange={changeReq} />
        <h3>メインステータス指定</h3>
        <div className="stack">
          {MAIN_SLOTS.map((s) => (
            <SelectField key={s} label={`${slotLabel(s)}のメインステータス`} caption={slotLabel(s)} value={mains[s] ?? ''}
              onChange={(v) => setMains({ ...mains, [s]: v })}
              options={[{ value: '', label: '指定なし' }, ...toOptions(MAIN_BY_SLOT[s])]} />
          ))}
        </div>
        <h3>目標ステータス</h3>
        <TargetRows rows={targets} onChange={changeTarget} />
        <h3>優先ステータス</h3>
        <div className="stack">
          {priorities.map((value, i) => (
            <SelectField key={i} label={`優先度${i + 1}`} value={value}
              disabled={i > 0 && !priorities[i - 1]} onChange={(v) => changePriority(i, v)}
              options={[{ value: '', label: '未選択' },
                ...toOptions(PRIORITY.filter((p) => p === value || !priorities.includes(p)))]} />
          ))}
          <button type="button" className="primary" disabled={!canRun} onClick={run}>自動セット</button>
          {!canRun && <p className="note">セットするディスクを選ぶと押せます。</p>}
        </div>
      </section>

      <section>
        <h2>ディスクセット提案</h2>
        {stale && <p className="warn">条件か所持ディスクが変わりました。「自動セット」を押すと提案を更新します。</p>}
        <Ring sets={chosen?.map((d) => d?.set) ?? []} selected={slot} onSelect={setSlot}>
          {chosen && result
            ? <><strong>{countPriorityHits(chosen, result.cond)}</strong>優先ヒット数</>
            : '未セット'}
        </Ring>
        {!chosen && (
          <p className="empty below">
            {result ? (
              <>
                {result.cond.req.map((r) => `${r.set} ${r.n}枚`).join(' + ')} を満たすディスクが足りません。<br />
                {Object.values(result.cond.mains).some(Boolean) ? '枚数を減らすか、メインステータス指定を外すか、' : '枚数を減らすか、'}「ディスク追加」で登録してください。
              </>
            ) : '条件を選んで「自動セット」を押すと、ここに提案が表示されます。'}
          </p>
        )}
      </section>

      <section className="panel side">
        <h2>ディスク{slot}の詳細</h2>
        {current ? <DiscCard disc={current} cond={result?.cond} /> : (
          <p className="note">{chosen ? emptyReason(result?.cond.mains[slot]) : '提案が出ると、選んだディスクの中身を表示します。'}</p>
        )}
        {chosen && result && (
          <>
            <h3>セット効果</h3>
            <ul className="effects">
              {result.cond.req.map((r) => (
                <li key={r.set}><b>{r.set} {r.n}枚</b> {setOf(r.set).effect}{r.n === 4 && '、4セット効果あり'}</li>
              ))}
            </ul>
            {result.cond.targets.length > 0 && <Goals discs={chosen} cond={result.cond} />}
            <h3>合計ステータス</h3>
            <Totals discs={chosen} cond={result.cond} />
          </>
        )}
      </section>
    </div>
  );
}

/** セットするディスクと枚数の指定欄。合計6枚になるまで行が増える */
function RequestRows({ req, discs, onChange }: {
  req: SetRequest[]; discs: Disc[]; onChange: (i: number, patch: Partial<SetRequest>) => void;
}) {
  return req.map((r, i) => {
    const used = req.slice(0, i).reduce((t, x) => t + (x.set ? x.n : 0), 0);
    if (used > 4 || (i > 0 && !req[i - 1].set)) return null;
    const others = req.filter((_, j) => j !== i).map((x) => x.set);
    return (
      <div className="row" key={i}>
        <Select label={`セットするディスク${i + 1}`} value={r.set} onChange={(set) => onChange(i, { set })}
          options={[{ value: '', label: i ? '指定なし' : 'ディスクを選択' },
            ...SETS.filter((s) => !others.includes(s.name)).map((s) => ({
              value: s.name, label: `${s.name}(所持${discs.filter((d) => d.set === s.name).length})`,
            }))]} />
        <Select label={`枚数${i + 1}`} value={r.n} disabled={!r.set} onChange={(n) => onChange(i, { n: Number(n) })}
          options={[2, 4].map((n) => ({ value: n, label: `${n}枚`, disabled: n > 6 - used }))} />
      </div>
    );
  });
}

/** 提案の部位が空いている理由 */
const emptyReason = (main?: string) =>
  main ? `メインステータスが「${main}」のディスクを所持していません。` : 'この部位のディスクを所持していません。';

/** 目標ステータスの入力欄。上の行を入力すると次の行を使える */
function TargetRows({ rows, onChange }: { rows: TargetRow[]; onChange: (i: number, patch: Partial<TargetRow>) => void }) {
  const ready = toTargets(rows).length;
  const invalid = rows.some((r) => r.value.trim() && parseTarget(r.value) === null);
  return (
    <>
      {rows.map((r, i) => (
        <div className="row goal" key={i}>
          <Select label={`目標ステータス${i + 1}`} value={r.stat} disabled={i > ready}
            // 単位が変わるため、ステータスを変えたら目標値は消す
            onChange={(stat) => onChange(i, { stat, value: '' })}
            options={[{ value: '', label: '未選択' },
              ...toOptions(PRIORITY.filter((p) => p === r.stat || !rows.some((x) => x.stat === p)))]} />
          <input type="text" inputMode="decimal" autoComplete="off" aria-label={`目標値${i + 1}`}
            placeholder={r.stat && isPercent(r.stat) ? '目標値%' : '目標値'}
            value={r.value} disabled={i > ready || !r.stat} onChange={(e) => onChange(i, { value: e.target.value })} />
          <label>
            <input type="checkbox" aria-label={`目標ステータス${i + 1}を必須にする`} checked={r.required}
              disabled={i > ready || !r.stat} onChange={(e) => onChange(i, { required: e.target.checked })} />
            必須
          </label>
        </div>
      ))}
      {invalid && <p className="warn">目標値は0より大きい数字で入力してください。</p>}
      <p className="note">ディスク6枚の合計で比べます。キャラクターの基礎値とセット効果は含みません。目標に届いたステータスは、超えた分よりほかのステータスを優先します。</p>
    </>
  );
}

/** 目標ステータスごとに、提案が目標に届いたかを表示する */
function Goals({ discs, cond }: { discs: (Disc | null)[]; cond: Condition }) {
  return (
    <>
      <h3>目標ステータス</h3>
      <dl className="totals goals">
        {cond.targets.map((t) => {
          const total = discs.reduce((sum, d) => sum + (d ? amountOf(d, t.stat) : 0), 0);
          // 小数の誤差で未達にならないよう、小数第1位までで比べる
          const lack = Math.round((t.value - total) * 10) / 10;
          return (
            <div key={t.stat} className={lack > 0 ? '' : 'hit'}>
              <dt>{t.stat}{t.required && '(必須)'}</dt>
              <dd>{formatStat(t.stat, total)} / {formatStat(t.stat, t.value)} {lack > 0 ? `あと${formatStat(t.stat, lack)}` : '達成'}</dd>
            </div>
          );
        })}
      </dl>
    </>
  );
}

/** 優先ステータスに付いたサブステータスのヒット数 */
const countPriorityHits = (discs: (Disc | null)[], cond: Condition) =>
  discs.flatMap((d) => d?.subs ?? []).filter((s) => isPriority(s.stat, cond)).reduce((t, s) => t + s.hits, 0);

/** ディスク6枚の合計ステータス。優先ステータスを優先度の順で上に並べる */
function Totals({ discs, cond }: { discs: (Disc | null)[]; cond: Condition }) {
  const sum = new Map<string, number>();
  const add = (stat: string, value: number) => sum.set(stat, (sum.get(stat) ?? 0) + value);
  for (const d of discs) {
    if (!d) continue;
    add(d.main, MAIN_VALUE[d.main]);
    d.subs.forEach((s) => add(s.stat, s.hits * SUB_VALUE[s.stat]));
  }
  const rank = (stat: string) => {
    const i = cond.priorities.indexOf(stat);
    return i < 0 ? cond.priorities.length : i;
  };
  return (
    <>
      <dl className="totals">
        {[...sum].sort((a, b) => rank(a[0]) - rank(b[0])).map(([stat, value]) => (
          <div key={stat} className={isPriority(stat, cond) ? 'hit' : ''}>
            <dt>{stat}</dt><dd>+{formatStat(stat, value)}</dd>
          </div>
        ))}
      </dl>
      <p className="note totals-note">装備するディスクの合計です。セット効果は含みません。</p>
    </>
  );
}
