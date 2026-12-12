'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AFTER_MOVIE_SURVEY } from '@/lib/afterMovie/survey';
import shared from '@/styles/shared.module.css';
import s from './AfterFlow.module.css';

interface SurveyStepperProps {
  bookingId: string;
  demo: boolean;
  /** 送信後に開く画面 */
  nextHref: string;
}

/** 鑑賞アンケートを1問ずつ出す */
export default function SurveyStepper({ bookingId, demo, nextHref }: SurveyStepperProps) {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const total = AFTER_MOVIE_SURVEY.length;
  const item = AFTER_MOVIE_SURVEY[index];
  const isLast = index === total - 1;
  const answered = !!answers[item.id];

  /** 選択肢を選ぶ（最後の問い以外は次へ進む） */
  const choose = (option: string) => {
    setAnswers((prev) => ({ ...prev, [item.id]: option }));
    if (!isLast) window.setTimeout(() => setIndex((i) => Math.min(i + 1, total - 1)), 220);
  };

  /** 回答を送って2本目の画面へ進む */
  const submit = async () => {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/after-movie/survey', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bookingId, answers, simulateEnd: demo }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'アンケートの送信に失敗しました');
      router.push(nextHref);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'アンケートの送信に失敗しました');
      setSubmitting(false);
    }
  };

  return (
    <div className={s.card}>
      <div className={s.progressHead}>
        <span className={s.progressCount}>
          質問 {index + 1}<span className={s.progressTotal}> / {total}</span>
        </span>
        <span className={s.progressNote}>答えると2本目が割引になります</span>
      </div>
      <div className={s.progressBar} aria-hidden="true">
        <span style={{ width: `${((index + (answered ? 1 : 0)) / total) * 100}%` }} />
      </div>

      <fieldset key={item.id} className={s.question}>
        <legend className={s.questionText}>{item.question}</legend>
        <div className={s.options}>
          {item.options.map((option) => {
            const checked = answers[item.id] === option;
            return (
              <label key={option} className={`${s.option}${checked ? ` ${s.optionChecked}` : ''}`}>
                <input
                  type="radio"
                  name={item.id}
                  value={option}
                  checked={checked}
                  onChange={() => choose(option)}
                  className={s.optionInput}
                />
                <span className={s.optionMark} aria-hidden="true" />
                <span>{option}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {error && <p className={s.error}>{error}</p>}

      <div className={s.cardActions}>
        <button
          type="button"
          className={s.textButton}
          onClick={() => setIndex((i) => Math.max(0, i - 1))}
          disabled={index === 0 || submitting}
        >
          ← 前の質問
        </button>
        {isLast ? (
          <button
            type="button"
            className={`${shared.btn} ${shared.btnSolid}`}
            disabled={!answered || submitting}
            onClick={submit}
          >
            {submitting ? '送信中…' : '送信して割引を受け取る'}
          </button>
        ) : (
          <button
            type="button"
            className={shared.btn}
            disabled={!answered}
            onClick={() => setIndex((i) => i + 1)}
          >
            次へ
          </button>
        )}
      </div>
    </div>
  );
}
