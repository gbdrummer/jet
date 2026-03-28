export default {
  // Abortable scheduling for deferred work
  abortController: null,

  schedule (fn, options) {
    this.abortController = this.abortController || new AbortController()
    const { signal } = this.abortController
    scheduler.postTask(() => { if (!signal.aborted && !this.destroyed) fn() }, options)
  },

  cancelScheduled () {
    try { this.abortController?.abort() } catch {}
    this.abortController = null
  }
}
