'use client'

import { usePathname } from 'next/navigation'
import { BookOpen, History, Search, Settings, PanelLeft, Waves, ArrowUpRight } from 'lucide-react'

interface Props {
  isCollapsed: boolean
  onToggle: (value: boolean) => void
  onSearchClick: () => void
}

export default function Sidebar({ isCollapsed, onToggle, onSearchClick }: Props) {
  const path = usePathname()
  const label = isCollapsed ? 'hidden' : 'hidden lg:inline'
  const item = 'inline-flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm text-slate-200 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-emerald-200'
  const links = [
    { href: '/personalize', name: 'Instructions', Icon: BookOpen },
    { href: '/activity', name: 'Activity', Icon: History },
    { href: '/settings', name: 'Settings', Icon: Settings },
  ]

  return <nav className={`flex shrink-0 items-center justify-between bg-[#151822] p-3 text-white md:flex-col md:items-stretch md:justify-start md:gap-1 md:px-4 md:py-7 ${isCollapsed ? '' : 'lg:w-56'}`} aria-label="Glass">
    <div className="flex items-center justify-between px-2 md:mb-9">
      <a href="/personalize" className="flex items-center gap-2 text-xl font-semibold" aria-label="Glass">
        <Waves className="text-[#abf2da]" size={25}/><span className={label}>Glass</span>
      </a>
      <button className="hidden p-1 text-slate-300 lg:block" aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        onClick={() => onToggle(!isCollapsed)}><PanelLeft size={17}/></button>
    </div>
    {links.map(({ href, name, Icon }) => {
      const active = path.startsWith(href)
      return <a key={href} href={href} title={name} aria-label={name} aria-current={active ? 'page' : undefined}
        className={item + (active ? ' bg-white/10 !text-[#abf2da]' : '')}>
        <Icon size={19}/><span className={label}>{name}</span>
      </a>
    })}
    <button className={item} title="Search activity" aria-label="Search activity" onClick={onSearchClick}>
      <Search size={19}/><span className={label}>Search activity</span>
    </button>
    <a className={item + ' md:mt-auto'} href="https://github.com/AxoRm/glass/releases/latest" title="Latest release" aria-label="Latest release" target="_blank" rel="noreferrer">
      <ArrowUpRight size={19}/><span className={label}>Latest release</span>
    </a>
  </nav>
}
