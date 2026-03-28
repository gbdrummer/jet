import AuthorUIEventTarget from './AuthorUIEventTarget.js'

export default class AuthorUIFallbackController extends AuthorUIEventTarget {
  constructor ({ pub, priv }, { config, fallback, promise }) {
    super(priv.eventConfig, config?.on)
    Object.defineProperties(this, pub)
  }
}