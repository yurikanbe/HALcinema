import type { ReactNode } from 'react';

/** ラベル・必須マーク・エラー表示つきの入力欄の枠 */
export default function Field({
  label,
  htmlFor,
  required,
  error,
  hint,
  className,
  children,
}: {
  label: string;
  htmlFor?: string;
  required?: boolean;
  error?: string;
  hint?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const LabelTag = htmlFor ? 'label' : 'span';
  return (
    <div className={`adm-field${className ? ` ${className}` : ''}`}>
      <LabelTag className="adm-label" {...(htmlFor ? { htmlFor } : {})}>
        {label}
        {required && <span className="adm-req">必須</span>}
      </LabelTag>
      {children}
      {error ? <span className="adm-field-error">{error}</span> : hint ? <span className="adm-hint">{hint}</span> : null}
    </div>
  );
}
