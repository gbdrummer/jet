export default {
  isChildNode: true,

  setParent (parent) {
    this.parent = parent
  },

  unsetParent () {
    this.parent = null
  }
}