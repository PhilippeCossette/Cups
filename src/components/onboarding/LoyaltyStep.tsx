/**
 * Step 3 (if the loyalty card was picked): the program type, then the questions for
 * that type. Stamp cards work today; points and paid memberships are shown as "Bientôt".
 */
import { CalendarHeart, Coins, Plus, ShoppingBag, Stamp, Tags, Trash2 } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { Label } from '#/components/ui/label'
import { Slider } from '#/components/ui/slider'
import { MAX_PROGRAMS } from '#/lib/programs'
import { newProgram, type ProgramDraft } from './draft'
import { FieldError, OptionCard, Section, StepHeader, Suggestions } from './ui'
const REWARD_SUGGESTIONS = ['1 café gratuit', '1 boisson gratuite', '1 pâtisserie gratuite', '1 sac gratuit']
const WORD_SUGGESTIONS = ['tampons', 'grains', 'points', 'cafés']

export type LoyaltyErrors = { pointsWord?: string; programs?: Record<string, { name?: string; reward?: string }> }

type Props = {
  programs: ProgramDraft[]
  pointsWord: string
  errors: LoyaltyErrors
  onProgramsChange: (programs: ProgramDraft[]) => void
  onPointsWordChange: (word: string) => void
}

export function LoyaltyStep({ programs, pointsWord, errors, onProgramsChange, onPointsWordChange }: Props) {
  function update(key: string, patch: Partial<ProgramDraft>) {
    onProgramsChange(programs.map((p) => (p.key === key ? { ...p, ...patch } : p)))
  }

  return (
    <div className="space-y-8">
      <StepHeader
        title="Ton programme de fidélité"
        description="Comment tes habitués sont-ils récompensés?"
      />

      <Section title="Type de programme">
        <div role="radiogroup" aria-label="Type de programme" className="grid gap-3">
          <OptionCard
            role="radio"
            icon={Stamp}
            title="Carte à tampons"
            description="Un tampon par achat. La carte pleine donne une récompense. Simple et efficace."
            selected
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <OptionCard
              role="radio"
              icon={Coins}
              title="Points"
              description="1 $ dépensé = des points à échanger."
              selected={false}
              soon
            />
            <OptionCard
              role="radio"
              icon={CalendarHeart}
              title="Abonnement"
              description="Un club payant avec des avantages."
              selected={false}
              soon
            />
          </div>
        </div>
      </Section>

      <Section title="Comment on gagne un tampon?">
        <div role="radiogroup" aria-label="Ce qui compte" className="grid gap-3 sm:grid-cols-2">
          <OptionCard
            role="radio"
            icon={ShoppingBag}
            title="À chaque achat"
            description="Peu importe ce que le client achète."
            selected
          />
          <OptionCard
            role="radio"
            icon={Tags}
            title="Certains produits"
            description="Seulement les cafés, par exemple. Avec Square."
            selected={false}
            soon
          />
        </div>
      </Section>

      <Section title="Le mot pour tes tampons" hint="Comment tu les appelles dans ton app.">
        <Input
          value={pointsWord}
          onChange={(e) => onPointsWordChange(e.target.value)}
          maxLength={30}
          aria-label="Le mot pour tes tampons"
          aria-invalid={errors.pointsWord ? true : undefined}
          className="max-w-xs"
        />
        <Suggestions options={WORD_SUGGESTIONS} value={pointsWord} onPick={onPointsWordChange} label="Suggestions" />
        <FieldError message={errors.pointsWord} />
      </Section>

      <Section title={programs.length > 1 ? 'Tes cartes' : 'Ta carte'}>
        <div className="space-y-4">
          <AnimatePresence initial={false}>
            {programs.map((program, index) => {
              const err = errors.programs?.[program.key]
              return (
                <motion.div
                  key={program.key}
                  layout
                  initial={{ opacity: 0, y: -8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.15 } }}
                  className="space-y-5 rounded-xl border bg-card p-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 space-y-2">
                      <Label htmlFor={`name-${program.key}`}>Nom de la carte</Label>
                      <Input
                        id={`name-${program.key}`}
                        value={program.name}
                        onChange={(e) => update(program.key, { name: e.target.value })}
                        maxLength={40}
                        aria-invalid={err?.name ? true : undefined}
                      />
                      <FieldError message={err?.name} />
                    </div>
                    {index > 0 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="mt-6 text-muted-foreground"
                        aria-label={`Retirer ${program.name || 'cette carte'}`}
                        onClick={() => onProgramsChange(programs.filter((p) => p.key !== program.key))}
                      >
                        <Trash2 aria-hidden />
                      </Button>
                    )}
                  </div>

                  <div className="space-y-3">
                    <div className="flex items-baseline justify-between">
                      <Label id={`needed-${program.key}`}>Achats pour une récompense</Label>
                      <motion.span
                        key={program.needed}
                        initial={{ scale: 1.3, opacity: 0.5 }}
                        animate={{ scale: 1, opacity: 1 }}
                        className="text-2xl font-semibold tabular-nums"
                      >
                        {program.needed}
                      </motion.span>
                    </div>
                    <Slider
                      min={3}
                      max={15}
                      step={1}
                      value={[program.needed]}
                      onValueChange={([value]) => value !== undefined && update(program.key, { needed: value })}
                      aria-labelledby={`needed-${program.key}`}
                    />
                    <p className="text-xs text-muted-foreground">
                      La plupart des cafés choisissent entre 8 et 10.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor={`reward-${program.key}`}>La récompense</Label>
                    <Input
                      id={`reward-${program.key}`}
                      value={program.reward}
                      onChange={(e) => update(program.key, { reward: e.target.value })}
                      maxLength={60}
                      aria-invalid={err?.reward ? true : undefined}
                    />
                    <Suggestions
                      options={REWARD_SUGGESTIONS}
                      value={program.reward}
                      onPick={(reward) => update(program.key, { reward })}
                      label="Récompenses suggérées"
                    />
                    <FieldError message={err?.reward} />
                  </div>
                </motion.div>
              )
            })}
          </AnimatePresence>

          {programs.length < MAX_PROGRAMS && (
            <Button
              type="button"
              variant="outline"
              className="w-full border-dashed"
              onClick={() => onProgramsChange([...programs, newProgram(programs.length)])}
            >
              <Plus aria-hidden />
              Ajouter une carte (ex. sacs de café)
            </Button>
          )}
        </div>
      </Section>
    </div>
  )
}
