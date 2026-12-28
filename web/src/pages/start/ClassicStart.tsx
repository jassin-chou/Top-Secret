/** 經典版首頁：大標題、示意棋盤，選「開新房間」或「加入朋友的房間」 */
import { CLASSIC_SHAPE } from '@planehunt/shared';
import { Board } from '../../components/Board';
import { PencilMark, PlaneShape, ShotMark } from '../../components/marks';
import { ShipIcon } from '../../components/Fleet';
import { ShapePreview } from '../../components/ShapePreview';
import { VersionLink } from '../../components/version/VersionLink';
import { APP_NAME, APP_NAME_EN } from '../../lib/util';
import { useTheme } from '../../theme/theme';
import type { LobbyProps } from '../Lobby';
import { useStart } from './useStart';

export function ClassicStart({ navigate }: LobbyProps) {
  const { go } = useStart(navigate);
  const { setPicking } = useTheme();

  return (
    <section className="step step--start">
      <div className="start-hero">
        <div>
          <h1 className="title">
            <span className="title-zh">{APP_NAME}</span>
            <span className="title-stamp" lang="en">
              {APP_NAME_EN}
            </span>
          </h1>
          <p className="lede">藏好你的機密：幾架飛機、一支艦隊、一組數字，或一排彩色珠子。跟朋友輪流猜，看誰先破解對方。</p>
        </div>
        <div className="start-board">
          <PlaneExample />
        </div>
      </div>

      <div className="choice-grid">
        <button type="button" className="choice-card" onClick={() => go('/new')}>
          <span className="choice-art" aria-hidden="true">
            <ShapePreview shape={CLASSIC_SHAPE} decorative />
            <span className="choice-ships">
              <ShipIcon len={3} />
              <ShipIcon len={2} />
            </span>
          </span>
          <span className="choice-title">開新房間</span>
          <span className="choice-desc">九種遊戲任你選，邀朋友來玩，或先跟電腦練習</span>
        </button>
        <button type="button" className="choice-card" onClick={() => go('/join')}>
          <span className="choice-art choice-art--code" aria-hidden="true">
            ABC
            <br />
            234
          </span>
          <span className="choice-title">加入朋友的房間</span>
          <span className="choice-desc">輸入朋友給你的 6 碼房號</span>
        </button>
      </div>
      <div className="appearance-row">
        <button type="button" className="btn btn--quiet btn--small" onClick={() => setPicking(true)}>
          換外觀
        </button>
        <VersionLink />
      </div>
    </section>
  );
}

/** 飛機版示意：一架飛機，機頭已被找到 */
function PlaneExample() {
  return (
    <Board size={6} label="示意圖：一架藏在方格裡的飛機，機頭已被找到" variant="side">
      <PlaneShape plane={{ x: 3, y: 1, dir: 'up' }} shape={CLASSIC_SHAPE} />
      <ShotMark shot={{ x: 5, y: 0, r: 'miss', n: 1 }} />
      <ShotMark shot={{ x: 0, y: 4, r: 'miss', n: 2 }} />
      <ShotMark shot={{ x: 1, y: 2, r: 'body', n: 3 }} onPiece />
      <ShotMark shot={{ x: 3, y: 4, r: 'body', n: 4 }} onPiece />
      <ShotMark shot={{ x: 3, y: 1, r: 'head', n: 5 }} />
      <PencilMark cell={{ x: 5, y: 4 }} />
      <PencilMark cell={{ x: 0, y: 5 }} />
    </Board>
  );
}
