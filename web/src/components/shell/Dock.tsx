/** 新版畫面下方的浮動選單。目前所在的項目會凸起來 */
import type { ReactNode } from 'react';
import { Icon, type IconName } from '../Icon';

export function Dock({ label, className = '', children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <nav className={`dock ${className}`} aria-label={label}>
      {children}
    </nav>
  );
}

interface ItemProps {
  icon: IconName;
  label: string;
  /** 念給螢幕閱讀器的名稱（要補充說明時才需要） */
  title?: string;
  /** 凸起來：目前所在的頁面，或目前使用的工具 */
  active?: boolean;
  badge?: number;
}

function Content({ icon, label, badge }: ItemProps) {
  return (
    <>
      <span className="dock-icon">
        <Icon name={icon} />
        {!!badge && (
          <span className="dock-badge" aria-hidden="true">
            {badge > 9 ? '9+' : badge}
          </span>
        )}
      </span>
      <span className="dock-label">{label}</span>
    </>
  );
}

const itemClass = (active?: boolean) => `dock-item${active ? ' is-active' : ''}`;

/** 換頁的項目 */
export function DockLink({ href, ...item }: ItemProps & { href: string }) {
  return (
    <a href={href} className={itemClass(item.active)} aria-label={item.title} aria-current={item.active ? 'page' : undefined}>
      <Content {...item} />
    </a>
  );
}

/** 按了做事的項目。on：可以開關的工具目前是不是開著 */
export function DockButton({ onClick, on, disabled, ...item }: ItemProps & { onClick(): void; on?: boolean; disabled?: boolean }) {
  return (
    <button
      type="button"
      className={`${itemClass(item.active)}${on && !item.active ? ' is-on' : ''}`}
      aria-label={item.title}
      aria-pressed={on ?? item.active}
      disabled={disabled}
      onClick={onClick}
    >
      <Content {...item} />
    </button>
  );
}
