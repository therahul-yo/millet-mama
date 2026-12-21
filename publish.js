export async function publish(post) {
  if (process.env.LIVE !== 'true') return { status: 'Simulated', message: 'No external post sent.' }

  const text = post.body + '\n\nSee the snack: ' + process.env.PUBLIC_URL + '/snack/' + post.id
  let url = process.env.DISCORD_WEBHOOK + '?wait=true'
  let payload = { content: text, allowed_mentions: { parse: [] } }

  if (post.channel === 'Telegram') {
    url = 'https://api.telegram.org/bot' + process.env.TELEGRAM_TOKEN + '/sendMessage'
    payload = { chat_id: process.env.TELEGRAM_CHAT_ID, text, link_preview_options: { is_disabled: true } }
  }

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15000)
  })

  if (response.status === 429) {
    const info = await response.json()
    const seconds = Number(info.retry_after || info.parameters?.retry_after || 60)
    return { status: 'Retrying', message: 'Rate limited', delay: seconds * 1000 }
  }
  if (response.status >= 500) throw new Error('Delivery uncertain')
  if (!response.ok) return { status: 'Failed', message: 'HTTP ' + response.status + '. Check channel settings.' }

  const data = await response.json()
  const id = post.channel === 'Telegram' ? data.result.message_id : data.id
  return { status: 'Published', message: 'Message ID ' + id }
}
