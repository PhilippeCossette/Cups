/**
 * Server functions for the owner setup wizard (/dashboard/bienvenue).
 *
 * 🔒 Each one starts with requireStaff(['owner']): the café comes from the owner's
 * session, never from the browser, and staff can't change the café's setup.
 * Inputs are validated with the same Zod schemas the wizard uses for instant feedback.
 */
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { layoutSchema, pickedFeaturesSchema } from '#/lib/blocks'
import { themeSchema } from '#/lib/cafe-config'
import { cafeInfoSchema } from '#/lib/cafe-info'
import {
  finishOnboarding,
  loadOnboarding,
  programsInput,
  removeLogo,
  saveFeatures,
  saveInfo,
  saveLayout,
  savePrograms,
  saveStyle,
  setLogo,
  type OnboardingState,
} from './onboarding'
import { AccessError, requireStaff } from './session'
import { MAX_IMAGE_BYTES, UploadError } from './storage'

const owner = () => requireStaff(['owner'])

export type OnboardingLoad =
  | { ok: true; state: OnboardingState }
  | { ok: false; reason: AccessError['code'] }

/** The wizard's data. Not an owner → a reason the page can act on (login / no access). */
export const getOnboarding = createServerFn({ method: 'GET' }).handler(
  async (): Promise<OnboardingLoad> => {
    try {
      const { cafeId } = await owner()
      return { ok: true, state: await loadOnboarding(cafeId) }
    } catch (error) {
      if (error instanceof AccessError) return { ok: false, reason: error.code }
      throw error
    }
  },
)

/** Logo upload: a multipart form with one `file`. */
export const uploadLogo = createServerFn({ method: 'POST' })
  .validator((data: unknown) => {
    if (!(data instanceof FormData)) throw new Error('Expected form data')
    const file = data.get('file')
    if (!(file instanceof File)) throw new Error('Expected a file')
    return file
  })
  .handler(async ({ data: file }): Promise<{ ok: true; logoUrl: string } | { ok: false; message: string }> => {
    const { cafeId } = await owner()
    // Cheap check first, before reading the whole file into memory.
    if (file.size > MAX_IMAGE_BYTES) return { ok: false, message: 'Image trop lourde (2 Mo maximum).' }
    try {
      const logoUrl = await setLogo(cafeId, new Uint8Array(await file.arrayBuffer()))
      return { ok: true, logoUrl }
    } catch (error) {
      if (error instanceof UploadError) return { ok: false, message: error.message }
      throw error
    }
  })

export const deleteLogo = createServerFn({ method: 'POST' }).handler(async () => {
  const { cafeId } = await owner()
  await removeLogo(cafeId)
})

export const saveFeaturesStep = createServerFn({ method: 'POST' })
  .validator(z.object({ features: pickedFeaturesSchema }))
  .handler(async ({ data }) => {
    const { cafeId } = await owner()
    return saveFeatures(cafeId, data.features)
  })

export const saveProgramsStep = createServerFn({ method: 'POST' })
  .validator(programsInput)
  .handler(async ({ data }) => {
    const { cafeId } = await owner()
    return savePrograms(cafeId, data)
  })

export const saveInfoStep = createServerFn({ method: 'POST' })
  .validator(cafeInfoSchema)
  .handler(async ({ data }) => {
    const { cafeId } = await owner()
    await saveInfo(cafeId, data)
  })

export const saveStyleStep = createServerFn({ method: 'POST' })
  .validator(z.object({ theme: themeSchema }))
  .handler(async ({ data }) => {
    const { cafeId } = await owner()
    await saveStyle(cafeId, data.theme)
  })

export const saveLayoutStep = createServerFn({ method: 'POST' })
  .validator(z.object({ layout: layoutSchema }))
  .handler(async ({ data }) => {
    const { cafeId } = await owner()
    await saveLayout(cafeId, data.layout)
  })

export const finishOnboardingStep = createServerFn({ method: 'POST' }).handler(async () => {
  const { cafeId } = await owner()
  await finishOnboarding(cafeId)
})
