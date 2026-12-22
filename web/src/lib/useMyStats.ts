/** 自己的戰績（首頁的玩家卡片用）。拿不到就是 null，不影響其他功能 */
import { useEffect, useState } from 'react';
import type { Backend } from '../net/backend';
import type { MyStats } from './api';

export function useMyStats(backend: Backend | null, uid: string | undefined): MyStats | null {
  const [stats, setStats] = useState<MyStats | null>(null);
  useEffect(() => {
    if (!backend || !uid) return;
    let stop = false;
    backend
      .call<{ stats: MyStats }>('stats')
      .then((r) => !stop && setStats(r.stats))
      .catch(() => {});
    return () => {
      stop = true;
    };
  }, [backend, uid]);
  return stats;
}
