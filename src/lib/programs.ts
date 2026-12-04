/**
 * The reward programs as the owner edits them (setup wizard, later the dashboard).
 * Shared by the browser (instant error messages) and the server (the real check), so it
 * must not import anything server-only.
 */
import { z } from 'zod'

export const MAX_PROGRAMS = 3

export const programsInput = z.object({
  pointsWord: z.string().trim().min(1, 'Choisis un mot.').max(30),
  programs: z
    .array(
      z.object({
        id: z.uuid().optional(),
        name: z.string().trim().min(1, 'Donne un nom à ta carte.').max(40),
        needed: z.number().int().min(2).max(20),
        reward: z.string().trim().min(1, 'Choisis une récompense.').max(60),
      }),
    )
    .min(1)
    .max(MAX_PROGRAMS),
})
export type ProgramsInput = z.infer<typeof programsInput>
