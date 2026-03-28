import AuthorUIChangeManager from './AuthorUIChangeManager.js'
import { withSignalManager, updateDerivedSignals } from './AuthorUISignalManager.js'

class AuthorUISignal extends withSignalManager(AuthorUIChangeManager) {
  #value

  constructor (initialValue, config = {}, methods = {}) {
    const { delay = null } = config

    const setValue = value => {
      this.#value = value
      
      delay !== null ? setTimeout(() => {
        console.log('DELAYED');
        
        updateDerivedSignals(this)
      }, delay) : updateDerivedSignals(this)
    }

    super(initialValue, config, methods, { 
      getValue: () => this.#value,
      setValue 
    })
    
    this.#value = initialValue
  }
}

export default AuthorUISignal