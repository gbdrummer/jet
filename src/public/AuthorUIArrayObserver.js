import AuthorUIChangeManager from './AuthorUIChangeManager.js'
import AuthorUIArrayMappingSpec from './AuthorUIArrayMappingSpec.js'
import { withSignalManager, updateDerivedSignals } from './AuthorUISignalManager.js'
import { withFiltering, setupFiltering, getFilter } from './AuthorUIFilteringManager.js'
import { changeQueuers } from './AuthorUIChangeManager.js'
import { getType } from '../utilities.js'

const mutatingMethods = ['push', 'pop', 'shift', 'unshift', 'splice', 'sort', 'reverse', 'fill', 'copyWithin']

export default class AuthorUIArrayObserver extends withFiltering(withSignalManager(AuthorUIChangeManager)) {
  #array
  #hasPendingUpdate = false
  #pendingOperations = []
  #proxy

  constructor (initialArray = [], config = {}, { follow } = {}) {
    super([...initialArray], config, {}, {
      getValue: () => this.#proxy,
      onChange: detail => this.emit('change', detail),

      // Currently, we are just replacing the content outright.
      // In the future, we could generate a new list of items, and then compare them to
      // the current list. For example, with templates, we could check to the see if the
      // template object is the same. If so, we could just replace the interpolations.
      // For elements, we could check if the tag is the same, and replace just the content.
      // For text, we could keep the existing text node and replace the content.
      // We'd probably need to replace bindings outright.
      setValue: value => {
        if (!Array.isArray(value)) throw new Error(`AuthorUIArrayObserver setValue expected an array, but received a "${getType(value)}"`)
        this.#replace(value)
      }
    })
    
    this.#array = [...initialArray]
    this.#proxy = this.#createProxy()
    
    setupFiltering(this, 
      () => this.#scheduleUpdate(),
      
      (method, args) => this.#pendingOperations.push({ 
        method: 'filterChange',
  
        args: [{
          operation: method,
          originalArgs: args,
          activeFilters: [...this.activeFilters]
        }]
      }),

      collection => collection.filter(item => {
        for (const filterFn of this.activeFilters) {
          if (!filterFn(item)) return false
        }
  
        return true
      })
    )

    if (follow) {
      follow.on('change', ({ detail: { operations = [] } }) => {        
        this.applyOperations(...operations.filter(op => op.method !== 'filterChange'))
      })
    }
  }

  #replace (value = []) {
    const oldLength = this.#array.length
    this.#array.length = 0
    this.#array.push(...value)

    this.#pendingOperations.push({
      method: 'replace',
      args: [value],
      oldLength,
      newLength: this.#array.length
    })

    this.#scheduleUpdate()
  }

  applyOperations (...operations) {
    for (const operation of operations) {
      if (!operation) continue

      if (operation.method === 'replace') {
        const [value = []] = operation.args
        
        if (!Array.isArray(value)) {
          console.error('[AuthorUIArrayObserver] replace operation expected array argument.', operation)
          continue
        }

        this.#replace(value)
        continue
      }

      const fn = this.#proxy[operation.method]
      
      if (typeof fn !== 'function') {
        console.error(`[AuthorUIArrayObserver] Unsupported operation method: ${operation.method}`, operation)
        continue
      }

      fn(...operation.args)
    }
  }

  clone ({ sync = false, ...config } = {}) {
    const args = [this.#array, config]

    if (sync) {
      args.push({ follow: this })
    }

    return new AuthorUIArrayObserver(...args)
  }

  map (transform, config = {}) {
    if (typeof transform !== 'function') [transform, config] = [config, transform]
    return new AuthorUIArrayMappingSpec({ observer: this, transform, config })
  }

  get #filteredArray () {
    return getFilter(this)?.(this.#array) ?? this.#array
  }

  #createProxy () {
    return new Proxy(this.#array, {
      get: (target, prop) => {
        const value = target[prop]

        if (typeof value === 'function' && typeof prop === 'string') {
          return mutatingMethods.includes(prop) ? (...args) => {
            const oldLength = target.length,
                  result = value.apply(target, args)
            
            this.#pendingOperations.push({
              method: prop,
              args: [...args],
              oldLength,
              newLength: this.#array.length
            })
            
            this.#scheduleUpdate()
            return result
          } : (...args) => {
            const filteredArray = this.#filteredArray
            return filteredArray[prop]?.apply(filteredArray, args)
          }
        }
        
        if (prop === 'length') return this.#filteredArray.length
        
        if (typeof prop === 'string' && /^\d+$/.test(prop)) {
          return this.#filteredArray[parseInt(prop)]
        }
        
        return value
      },
      
      // TODO: Revisit.
      set: (target, prop, value) => {
        const oldValue = target[prop]
        target[prop] = value
        return true
      }
    })
  }

  #scheduleUpdate () {
    if (this.#hasPendingUpdate) return
    this.#hasPendingUpdate = true
    
    queueMicrotask(() => {
      changeQueuers.get(this)({ operations: [...this.#pendingOperations] })
      updateDerivedSignals(this)
      this.#pendingOperations.length = 0
      this.#hasPendingUpdate = false
    })
  }
}