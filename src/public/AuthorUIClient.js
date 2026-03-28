import AuthorUIEventTarget from './AuthorUIEventTarget.js'

export default class AuthorUIClient extends AuthorUIEventTarget {
  constructor ({ pub, priv }, { on = null } = {}, methods) {
    super(priv.eventConfig, on, methods)
    Object.defineProperties(this, pub)
  }
}