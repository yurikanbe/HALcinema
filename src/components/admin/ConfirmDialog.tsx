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

/**
 * 確認メッセージ（W0007 / W0009 など）を出すためのダイアログ。
 * 使い方：const confirm = useConfirm(); if (await confirm(msg('W0009', '映画'), { danger: true })) { ... }
 */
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

export function useConfirm(): ConfirmFn {
  const fn = useContext(ConfirmContext);
  if (!fn) throw new Error('useConfirm は ConfirmProvider の中で使う');
  return fn;
}
