import AuthorUISignal from './AuthorUISignal.js'

const cleanupCallbacks = new WeakMap,
      parentRefs = new WeakMap,
      registrars = new WeakMap,
      registry = new FinalizationRegistry(({ cleanup, id }) => cleanup(id)),
      updateHandlers = new WeakMap

export function updateDerivedSignals (signal) {
  updateHandlers.get(signal)?.()
}

export function withSignalManager (superclass) {
  return class AuthorUISignalManager extends superclass {
    #derivedSignals = new Map
    
    constructor(...args) {
      super(...args)

      cleanupCallbacks.set(this, id => this.#derivedSignals.delete(id))
      
      registrars.set(this, (derivedSignal, transform) => {
        const id = Symbol('derived')
        parentRefs.set(derivedSignal, new WeakRef(this))
        
        this.#derivedSignals.set(id, {
          ref: new WeakRef(derivedSignal),
          transform
        })
        
        registry.register(derivedSignal, { cleanup: cleanupCallbacks.get(this), id })
        return id
      })

      updateHandlers.set(this, () => {
        for (const [id, { ref, transform }] of this.#derivedSignals) {
          const derivedSignal = ref.deref()
  
          derivedSignal
            ? (derivedSignal.value = transform(this.value))
            : this.#derivedSignals.delete(id)
        }
      })
    }

    get derivedSignals () {
      return [...this.#derivedSignals.values()].reduce((acc, { ref }) => {
        const child = ref.deref()
        return child ? [...acc, child] : acc
      }, [])
    }
    
    get parentSignal () {
      return parentRefs.get(this)?.deref() ?? null
    }
    
    derive (transform, config = {}) {
      if (typeof transform !== 'function') [transform, config] = [config, transform]
      const signal = new AuthorUISignal(transform(this.value), config)
      registrars.get(this)(signal, transform)
      return signal
    }
  }
}

// // Debug methods for testing
// _debugGetMapSize () {
//   return this.#derivedSignals.size
// }

// _debugGetMapEntries() {
//   const entries = []
  
//   for (const [id, { ref }] of this.#derivedSignals) {
//     entries.push({ id, isAlive: ref.deref() !== undefined })
//   }
  
//   return entries
// }

// _debugTriggerCleanup() {
//   let cleaned = 0
  
//   for (const [id, { ref }] of this.#derivedSignals) {
//     if (!ref.deref()) {
//       this.#derivedSignals.delete(id)
//       cleaned++
//     }
//   }
  
//   return cleaned
// }

// _debugGetStats() {
//   const aliveCount = Array.from(this.#derivedSignals.values()).filter(({ ref }) => ref.deref()).length
  
//   return {
//     mapSize: this.#derivedSignals.size,
//     aliveCount
//   }
// }
