/**
 * Step 4 (only for the info blocks picked): à propos, address & phone, opening hours,
 * social accounts. Only the sections for blocks on the page are shown.
 */
import { Copy } from 'lucide-react'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { Label } from '#/components/ui/label'
import { Switch } from '#/components/ui/switch'
import { Textarea } from '#/components/ui/textarea'
import { DAY_LABELS, type DayHours } from '#/lib/cafe-info'
import type { BlockInstance } from '#/lib/blocks'
import { cn } from '#/lib/utils'
import type { InfoDraft } from './draft'
import { FieldError, Section, StepHeader } from './ui'

/** Error messages by field path, e.g. "phone", "socials.instagram", "hours.2". */
export type InfoErrors = Record<string, string | undefined>

type Props = {
  layout: BlockInstance[]
  info: InfoDraft
  errors: InfoErrors
  onChange: (info: InfoDraft) => void
}

export function InfoStep({ layout, info, errors, onChange }: Props) {
  const has = (type: string) => layout.some((b) => b.type === type)
  const set = <K extends keyof InfoDraft>(key: K, value: InfoDraft[K]) => onChange({ ...info, [key]: value })

  return (
    <div className="space-y-8">
      <StepHeader title="Les infos de ton café" description="Ce que tes clients cherchent le plus souvent." />

      {has('about') && (
        <Section title="À propos" hint="Ton histoire, ta spécialité, ce qui te rend unique.">
          <Textarea
            value={info.about}
            onChange={(e) => set('about', e.target.value)}
            maxLength={500}
            rows={4}
            placeholder="Petit café de quartier, torréfaction locale et pâtisseries maison depuis 2019."
            aria-label="À propos"
            aria-invalid={errors.about ? true : undefined}
          />
          <p className="text-right text-xs text-muted-foreground tabular-nums">{info.about.length} / 500</p>
          <FieldError message={errors.about} />
        </Section>
      )}

      {has('contact') && (
        <Section title="Adresse & contact">
          <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
            <div className="space-y-2">
              <Label htmlFor="address">Adresse</Label>
              <Input
                id="address"
                value={info.address}
                onChange={(e) => set('address', e.target.value)}
                autoComplete="street-address"
                placeholder="123 rue des Forges, Trois-Rivières"
                maxLength={200}
                aria-invalid={errors.address ? true : undefined}
              />
              <FieldError message={errors.address} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="phone">Téléphone</Label>
              <Input
                id="phone"
                type="tel"
                value={info.phone}
                onChange={(e) => set('phone', e.target.value)}
                autoComplete="tel"
                placeholder="819 555-0101"
                maxLength={25}
                aria-invalid={errors.phone ? true : undefined}
              />
              <FieldError message={errors.phone} />
            </div>
          </div>
        </Section>
      )}

      {has('hours') && (
        <Section title="Heures d’ouverture">
          <HoursEditor hours={info.hours} errors={errors} onChange={(hours) => set('hours', hours)} />
        </Section>
      )}

      {has('social') && (
        <Section title="Réseaux sociaux" hint="Ton nom d’utilisateur, ou colle le lien de ta page.">
          <div className="grid gap-4 sm:grid-cols-2">
            <PrefixedInput
              id="instagram"
              label="Instagram"
              prefix="@"
              value={info.socials.instagram}
              error={errors['socials.instagram']}
              onChange={(v) => set('socials', { ...info.socials, instagram: v })}
            />
            <PrefixedInput
              id="facebook"
              label="Facebook"
              prefix="facebook.com/"
              value={info.socials.facebook}
              error={errors['socials.facebook']}
              onChange={(v) => set('socials', { ...info.socials, facebook: v })}
            />
            <PrefixedInput
              id="tiktok"
              label="TikTok"
              prefix="@"
              value={info.socials.tiktok}
              error={errors['socials.tiktok']}
              onChange={(v) => set('socials', { ...info.socials, tiktok: v })}
            />
            <PrefixedInput
              id="website"
              label="Site web"
              prefix="https://"
              value={info.socials.website.replace(/^https?:\/\//i, '')}
              error={errors['socials.website']}
              onChange={(v) => set('socials', { ...info.socials, website: v })}
            />
          </div>
        </Section>
      )}
    </div>
  )
}

function PrefixedInput({
  id,
  label,
  prefix,
  value,
  error,
  onChange,
}: {
  id: string
  label: string
  prefix: string
  value: string
  error?: string
  onChange: (value: string) => void
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <div
        className={cn(
          'flex items-center rounded-md border border-input shadow-xs focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50',
          error && 'border-destructive',
        )}
      >
        <span className="pl-3 text-sm text-muted-foreground select-none">{prefix}</span>
        <Input
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={200}
          aria-invalid={error ? true : undefined}
          className="border-0 pl-0.5 shadow-none focus-visible:ring-0"
        />
      </div>
      <FieldError message={error} />
    </div>
  )
}

function HoursEditor({
  hours,
  errors,
  onChange,
}: {
  hours: DayHours[]
  errors: InfoErrors
  onChange: (hours: DayHours[]) => void
}) {
  const setDay = (index: number, patch: Partial<DayHours>) =>
    onChange(hours.map((d, i) => (i === index ? { ...d, ...patch } : d)))

  return (
    <div className="space-y-2">
      <div className="divide-y rounded-xl border">
        {DAY_LABELS.map((label, i) => {
          const day = hours[i]!
          return (
            <div key={label} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
              <span className="w-20 text-sm font-medium">{label}</span>
              <label className="flex items-center gap-2 text-sm text-muted-foreground">
                <Switch
                  checked={!day.closed}
                  onCheckedChange={(open) => setDay(i, { closed: !open })}
                  aria-label={`${label} : ouvert`}
                />
                <span className="w-12">{day.closed ? 'Fermé' : 'Ouvert'}</span>
              </label>
              <div className={cn('ml-auto flex items-center gap-2', day.closed && 'invisible')}>
                <Input
                  type="time"
                  value={day.open}
                  onChange={(e) => setDay(i, { open: e.target.value })}
                  aria-label={`${label} : ouverture`}
                  className="h-8 w-[6.5rem]"
                />
                <span className="text-muted-foreground">–</span>
                <Input
                  type="time"
                  value={day.close}
                  onChange={(e) => setDay(i, { close: e.target.value })}
                  aria-label={`${label} : fermeture`}
                  className="h-8 w-[6.5rem]"
                />
              </div>
              {errors[`hours.${i}`] && (
                <p role="alert" className="w-full text-sm text-destructive">
                  {errors[`hours.${i}`]}
                </p>
              )}
            </div>
          )
        })}
      </div>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="text-muted-foreground"
        onClick={() => onChange(hours.map((d, i) => (i > 0 && i < 5 ? { ...hours[0]! } : d)))}
      >
        <Copy aria-hidden />
        Copier les heures du lundi sur toute la semaine
      </Button>
    </div>
  )
}
