function get(id) {
  return document.getElementById(id)
}

async function api(path, data) {
  const options = {}
  if (data) {
    options.method = 'POST'
    options.headers = { 'Content-Type': 'application/json' }
    options.body = JSON.stringify(data)
  }
  const result = await fetch('/api/' + path, options)
  const json = await result.json()
  if (!result.ok) throw new Error(json.error)
  return json
}

function selection() {
  return { topic: get('topic').value.trim(), sku: get('product').value }
}

get('editor').oninput = event => {
  if (event.target.id !== 'approved') get('approved').checked = false
  get('notice').textContent = ''
}

get('generate').onclick = async () => {
  if (!get('topic').reportValidity()) return
  const button = get('generate')
  button.disabled = true
  button.textContent = 'Writing drafts…'
  get('notice').textContent = ''
  const original = selection()
  try {
    const drafts = await api('generate', original)
    if (selection().topic !== original.topic || selection().sku !== original.sku) return
    get('Telegram').value = drafts.Telegram
    get('Discord').value = drafts.Discord
    get('approved').checked = false
  } catch (error) {
    get('notice').textContent = error.message
  } finally {
    button.disabled = false
    button.textContent = '✦  Generate drafts'
  }
}

get('editor').onsubmit = async event => {
  event.preventDefault()
  const form = selection()
  form.scheduled = Date.parse(get('time').value + '+05:30')
  form.approved = get('approved').checked
  form.drafts = {}
  for (const channel of ['Telegram', 'Discord']) {
    if (get('use' + channel).checked) form.drafts[channel] = get(channel).value.trim()
  }
  get('save').disabled = true
  try {
    await api('posts', form)
    get('approved').checked = false
    get('notice').textContent = 'Scheduled. Check the planner for delivery.'
    cursor = indiaDate(form.scheduled)
    view = 'week'
    await refresh()
  } catch (error) {
    get('notice').textContent = error.message
  } finally {
    get('save').disabled = false
  }
}

// Calendar calculations use India time, even on a laptop in another timezone.
function indiaDate(ms) {
  return new Date(ms + 330 * 60000)
}
function dateKey(date) {
  return date.toISOString().slice(0, 10)
}
function format(date, options) {
  return date.toLocaleString('en-GB', { ...options, timeZone: 'UTC' })
}

let cursor = indiaDate(Date.now())
let view = 'week'
let posts = []

function showCalendar() {
  const calendar = get('calendar')
  calendar.replaceChildren()
  get('dates').hidden = view === 'history'
  for (const tab of ['week','month','history']) get(tab).classList.toggle('active', tab === view)
  if (view === 'history') return posts.slice().reverse()

  const start = new Date(cursor)
  const month = view === 'month'
  if (month) start.setUTCDate(1)
  const offset = (start.getUTCDay() + 6) % 7
  if (!month) start.setUTCDate(start.getUTCDate() - offset)
  const end = new Date(start)
  if (month) end.setUTCMonth(end.getUTCMonth() + 1)
  else end.setUTCDate(end.getUTCDate() + 7)

  get('range').textContent = format(start, month ? { month:'long', year:'numeric' } : { day:'numeric', month:'short' })
  if (!month) get('range').textContent += ' – ' + format(new Date(end - 86400000), {day:'numeric', month:'short'})
  for (const day of ['Mon','Tue','Wed','Thu','Fri','Sat','Sun']) {
    const heading = document.createElement('small')
    heading.textContent = day
    calendar.append(heading)
  }
  const visible = []
  for (const day = new Date(start); day < end; day.setUTCDate(day.getUTCDate() + 1)) {
    const key = dateKey(day)
    const cell = document.createElement('div')
    cell.textContent = day.getUTCDate()
    if (month && day.getUTCDate() === 1) cell.style.gridColumnStart = offset + 1
    if (key === dateKey(indiaDate(Date.now()))) cell.className = 'today'
    const list = posts.filter(p => dateKey(indiaDate(p.scheduled)) === key && p.status !== 'Cancelled')
    if (list.length) {
      const count = document.createElement('small')
      count.textContent = list.length + (list.length === 1 ? ' post' : ' posts')
      cell.append(count)
      visible.push(...list)
    }
    calendar.append(cell)
  }
  return visible
}

function render() {
  const list = showCalendar()
  const box = get('posts')
  box.replaceChildren()
  const problems = posts.filter(p => ['Failed','Check delivery','Retrying'].includes(p.status))
  get('alert').textContent = problems.length ? problems.length + ' delivery issue(s). See History.' : ''
  if (!list.length) {
    box.textContent = view === 'history' ? 'No posts yet.' : 'No posts scheduled this ' + view + '.'
    return
  }
  for (const post of list) {
    const item = document.createElement('article')
    const title = document.createElement('b')
    const time = format(indiaDate(post.scheduled), {day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})
    title.textContent = post.channel + ' · ' + time + ' IST · ' + post.status
    const body = document.createElement('p')
    body.textContent = post.body
    const info = document.createElement('small')
    info.textContent = post.message
    if (post.sent) info.textContent += ' · ' + post.clicks + ' link visits'
    item.append(title, body, info)
    if (['Scheduled','Retrying','Failed','Check delivery'].includes(post.status)) {
      const cancel = document.createElement('button')
      cancel.textContent = 'Cancel & edit'
      cancel.onclick = async () => {
        if (!confirm('Cancel this post and load its text into the editor? Check for prior delivery first. This replaces any unsaved drafts.')) return
        try {
          await api('posts/' + post.id + '/cancel', {})
          get('topic').value = post.topic
          get('product').value = post.sku
          for (const channel of ['Telegram','Discord']) {
            get('use' + channel).checked = channel === post.channel
            get(channel).value = channel === post.channel ? post.body : ''
          }
          get('approved').checked = false
          get('notice').textContent = 'Cancelled. Choose a new time to schedule again.'
          get('time').focus()
          await refresh()
        } catch (error) { alert(error.message) }
      }
      item.append(cancel)
    }
    box.append(item)
  }
}

function move(direction) {
  if (view === 'week') cursor.setUTCDate(cursor.getUTCDate() + 7 * direction)
  else cursor.setUTCMonth(cursor.getUTCMonth() + direction, 1)
  render()
}
get('prev').onclick = () => move(-1)
get('next').onclick = () => move(1)
get('today').onclick = () => { cursor = indiaDate(Date.now()); render() }
for (const tab of ['week','month','history']) {
  get(tab).onclick = () => { view = tab; render() }
}

async function refresh() {
  posts = await api('posts')
  render()
}

async function start() {
  const setup = await api('setup')
  get('mode').textContent = setup.live ? 'Live publishing' : 'Practice mode · No external posts'
  for (const product of setup.products) get('product').add(new Option(product.name, product.sku))
  for (const idea of setup.topics) get('ideas').append(new Option(idea.pillar, idea.topic))
  get('time').value = indiaDate(Date.now() + 600000).toISOString().slice(0,16)
  await refresh()
  setInterval(() => refresh().catch(() => get('alert').textContent = 'Server disconnected'), 10000)
}
start().catch(error => get('notice').textContent = error.message)
