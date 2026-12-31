import { useEffect, useRef, type ReactNode, type RefObject } from 'react';

interface Props {
  titleId: string;
  /** 開いたときに選んでおくボタン */
  focus: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  children: ReactNode;
}

/** モーダルの枠。Escキーか、モーダルの外側を押すと閉じる */
export function Modal({ titleId, focus, onClose, children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    focus.current?.focus();
    return () => el?.close();
  }, [focus]);

  return (
    <dialog ref={dialog} aria-labelledby={titleId}
      // Escキーで閉じる操作。開閉はReact側で管理する
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      // モーダルの外側(背景)を押したら閉じる
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal">{children}</div>
    </dialog>
  );
}
