import AuthorUIEventTarget from './AuthorUIEventTarget.js'

export const changeQueuers = new WeakMap

export default class AuthorUIChangeManager extends AuthorUIEventTarget {
  #config
  #future = []
  #getValue
  #hasPendingChanges = false
  #history = []
  #initialValue
  #previousValue
  #undos = 0
  #onChange
  #setValue
  #value
  #seq = 0

  constructor (initialValue, config, methods, { onChange, getValue, setValue } = {}) {
    super({ change: {} }, config?.on, methods)
    this.#config = config
    this.#initialValue = initialValue
    this.#previousValue = initialValue
    this.#undos = config?.undos ?? 0
    this.#onChange = onChange
    this.#getValue = getValue?.bind(this) || (() => this.#value)
    this.#setValue = setValue?.bind(this) || (value => { this.#value = value })
    this.#value = initialValue
    
    // Set up WeakMap-based private communication for subclasses
    changeQueuers.set(this, (detail) => this.#queueChange(detail))
  }

  get config () {
    return this.#config
  }

  get initialValue () {
    return this.#initialValue
  }

  get previousValue () {
    return this.#previousValue
  }

  get value () {
    return this.#getValue()
  }

  set value (newValue) {
    this.#updateHistory(this.value, newValue) && this.#setValue(newValue)
  }
  
  redo (count = 1) {
    // TODO: Validate count
    // if (!Number.isInteger(count) || count < 1) count = 1
    
    if (this.#future.length < count) {
      console.error('[AuthorUIChangeManager] redo() called with insufficient future.', this)
      throw new Error(`Cannot redo ${count} record(s): only ${this.#future.length} available.`)
    }
    
    const redos = this.#future.splice(-count, count)
    this.#history.push(this.#previousValue = this.value, ...redos.slice(0, -1))
    this.#setValue(redos[redos.length - 1])
    this.#queueChange()
  }

  undo (count = 1) {
    // TODO: Validate count
    // if (!Number.isInteger(count) || count < 1) count = 1

    if (this.#history.length < count) {
      console.error('[AuthorUIChangeManager] undo() called with insufficient history.', this)
      throw new Error(`Cannot undo ${count} record(s): only ${this.#history.length} available.`)
    }
    
    const undos = this.#history.splice(-count, count)
    this.#future.push(this.#previousValue = this.value, ...undos.slice(0, -1))
    this.#setValue(undos[undos.length - 1])
    this.#queueChange()
  }

  revert () {
    this.value = this.#initialValue
  }

  #queueChange (detail) {
    if (this.#hasPendingChanges) return

    this.#hasPendingChanges = true

    queueMicrotask(() => {
      this.#hasPendingChanges = false

      const seq = ++this.#seq,
            payload = { ...(detail ?? {}), seq }
  
      // TODO: Do we need onChange?
      this.#onChange
        ? this.#onChange.call(this, payload)
        : this.emit('change', payload)
    })
  }

  #updateHistory (oldValue, newValue) {
    if (Object.is(oldValue, newValue)) return false
    
    if (this.#undos > 0) {
      this.#history.push(oldValue)

      this.#history.length > this.#undos
        && this.#history.splice(0, this.#history.length - this.#undos)
    }

    this.#previousValue = oldValue
    this.#future.length = 0 // Clear redo stack

    this.#queueChange()
    return true
  }
}