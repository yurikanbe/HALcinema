'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { msg } from '@/lib/admin/messages';
import { useConfirm } from './ConfirmDialog';

/** 入力途中の画面から離れるときの確認（W0007）の共通の仕組み */

interface GuardValue {
  setDirty: (dirty: boolean) => void;
  /** 入力途中なら W0007 を出して、移動してよいかを返す。入力途中でなければ確認せず true */
  confirmLeave: () => Promise<boolean>;
  /** 今、入力途中か */
  isDirty: () => boolean;
}

const GuardContext = createContext<GuardValue | null>(null);

/** 入力途中の離脱確認の状態を配る */
export function UnsavedGuardProvider({ children }: { children: ReactNode }) {
  const confirm = useConfirm();
  // 再描画は要らないので ref で持つ
  const dirtyRef = useRef(false);

  /** 入力途中かどうかを記録する */
  const setDirty = useCallback((dirty: boolean) => {
    dirtyRef.current = dirty;
  }, []);

  /** 入力途中なら、離れてよいかを確かめる */
  const confirmLeave = useCallback(async () => {
    if (!dirtyRef.current) return true;
    const ok = await confirm(msg('W0007'));
    // 移動する（破棄する）と決めたら、入力途中ではなくなる
    if (ok) dirtyRef.current = false;
    return ok;
  }, [confirm]);

  /** 入力途中かを返す */
  const isDirty = useCallback(() => dirtyRef.current, []);

  const value = useMemo(() => ({ setDirty, confirmLeave, isDirty }), [setDirty, confirmLeave, isDirty]);
  return <GuardContext.Provider value={value}>{children}</GuardContext.Provider>;
}

/** 離脱確認の状態を取り出す */
function useGuardContext(): GuardValue {
  const value = useContext(GuardContext);
  if (!value) throw new Error('UnsavedGuardProvider の中で使う');
  return value;
}

/** 入力途中かどうかを登録する（フォームのある画面で使う） */
export function useUnsavedGuard(): { setDirty: (dirty: boolean) => void } {
  const { setDirty } = useGuardContext();
  useEffect(() => () => setDirty(false), [setDirty]);
  return { setDirty };
}

/** 入力途中かを確かめる関数を返す（保存前の内容と食い違う操作を止めるときに使う） */
export function useIsDirty(): () => boolean {
  return useGuardContext().isDirty;
}

/** サイドメニュー・ログアウト・キャンセル用。移動してよいか（必要なら W0007 で確認）を返す */
export function useLeaveConfirm(): () => Promise<boolean> {
  return useGuardContext().confirmLeave;
}
