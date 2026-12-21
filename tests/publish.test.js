import test from 'node:test'
import assert from 'node:assert/strict'
import { publish } from '../publish.js'

// This test file runs in its own process. No real token or network is needed.
process.env.LIVE = 'true'
process.env.PUBLIC_URL = 'https://example.invalid'
process.env.DISCORD_WEBHOOK = 'https://example.invalid/discord'
process.env.TELEGRAM_TOKEN = 'test-only'
process.env.TELEGRAM_CHAT_ID = 'test-chat'

const post = { channel: 'Telegram', id: 7, body: 'Ragi chips' }

test('Telegram receives the test chat and the product link', async t => {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.telegram.org/bottest-only/sendMessage')
    const body = JSON.parse(options.body)
    assert.equal(body.chat_id, 'test-chat')
    assert.equal(body.text, 'Ragi chips\n\nSee the snack: https://example.invalid/snack/7')
    return Response.json({ result: { message_id: 42 } })
  })
  assert.equal((await publish(post)).message, 'Message ID 42')
})

test('Discord requests confirmation and blocks mentions', async t => {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://example.invalid/discord?wait=true')
    assert.deepEqual(JSON.parse(options.body).allowed_mentions.parse, [])
    return Response.json({ id: '43' })
  })
  assert.equal((await publish({ ...post, channel: 'Discord' })).message, 'Message ID 43')
})

test('Telegram retry delay converts seconds to milliseconds', async t => {
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ parameters: { retry_after: 12 } }, { status: 429 }))
  assert.equal((await publish(post)).delay, 12000)
})

test('invalid credentials fail without leaking the provider response', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response('private detail', { status: 401 }))
  const result = await publish(post)
  assert.equal(result.status, 'Failed')
  assert.doesNotMatch(result.message, /private detail/)
})
