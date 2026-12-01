/** Bundle entry: one service, the model tools, the HTTP surface, and the prompt section. */

import { randomUUID } from 'node:crypto'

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
    let runNode = null
    sub.inject(['agents'], (agentCtx) => {
      runNode = async (args) => {
        const found = await service.get(args.ref, { notes: false, activity: false })
        const sessionId = found.node.sessionId
        if (typeof sessionId !== 'string' || sessionId.length === 0) {
          const error = new Error('this node is not linked to a session')
          error.code = 'session-not-linked'
          throw error
        }
        let agent = agentCtx.agents.get(sessionId)
        let resumed = false
        if (agent === undefined || agent === null) {
          try {
            const handle = await agentCtx.agents.resume({ resumeSessionId: sessionId })
            agent = handle.agent
            resumed = true
          } catch (error) {
            const failed = new Error(`could not resume session ${sessionId}: ${error.message}`)
            failed.code = 'session-resume-failed'
            throw failed
          }
        }
        const mode = args.mode === 'analyze' ? 'analyze' : 'run'
        const lines = mode === 'analyze'
          ? [
              '请分析 issue-tree 里的这个待办，暂时不要修改任何文件：',
              `- 路径：${found.path}`,
              `- 标题：${found.node.title}`,
            ]
          : [
              '开始处理 issue-tree 里的这个待办：',
              `- 路径：${found.path}`,
              `- 标题：${found.node.title}`,
            ]
        if (typeof found.node.body === 'string' && found.node.body.length > 0) lines.push(`- 描述：${found.node.body}`)
        if (mode === 'analyze') {
          lines.push('', '请给出：可行性、建议的拆分步骤、主要风险、以及你建议的优先级。')
        } else {
          lines.push('', '完成后用 `issue_tree_done` 关闭它，进展用 `issue_tree_note` 记录。')
        }
        await agent.followup({
          id: randomUUID(),
          role: 'user',
          content: [{ type: 'text', text: lines.join('\n') }],
          source: { kind: 'user' },
        })
        return { sessionId, sent: true, resumed, mode }
      }
    })
    sub.effect(() => registerRoutes(sub, service, {
      run: (args) => (runNode === null
        ? Promise.reject(Object.assign(new Error('agents service is unavailable'), { code: 'unsupported' }))
        : runNode(args)),
    }))
  })

  ctx.logger?.info?.(`issue-tree: store at ${service.store.file}`)
}
