/** 經典版首頁：大標題、示意棋盤，選「開新房間」或「加入朋友的房間」 */
import { CLASSIC_SHAPE } from '@planehunt/shared';
import { PlaneExample } from '../../components/Examples';
import { ShipIcon } from '../../components/Fleet';
import { ShapePreview } from '../../components/ShapePreview';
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
          <span className="choice-desc">選飛機版、海戰棋、幾A幾B、終極密碼或珠璣妙算，邀朋友來玩，也可以先跟電腦練習</span>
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
      </div>
    </section>
  );
}
