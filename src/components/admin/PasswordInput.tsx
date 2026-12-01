'use client';

import { useState, type InputHTMLAttributes } from 'react';

/** 目のアイコンで伏せ字／表示を切り替えるパスワード欄 */
export default function PasswordInput(props: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const [show, setShow] = useState(false);
  return (
    <div className="adm-password">
      <input {...props} type={show ? 'text' : 'password'} className="adm-input" />
      <button
        type="button"
        className="adm-password__toggle"
        aria-label={show ? 'パスワードを隠す' : 'パスワードを表示'}
        aria-pressed={show}
        onClick={() => setShow((v) => !v)}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
          <circle cx="12" cy="12" r="3" />
          {show && <path d="M4 4l16 16" />}
        </svg>
      </button>
    </div>
  );
}
