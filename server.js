import express from 'express'
import { generate, products, topics } from './content.js'
import { openDatabase, schedule } from './database.js'
import { runQueue } from './scheduler.js'

const app = express()
const live = process.env.LIVE === 'true'
const password = process.env.APP_PASSWORD
const port = process.env.PORT || 3017
if (live) {
  for (const key of ['APP_PASSWORD','PUBLIC_URL','TELEGRAM_TOKEN','TELEGRAM_CHAT_ID','DISCORD_WEBHOOK']) {
    if (!process.env[key]) throw new Error('Missing ' + key)
  }
}
const db = openDatabase(live ? 'live.sqlite' : 'practice.sqlite')
db.exec("UPDATE posts SET status='Check delivery', message='Interrupted during delivery' WHERE status='Sending'")

// This public page only displays supplied product facts.
app.get('/snack/:id', (req, res) => {
  const post = db.prepare("SELECT sku FROM posts WHERE id=? AND status='Published'").get(req.params.id)
  if (!post) return res.sendStatus(404)
  const product = products.find(item => item.sku === post.sku)
  db.prepare('UPDATE posts SET clicks=clicks+1 WHERE id=?').run(req.params.id)
  res.type('text').send(`Millet Mama\n${product.name}\n${product.pack_size} · ₹${product.price_inr}\n${product.key_facts}`)
})

app.use((req, res, next) => {
  if (password) {
    const login = Buffer.from('founder:' + password).toString('base64')
    if (req.headers.authorization !== 'Basic ' + login) {
      res.set('WWW-Authenticate', 'Basic realm="Millet Mama"')
      return res.sendStatus(401)
    }
  }
  if (req.method === 'POST' && !req.is('application/json')) return res.sendStatus(415)
  next()
})
app.use(express.json())
app.use(express.static('public'))

app.get('/api/setup', (req, res) => res.json({ products, topics, live }))
app.get('/api/posts', (req, res) => {
  res.json(db.prepare('SELECT * FROM posts ORDER BY scheduled').all())
})

app.post('/api/generate', async (req, res) => {
  const { topic, sku } = req.body
  const product = products.find(item => item.sku === sku)
  if (!product || typeof topic !== 'string' || !topic.trim() || topic.length > 250) {
    return res.status(400).json({ error: 'Enter a topic up to 250 characters and choose a product.' })
  }
  try {
    res.json(await generate(topic, product))
  } catch (error) {
    const message = error.message.includes('OpenRouter') ? error.message : 'Could not generate both drafts. Retry or write manually.'
    res.status(502).json({ error: message })
  }
})

app.post('/api/posts', (req, res) => {
  const error = schedule(db, req.body)
  if (error) return res.status(400).json({ error })
  res.status(201).json({ ok: true })
})

app.post('/api/posts/:id/cancel', (req, res) => {
  const result = db.prepare(`UPDATE posts SET status='Cancelled' WHERE id=?
    AND status IN ('Scheduled','Retrying','Failed','Check delivery')`).run(req.params.id)
  if (!result.changes) return res.status(409).json({ error: 'Refresh the planner to see the current status.' })
  res.json({ ok: true })
})

app.use((error, req, res, next) => res.status(500).json({ error: 'Request failed. Check your input and server.' }))
setInterval(() => runQueue(db).catch(() => console.error('Queue error. Check database.')), 5000)
app.listen(port, password ? '0.0.0.0' : '127.0.0.1', () => console.log('Millet Mama on port ' + port))
