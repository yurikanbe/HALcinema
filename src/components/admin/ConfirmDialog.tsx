'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

interface ConfirmOptions {
  title?: string;
  okLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

type ConfirmFn = (message: string, options?: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn | null>(null);

/** 確認ダイアログを提供する（useConfirm で開く） */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const resolver = useRef<((ok: boolean) => void) | null>(null);
  const [state, setState] = useState<{ message: string; options: ConfirmOptions } | null>(null);

  const confirm = useCallback<ConfirmFn>((message, options = {}) => {
    setState({ message, options });
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  useEffect(() => {
    if (state && ref.current && !ref.current.open) ref.current.showModal();
  }, [state]);

  /** ダイアログを閉じて結果を返す */
  const close = (ok: boolean) => {
    ref.current?.close();
    resolver.current?.(ok);
    resolver.current = null;
    setState(null);
  };

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <dialog
        ref={ref}
        className="adm-dialog"
        onCancel={(e) => {
          e.preventDefault();
          close(false);
        }}
      >
        {state && (
          <>
            <div className="adm-dialog__body">
              {state.options.title && <p className="adm-dialog__title">{state.options.title}</p>}
              {state.message}
            </div>
            <div className="adm-dialog__actions">
              <button type="button" className="adm-btn" onClick={() => close(false)}>
                {state.options.cancelLabel ?? 'キャンセル'}
              </button>
              <button
                type="button"
                className={`adm-btn ${state.options.danger ? 'adm-btn--danger' : 'adm-btn--primary'}`}
                onClick={() => close(true)}
                autoFocus
              >
                {state.options.okLabel ?? 'OK'}
              </button>
            </div>
          </>
        )}
      </dialog>
    </ConfirmContext.Provider>
  );
}

/** 確認ダイアログを開く関数を返す */
export function useConfirm(): ConfirmFn {
  const fn = useContext(ConfirmContext);
  if (!fn) throw new Error('useConfirm は ConfirmProvider の中で使う');
  return fn;
}
