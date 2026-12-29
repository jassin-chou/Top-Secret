import { deduceFoundPlanes } from '@planehunt/shared';

// 只接收公開設定和自己的砲擊。整盤搜尋在背景執行，觸控和動畫不用等。
self.onmessage = ({ data: { id, settings, shots } }) => {
  self.postMessage({ id, found: deduceFoundPlanes(settings, shots) });
};
