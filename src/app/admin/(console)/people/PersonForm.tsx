'use client';

import { useState, useTransition, type FormEvent } from 'react';
import CancelLink from '@/components/admin/CancelLink';
import { useConfirm } from '@/components/admin/ConfirmDialog';
import Field from '@/components/admin/Field';
import ImagePicker from '@/components/admin/ImagePicker';
import { Message } from '@/components/admin/Message';
import { useUnsavedGuard } from '@/components/admin/UnsavedGuard';
import { msg } from '@/lib/admin/messages';
import { adminRoutes } from '@/lib/admin/routes';
import { PHOTO_MAX_BYTES, validatePerson, type FieldErrors } from '@/lib/admin/validation';
import { FORM_ERROR } from '../movies/shared';
import { createPerson, deletePerson, getPersonDeleteInfo, updatePerson } from './actions';

export interface PersonFormInitial {
  name: string;
  kana: string;
  isDirector: boolean;
  isActor: boolean;
  profile: string;
  photoUrl: string | null;
}

const PROFILE_MAX = 500;

/** 14 人物登録・編集で共通のフォーム。編集のときだけ登録済みの値と削除ボタンが出る */
export default function PersonForm({ mode, personId, initial }: { mode: 'create' | 'edit'; personId?: string; initial: PersonFormInitial }) {
  const confirm = useConfirm();
  const { setDirty } = useUnsavedGuard();
  const [pending, startTransition] = useTransition();

  const [name, setName] = useState(initial.name);
  const [kana, setKana] = useState(initial.kana);
  const [isDirector, setIsDirector] = useState(initial.isDirector);
  const [isActor, setIsActor] = useState(initial.isActor);
  const [profile, setProfile] = useState(initial.profile);
  const [photo, setPhoto] = useState<File | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});

  /** 入力途中の印を付ける */
  const touch = () => setDirty(true);

  /** 入力チェックのうえ確認して保存する */
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const found = validatePerson({ name, kana, isDirector, isActor, profile });
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    const fd = new FormData();
    fd.set('name', name);
    fd.set('kana', kana);
    fd.set('isDirector', String(isDirector));
    fd.set('isActor', String(isActor));
    fd.set('profile', profile);
    if (photo) fd.set('photo', photo);

    setDirty(false);
    startTransition(async () => {
      const result = mode === 'create' ? await createPerson(fd) : await updatePerson(personId!, fd);
      // 成功すると redirect されるので、ここに来るのはサーバー側のエラー（E0051 など）のとき
      setErrors(result.errors);
      setDirty(true);
    });
  };

  /** 確認のうえ人物を削除する */
  const onDelete = async () => {
    startTransition(async () => {
      // 映画にひも付いていれば確認せず E0052、推し登録があれば W0053 を足して確認する
      const { movieCount, fanCount } = await getPersonDeleteInfo(personId!);
      if (movieCount > 0) {
        setErrors({ [FORM_ERROR]: msg('E0052', movieCount) });
        return;
      }
      const text = fanCount > 0 ? `${msg('W0009', '人物')}${msg('W0053', fanCount)}` : msg('W0009', '人物');
      if (!(await confirm(text, { danger: true, okLabel: '削除' }))) return;
      setDirty(false);
      const result = await deletePerson(personId!);
      setErrors(result.errors);
    });
  };

  return (
    <form onSubmit={onSubmit} noValidate>
      {errors[FORM_ERROR] && <Message kind="error" text={errors[FORM_ERROR]} />}

      <div className="adm-form-grid adm-form-grid--2">
        <Field label="名前" htmlFor="name" required error={errors.name}>
          <input
            id="name"
            className="adm-input"
            value={name}
            maxLength={50}
            aria-invalid={!!errors.name}
            onChange={(e) => {
              setName(e.target.value);
              touch();
            }}
          />
        </Field>

        <Field label="ふりがな" htmlFor="kana" required error={errors.kana} hint="ひらがなで入力します。">
          <input
            id="kana"
            className="adm-input"
            value={kana}
            maxLength={50}
            aria-invalid={!!errors.kana}
            onChange={(e) => {
              setKana(e.target.value);
              touch();
            }}
          />
        </Field>

        <Field label="区分" required error={errors.role} className="adm-span-all">
          <div className="adm-choices">
            <label className="adm-choice">
              <input
                type="checkbox"
                checked={isDirector}
                onChange={(e) => {
                  setIsDirector(e.target.checked);
                  touch();
                }}
              />
              監督
            </label>
            <label className="adm-choice">
              <input
                type="checkbox"
                checked={isActor}
                onChange={(e) => {
                  setIsActor(e.target.checked);
                  touch();
                }}
              />
              俳優
            </label>
          </div>
        </Field>

        <Field label="写真" htmlFor="photo" error={errors.photo} className="adm-span-all">
          <ImagePicker
            id="photo"
            name="photo"
            shape="square"
            currentUrl={initial.photoUrl}
            maxBytes={PHOTO_MAX_BYTES}
            invalid={!!errors.photo}
            onSelect={(file) => {
              setPhoto(file);
              setErrors((prev) => ({ ...prev, photo: '' }));
              touch();
            }}
            onInvalid={() => setErrors((prev) => ({ ...prev, photo: msg('E0050') }))}
          />
        </Field>

        <Field label="紹介文" htmlFor="profile" error={errors.profile} className="adm-span-all">
          <textarea
            id="profile"
            className="adm-textarea"
            rows={5}
            value={profile}
            aria-invalid={!!errors.profile}
            onChange={(e) => {
              setProfile(e.target.value);
              touch();
            }}
          />
          <span className="adm-hint" style={{ textAlign: 'right' }}>
            残り{PROFILE_MAX - profile.length}文字
          </span>
        </Field>
      </div>

      <div className="adm-savebar">
        {mode === 'edit' && (
          <button type="button" className="adm-btn adm-btn--danger" disabled={pending} onClick={onDelete}>
            削除
          </button>
        )}
        <div className="adm-actions adm-savebar__end">
          <CancelLink href={adminRoutes.people()}>キャンセル</CancelLink>
          <button type="submit" className="adm-btn adm-btn--primary" disabled={pending}>
            保存
          </button>
        </div>
      </div>
    </form>
  );
}
