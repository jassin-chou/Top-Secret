import { useState, type FormEvent } from 'react';
import { accountNickname, type SocialView } from '@planehunt/shared';
import type { Backend } from '../net/backend';
import { Modal } from './Modal';

type Profile = NonNullable<SocialView['me']>;

interface Props {
  backend: Backend;
  me: Profile;
  onSave(me: Profile): void;
  onClose(): void;
}

export function AccountNicknameDialog({ backend, me, onSave, onClose }: Props) {
  const [value, setValue] = useState(me.hasNickname ? me.name : '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    try {
      const name = accountNickname(value);
      setBusy(true);
      onSave(await backend.call<Profile>('setNickname', { name }));
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <Modal open title={me.hasNickname ? '修改帳號暱稱' : '取個帳號暱稱'} onClose={onClose}>
      <form className="nickname-form account-nickname" onSubmit={submit}>
        <p className="muted">排行榜和好友會看到這個名字。可以和別人同名，房間裡的暱稱也可以另外取。</p>
        <div className="field field--big">
          <label htmlFor="account-nickname">帳號暱稱</label>
          <input
            id="account-nickname"
            value={value}
            placeholder="例如：絕密特務"
            autoComplete="off"
            autoFocus
            aria-invalid={!!error}
            aria-describedby="account-nickname-hint"
            onChange={(e) => {
              setValue(e.target.value);
              setError('');
            }}
          />
          <span id="account-nickname-hint" className={error ? 'field-error' : 'hint'} aria-live="polite">
            {error || '請輸入 2～12 字，避免使用真名或信箱。'}
          </span>
        </div>
        <button type="submit" className="btn" disabled={busy}>{busy ? '儲存中…' : '儲存暱稱'}</button>
        {!me.hasNickname && (
          <button type="button" className="btn btn--quiet" disabled={busy} onClick={onClose}>
            先用「{me.name}」
          </button>
        )}
      </form>
    </Modal>
  );
}
