export default {
  isParentNode: true,

  appendChild (child) {
    return this.children.push(child)
  },

  insertChildAt (child, index) {
    if (index == null || index >= this.children.length) return this.children.push(child)
    return this.children.splice(index, 0, child)
  },

  // TODO: Do we need to pass in { removeDOM } here?
  destroyChildren (options) {
    Promise.all(this.children.map(({ internals }) => {
      return scheduleDestroy(internals, options)
    })).then(() => this.children.length = 0)
  },

  removeChild (entity) {
    const { children } = this
    children.splice(children.indexOf(entity), 1)
    
    const { internals } = entity

    // Break parent link immediately to avoid retention
    internals.unsetParent?.()

    return scheduleDestroy(internals)
  },

  // TODO: Maybe add a setClient method so we don't have to awkwardly pass it in here
  replaceChild (thisEntity, currentChild, newChild) {
    this.children.splice(this.children.indexOf(currentChild), 1, newChild)
    newChild.internals.setParent(thisEntity)

    // Break parent link of the old child immediately
    currentChild.internals.unsetParent?.()
    return scheduleDestroy(currentChild.internals)
  }
}

function scheduleDestroy (internals, { removeDOM = true } = {}) {
  return scheduler.postTask(() => internals.destroy?.({ removeDOM }), { priority: 'background' })
}