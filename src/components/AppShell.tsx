import * as stylex from '@stylexjs/stylex'
import { Button } from '@astryxdesign/core/Button'
import { Kbd } from '@astryxdesign/core/Kbd'
import { TopNav, TopNavItem } from '@astryxdesign/core/TopNav'
import {
  colorVars,
  radiusVars,
  spacingVars,
} from '@astryxdesign/core/theme/tokens.stylex'
import { Link, useRouterState } from '@tanstack/react-router'
import {
  BookMarked,
  CalendarDays,
  GalleryVerticalEnd,
  Logout,
  Microphone,
  Search,
} from '@saman-icons/react/sharp-outline'
import { type ReactNode } from 'react'
import { useDictionary } from './DictionaryContext'

interface AccessIdentity {
  email: string
  isLocalDev: boolean
}

const styles = stylex.create({
  shell: {
    minHeight: '100dvh',
    display: 'flex',
    flexDirection: 'column',
    backgroundColor: colorVars['--color-background-body'],
    color: colorVars['--color-text-primary'],
  },
  header: {
    display: 'none',
    '@media (min-width: 768px)': {
      display: 'block',
      position: 'sticky',
      top: 0,
      zIndex: 20,
      backgroundColor: colorVars['--color-background-surface'],
      borderBottomWidth: '1px',
      borderBottomStyle: 'solid',
      borderBottomColor: colorVars['--color-border'],
    },
  },
  headerInner: {
    maxWidth: '960px',
    marginInline: 'auto',
    paddingInline: 0,
    paddingBlock: spacingVars['--spacing-3'],
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacingVars['--spacing-3'],
  },
  desktopNav: {
    display: 'none',
    alignItems: 'center',
    gap: spacingVars['--spacing-1'],
    '@media (min-width: 768px)': {
      display: 'flex',
    },
  },
  navLink: {
    textDecoration: 'none',
    color: colorVars['--color-text-secondary'],
    paddingBlock: spacingVars['--spacing-1-5'],
    paddingInline: spacingVars['--spacing-3'],
    borderRadius: radiusVars['--radius-element'],
    display: 'inline-flex',
    alignItems: 'center',
    gap: spacingVars['--spacing-1-5'],
    fontSize: '0.9rem',
    fontWeight: 500,
    ':hover': {
      backgroundColor: colorVars['--color-overlay-hover'],
      color: colorVars['--color-text-primary'],
    },
  },
  navLinkActive: {
    backgroundColor: colorVars['--color-accent-muted'],
    color: colorVars['--color-text-accent'],
    fontWeight: 600,
  },
  accountCluster: {
    display: 'flex',
    alignItems: 'center',
    gap: spacingVars['--spacing-2'],
  },
  main: {
    flexGrow: 1,
    width: '100%',
    maxWidth: '960px',
    marginInline: 'auto',
    paddingInline: spacingVars['--spacing-4'],
    paddingTop: spacingVars['--spacing-5'],
    paddingBottom: '92px',
    '@media (min-width: 768px)': {
      paddingBottom: spacingVars['--spacing-10'],
    },
  },
  mobileNav: {
    position: 'fixed',
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 40,
    transform: 'translate3d(0, 0, 0)',
    backgroundColor: colorVars['--color-background-surface'],
    borderTopWidth: '1px',
    borderTopStyle: 'solid',
    borderTopColor: colorVars['--color-border'],
    display: 'grid',
    gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
    containerType: 'inline-size',
    paddingBlock: spacingVars['--spacing-1-5'],
    paddingBottom: 'calc(0.375rem + env(safe-area-inset-bottom, 0px))',
    '@media (min-width: 768px)': {
      display: 'none',
    },
  },
  mobileNavItem: {
    textDecoration: 'none',
    color: colorVars['--color-text-secondary'],
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '2px',
    paddingBlock: spacingVars['--spacing-1'],
    fontSize: '0.72rem',
    fontWeight: 500,
    '@container (min-width: 520px)': {
      flexDirection: 'row',
      gap: spacingVars['--spacing-1-5'],
      fontSize: '0.8125rem',
    },
  },
  mobileNavItemActive: {
    color: colorVars['--color-text-accent'],
    fontWeight: 600,
  },
  mobileNavButton: {
    backgroundColor: 'transparent',
    borderWidth: 0,
    cursor: 'pointer',
    fontFamily: 'inherit',
  },
  desktopOnly: {
    display: 'none',
    '@media (min-width: 768px)': {
      display: 'inline-flex',
    },
  },
  mobileLogoutWrap: {
    position: 'absolute',
    top: spacingVars['--spacing-3'],
    right: spacingVars['--spacing-4'],
    zIndex: 20,
    '@media (min-width: 768px)': {
      display: 'none',
    },
  },
  kbdWrap: {
    display: 'none',
    '@media (min-width: 900px)': {
      display: 'inline-flex',
    },
  },
})

