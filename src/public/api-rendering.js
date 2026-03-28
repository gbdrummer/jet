import AuthorUIElementClientSpec from './AuthorUIElementClientSpec.js'
import AuthorUIFallbackControllerSpec from './AuthorUIFallbackControllerSpec.js'
import HTMLTemplateSpec from '../HTMLTemplateSpec.js'
import TokenListSpec from '../TokenListSpec.js'
import { createAuthorUIElementEntity } from '../utilities-api.js'
import { getResourceURL, getType } from '../utilities.js'
import { includeCache } from '../cache.js'
import { getIncludeType, renderAuthorUIElementClient } from '../utilities-rendering.js'

export function element (tag, config, content) {
  return new AuthorUIElementClientSpec(tag, config, content)
}

export function fallback (fallback, promise, config) {
  return new AuthorUIFallbackControllerSpec({ config, fallback, promise })
}

export function html (strings, ...values) {
  return new HTMLTemplateSpec(strings, values)
}

export function include (path, config) {
  const ext  = path.split('.').pop(),
        type = getIncludeType(ext),
        url  = getResourceURL(path)

  let loader = includeCache.get(path)
  
  if (!loader) {
    loader = type === 'js'
      ? import(url).then(mod => mod.default || mod)
      : fetch(url).then(res => {
        if (!res.ok) throw new Error(`Asset not found at '${path}'`)
        return res.text()
      })

    includeCache.set(path, loader)
  }

  return loader
    .catch(err => console.error(`Invalid include for '${path}':`, err))
    .then(body => {
      switch (getType(body)) {
        case 'js': return console.log('HANDLE JS INCLUDE')
        default: return new HTMLTemplateSpec([body])
      }
    })
}

export function render (element, config, content) {
  const spec = new AuthorUIElementClientSpec(element, config, content, { isRoot: true })
  const entity = createAuthorUIElementEntity(spec)
  const { client } = entity

  renderAuthorUIElementClient(entity, { spec })
  scheduler.postTask(() => client.emit('render'))
  return client
}

export function tokens (strings, ...values) {
  return new TokenListSpec(strings, values)
}