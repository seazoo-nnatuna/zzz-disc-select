import { useState } from 'react';
import { baseStat, formatStat, MAIN_VALUE, PRIORITY, setOf, SETS, SUB_VALUE, type Disc, type Slot } from '../data/master';
import { isPriority, normalizeRequests, optimize, type Condition, type SetRequest } from '../lib/optimize';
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
  const [main, setMain] = useState('');
  const [subs, setSubs] = useState(['', '', '', '']);
  const [slot, setSlot] = useState<Slot>(1);
  const [lastResult, setResult] = useState<Result | null>(null);

  const cond: Condition = { req: req.filter((r) => r.set), main, subs: subs.filter(Boolean) };
  const canRun = cond.req.length > 0;

  // 提案中のディスクが削除されたら、提案を取り消す
  const result = lastResult?.discs?.some((d) => d && !discs.some((x) => x.id === d.id)) ? null : lastResult;
  // 条件が変わったか、ディスクが追加されたら、提案が古いことを知らせる
  const stale = !!result && (JSON.stringify(result.cond) !== JSON.stringify(cond)
    || discs.some((d) => !result.known.has(d.id)));

  const changeReq = (i: number, patch: Partial<SetRequest>) =>
    setReq(normalizeRequests(req.map((r, j) => (j === i ? { ...r, ...patch } : r))));
  const changeMain = (value: string) => {
    setMain(value);
    // メインと同じステータスはサブから外す
    setSubs(subs.map((s) => (s === value ? '' : s)));
  };
  const run = () => setResult({ cond, discs: optimize(discs, cond), known: new Set(discs.map((d) => d.id)) });

  const chosen = result?.discs ?? null;
  const current = chosen?.[slot - 1];

  return (
    <div className="board">
      <section className="panel">
        <h2>セット条件</h2>
        <h3>セットするディスク</h3>
        <RequestRows req={req} discs={discs} onChange={changeReq} />
        <h3>優先ステータス</h3>
        <div className="stack">
          <SelectField label="優先メインステータス" caption="メイン" value={main} onChange={changeMain}
            options={[{ value: '', label: '選択してください' }, ...toOptions(PRIORITY)]} />
          {subs.map((value, i) => (
            <SelectField key={i} label={`優先サブステータス${i + 1}`} caption={`サブ${i + 1}`} value={value}
              onChange={(v) => setSubs(subs.map((s, j) => (j === i ? v : s)))}
              options={[{ value: '', label: '選択なし' },
                ...toOptions(PRIORITY.filter((p) => p === value || (p !== main && !subs.includes(p))))]} />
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
                枚数を減らすか、「ディスク追加」で登録してください。
              </>
            ) : '条件を選んで「自動セット」を押すと、ここに提案が表示されます。'}
          </p>
        )}
      </section>

      <section className="panel side">
        <h2>ディスク{slot}の詳細</h2>
        {current ? <DiscCard disc={current} cond={result?.cond} /> : (
          <p className="note">{chosen ? 'この部位のディスクを所持していません。' : '提案が出ると、選んだディスクの中身を表示します。'}</p>
        )}
        {chosen && result && (
          <>
            <h3>セット効果</h3>
            <ul className="effects">
              {result.cond.req.map((r) => (
                <li key={r.set}><b>{r.set} {r.n}枚</b> {setOf(r.set).effect}{r.n === 4 && '、4セット効果あり'}</li>
              ))}
            </ul>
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

/** 優先ステータスに付いたサブステータスのヒット数 */
const countPriorityHits = (discs: (Disc | null)[], cond: Condition) =>
  discs.flatMap((d) => d?.subs ?? []).filter((s) => isPriority(s.stat, cond)).reduce((t, s) => t + s.hits, 0);

/** ディスク6枚の合計ステータス。優先ステータスを上に並べる */
function Totals({ discs, cond }: { discs: (Disc | null)[]; cond: Condition }) {
  const sum = new Map<string, number>();
  const add = (stat: string, value: number) => sum.set(stat, (sum.get(stat) ?? 0) + value);
  for (const d of discs) {
    if (!d) continue;
    add(d.main, MAIN_VALUE[d.main]);
    d.subs.forEach((s) => add(s.stat, s.hits * SUB_VALUE[s.stat]));
  }
  const rank = (stat: string) => (baseStat(stat) === cond.main ? 0 : isPriority(stat, cond) ? 1 : 2);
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
