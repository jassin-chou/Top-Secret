/**
 * 專屬獎牌：不是打出來的，只發給指定的帳號。
 * 用 uid 認人，不看名字（不同信箱的 @ 前面可能一樣）。名單只放在後端，不會送到瀏覽器。
 * 每次讀戰績時才加上去、不寫進資料庫：對方不用上線就有，從名單拿掉就收回。
 */
import type { EarnedMedal, MedalId, PlayerStats } from '@planehunt/shared';

const EXCLUSIVE: Record<string, Partial<Record<MedalId, EarnedMedal>>> = {
  oxbZVRZueAOGAEwws6oKbG2PbMX2: { dev_partner: { at: Date.parse('2026-12-28T12:00:00+08:00'), game: '' } },
};

export function withExclusive(uid: string, stats: PlayerStats): PlayerStats {
  const extra = Object.hasOwn(EXCLUSIVE, uid) ? EXCLUSIVE[uid] : null;
  return extra ? { ...stats, medals: { ...stats.medals, ...extra } } : stats;
}
