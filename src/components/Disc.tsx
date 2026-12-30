import type { CSSProperties, ReactNode } from 'react';
import { formatMain, formatSub, setOf, SLOTS, slotLabel, type Disc, type Slot } from '../data/master';
import { isPriority, type Condition } from '../lib/optimize';

/** レコード盤風のディスクの絵。setがないときは空き枠を表示する */
export function DiscIcon({ set, slot }: { set?: string; slot: Slot }) {
  return set
    ? <span className="disc" style={{ '--c': setOf(set).color } as CSSProperties}>{slot}</span>
    : <span className="disc none">{slot}</span>;
}

interface CardProps {
  disc: Disc;
  cond?: Condition;
  isNew?: boolean;
  /** 渡すとチェックボックス付きのカードになる */
  check?: { checked: boolean; onChange: (checked: boolean) => void };
}

export function DiscCard({ disc, cond, isNew, check }: CardProps) {
  const hit = (stat: string) => (isPriority(stat, cond) ? 'hit' : '');
  const Tag = check ? 'label' : 'article';
  return (
    <Tag className={`card${isNew ? ' new' : ''}${check ? ' pick' : ''}`}>
      {check && (
        <input type="checkbox" aria-label={`${disc.set} ${slotLabel(disc.slot)} ${disc.main}`}
          checked={check.checked} onChange={(e) => check.onChange(e.target.checked)} />
      )}
      <div className="head">
        <DiscIcon set={disc.set} slot={disc.slot} />
        <div>
          <b>{disc.set}</b>
          <span className={`main-stat ${hit(disc.main)}`}>{disc.main} {formatMain(disc.main)}</span>
        </div>
      </div>
      <ul className="stats">
        {disc.subs.map((s) => (
          <li key={s.stat} className={hit(s.stat)}>
            <span>{s.stat}</span><span>{formatSub(s)}</span><span>{s.hits}ヒット</span>
          </li>
        ))}
      </ul>
    </Tag>
  );
}

interface RingProps {
  /** 部位ごとに表示するディスクセット名 */
  sets: (string | undefined)[];
  selected: Slot | '';
  onSelect: (slot: Slot) => void;
  children: ReactNode;
}

// ゲーム内と同じく左上を1番とし、反時計回りに並べる(角度)
const ANGLES = [240, 180, 120, 60, 0, 300];

export function Ring({ sets, selected, onSelect, children }: RingProps) {
  return (
    <div className="ring">
      {SLOTS.map((slot, i) => {
        const rad = (ANGLES[i] * Math.PI) / 180;
        return (
          <button key={slot} type="button" aria-pressed={slot === selected}
            aria-label={`${slotLabel(slot)}${sets[i] ? ` ${sets[i]}` : ''}`}
            style={{ left: `${50 + 36 * Math.cos(rad)}%`, top: `${50 + 36 * Math.sin(rad)}%` }}
            onClick={() => onSelect(slot)}>
            <DiscIcon set={sets[i]} slot={slot} />
          </button>
        );
      })}
      <div className="center">{children}</div>
    </div>
  );
}