const InsightsIcon = ({ size }: { size: number }) => (
  <GalleryVerticalEnd size={size} style={{ transform: 'rotate(180deg)' }} />
)

const NAV_ITEMS = [
  { to: '/' as const, label: 'Today', icon: Microphone },
  { to: '/journal' as const, label: 'Journal', icon: CalendarDays },
  { to: '/words' as const, label: 'Words', icon: BookMarked },
  { to: '/insights' as const, label: 'Insights', icon: InsightsIcon },
]

export function AppShell({
  identity,
  children,
}: {
  identity: AccessIdentity | null
  children: ReactNode
}) {
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const { openDrawer } = useDictionary()

  const isRouteActive = (to: string) => {
    if (to === '/') return pathname === '/'
    return pathname === to || pathname.startsWith(`${to}/`)
  }

  return (
    <div {...stylex.props(styles.shell)}>
      <header {...stylex.props(styles.header)}>
        <div {...stylex.props(styles.headerInner)}>
          <TopNav
            label="Primary navigation"
            endContent={
              <div {...stylex.props(styles.accountCluster)}>
                <span {...stylex.props(styles.desktopOnly)}>
                  <Button
                    label="Dictionary"
                    size="sm"
                    variant="secondary"
                    icon={<Search size={16} />}
                    endContent={
                      <span {...stylex.props(styles.kbdWrap)}>
                        <Kbd keys="mod+k" />
                      </span>
                    }
                    onClick={() => openDrawer()}
                  />
                </span>

                {identity ? (
                  <Button
                    as="a"
                    label="Sign out"
                    href={
                      identity.isLocalDev ? undefined : '/cdn-cgi/access/logout'
                    }
                    isDisabled={identity.isLocalDev}
                    variant="ghost"
                    size="sm"
                    icon={<Logout size={16} />}
                    isIconOnly
                    tooltip={
                      identity.isLocalDev
                        ? 'Sign out (production only)'
                        : `Sign out ${identity.email}`
                    }
                  />
                ) : null}
              </div>
            }
          >
            {NAV_ITEMS.map((item) => {
              const IconComp = item.icon
              return (
                <TopNavItem
                  key={item.to}
                  label={item.label}
                  href={item.to}
                  isSelected={isRouteActive(item.to)}
                  icon={<IconComp size={16} />}
                />
              )
            })}
          </TopNav>
        </div>
      </header>

      {identity ? (
        <span {...stylex.props(styles.mobileLogoutWrap)}>
          <Button
            as="a"
            label="Sign out"
            href={identity.isLocalDev ? undefined : '/cdn-cgi/access/logout'}
            isDisabled={identity.isLocalDev}
            variant="ghost"
            size="sm"
            icon={<Logout size={16} />}
            isIconOnly
            tooltip={
              identity.isLocalDev
                ? 'Sign out (production only)'
                : `Sign out ${identity.email}`
            }
          />
        </span>
      ) : null}

      <main {...stylex.props(styles.main)}>{children}</main>

      <nav aria-label="Mobile navigation" {...stylex.props(styles.mobileNav)}>
        {NAV_ITEMS.slice(0, 2).map((item) => {
          const IconComp = item.icon
          const active = isRouteActive(item.to)
          return (
            <Link
              key={item.to}
              to={item.to}
              {...stylex.props(
                styles.mobileNavItem,
                active && styles.mobileNavItemActive,
              )}
            >
              <IconComp size={20} />
              <span>{item.label}</span>
            </Link>
          )
        })}
        <button
          type="button"
          onClick={() => openDrawer()}
          {...stylex.props(styles.mobileNavItem, styles.mobileNavButton)}
        >
          <Search size={20} />
          <span>Dictionary</span>
        </button>
        {NAV_ITEMS.slice(2).map((item) => {
          const IconComp = item.icon
          const active = isRouteActive(item.to)
          return (
            <Link
              key={item.to}
              to={item.to}
              {...stylex.props(
                styles.mobileNavItem,
                active && styles.mobileNavItemActive,
              )}
            >
              <IconComp size={20} />
              <span>{item.label}</span>
            </Link>
          )
        })}
      </nav>
    </div>
  )
}
