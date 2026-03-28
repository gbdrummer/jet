import { renderTokenList } from './utilities-rendering.js'
import { getType } from './utilities.js'

export default class IDLManager {
  #methods
  #kvs
  #cleanups

  constructor (kvs = {}, methods = {}) {
    this.#kvs = kvs
    this.#methods = methods
    this.#cleanups = new Set()
  }

  destroy () {
    this.#cleanup()
  }

  render () {
    // Clear prior reactive listeners before re-rendering
    this.#cleanup()

    for (const [key, value] of Object.entries(this.#kvs)) {
      this.#renderKV(key, value)
    }
  }

  #cleanup () {
    for (const off of this.#cleanups) off()
    this.#cleanups.clear()
  }

  #renderKV (key, value) {
    const { concat, set } = this.#methods

    switch (getType(value)) {
      case 'Object': return Object.entries(value).forEach(([slug, value]) =>
        this.#renderKV(concat(key, slug), value)
      )

      default: return set(key, this.#getValue(value))
    }
  }

  #getValue (value) {
    const type = getType(value)
    
    switch (type) {
      case 'TokenListSpec':
        return renderTokenList(value, signals => {
          for (const signal of signals) {
            this.#cleanups.add(signal.on('change', () => this.render()))
          }
        })

      case 'AuthorUISignal':
      case 'AuthorUIDerivedSignal': {
        // Subscribe to and unwrap nested signals until we reach a concrete value.
        let current = value
        while (current && (getType(current) === 'AuthorUISignal' || getType(current) === 'AuthorUIDerivedSignal')) {
          this.#cleanups.add(current.on('change', () => this.render()))
          current = current.value
        }
        // Delegate final value back through #getValue to handle TokenListSpec/Array/etc.
        return this.#getValue(current)
      }

      case 'Array':
        // Map recursively and join with spaces (useful for class/style token lists)
        return value.map(v => this.#getValue(v)).filter(v => v != null && v !== '').join(' ')

      default:
        return value
    }
  }
}