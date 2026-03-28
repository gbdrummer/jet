import AuthorUISignal from './AuthorUISignal.js'
import AuthorUIArrayObserver from './AuthorUIArrayObserver.js'
import AuthorUIObjectObserver from './AuthorUIObjectObserver.js'
import AuthorUIFilter from './AuthorUIFilterClient.js'
import { assignIdentifiedEntityAPI, assignConfigurableEntityAPI, withAPI } from '../utilities-composition.js'
import { createEntity } from '../utilities-api.js'

export function compute (...signals) {
  const cb = signals.pop()

  return signals.forEach(signal => signal?.on('change', () => (
    cb(...signals.map(signal => signal.value))
  )))
}

export function observe () {
  return new AuthorUISignal(...arguments)
}

export function observeArray () {
  return new AuthorUIArrayObserver(...arguments)
}

export function observeObject () {
  return new AuthorUIObjectObserver(...arguments)
}

export const createFilter = (filterFn, config = {}) => withAPI(api => {
  const { priv } = api

  assignIdentifiedEntityAPI(api)
  assignConfigurableEntityAPI(api, config)

  return createEntity({
    client: new AuthorUIFilter(api, { config, filterFn }),
    config,
    internals: priv
  })
})