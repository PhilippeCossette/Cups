import { Newspaper } from 'lucide-react'
import { motion } from 'motion/react'
import type { NewsProps } from '../registry'

const dateFormat = new Intl.DateTimeFormat('fr-CA', { day: 'numeric', month: 'long' })

export function News({ posts }: NewsProps) {
  return (
    <section aria-labelledby="news-title" className="space-y-4">
      <h2
        id="news-title"
        className="font-(family-name:--font-heading) text-xl font-semibold tracking-tight"
      >
        Nouvelles
      </h2>

      {posts.length === 0 ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.4 }}
          className="rounded-xl border border-dashed bg-card/60 p-6 text-center"
        >
          <Newspaper className="mx-auto size-6 text-muted-foreground" aria-hidden />
          <p className="mt-2 font-medium">Aucune nouvelle pour l’instant</p>
          <p className="mt-1 text-sm text-muted-foreground">Les annonces du café apparaîtront ici.</p>
        </motion.div>
      ) : (
        <ul className="space-y-3">
          {posts.map((post, i) => (
            <motion.li
              key={post.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: 'spring', stiffness: 240, damping: 26, delay: 0.1 + i * 0.06 }}
              className="rounded-xl border bg-card p-5 text-card-foreground shadow-sm"
            >
              <time dateTime={post.publishedAt} className="text-xs text-muted-foreground">
                {dateFormat.format(new Date(post.publishedAt))}
              </time>
              <h3 className="mt-1 font-(family-name:--font-heading) text-lg font-semibold">
                {post.title}
              </h3>
              <p className="mt-1 text-sm whitespace-pre-line text-muted-foreground">{post.body}</p>
            </motion.li>
          ))}
        </ul>
      )}
    </section>
  )
}
