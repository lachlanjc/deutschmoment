import { Button } from '@astryxdesign/core/Button'
import { Center } from '@astryxdesign/core/Center'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { LinkProvider } from '@astryxdesign/core/Link'
import { Theme } from '@astryxdesign/core/theme'
import { InfoCircle } from '@saman-icons/react/sharp-outline'
import {
  HeadContent,
  Link,
  Outlet,
  Scripts,
  createRootRoute,
  type ErrorComponentProps,
} from '@tanstack/react-router'
import { Suspense, lazy, useEffect, useState } from 'react'
import { AppShell } from '../components/AppShell'
import {
  DictionaryProvider,
  useDictionary,
} from '../components/DictionaryContext'
import { getAuthContextFn } from '../server/entries'
import { notebookTheme } from '../theme/notebook'
import appCss from '../styles.css?url'

const LazyDictionaryDrawer = lazy(() =>
  import('../components/DictionaryDrawer').then((m) => ({
    default: m.DictionaryDrawer,
  })),
)

export const Route = createRootRoute({
  loader: async () => {
    const identity = await getAuthContextFn()
    return { identity }
  },
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      {
        name: 'viewport',
        content: 'width=device-width, initial-scale=1, viewport-fit=cover',
      },
      {
        name: 'apple-mobile-web-app-capable',
        content: 'yes',
      },
      {
        name: 'apple-mobile-web-app-title',
        content: 'Deutschmoment',
      },
      {
        name: 'theme-color',
        content: '#FFFFFF',
        media: '(prefers-color-scheme: light)',
      },
      {
        name: 'theme-color',
        content: '#0A0A0A',
        media: '(prefers-color-scheme: dark)',
      },
      {
        title: 'Deutschmoment',
      },
    ],
    links: [
      {
        rel: 'stylesheet',
        href: appCss,
      },
      {
        rel: 'icon',
        href: '/favicon.ico',
        sizes: '32x32',
      },
      {
        rel: 'icon',
        href: '/icon.svg',
        type: 'image/svg+xml',
      },
      {
        rel: 'apple-touch-icon',
        href: '/apple-touch-icon.png',
      },
      {
        rel: 'manifest',
        href: '/manifest.webmanifest',
      },
      {
        rel: 'apple-touch-icon',
        href: '/logo192.png',
      },
      ...(import.meta.env.DEV
        ? [
            {
              rel: 'stylesheet',
              href: '/virtual:stylex.css',
            },
          ]
        : []),
    ],
  }),

  component: RootLayout,
  errorComponent: RootError,
  shellComponent: RootDocument,
})

function DictionaryDrawerHost() {
  const { isOpen } = useDictionary()
  const [hasOpened, setHasOpened] = useState(false)

  useEffect(() => {
    if (isOpen) {
      setHasOpened(true)
    }
  }, [isOpen])

  if (!isOpen && !hasOpened) {
    return null
  }

  return (
    <Suspense fallback={null}>
      <LazyDictionaryDrawer />
    </Suspense>
  )
}

function RootLayout() {
  const { identity } = Route.useLoaderData()
  return (
    <Theme theme={notebookTheme}>
      <LinkProvider component={Link}>
        <DictionaryProvider>
          <AppShell identity={identity}>
            <Outlet />
          </AppShell>
          <DictionaryDrawerHost />
        </DictionaryProvider>
      </LinkProvider>
    </Theme>
  )
}

function RootError({ error, reset }: ErrorComponentProps) {
  const message =
    error instanceof Error ? error.message : 'An unexpected error occurred.'
  const isAuthError =
    message.includes('Authentication required') ||
    message.includes('Cloudflare Access')

  return (
    <Theme theme={notebookTheme}>
      <Center minHeight="100dvh" padding={6}>
        <EmptyState
          icon={<InfoCircle size={28} />}
          title={isAuthError ? 'Sign in required' : 'Something went wrong'}
          description={
            isAuthError
              ? 'This journal is protected by Cloudflare Access. Sign in through your Access domain to continue.'
              : message
          }
          actions={
            isAuthError ? (
              <Button
                label="Reload"
                variant="primary"
                onClick={() => window.location.reload()}
              />
            ) : (
              <Button
                label="Try again"
                variant="primary"
                onClick={() => reset()}
              />
            )
          }
        />
      </Center>
    </Theme>
  )
}

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        {import.meta.env.DEV ? (
          <script type="module" src="/@id/virtual:stylex:runtime" />
        ) : null}
        <Scripts />
      </body>
    </html>
  )
}
