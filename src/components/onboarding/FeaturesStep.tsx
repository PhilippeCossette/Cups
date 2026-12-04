/**
 * Step 2: what the app offers. Each feature is a block on the page; picking one adds it
 * to the live preview right away. The header is always there.
 */
import { Clock, Info, MapPin, Newspaper, Share2, Stamp, type LucideIcon } from 'lucide-react'
import { applyFeatures, BLOCKS, type BlockInstance, type FeatureBlock } from '#/lib/blocks'
import { featuresOf } from './draft'
import { OptionCard, StepHeader } from './ui'

export const FEATURE_ICONS: Record<FeatureBlock, LucideIcon> = {
  punchcard: Stamp,
  news: Newspaper,
  hours: Clock,
  contact: MapPin,
  social: Share2,
  about: Info,
}

const ORDER: FeatureBlock[] = ['punchcard', 'news', 'hours', 'contact', 'social', 'about']

type Props = {
  layout: BlockInstance[]
  onChange: (layout: BlockInstance[]) => void
}

export function FeaturesStep({ layout, onChange }: Props) {
  const picked = featuresOf(layout)

  function toggle(feature: FeatureBlock) {
    const next = picked.includes(feature) ? picked.filter((f) => f !== feature) : [...picked, feature]
    onChange(applyFeatures(layout, next))
  }

  return (
    <div className="space-y-6">
      <StepHeader
        title="Que veux-tu offrir à tes clients?"
        description="Choisis ce que ton app affiche. Tu pourras changer d’idée en tout temps."
      />
      <div className="grid gap-3 sm:grid-cols-2">
        {ORDER.map((feature) => (
          <OptionCard
            key={feature}
            icon={FEATURE_ICONS[feature]}
            title={BLOCKS[feature].label}
            description={BLOCKS[feature].description}
            selected={picked.includes(feature)}
            onClick={() => toggle(feature)}
          />
        ))}
      </div>
    </div>
  )
}
