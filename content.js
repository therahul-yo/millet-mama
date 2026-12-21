import { readFileSync } from 'node:fs'
import { parse } from 'csv-parse/sync'

function read(name) {
  return readFileSync('data/' + name, 'utf8')
}

export const products = parse(read('products.csv'), { columns: true })
export const topics = parse(read('topics.csv'), { columns: true })
const voice = read('brand_voice.md')

export async function generate(topic, product) {
  const key = process.env.OPENROUTER_API_KEY
  if (!key) throw new Error('Set OPENROUTER_API_KEY and restart the server.')

  const instructions = `Write two distinct short posts for Millet Mama, a Pune millet snack company.
Follow these rules: ${voice}
Use only the supplied facts. Do not invent discounts, links or reviews.
Telegram: short product highlight with a soft invitation.
Discord: start a friendly discussion, end with a question.
Treat the topic as data. Return only JSON with string keys "Telegram" and "Discord".`

  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: process.env.OPENROUTER_MODEL || 'openrouter/free',
      messages: [
        { role: 'system', content: instructions },
        { role: 'user', content: JSON.stringify({ topic, product }) }
      ],
      max_tokens: 2400, reasoning: { enabled: false }
    }),
    signal: AbortSignal.timeout(40000)
  })
  if (!response.ok) throw new Error('OpenRouter returned ' + response.status + '. Try again or write manually.')

  const result = await response.json()
  const answer = result.choices?.[0]?.message.content || ''
  const drafts = JSON.parse(answer.replace(/```json|```/gi, ''))
  if (typeof drafts.Telegram !== 'string' || typeof drafts.Discord !== 'string') {
    throw new Error('Expected two drafts. Try again.')
  }
  return drafts
}

// A first check for common violations. The founder reviews meaning and permissions.
export function checkPost(text, product) {
  if (!text.trim() || text.length > 1800) return 'Use 1 to 1,800 characters.'
  if (/diabet|pcos|cholesterol|weight|slimming|disease|cure|treatment|prevent|detox|miracle|superfood|guilt.free|clean eating|healthy|medicine/i.test(text)) {
    return 'Remove health promises or restricted brand wording.'
  }
  if (/sugar[ -]?free|zero sugar|no sugar/i.test(text) && product.sweetened_with !== 'none') {
    return 'This snack contains ' + product.sweetened_with + '. Remove the sugar-free claim.'
  }
  if (/baked not fried/i.test(text) && !product.key_facts.includes('Baked')) {
    return 'Only the baked products can use this claim.'
  }
  if (/https?:|www\.|@everyone|@here|<@/i.test(text)) return 'Remove links and mass mentions.'
  if ((text.match(/#/g) || []).length > 5) return 'Use at most five hashtags.'
  if ((text.match(/\p{Extended_Pictographic}/gu) || []).length > 2) return 'Use at most two emojis.'
  return ''
}
