import AuthorUIEvent from './AuthorUIEvent.js'

export default class AuthorUIEventTarget extends EventTarget {
  #listeners = new Map // id -> { evtName, callback, config }
  #ids = new Map       // evtName -> callback -> Set<id>
  #methods
  #eventsConfig

  constructor(eventsConfig, listeners, methods) {
    super()
    this.#eventsConfig = eventsConfig
    this.#methods = methods

    for (let [evtName, callback] of Object.entries(listeners ?? {})) {
      let config = null
      if (Array.isArray(callback)) [callback, config] = callback
      this.on(evtName, callback, config)
    }

    // Deterministic teardown: after a 'destroy' event dispatch completes,
    // remove all registered listeners to prevent leaks.
    this.on('destroy', () => queueMicrotask(() => this.#removeAllListeners()))
  }

  addEventListener (evtName, callback, config) {
    const id = Symbol(`${evtName}:${callback?.name || 'anonymous'}`)

    // No owner concept: use callback directly
    const realCallback = callback

    if (this.#eventsConfig?.hasOwnProperty(evtName)) {
      super.addEventListener(evtName, realCallback, config)
    } else {
      this.#methods?.on?.(evtName, realCallback, config)
    }

    this.#listeners.set(id, { evtName, callback, config, realCallback })

    let handlers = this.#ids.get(evtName)
    if (!handlers) this.#ids.set(evtName, handlers = new Map)

    let ids = handlers.get(callback)
    if (!ids) handlers.set(callback, ids = new Set)
    ids.add(id)

    const off = () => this.#removeListenerById(id)
    return off
  }

  removeEventListener(evtName, callback, config) {
    const handlers = this.#ids.get(evtName)
    
    if (!handlers) return
    
    const ids = handlers.get(callback)
    
    if (!ids) return
    
    for (const id of [...ids]) {
      const { evtName: e, config: c } = this.#listeners.get(id)

      if (!config || (e === evtName && c === config)) {
        this.#removeListenerById(id)
      }
    }
  }

  emit (evtName, detail) {
    const config = this.#eventsConfig[evtName]

    return this.#eventsConfig.hasOwnProperty(evtName)
      ? this.dispatchEvent(
        config ? new AuthorUIEvent(evtName, { ...config, detail }) : new CustomEvent(evtName, { detail })
      ) : this.#methods.emit(evtName, detail)
  }

  off (evtName, callback, config) {
    this.removeEventListener(evtName, callback, config)
  }

  on (evtName, callback, config) {
    return this.addEventListener(evtName, callback, config)
  }

  #removeListenerById (id) {
    const { evtName, callback, config, realCallback } = this.#listeners.get(id)

    if (!evtName) return
    
    this.#listeners.delete(id)
    
    const handlers = this.#ids.get(evtName)
    if (!handlers) return

    const ids = handlers.get(callback)
    if (!ids) return

    ids.delete(id)
    
    if (ids.size === 0) handlers.delete(callback)
    if (handlers.size === 0) this.#ids.delete(evtName)
    
    if (this.#eventsConfig?.hasOwnProperty(evtName)) {
      super.removeEventListener(evtName, realCallback || callback, config)
    } else {
      this.#methods?.off(evtName, realCallback || callback, config)
    }
  }

  #removeAllListeners () {
    // Copy keys to avoid mutation during iteration
    const ids = [...this.#listeners.keys()]
    for (const id of ids) this.#removeListenerById(id)
  }
}

// /**
//    * Inspect all listeners, or listeners for a specific event name.
//    * Returns an array of { evtName, callback, config } objects.
//    * If evtName is provided, only listeners for that event are returned.
//    * The returned array is a deep copy, safe for dev tools.
//    */
// inspectListeners(evtName) {
//   const out = [];
//   if (evtName) {
//     const handlers = this.#ids.get(evtName);
//     if (handlers) {
//       for (const [callback, ids] of handlers.entries()) {
//         for (const id of ids) {
//           const info = this.#listeners.get(id);
//           if (info) out.push({ evtName, callback: info.callback, config: info.config });
//         }
//       }
//     }
//   } else {
//     for (const info of this.#listeners.values()) {
//       out.push({ evtName: info.evtName, callback: info.callback, config: info.config });
//     }
//   }
//   return out;
// }