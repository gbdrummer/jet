import AuthorUIClient from './AuthorUIClient.js'

let filterIdCounter = 0

export default class AuthorUIFilter extends AuthorUIClient {
  #filterFn

  constructor (api, { filterFn, config = {} }) {
    super(api, { name: config.name || `filter_${++filterIdCounter}`, ...config })
    this.#filterFn = filterFn
  }

  test (item) {
    return this.#filterFn(item)
  }
}
