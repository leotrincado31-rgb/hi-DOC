'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon, type IconName } from './Icon';
export type NavItem = { href: string; label: string; icon: IconName; badge?: number };
export type NavGroup = { title?: string; items: NavItem[] };

export function SideNav({ groups }: { groups: NavGroup[] }) {
  const path = usePathname();
  const active = (h: string) => path === h || (h.length > 8 && path.startsWith(h + '/'));
  return (
    <nav aria-label="Principal" className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-1 md:flex-col md:overflow-visible md:pb-0">
      {groups.map((g, i) => (
        <div key={i} className="flex gap-1 md:block">
          {g.title && <p className="hidden px-3 pb-1.5 pt-5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#6A7B9C] md:block">{g.title}</p>}
          <div className="flex gap-1 md:flex-col">{g.items.map((n) => (
            <Link key={n.href} href={n.href} aria-current={active(n.href) ? 'page' : undefined}
              className={`relative flex items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-[13.5px] font-medium transition ${active(n.href) ? 'bg-teal-500/[.12] text-white' : 'text-[#B4C0D8] hover:bg-white/5 hover:text-white'}`}>
              {active(n.href) && <span className="absolute -left-3 bottom-2 top-2 hidden w-[3px] rounded-r bg-teal-500 md:block" />}
              <Icon name={n.icon} size={17} className={active(n.href) ? 'text-teal-500' : 'opacity-80'} />{n.label}
              {n.badge ? <span className="ml-auto rounded-md bg-white/10 px-1.5 text-[11px] font-semibold text-white num">{n.badge}</span> : null}
            </Link>))}</div>
        </div>))}
    </nav>
  );
}
