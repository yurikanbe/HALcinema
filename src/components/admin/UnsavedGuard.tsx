'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { msg } from '@/lib/admin/messages';
import { useConfirm } from './ConfirmDialog';

/**
 * 入力途中の画面から離れるときの確認（W0007）の共通の仕組み。
 *
 * 画面（フォーム）側：
 *   const { setDirty } = useUnsavedGuard();
 *   <form onChange={() => setDirty(true)} onSubmit={() => setDirty(false)}> …
 *   <CancelLink href={adminRoutes.movies()}>キャンセル</CancelLink>
 *
 * サイドメニュー・ログアウト・キャンセルは useLeaveConfirm() の confirmLeave() を通す。
 * 無操作タイムアウトの自動ログアウトは確認を出さない（IdleTimeout は変えない）。
 */

interface GuardValue {
  setDirty: (dirty: boolean) => void;
  /** 入力途中なら W0007 を出して、移動してよいかを返す。入力途中でなければ確認せず true */
  confirmLeave: () => Promise<boolean>;
}

const GuardContext = createContext<GuardValue | null>(null);

export function UnsavedGuardProvider({ children }: { children: ReactNode }) {
  const confirm = useConfirm();
  // 再描画は要らないので ref で持つ
  const dirtyRef = useRef(false);

  const setDirty = useCallback((dirty: boolean) => {
    dirtyRef.current = dirty;
  }, []);

  const confirmLeave = useCallback(async () => {
    if (!dirtyRef.current) return true;
    const ok = await confirm(msg('W0007'));
    // 移動する（破棄する）と決めたら、入力途中ではなくなる
    if (ok) dirtyRef.current = false;
    return ok;
  }, [confirm]);

  const value = useMemo(() => ({ setDirty, confirmLeave }), [setDirty, confirmLeave]);
  return <GuardContext.Provider value={value}>{children}</GuardContext.Provider>;
}

function useGuardContext(): GuardValue {
  const value = useContext(GuardContext);
  if (!value) throw new Error('UnsavedGuardProvider の中で使う');
  return value;
}

/**
 * フォームのある画面で使う。入力したら setDirty(true)、保存・送信の前に setDirty(false)。
 * 画面を離れたら（コンポーネントが消えたら）状態は自動で元に戻る。
 */
export function useUnsavedGuard(): { setDirty: (dirty: boolean) => void } {
  const { setDirty } = useGuardContext();
  useEffect(() => () => setDirty(false), [setDirty]);
  return { setDirty };
}

/** サイドメニュー・ログアウト・キャンセル用。移動してよいか（必要なら W0007 で確認）を返す */
export function useLeaveConfirm(): () => Promise<boolean> {
  return useGuardContext().confirmLeave;
}
