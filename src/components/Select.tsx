export interface Option { value: string | number; label: string; disabled?: boolean }

interface Props {
  label: string;
  value: string | number;
  options: Option[];
  onChange: (value: string) => void;
  disabled?: boolean;
}

export function Select({ label, value, options, onChange, disabled }: Props) {
  return (
    <select aria-label={label} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
      {options.map((o) => <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>)}
    </select>
  );
}

/** 見出し付きのプルダウン */
export function SelectField({ caption, ...props }: Props & { caption?: string }) {
  return (
    <label className="field">
      <span>{caption ?? props.label}</span>
      <Select {...props} />
    </label>
  );
}

/** 文字列の配列から選択肢を作る */
export const toOptions = (values: string[]): Option[] => values.map((v) => ({ value: v, label: v }));
