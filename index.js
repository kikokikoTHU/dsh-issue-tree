/** Bundle entry: one service, the model tools, the HTTP surface, and the prompt section. */

import { IssueTreeService } from './lib/service.js'
import { createTools } from './lib/tools.js'
import { registerRoutes } from './lib/routes.js'
import { GUIDANCE } from './lib/prompt.js'

export const name = 'issue-tree'
export const inject = ['tools']

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx host context
 * @param {Record<string, unknown>} config bundle row config
 */
export function apply(ctx, config = {}) {
  const service = new IssueTreeService({
    storePath: typeof config.storePath === 'string' && config.storePath.length > 0 ? config.storePath : undefined,
    config: {
      trashRetentionDays: Number(config.trashRetentionDays ?? 30),
      maxDepth: Number(config.maxDepth ?? 0),
      toolGroups: String(config.toolGroups ?? 'all'),
      guidance: config.guidance !== false,
      mirrorPath: typeof config.mirrorPath === 'string' ? config.mirrorPath : '',
    },
  })

  const groups = createTools(service)
  const tools = groups[String(service.config.toolGroups)] ?? groups.all
  ctx.effect(() => {
    const disposers = tools.map((tool) => ctx.tools.register(tool))
    return () => {
      for (const dispose of disposers.reverse()) dispose()
    }
  })

  if (service.config.guidance) {
    ctx.inject(['systemPrompt'], (sub) => {
      sub.effect(() =>
        sub.systemPrompt.section({
          name: 'issue-tree:guidance',
          order: 60,
          text: GUIDANCE,
        }),
      )
    })
  }

  ctx.inject(['webServer'], (sub) => {
    sub.effect(() => registerRoutes(sub, service))
  })

  ctx.logger?.info?.(`issue-tree: store at ${service.store.file}`)
}
