import { useEffect, useRef, useState } from 'react';
import type { ReadResult } from '../lib/discText';

interface Props {
  disabled: boolean;
  /** 読み取り中は true。入力欄を変えられないようにするために使う */
  onBusy: (busy: boolean) => void;
  onRead: (result: ReadResult) => void;
}

type State =
  | { step: 'idle' }
  | { step: 'reading'; url: string }
  | { step: 'done'; url: string; warnings: string[] }
  | { step: 'failed'; url: string; text: string };

/** ディスクの画像を受け取る欄。貼り付けかファイル選択で読み取る */
export function ImageInput({ disabled, onBusy, onRead }: Props) {
  const [state, setState] = useState<State>({ step: 'idle' });
  const box = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const url = state.step === 'idle' ? null : state.url;
  const locked = disabled || state.step === 'reading';

  // 使い終わった画像をメモリから消す
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  const read = async (image: File) => {
    const preview = URL.createObjectURL(image);
    setState({ step: 'reading', url: preview });
    onBusy(true);
    try {
      // 文字認識は大きいため、使うときに読み込む
      const { readDisc } = await import('../lib/readDisc');
      const result = await readDisc(image);
      if (result) {
        onRead(result);
        setState({ step: 'done', url: preview, warnings: result.warnings });
      } else {
        setState({ step: 'failed', url: preview, text: 'ディスクの情報が見つかりませんでした。ディスク名からサブステータスまでが写るように切り抜いてください。' });
      }
    } catch (e) {
      console.error('画像の読み取りに失敗しました', e);
      setState({ step: 'failed', url: preview, text: '画像を読み取れませんでした。通信状態と画像の形式を確認して、もう一度お試しください。' });
    } finally {
      onBusy(false);
    }
  };

  // 欄を選んでいなくても、このタブを開いていれば貼り付けられるようにする
  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      const image = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'));
      // 別のタブを表示中か、モーダルを開いている間は受け付けない
      if (!image || locked || !box.current?.offsetParent || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      void read(image);
    };
    document.addEventListener('paste', paste);
    return () => document.removeEventListener('paste', paste);
  });

  return (
    <div className="image-input" ref={box}>
      {url && <img src={url} alt="読み取ったディスクの画像" />}
      <p>ディスクの画像を貼り付け(Ctrl+V)、またはファイルから選択</p>
      <input ref={file} type="file" accept="image/*" hidden aria-label="ディスクの画像"
        onChange={(e) => {
          const image = e.target.files?.[0];
          // 同じ画像をもう一度選んでも反応するようにする
          e.target.value = '';
          if (image) void read(image);
        }} />
      <button type="button" className="secondary" disabled={locked} onClick={() => file.current?.click()}>画像を選択</button>
      <div role="status">
        {state.step === 'reading' && <p className="note">読み取っています…(初回は準備に時間がかかります)</p>}
        {state.step === 'done' && !state.warnings.length && <p className="note">入力しました。画像と見比べてから保存してください。</p>}
        {state.step === 'done' && state.warnings.length > 0 && (
          <div className="warn">
            入力しました。次の点を確認してください。
            <ul>{state.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
          </div>
        )}
        {state.step === 'failed' && <p className="warn">{state.text}</p>}
      </div>
    </div>
  );
}
