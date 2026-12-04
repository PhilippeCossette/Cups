/**
 * Server functions for the customer app. These run ONLY on the server: TanStack Start
 * replaces them in the browser bundle with a network call, so the database code
 * imported by ./cafe.ts never reaches the browser.
 */
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { loadPublicCafe } from './cafe'
import { currentUserId } from './session'

export const getPublicCafe = createServerFn({ method: 'GET' })
  // Only a shape check here; loadPublicCafe() validates the slug format itself.
  .validator(z.object({ slug: z.string().max(100), preview: z.string().max(300).optional() }))
  // The viewer (session cookie) and the preview link only matter for drafts.
  .handler(async ({ data }) => loadPublicCafe(data.slug, await currentUserId(), data.preview))
