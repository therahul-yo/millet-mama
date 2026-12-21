import { DatabaseSync } from 'node:sqlite'
import { checkPost, products } from './content.js'

export function openDatabase(file) {
  const db = new DatabaseSync(file)
  db.exec(`CREATE TABLE IF NOT EXISTS posts (
    id INTEGER PRIMARY KEY,
    topic TEXT, sku TEXT, channel TEXT, body TEXT,
    scheduled INTEGER, status TEXT DEFAULT 'Scheduled',
    attempts INTEGER DEFAULT 0, nextTry INTEGER DEFAULT 0,
    message TEXT DEFAULT '', clicks INTEGER DEFAULT 0,
    sent INTEGER
  )`)
  return db
}

// Shift UTC by 5h30 before finding the Monday of that week.
export function hasTelegram(db, time) {
  const date = new Date(time + 330 * 60000)
  date.setUTCHours(0, 0, 0, 0)
  const daysSinceMonday = (date.getUTCDay() + 6) % 7
  const monday = date.getTime() - daysSinceMonday * 86400000 - 330 * 60000
  return db.prepare(`SELECT id FROM posts WHERE channel='Telegram'
    AND status NOT IN ('Cancelled','Simulated') AND scheduled >= ? AND scheduled < ?`)
    .get(monday, monday + 7 * 86400000)
}

export function schedule(db, form) {
  const { topic, sku, drafts, scheduled, approved } = form
  const product = products.find(item => item.sku === sku)
  if (!product || typeof topic !== 'string' || !topic.trim()) return 'Choose a topic and product.'
  if (approved !== true) return 'Review the content before approving.'
  if (!Number.isSafeInteger(scheduled) || scheduled <= Date.now()) return 'Choose a future time.'
  const channels = Object.keys(drafts || {})
  if (!channels.length) return 'Select at least one channel.'

  // Check both drafts before saving either one.
  for (const channel of channels) {
    if (!['Telegram', 'Discord'].includes(channel) || typeof drafts[channel] !== 'string') return 'Invalid draft.'
    const error = checkPost(drafts[channel], product)
    if (error) return channel + ' — ' + error
    if (channel === 'Telegram' && hasTelegram(db, scheduled)) return 'Telegram already has a post this week. Choose another week or uncheck Telegram.'
  }

  const insert = db.prepare('INSERT INTO posts(topic,sku,channel,body,scheduled) VALUES(?,?,?,?,?)')
  db.exec('BEGIN')
  try {
    for (const channel of channels) insert.run(topic, sku, channel, drafts[channel], scheduled)
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
  return ''
}
