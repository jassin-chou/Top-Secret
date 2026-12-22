/** 「我的」彈窗裡的頭貼那一列：看目前的頭貼、上傳照片、換回小動物 */
import { useRef, useState, type ChangeEvent } from 'react';
import { useMainBackend } from '../../lib/api';
import { cropToJpeg } from '../../lib/avatar';
import type { Account } from '../../net/backend';
import { Avatar } from './Avatar';
import { AvatarCrop } from './AvatarCrop';

/** 指定格式的話，iPhone 會自動把 HEIC 照片轉成 JPEG 再交給網頁 */
const ACCEPT = 'image/jpeg,image/png,image/webp';

async function openImage(file: File): Promise<HTMLImageElement> {
  const img = new Image();
  const url = URL.createObjectURL(file);
  img.src = url;
  try {
    await img.decode();
    return img;
  } catch {
    URL.revokeObjectURL(url);
    throw new Error('這個檔案打不開，換一張 JPG 或 PNG 試試');
  }
}

export function AvatarRow({ account, avatar, onChange }: { account: Account; avatar: string | null; onChange(key: string | null): void }) {
  const backend = useMainBackend();
  const picker = useRef<HTMLInputElement>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const close = () => {
    if (img) URL.revokeObjectURL(img.src);
    setImg(null);
  };

  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // 選同一張也要有反應
    if (!file) return;
    setError('');
    try {
      setImg(await openImage(file));
    } catch (err) {
      setError((err as Error).message);
    }
  };

  /** 存到後端；回傳 null 是換回小動物 */
  const save = async (image: () => string | null) => {
    if (!backend) return;
    setBusy(true);
    setError('');
    try {
      onChange((await backend.call<{ avatar: string | null }>('avatar', { image: image() })).avatar);
      close();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="me-row">
      <span className="me-label">頭貼</span>
      <Avatar id={account.uid} photo={avatar} className="me-avatar" />
      {account.guest ? (
        <span className="muted">登入後可以上傳照片</span>
      ) : (
        <span className="me-actions">
          {avatar && (
            <button type="button" className="btn btn--quiet btn--small" disabled={busy} onClick={() => save(() => null)}>
              用回動物
            </button>
          )}
          <button type="button" className="btn btn--outline btn--small" disabled={busy} onClick={() => picker.current?.click()}>
            {avatar ? '換一張' : '上傳照片'}
          </button>
        </span>
      )}
      {error && !img && (
        <span className="field-error me-error" role="alert">
          {error}
        </span>
      )}
      <input ref={picker} type="file" accept={ACCEPT} hidden aria-label="選頭貼照片" onChange={pick} />
      {img && <AvatarCrop img={img} busy={busy} error={error} onUse={(part) => save(() => cropToJpeg(img, part))} onClose={close} />}
    </div>
  );
}
