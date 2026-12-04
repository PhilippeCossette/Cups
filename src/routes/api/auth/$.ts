/**
 * Better Auth's HTTP endpoints: /api/auth/sign-in/email, /api/auth/phone-number/send-otp...
 * A server route (no page): every request under /api/auth/ is handed to Better Auth.
 */
import { createFileRoute } from '@tanstack/react-router'
import { auth } from '#/server/auth'

export const Route = createFileRoute('/api/auth/$')({
  server: {
    handlers: {
      GET: ({ request }) => auth.handler(request),
      POST: ({ request }) => auth.handler(request),
    },
  },
})
