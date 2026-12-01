import { Theme } from '@astryxdesign/core/theme'
import {
  HeadContent,
  Outlet,
  Scripts,
  createRootRoute,
} from '@tanstack/react-router'
import { AppShell } from '../components/AppShell'
import { DictionaryProvider } from '../components/DictionaryContext'
import { DictionaryDrawer } from '../components/DictionaryDrawer'
import { getAuthContextFn } from '../server/functions'
import { notebookTheme } from '../theme/notebookTheme'
import appCss from '../styles.css?url'

export const Route = createRootRoute({
  loader: async () => {
    try {
      const identity = await getAuthContextFn()
      return { identity }
    } catch {
      return { identity: null }
    }
  },
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      {
        name: 'viewport',
        content: 'width=device-width, initial-scale=1, viewport-fit=cover',
      },
      {
        title: 'Deutschmoment — Daily German speaking journal',
      },
    ],
    links: [
      {
        rel: 'stylesheet',
        href: appCss,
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
  shellComponent: RootDocument,
})

function RootLayout() {
  const { identity } = Route.useLoaderData()
  return (
    <Theme theme={notebookTheme}>
      <DictionaryProvider>
        <AppShell identity={identity}>
          <Outlet />
        </AppShell>
        <DictionaryDrawer />
      </DictionaryProvider>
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
