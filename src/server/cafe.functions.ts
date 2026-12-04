/**
 * Server functions for the customer app. These run ONLY on the server: TanStack Start
 * replaces them in the browser bundle with a network call, so the database code
 * imported by ./cafe.ts never reaches the browser.
 */
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { loadPublicCafe } from './cafe'

export const getPublicCafe = createServerFn({ method: 'GET' })
  // Only a shape check here; loadPublicCafe() validates the slug format itself.
  .validator(z.object({ slug: z.string().max(100) }))
  .handler(({ data }) => loadPublicCafe(data.slug))
