import { publish } from './publish.js'
import { products, checkPost } from './content.js'

export async function runQueue(db, send = publish) {
  const now = Date.now()
  const due = db.prepare(`SELECT * FROM posts WHERE status IN ('Scheduled','Retrying')
    AND scheduled <= ? AND nextTry <= ? ORDER BY scheduled`).all(now, now)

  for (const post of due) {
    // Only one timer can claim this row before the network call.
    const claim = db.prepare(`UPDATE posts SET status='Sending', attempts=attempts+1
      WHERE id=? AND status IN ('Scheduled','Retrying') AND nextTry <= ?`).run(post.id, now)
    if (!claim.changes) continue

    const product = products.find(item => item.sku === post.sku)
    const error = checkPost(post.body, product)
    let result
    try {
      if (error) result = { status: 'Failed', message: error }
      else result = await send(post)
    } catch {
      // A timeout can happen after delivery. Blind retries could duplicate a post.
      result = { status: 'Check delivery', message: 'Check the channel before trying again.' }
    }
    if (result.status === 'Retrying' && post.attempts >= 2) result.status = 'Failed'
    const sent = result.status === 'Published' ? Date.now() : null
    db.prepare('UPDATE posts SET status=?, message=?, nextTry=?, sent=? WHERE id=?')
      .run(result.status, result.message, Date.now() + (result.delay || 0), sent, post.id)
  }
}
