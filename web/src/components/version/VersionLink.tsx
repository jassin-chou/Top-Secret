/** 小小的版本號，點開看歷次更新。新版放在「我的」最下面，經典版放在首頁最下面 */
import { useState } from 'react';
import { Modal } from '../Modal';
import { CHANGELOG, VERSION } from './changelog';

export function VersionLink() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="version-link" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        版本 {VERSION}
      </button>
      <Modal open={open} title="版本紀錄" className="version-modal" onClose={() => setOpen(false)}>
        <ol className="version-list">
          {CHANGELOG.map((r, n) => (
            <li key={r.version}>
              <p className="version-head">
                <b>{r.version}</b>
                {n === 0 && <span className="version-now">目前版本</span>}
                <time dateTime={r.date}>{r.date.replaceAll('-', '/')}</time>
              </p>
              <ul>
                {r.notes.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </Modal>
    </>
  );
}
