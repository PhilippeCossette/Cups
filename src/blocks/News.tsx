/**
 * News block: the café's announcements (empty state until the dashboard can post them).
 * shadcn components + theme tokens only: colors, radius and fonts come from the café.
 */
import { Newspaper } from 'lucide-react'
import { motion } from 'motion/react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '#/components/ui/card'

export type NewsPost = {
  id: string
  title: string
  body: string
  publishedAt: string // ISO date
}

export type NewsProps = {
  posts: NewsPost[]
}

const dateFormat = new Intl.DateTimeFormat('fr-CA', { day: 'numeric', month: 'long' })
const MotionCard = motion.create(Card)

export function News({ posts }: NewsProps) {
  return (
    <section aria-labelledby="news-title" className="space-y-4">
      <h2 id="news-title" className="font-display text-xl font-semibold tracking-tight">
        Nouvelles
      </h2>

      {posts.length === 0 ? (
        <MotionCard
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.4 }}
          className="border-dashed bg-card/60 text-center shadow-none"
        >
          <CardHeader className="justify-items-center">
            <Newspaper className="size-6 text-muted-foreground" aria-hidden />
            <CardTitle>Aucune nouvelle pour l’instant</CardTitle>
            <CardDescription>Les annonces du café apparaîtront ici.</CardDescription>
          </CardHeader>
        </MotionCard>
      ) : (
        <ul className="space-y-3">
          {posts.map((post, i) => (
            <motion.li
              key={post.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: 'spring', stiffness: 240, damping: 26, delay: 0.1 + i * 0.06 }}
            >
              <Card className="gap-2">
                <CardHeader>
                  <CardDescription>
                    <time dateTime={post.publishedAt}>
                      {dateFormat.format(new Date(post.publishedAt))}
                    </time>
                  </CardDescription>
                  <CardTitle className="font-display text-lg">{post.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm whitespace-pre-line text-muted-foreground">{post.body}</p>
                </CardContent>
              </Card>
            </motion.li>
          ))}
        </ul>
      )}
    </section>
  )
}
