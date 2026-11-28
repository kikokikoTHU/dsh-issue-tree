/** HTTP surface: one JSON-RPC route, a health route, and a Markdown export route. */

import { invalid } from './model.js'

const MAX_BODY = 4 * 1024 * 1024

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > MAX_BODY) {
        reject(invalid('request body is too large', 'too-large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (chunks.length === 0) return resolve({})
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))
      } catch {
        reject(invalid('request body is not valid JSON', 'invalid-input'))
      }
    })
    req.on('error', reject)
  })
}

function send(res, status, value) {
  const text = JSON.stringify(value)
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  res.end(text)
}

function guard(req, res) {
  if (req.method === 'OPTIONS') {
    res.writeHead(405, { allow: 'POST' })
    res.end()
    return false
  }
  const origin = req.headers.origin
  if (origin !== undefined) {
    let host = ''
    try {
      host = new URL(origin).host
    } catch {
      host = ''
    }
    if (host !== req.headers.host) {
      send(res, 403, { ok: false, error: { code: 'forbidden', message: 'cross-origin requests are rejected' } })
      return false
    }
  }
  if (req.headers['x-issue-tree-client'] !== '1') {
    send(res, 403, { ok: false, error: { code: 'forbidden', message: 'missing client header' } })
    return false
  }
  return true
}

const OPS = {
  snapshot: (service) => service.snapshot(),
  query: (service, args) => service.query(args),
  get: (service, args) => service.get(args.ref, args.include ?? {}),
  add: (service, args) => service.add(args, args.by === 'agent' ? 'agent' : 'human'),
  addMany: (service, args) => service.addMany(args.items, args.by === 'human' ? 'human' : 'agent'),
  update: (service, args) => service.update(args.ref, args.patch ?? args, { by: args.by ?? 'human', ifUpdatedAt: args.ifUpdatedAt }),
  move: (service, args) => service.move(args.ref, args.parent ?? null, args.position ?? 'last', { by: args.by ?? 'human' }),
  done: (service, args) => service.done(args.ref, { by: args.by ?? 'agent', summary: args.summary }),
  note: (service, args) => service.note(args.ref, args.text, args.by ?? 'human'),
  linkSession: (service, args) => service.linkSession(args.ref, args.sessionId ?? null, { recursive: args.recursive !== false, by: args.by ?? 'human' }),
  remove: (service, args) => service.remove(args.ref, { keepChildren: args.keepChildren === true, by: args.by ?? 'human' }),
  removeCompleted: (service) => service.removeCompleted('human'),
  exportMarkdown: (service) => service.exportMarkdown().then((markdown) => ({ markdown })),
}

export function registerRoutes(ctx, service, options = {}) {
  const rpc = async (req, res) => {
    if (!guard(req, res)) return
    if (req.method !== 'POST') {
      send(res, 405, { ok: false, error: { code: 'invalid-input', message: 'use POST' } })
      return
    }
    let body
    try {
      body = await parseBody(req)
    } catch (error) {
      send(res, 400, { ok: false, error: { code: error.code ?? 'invalid-input', message: error.message } })
      return
    }
    const op = String(body.op ?? '')
    if (op === 'run') {
      try {
        if (typeof options.run !== 'function') {
          const error = new Error('run is not available on this host')
          error.code = 'unsupported'
          throw error
        }
        const value = await options.run(body.args ?? {})
        send(res, 200, { ok: true, value })
      } catch (error) {
        send(res, 200, { ok: false, error: { code: error.code ?? 'error', message: error.message ?? String(error), details: error.details } })
      }
      return
    }
    const handler = OPS[op]
    if (handler === undefined) {
      send(res, 400, { ok: false, error: { code: 'invalid-input', message: `unknown op: ${op}` } })
      return
    }
    try {
      const value = await handler(service, body.args ?? {})
      send(res, 200, { ok: true, value })
    } catch (error) {
      send(res, 200, {
        ok: false,
        error: { code: error.code ?? 'error', message: error.message ?? String(error), details: error.details },
      })
    }
  }

  const health = async (req, res) => {
    if (req.method !== 'GET') {
      send(res, 405, { ok: false, error: { code: 'invalid-input', message: 'use GET' } })
      return
    }
    try {
      send(res, 200, { ok: true, value: await service.health() })
    } catch (error) {
      send(res, 500, { ok: false, error: { code: error.code ?? 'error', message: error.message } })
    }
  }

  const exportRoute = async (req, res) => {
    if (!guard(req, res)) return
    if (req.method !== 'GET') {
      send(res, 405, { ok: false, error: { code: 'invalid-input', message: 'use GET' } })
      return
    }
    try {
      const url = new URL(req.url ?? '/', 'http://local')
      const markdown = await service.exportMarkdown(url.searchParams.get('title') ?? 'Issues')
      res.writeHead(200, { 'content-type': 'text/markdown; charset=utf-8', 'cache-control': 'no-store' })
      res.end(markdown)
    } catch (error) {
      send(res, 500, { ok: false, error: { code: error.code ?? 'error', message: error.message } })
    }
  }

  const disposers = [
    ctx.webServer.register({ kind: 'exact', path: '/api/issue-tree/rpc', handler: rpc }),
    ctx.webServer.register({ kind: 'exact', path: '/api/issue-tree/health', handler: health }),
    ctx.webServer.register({ kind: 'exact', path: '/api/issue-tree/export', handler: exportRoute }),
  ]
  return () => {
    for (const dispose of disposers.reverse()) dispose()
  }
}
