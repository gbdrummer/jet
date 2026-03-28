import AuthorUIClient from './AuthorUIClient.js'

const domEventMethods = ['click', 'focus', 'blur', 'select', 'submit', 'reset']

export default class AuthorUIElementClient extends AuthorUIClient {
  constructor (api, element, config) {
    super(api, config, {
      emit: (evtName, ...args) => {
        if (domEventMethods.includes(evtName)) {
          element[evtName](...args)
        } else {
          this.dispatchEvent(evtName)
        }

        // TODO: If bubbles, fire up the lineage
      },

      off: (...args) => element.removeEventListener(...args),
      on: (...args) => element.addEventListener(...args)
    })
  }
}