import AuthorUIChangeManager, { changeQueuers } from './AuthorUIChangeManager.js'
import { getType } from '../utilities.js'

// Shared symbol to mark proxies created by AuthorUIObjectObserver
export const OBJECT_OBSERVER_PROXY = Symbol.for('AuthorUIObjectObserverProxy')

export default class AuthorUIObjectObserver extends AuthorUIChangeManager {
  #object
  #proxy
  #pendingOperations = []
  #hasPendingUpdate = false
  #signalHandlers = new WeakMap()

  constructor (initialObject = {}, config = {}) {
    super({ ...initialObject }, config, {}, {
      getValue: () => this.#proxy,
      onChange: detail => this.emit('change', detail),
      setValue: value => {
        if (value == null || typeof value !== 'object' || Array.isArray(value)) {
          throw new Error('AuthorUIObjectObserver setValue expected a plain object')
        }
        // Replace underlying object content
        this.#detachAllSignals()
        const keys = Object.keys(this.#object)
        for (const k of keys) delete this.#object[k]
        Object.assign(this.#object, value)
        this.#attachShallowSignals(this.#object)
        this.#pendingOperations.push({ method: 'replace', args: [value] })
        this.#scheduleUpdate()
      }
    })

    this.#object = { ...initialObject }
    this.#proxy = this.#createProxy()
    // Attach shallow signals from initial object
    this.#attachShallowSignals(this.#object)
  }

  // Ergonomic helpers
  set (key, value) {
    this.#proxy[key] = value
    return this
  }

  assign (partial) {
    for (const k of Object.keys(partial)) {
      this.#proxy[k] = partial[k]
    }
    return this
  }

  update (fn) {
    fn(this.#proxy)
    return this
  }

  replace (next) {
    this.value = next
    return this
  }

  #createProxy () {
    const target = this.#object
    const handler = {
      get: (t, p) => {
        if (p === OBJECT_OBSERVER_PROXY) return true
        const v = t[p]
        return v
      },
      set: (t, p, v) => {
        const existed = Object.prototype.hasOwnProperty.call(t, p)
        const oldLength = Object.keys(t).length
        // Detach previous signal if we are overwriting it
        if (existed) this.#maybeDetachSignal(t[p])
        t[p] = v
        // Attach if new value is a signal
        this.#maybeAttachSignal(v)
        this.#pendingOperations.push({ method: 'set', args: [p, v], existed, oldLength, newLength: Object.keys(t).length })
        this.#scheduleUpdate()
        return true
      },
      deleteProperty: (t, p) => {
        if (!Object.prototype.hasOwnProperty.call(t, p)) return true
        const v = t[p]
        this.#maybeDetachSignal(v)
        delete t[p]
        this.#pendingOperations.push({ method: 'delete', args: [p, v] })
        this.#scheduleUpdate()
        return true
      },
      ownKeys: t => Reflect.ownKeys(t),
      getOwnPropertyDescriptor: (t, p) => Object.getOwnPropertyDescriptor(t, p)
    }

    const proxy = new Proxy(target, handler)
    // Tag proxy
    try { proxy[OBJECT_OBSERVER_PROXY] = true } catch {}
    return proxy
  }

  #scheduleUpdate () {
    if (this.#hasPendingUpdate) return
    this.#hasPendingUpdate = true

    queueMicrotask(() => {
      changeQueuers.get(this)({ operations: [...this.#pendingOperations] })
      this.#pendingOperations.length = 0
      this.#hasPendingUpdate = false
    })
  }

  // --- Shallow signal attach/detach helpers ---
  #isSignal (value) {
    const type = getType(value)
    return type === 'AuthorUISignal' || type === 'AuthorUIDerivedSignal'
  }

  #attachShallowSignals (obj) {
    for (const key in obj) this.#maybeAttachSignal(obj[key])
  }

  #detachAllSignals () {
    for (const [sig, handler] of this.#signalHandlers) {
      sig.off?.('change', handler)
    }
    this.#signalHandlers = new WeakMap()
  }

  #maybeAttachSignal (v) {
    if (!this.#isSignal(v) || this.#signalHandlers.has(v)) return
    const handler = () => {
      this.#pendingOperations.push({ method: 'nestedChange', args: [] })
      this.#scheduleUpdate()
    }
    v.on?.('change', handler)
    this.#signalHandlers.set(v, handler)
  }

  #maybeDetachSignal (v) {
    if (!this.#isSignal(v)) return
    const handler = this.#signalHandlers.get(v)
    if (handler) {
      v.off?.('change', handler)
      this.#signalHandlers.delete(v)
    }
  }
}
