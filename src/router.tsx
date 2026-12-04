import * as Sentry from '@sentry/tanstackstart-react'
import { createRouter as createTanStackRouter } from '@tanstack/react-router'
import { routeTree } from './routeTree.gen'

export function getRouter() {
  const router = createTanStackRouter({
    routeTree,
    scrollRestoration: true,
    defaultPreload: 'intent',
    defaultPreloadStaleTime: 0,
  })

  // Browser-side Sentry. The server side is set up in instrument.server.mjs.
  // Off when VITE_SENTRY_DSN is empty (e.g. local dev).
  const dsn = import.meta.env.VITE_SENTRY_DSN
  if (!router.isServer && dsn) {
    Sentry.init({
      dsn,
      integrations: [Sentry.tanstackRouterBrowserTracingIntegration(router)],
      tracesSampleRate: 0.1,
      // Customers' phone numbers and names must never end up in error reports.
      sendDefaultPii: false,
    })
  }

  return router
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
