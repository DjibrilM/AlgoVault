import { Bookmark } from 'lucide-react'
import { motion } from 'motion/react'
import { GeminiLogo } from '@/components/ui/gemini-logo'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { getAvatarById } from '@/shared/data/avatars'
import { useProfileQuery } from '@/shared/hooks/useWorkspaceQueries'
import {
  Home as HomeSolid,
  File as FileSolid,
} from '@ui/icons/solid'
import {
  Home as HomeLinear,
  File as FileLinear,
} from '@ui/icons/linear'
import { NavSection } from './types'

interface PersistentRailProps {
  activeNav: NavSection
  onNavChange: (nav: NavSection) => void
}

const ACTIVE_PILL_TRANSITION = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 32,
  mass: 0.8,
}

export function PersistentRail({ activeNav, onNavChange }: PersistentRailProps) {
  const { data: profile } = useProfileQuery()
  const avatar = getAvatarById(profile?.avatarId)

  const primaryNavItems = [
    {
      id: 'home' as NavSection,
      label: 'Home',
      SolidIcon: HomeSolid,
      LinearIcon: HomeLinear,
      activeColorClass: 'text-[#F59E0B]',
    },
    {
      id: 'favorites' as NavSection,
      label: 'Favorites',
      SolidIcon: Bookmark,
      LinearIcon: Bookmark,
      activeColorClass: 'text-[#F59E0B]',
      fillOnActive: true,
    },
    {
      id: 'todos' as NavSection,
      label: 'To-dos',
      SolidIcon: FileSolid,
      LinearIcon: FileLinear,
      activeColorClass: 'text-[#10B981]',
    },
  ]

  const isSettingsActive = activeNav === 'settings'
  const isProfileActive = activeNav === 'profile'

  return (
    <TooltipProvider delay={150}>
      <aside className="w-14 bg-[#141414] flex flex-col items-center py-3 justify-between select-none shrink-0 z-20">
        {/* Top Primary Navigation Icons */}
        <nav className="relative flex flex-col items-center gap-2.5 w-full">
          {primaryNavItems.map((item) => {
            const isActive = activeNav === item.id
            const Icon = isActive ? item.SolidIcon : item.LinearIcon

            return (
              <Tooltip key={item.id}>
                <TooltipTrigger
                  type="button"
                  onClick={() => onNavChange(item.id)}
                  aria-label={item.label}
                  className={cn(
                    'group relative size-10 rounded-full flex items-center justify-center transition-colors cursor-pointer outline-none',
                    isActive
                      ? item.activeColorClass
                      : 'text-[#8C8C8C] hover:text-white hover:bg-white/[0.05]'
                  )}
                >
                  {isActive && (
                    <motion.span
                      layoutId="rail-active-pill"
                      transition={ACTIVE_PILL_TRANSITION}
                      className="absolute inset-0 rounded-full bg-white/[0.08] pointer-events-none"
                    />
                  )}
                  <Icon
                    size={20}
                    className={cn('relative z-10 transition-transform group-hover:scale-105', {
                      'fill-current': isActive && item.fillOnActive,
                    })}
                  />
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={8}>
                  {item.label}
                </TooltipContent>
              </Tooltip>
            )
          })}
        </nav>

        {/* Bottom Utility Icons: Gemini API Keys + Profile Avatar */}
        <div className="flex flex-col items-center gap-3 w-full">
          <Tooltip>
            <TooltipTrigger
              type="button"
              onClick={() => onNavChange('settings')}
              aria-label="API Keys"
              className={cn(
                'group relative size-10 rounded-full flex items-center justify-center transition-colors cursor-pointer outline-none',
                !isSettingsActive && 'hover:bg-white/[0.05]'
              )}
            >
              {isSettingsActive && (
                <motion.span
                  layoutId="rail-active-pill"
                  transition={ACTIVE_PILL_TRANSITION}
                  className="absolute inset-0 rounded-full bg-white/[0.08] pointer-events-none"
                />
              )}
              <GeminiLogo
                size={21}
                className={cn(
                  'relative z-10 transition-all group-hover:scale-105',
                  !isSettingsActive && 'opacity-85 group-hover:opacity-100'
                )}
              />
            </TooltipTrigger>
            <TooltipContent side="right" sideOffset={8}>
              API Keys
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger
              type="button"
              onClick={() => onNavChange('profile')}
              aria-label="Open profile"
              className={cn(
                'group relative size-10 rounded-full flex items-center justify-center transition-colors cursor-pointer outline-none',
                !isProfileActive && 'hover:bg-white/[0.05]'
              )}
            >
              {isProfileActive && (
                <motion.span
                  layoutId="rail-active-pill"
                  transition={ACTIVE_PILL_TRANSITION}
                  className="absolute inset-0 rounded-full bg-white/[0.08] pointer-events-none"
                />
              )}
              <span className="relative z-10 h-7 w-7 rounded-full bg-[#202020] overflow-hidden flex items-center justify-center text-white/90 font-semibold text-xs transition-transform group-hover:scale-105">
                {avatar ? (
                  <img
                    src={avatar.src}
                    alt={profile?.displayName ?? avatar.label}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span>AV</span>
                )}
              </span>
            </TooltipTrigger>
            <TooltipContent side="right" sideOffset={8}>
              {profile ? `${profile.displayName} · Profile` : 'Profile'}
            </TooltipContent>
          </Tooltip>
        </div>
      </aside>
    </TooltipProvider>
  )
}

export default PersistentRail
