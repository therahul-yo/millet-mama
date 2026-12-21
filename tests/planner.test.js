import test from 'node:test'
import assert from 'node:assert/strict'
import { openDatabase, schedule } from '../database.js'
import { products, topics, checkPost } from '../content.js'
import { runQueue } from '../scheduler.js'

function sample() {
  return {
    topic: 'Snack time',
    sku: 'MM-RCH-01',
    drafts: { Telegram: 'Try Ragi Chips.', Discord: 'What is your desk snack?' },
    approved: true,
    scheduled: Date.now() + 600000
  }
}

test('read the supplied data', () => {
  assert.equal(products.length, 8)
  assert.equal(topics.length, 30)
})

test('allow an accurate baked claim', () => {
  assert.equal(checkPost('Baked not fried', products[0]), '')
})
test('block baked claims on puffs', () => {
  assert.ok(checkPost('Baked not fried', products[1]))
})
test('block sugar-free on jaggery cookies', () => {
  assert.ok(checkPost('Sugar-free cookies', products[2]))
})
test('block medical claims', () => {
  assert.ok(checkPost('Cures diabetes', products[0]))
})
test('limit emojis', () => {
  assert.ok(checkPost('🥳🥳🥳', products[0]))
})

test('require approval', () => {
  const form = sample()
  form.approved = false
  assert.ok(schedule(openDatabase(':memory:'), form))
})
test('reject past times', () => {
  const form = sample()
  form.scheduled = Date.now() - 1000
  assert.ok(schedule(openDatabase(':memory:'), form))
})
test('a bad second draft saves neither post', () => {
  const db = openDatabase(':memory:')
  const form = sample()
  form.drafts.Discord = 'Detox today'
  assert.ok(schedule(db, form))
  assert.equal(db.prepare('SELECT * FROM posts').all().length, 0)
})
test('Telegram resets at Monday midnight in India', () => {
  const db = openDatabase(':memory:')
  const form = sample()
  form.scheduled = Date.parse('2099-01-04T23:59:00+05:30')
  assert.equal(schedule(db, form), '')
  assert.match(schedule(db, form), /already/)
  form.scheduled += 60000
  assert.equal(schedule(db, form), '')
})

function readyQueue() {
  const db = openDatabase(':memory:')
  schedule(db, sample())
  db.exec('UPDATE posts SET scheduled=0')
  return db
}

test('do not send early', async () => {
  const db = openDatabase(':memory:')
  schedule(db, sample())
  await runQueue(db, async () => { throw new Error() })
  assert.equal(db.prepare('SELECT sum(attempts) AS n FROM posts').get().n, 0)
})

test('two timers only send once per channel', async () => {
  const db = readyQueue()
  const calls = []
  async function send(post) {
    calls.push(post.channel)
    return { status:'Published', message:'ok' }
  }
  await Promise.all([runQueue(db, send), runQueue(db, send)])
  assert.deepEqual(calls.sort(), ['Discord','Telegram'])
})

test('one failure does not resend the other channel', async () => {
  const db = readyQueue()
  await runQueue(db, async post => {
    if (post.channel === 'Telegram') return { status:'Failed', message:'401' }
    return { status:'Published', message:'ok' }
  })
  await runQueue(db)
  const rows = db.prepare('SELECT * FROM posts ORDER BY id').all()
  assert.equal(rows[0].status, 'Failed')
  assert.equal(rows[1].attempts, 1)
})

test('stop after three rate limits', async () => {
  const db = readyQueue()
  for (let i = 0; i < 4; i++) {
    db.exec('UPDATE posts SET nextTry=0')
    await runQueue(db, async () => ({ status:'Retrying', message:'429', delay:60000 }))
  }
  const row = db.prepare('SELECT * FROM posts').get()
  assert.equal(row.status, 'Failed')
  assert.equal(row.attempts, 3)
})

test('hold uncertain delivery for review', async () => {
  const db = readyQueue()
  await runQueue(db, async () => { throw new Error('timeout') })
  assert.equal(db.prepare('SELECT status FROM posts').get().status, 'Check delivery')
})
