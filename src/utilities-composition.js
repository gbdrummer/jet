import ChildInternals from './ChildInternals.js'
import ParentInternals from './ParentInternals.js'
import RendererInternals from './RendererInternals.js'
import SchedulerInternals from './SchedulerInternals.js'
import { getNodeRange } from './utilities-rendering.js'

export function assignChildNodeAPI ({ pub, priv }) {
  priv.parent = null
  Object.assign(priv, ChildInternals)

  pub.lineage = {
    get: () => {
      const { client } = priv.parent
      return [client, ...(client.lineage ?? [])]
    }
  }

  pub.parent = { get: () => priv.parent.client }
}

export function assignConfigurableEntityAPI ({ pub }, { name = null } = {}) {
  pub.name = { get: () => name }
}

export function assignIdentifiedEntityAPI ({ pub }) {
  const id = Symbol()
  pub.id = { get: () => id }
}

export function assignParentNodeAPI ({ pub, priv }) {
  priv.children = []
  Object.assign(priv, ParentInternals)
  pub.children = { get: () => priv.children.map(({ client }) => client) }
}

export function assignRendererAPI ({ pub, priv }, { exposesNodes = false, type }) {
  Object.assign(priv, RendererInternals)
  // Add scheduling capabilities (abortable postTask)
  Object.assign(priv, SchedulerInternals)

  priv.rendered = false
  priv.eventConfig.destroy = {}
  priv.eventConfig.render = {}

  const name = pub.name?.get(),
        label = `[${name ?? 'Anonymous'}] AuthorUI ${type}`

  priv.markers = {
    start: document.createComment(` ${label} `),
    end: document.createComment(`/ ${label} `)
  }

  const { start, end } = priv.markers

  if (exposesNodes) pub.nodes = { get: () => getNodeRange(start, end) }
  pub.rendered = { get: () => priv.rendered }
}

export function withAPI (fn) {
  return fn({ pub: {}, priv: { eventConfig: {} } })
}