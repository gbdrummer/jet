import AuthorUIArrayMapping from './public/AuthorUIArrayMapping.js'
import AuthorUIComponent from './public/AuthorUIComponent.js'
import AuthorUIElementClient from './public/AuthorUIElementClient.js'
import AuthorUIFallbackController from './public/AuthorUIFallbackController.js'
import AuthorUIHTMLTemplateInstance from './public/AuthorUIHTMLTemplateInstance.js'
import AuthorUIRootElementClient from './public/AuthorUIRootElementClient.js'
import AuthorUISignalBinding from './public/AuthorUISignalBinding.js'
import AuthorUITextNodeClient from './public/AuthorUITextNodeClient.js'
import Entity from './Entity.js'
import IDLManager from './IDLManager.js'
import { assignChildNodeAPI, assignConfigurableEntityAPI, assignParentNodeAPI, assignRendererAPI, withAPI } from './utilities-composition.js'
import { elementCache } from './cache.js'
import { toCamelCase, toKebabCase } from './utilities-idl.js'

export const createAuthorUIArrayMapping = ({ config, observer, transform }) => withAPI(api => {
  const { priv } = api

  priv.eventConfig['filter.change'] = {}

  assignConfigurableEntityAPI(api, config)
  assignChildNodeAPI(api)
  assignParentNodeAPI(api)
  assignRendererAPI(api, { exposesNodes: true, type: 'Array Mapping' })

  return createEntity({
    client: new AuthorUIArrayMapping(api, { config, observer, transform }),
    config,
    internals: priv
  })
})

export const createAuthorUIComponent = ({ config, make }) => withAPI(api => {
  const { priv } = api

  assignConfigurableEntityAPI(api, config)
  assignChildNodeAPI(api)
  assignParentNodeAPI(api)
  assignRendererAPI(api, { exposesNodes: true, type: 'Component' })

  return createEntity({
    client: new AuthorUIComponent(api, { config, make }),
    config,
    internals: priv
  })
})

export const createAuthorUIElementEntity = ({ config, isRoot = false, tag } = {}) => withAPI(api => {
  const { attrs: rawAttrs, props, style, on } = config ?? {},
        isAttr = !isRoot && typeof rawAttrs?.is === 'string' ? rawAttrs.is : undefined,
        attrs = isAttr && rawAttrs
          ? Object.fromEntries(Object.entries(rawAttrs).filter(([key]) => key !== 'is'))
          : rawAttrs,
        cacheKey = isRoot ? null : isAttr ? `${tag}[is=${isAttr}]` : tag

  let element = isRoot ? tag : cacheKey ? elementCache.get(cacheKey)?.cloneNode() : null

  if (!element) {
    let created = isAttr
      ? document.createElement(tag, { is: isAttr })
      : document.createElement(tag)

    cacheKey && elementCache.set(cacheKey, created)
    element = created.cloneNode()
  }

  const { pub, priv } = api

  pub.element = { get: () => element }

  assignConfigurableEntityAPI(api, config)
  !isRoot && assignChildNodeAPI(api)
  assignParentNodeAPI(api)
  assignRendererAPI(api, { type: `${isRoot ? 'Root ' : ''}Element` })

  const attributeManager = attrs ? new IDLManager(attrs, {
    concat: toKebabCase,
    set: (key, value) => (!value || value.trim?.() === 'false') ? element.removeAttribute(key) : element.setAttribute(key, key === 'popover' ? '' : value),
    get: key => element.getAttribute(key),
    delete: key => element.removeAttribute(key)
  }) : null

  const propertyManager = props ? new IDLManager(props, {
    concat: (prefix, key) => {
      const p = toCamelCase(prefix)
      const k = toCamelCase(key)
      return p ? p + k.charAt(0).toUpperCase() + k.slice(1) : k
    },
    
    set: (key, value) => element[key] = value,
    get: key => element[key],
    delete: key => delete element[key]
  }) : null

  const styleManager = style ? new IDLManager(style, {
    concat: toKebabCase,
    set: (key, value) => element.style.setProperty(key, value),
    get: key => element.style.getPropertyValue(key),
    delete: key => element.style.removeProperty(key)
  }) : null

  // TODO: Clean these up on destroy
  attributeManager?.render()
  propertyManager?.render()
  styleManager?.render()

  const { eventConfig } = api.priv
  
  // TODO: Could we pass the render function back here instead of needing renderAuthorUIElementClient to do it?
  const entity = createEntity({
    client: new (isRoot ? AuthorUIRootElementClient : AuthorUIElementClient)(api, element, config),
    config,
    internals: priv
  })

  // Cleanup IDL managers on destroy to detach any signal listeners they created
  entity.client.on('destroy', () => {
    attributeManager?.destroy()
    propertyManager?.destroy()
    styleManager?.destroy()
  })

  return entity
})

export const createAuthorUIFallbackController = ({ config, fallback, promise }) => withAPI(api => {
  const { priv } = api

  assignConfigurableEntityAPI(api, config)
  assignChildNodeAPI(api)
  assignParentNodeAPI(api)
  // TODO: Pass config in here?
  assignRendererAPI(api, { exposesNodes: true, type: 'Fallback Controller' })

  return createEntity({
    client: new AuthorUIFallbackController(api, { config, fallback, promise }),
    config,
    internals: priv
  })
})

// TODO: Pass config directly in here to avoid having to pull it from the public client
export const createAuthorUISignalBinding = signal => withAPI(api => {
  const { priv } = api,
        { config } = signal

  assignConfigurableEntityAPI(api, config)
  assignChildNodeAPI(api)
  assignParentNodeAPI(api)
  assignRendererAPI(api, { exposesNodes: true, type: 'Signal Binding' })

  return createEntity({
    client: new AuthorUISignalBinding(api, signal),
    config,
    internals: priv
  })
})

export const createAuthorUIHTMLTemplateInstance = () => withAPI(api => {
  assignChildNodeAPI(api)
  assignParentNodeAPI(api)
  assignRendererAPI(api, { exposesNodes: true, type: 'HTML Template Instance' })

  return createEntity({
    client: new AuthorUIHTMLTemplateInstance(api),
    internals: api.priv
  })
})

export const createAuthorUITextNodeClient = content => withAPI(api => {
  assignChildNodeAPI(api, { type: 'Text Node' })
  content = document.createTextNode(content)

  return createEntity({
    client: new AuthorUITextNodeClient(api, content),
    content,
    internals: api.priv
  })
})

export function createEntity (props) {
  const entity = new Entity(props)
  entity.internals.entity = entity
  return entity
}