import type { ReactNode } from 'react';
import type { Account, Backend } from '../../net/backend';
import type { Route } from '../../lib/util';

/** 外框：選單、內容、提醒 */
export interface ShellProps {
  route: Route;
  backend: Backend | null;
  account: Account | null;
  onSignIn(): Promise<Account | null>;
  /** 全站的提醒（App 內建瀏覽器、遊戲邀請），擺在內容前後 */
  notice: ReactNode;
  invites: ReactNode;
  children: ReactNode;
}
