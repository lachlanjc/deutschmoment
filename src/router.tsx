import { createRouter } from '@tanstack/react-router'
import { RouteErrorBanner } from './components/RouteErrorBanner'

// Import the generated route tree
import { routeTree } from './routeTree.gen'

// Create a new router instance
export const getRouter = () => {
  return createRouter({
    routeTree,
    scrollRestoration: true,
    defaultPreload: 'intent',
    defaultPreloadStaleTime: 30_000,
    defaultErrorComponent: RouteErrorBanner,
  })
}
