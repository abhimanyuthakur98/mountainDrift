// Only replay inputs belong in this outbox. Bind requests to the current
// driver on delivery and keep account tokens out of the stored jobs.
export function outbox(garage) {
  const jobs = new Map()
  const prefix = 'hakone.replay.' + garage.scope + '.'
  function notify() {
    garage.pending(jobs.size)
  }
  function drop(job) {
    jobs.delete(job.key)
    try {
      localStorage.removeItem(job.key)
    } catch {}
    notify()
  }
  try {
    for (const key of Object.keys(localStorage)
      .filter((k) => k.startsWith(prefix))
      .sort()) {
      try {
        const value = JSON.parse(localStorage.getItem(key))
        if (value && Array.isArray(value.commands)) jobs.set(key, { key, value, stored: true })
      } catch {}
    }
  } catch {}
  notify()
  function enqueue(payload, ranked, confirmPublic = false) {
    const key = prefix + Date.now() + '.' + crypto.getRandomValues(new Uint32Array(1))[0]
    const value = { ...payload, ranked, confirmPublic }
    const job = { key, value, stored: false }
    jobs.set(key, job)
    try {
      localStorage.setItem(key, JSON.stringify(value))
      job.stored = true
    } catch {}
    notify()
    return job
  }
  async function deliver(job) {
    const { course, car, levels, commands, ranked, confirmPublic } = job.value
    const publish = ranked && (!garage.private || confirmPublic)
    const body = { course, car, levels, commands, confirmPublic }
    try {
      const result = await garage.sendRun(body, publish)
      drop(job)
      return { ...result, published: publish }
    } catch (e) {
      if (e.permanent) drop(job)
      throw e
    }
  }
  function send(job) {
    if (!job.sending)
      job.sending = deliver(job).finally(() => {
        job.sending = null
      })
    return job.sending
  }
  async function retry(exclude) {
    for (const job of [...jobs.values()]) {
      if (job === exclude) continue
      try {
        await send(job)
      } catch (e) {
        if (!e.permanent) break
      }
    }
  }
  return { enqueue, send, retry }
}
