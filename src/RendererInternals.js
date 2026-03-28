import {
  deleteRangeBetween,
  extractRangeBetween,
  getRangeBetween,
  replaceRangeBetween
} from './utilities-dom.js'

export default {
  isRenderer: true,
  // Lifecycle flag
  destroyed: false,
  // Visibility tracking
  isVisible: true,
  onVisibilityChange: null,
  
  destroy ({ removeDOM = true } = {}) {
    // Idempotency guard: if already destroyed, do nothing
    if (this.destroyed) return

    // Mark destroyed so any late calls can short-circuit if needed
    this.destroyed = true

    // Remove DOM range first (if requested)
    removeDOM && deleteRangeBetween(this.markers)

    // Destroy children (will also clear children list in ParentInternals)
    this.destroyChildren?.({ removeDOM: !removeDOM })

    // Notify client listeners (null-safe if entity already cleared elsewhere)
    const client = this.entity?.client
    client?.emit?.('destroy')

    // TODO: Figure out whether or not we need to do the rest of this
    // function

    // Break references to allow GC
    // Cancel any scheduled tasks via SchedulerInternals
    this.cancelScheduled?.()
    this.unsetParent?.()
    // Clear marker references
    if (this.markers) {
      this.markers.start = null
      this.markers.end = null
    }
    this.markers = null
    // Avoid retaining entity through internals
    this.entity = null
  },

  insertAfter (content) {
    this.markers.end.after(content)
  },

  insertBefore (content) {
    this.markers.start.before(content)
  },

  moveAfter (target) {
    target.after(extractRangeBetween(this.markers))
  },

  moveBefore (target) {
    target.before(extractRangeBetween(this.markers))
  },

  replaceContent (content) {
    if (this.destroyed) return
    this.rendered = false
    const range = getRangeBetween(this.markers, { inner: true })
    if (!range) { this.rendered = true; return }
    range.deleteContents()
    range.insertNode(content)
    this.rendered = true
  },

  replaceWith (...entities) {
    if (this.destroyed) return
    const fragment = document.createDocumentFragment()

    for (const { content } of entities) {
      fragment.append(content)
    }

    replaceRangeBetween(this.markers, fragment, { inner: true })
    this.destroy({ removeDOM: false })
  },

  hide () {
    if (this.destroyed || this.hiddenFragment) return
    const range = getRangeBetween(this.markers, { inner: true })
    if (!range) return
    this.hiddenRange = range
    this.hiddenFragment = range.extractContents()
  },

  show () {
    if (this.destroyed || !this.hiddenFragment) return
    this.hiddenRange.insertNode(this.hiddenFragment)
    delete this.hiddenFragment
    delete this.hiddenRange
  },

  // schedule() provided by SchedulerInternals

  renderContent (renderFn, { install = true } = {}) {
    // if (this.destroyed) return // Probably don't need this since this is only ever called once.
    const entity = renderFn(this.markers)
    
    if (install) {
      const { client } = entity
      this.appendChild(entity)
      entity.internals.setParent(this.entity)
      client.emit && this.schedule(() => client.emit('render'))
    }

    this.rendered = true
  },

  setVisibility (visible) {
    if (this.destroyed || this.isVisible === visible) return
    this.isVisible = visible
    this.onVisibilityChange?.(visible)
  }
}