import AuthorUIFallbackControllerSpec from './public/AuthorUIFallbackControllerSpec.js'
import HTMLTemplate from './HTMLTemplate.js'
import TokenList from './TokenList.js'
import { getType } from './utilities.js'
import { htmlCache, tokenListCache } from './cache.js'
import { deleteRangeBetween } from './utilities-dom.js'

import {
  createAuthorUIArrayMapping,
  createAuthorUIComponent,
  createAuthorUIElementEntity,
  createAuthorUIFallbackController,
  createAuthorUISignalBinding,
  createAuthorUIHTMLTemplateInstance,
  createAuthorUITextNodeClient
} from './utilities-api.js'

export function getIncludeType(extension) {
  switch (extension) {
    case 'svg': return 'image/svg+xml'
    case 'html': return 'text/html'
    case 'js': return 'js'
    default: return throwError(`Invalid include file type '${extension}'`)
  }
}

export function getNodeRange(startNode, endNode, includeMarkers = false) {
  const nodes = []
  let current = startNode

  while (current) {
    // Only add if not a comment node
    if ((includeMarkers || (current !== startNode && current !== endNode)) && current.nodeType !== 8) {
      nodes.push(current)
    }

    if (current === endNode) break
    current = current.nextSibling
  }

  return nodes
}

export function renderAuthorUIArrayMapping(entity, { spec }) {
  const { config = {}, observer, transform } = spec,
    { internals } = entity,
    { value } = observer

  internals.renderContent(({ start, end }) => {
    // Keyed reconcile: enabled if a key function is provided in config.key
    const keyFn = typeof config.key === 'function' ? config.key : null
    const USE_KEYED_RECONCILE = !!keyFn

    let fragment = document.createDocumentFragment()
    fragment.append(start)

    const { children } = internals
    // Take a snapshot of the current array length at initial render time.
    // The observer queues a microtask with pending operations (e.g. the push that
    // created the initial items). That microtask may fire AFTER we finish this
    // synchronous initial render but BEFORE we attach listeners, causing the
    // same items to be appended again. We track the baseline and filter out
    // those pre-render operations on the first change batch.
    const baselineLength = value.length
    let initialized = false
    const parseChunkSize = size => Number.isFinite(size) && size > 0 ? Math.max(1, Math.floor(size)) : 0
    const chunkSize = parseChunkSize(config.chunkSize)
    const shouldChunkInitialRender = chunkSize > 0
    const scheduleChunkStep = (() => {
      if (typeof requestIdleCallback === 'function') {
        return cb => requestIdleCallback(() => cb())
      }

      return cb => requestAnimationFrame(() => cb())
    })()

    // Filtering support: cache active filters and hide/show (extract/reinsert) via internals
    // Note: RendererInternals.hide() extracts nodes; show() reinserts them.
    let currentFilters = null
    let combinedFilterFn = null
    let filterVersion = 0

    // Delimiter tracking + visibility metadata
    const delimiterNodes = new Map()
    const childMeta = new WeakMap()
    const childPositions = new Map()
    let trailingDelimiter = null
    let firstVisibleChild = null
    let lastVisibleChild = null
    let visibleCount = 0
    let positionsDirty = true
    let visibilityStateDirty = true
    let pendingDelimiterSync = false

    // Batching/IO removed: framework renders whatever the observer provides

    /**
     * Apply active filters to a child entity's internals.
     * Shows/hides the child based on the currentFilters predicates.
     */
    const applyFiltersToChild = internals => {
      if (!combinedFilterFn) return internals.show()

      const { data } = internals
      const prevVersion = internals.__filterVersion
      const prevResult = internals.__filterResult

      if (prevVersion === filterVersion && typeof prevResult === 'boolean') {
        return prevResult ? internals.show() : internals.hide()
      }

      const passes = combinedFilterFn(data)
      internals.__filterVersion = filterVersion
      internals.__filterResult = passes

      return passes ? internals.show() : internals.hide()
    }

    /**
     * Create a delimiter node from the config.
     * Supports functions, DOM nodes, primitives, and template specs.
     */
    const createDelimiterNode = source => {
      if (source == null) return null
      if (typeof source === 'function') return createDelimiterNode(source())
      if (source instanceof Node) return source.cloneNode(true)

      if (typeof source === 'string' || typeof source === 'number' || typeof source === 'boolean') {
        return document.createTextNode(String(source))
      }

      // Try rendering as a template spec
      try {
        const delimiterEntity = renderEntity({ content: source, parent: entity })
        const node = delimiterEntity.content
        delimiterEntity.content = null
        return node
      } catch {
        return document.createTextNode(String(source))
      }
    }

    const ensureChildMeta = child => {
      let meta = childMeta.get(child)
      if (!meta) {
        meta = { isVisible: true }
        childMeta.set(child, meta)
      }
      return meta
    }

    const isChildVisible = child => {
      if (!child) return false
      const meta = childMeta.get(child)
      if (meta) return meta.isVisible !== false
      return child?.internals?.isVisible !== false
    }

    const recordChildPositions = () => {
      childPositions.clear()
      for (let i = 0; i < children.length; i++) {
        childPositions.set(children[i], i)
      }
      positionsDirty = false
    }

    const destroyDelimiterRange = ({ startMarker, endMarker }) => {
      deleteRangeBetween({ start: startMarker, end: endMarker })
      return null
    }

    const removeTrailingDelimiter = () => {
      if (!trailingDelimiter) return

      trailingDelimiter = destroyDelimiterRange(trailingDelimiter)
    }

    const removeDelimiterBeforeChild = child => {
      const entry = delimiterNodes.get(child)
      if (!entry) return
      destroyDelimiterRange(entry)
      delimiterNodes.delete(child)
    }

    const insertDelimiterBeforeChild = child => {
      if (!child?.internals) return
      const content = createDelimiterNode(config.delimiter)
      if (!content) return

      removeDelimiterBeforeChild(child)

      const startMarker = document.createComment('authorui:delimiter:start')
      const endMarker = document.createComment('authorui:delimiter:end')
      const fragment = document.createDocumentFragment()

      fragment.append(startMarker)

      if (content.nodeType === Node.DOCUMENT_FRAGMENT_NODE) {
        fragment.append(content)
      } else {
        fragment.append(content)
      }

      fragment.append(endMarker)

      child.internals.markers.start.before(fragment)
      delimiterNodes.set(child, { startMarker, endMarker })
    }

    const insertTrailingDelimiterAfterChild = child => {
      if (!child?.internals) return
      const content = createDelimiterNode(config.delimiter)
      if (!content) return

      removeTrailingDelimiter()

      const startMarker = document.createComment('authorui:delimiter:append:start')
      const endMarker = document.createComment('authorui:delimiter:append:end')
      const fragment = document.createDocumentFragment()

      fragment.append(startMarker)
      if (content.nodeType === Node.DOCUMENT_FRAGMENT_NODE) {
        fragment.append(content)
      } else {
        fragment.append(content)
      }
      fragment.append(endMarker)

      child.internals.markers.end.after(fragment)
      trailingDelimiter = { startMarker, endMarker }
    }

    const syncTrailingDelimiter = () => {
      if (!config.delimiter || !config.appendDelimiter) {
        removeTrailingDelimiter()
        return
      }

      if (visibleCount === 0 || !lastVisibleChild) {
        removeTrailingDelimiter()
        return
      }

      insertTrailingDelimiterAfterChild(lastVisibleChild)
    }

    const findPrevVisibleChild = index => {
      for (let i = index - 1; i >= 0; i--) {
        const candidate = children[i]
        if (isChildVisible(candidate)) return candidate
      }
      return null
    }

    const findNextVisibleChild = index => {
      for (let i = index + 1; i < children.length; i++) {
        const candidate = children[i]
        if (isChildVisible(candidate)) return candidate
      }
      return null
    }

    const resetDelimiterState = ({ recordPositions = true } = {}) => {
      firstVisibleChild = null
      lastVisibleChild = null
      visibleCount = 0
      positionsDirty = true

      if (recordPositions && config.delimiter) {
        recordChildPositions()
      } else {
        childPositions.clear()
      }

      for (const entry of delimiterNodes.values()) {
        destroyDelimiterRange(entry)
      }
      delimiterNodes.clear()
      removeTrailingDelimiter()
    }

    const rebuildDelimiterState = () => {
      visibilityStateDirty = false
      if (!config.delimiter) {
        resetDelimiterState({ recordPositions: false })
        return
      }

      resetDelimiterState()

      for (let i = 0; i < children.length; i++) {
        const child = children[i]
        const meta = ensureChildMeta(child)
        const childIsVisible = child?.internals?.isVisible !== false
        meta.isVisible = childIsVisible
        if (!childIsVisible) continue

        visibleCount++
        if (!firstVisibleChild) {
          firstVisibleChild = child
        } else {
          insertDelimiterBeforeChild(child)
        }

        lastVisibleChild = child
      }

      syncTrailingDelimiter()
    }

    const scheduleDelimiterSync = () => {
      if (!config.delimiter || pendingDelimiterSync) return

      pendingDelimiterSync = true
      queueMicrotask(() => {
        pendingDelimiterSync = false
        rebuildDelimiterState()
      })
    }

    const markStructureDirty = () => {
      positionsDirty = true
      visibilityStateDirty = true
    }

    const requestDelimiterSync = () => {
      markStructureDirty()
      scheduleDelimiterSync()
    }

    const updateDelimiters = () => requestDelimiterSync()

    const ensurePositionsBeforeUpdate = () => {
      if (visibilityStateDirty) {
        scheduleDelimiterSync()
        return false
      }

      if (positionsDirty) {
        recordChildPositions()
      }

      return true
    }

    const handleChildVisibilityChange = (child, isVisible) => {
      if (!config.delimiter) return
      if (!ensurePositionsBeforeUpdate()) return

      const meta = ensureChildMeta(child)
      if (meta.isVisible === isVisible) return

      const index = childPositions.get(child)
      if (typeof index !== 'number') {
        visibilityStateDirty = true
        scheduleDelimiterSync()
        return
      }

      if (isVisible) {
        const prevVisible = findPrevVisibleChild(index)
        const nextVisible = findNextVisibleChild(index)

        meta.isVisible = true
        visibleCount++

        if (!prevVisible) {
          firstVisibleChild = child
          removeDelimiterBeforeChild(child)
        } else if (!delimiterNodes.has(child)) {
          insertDelimiterBeforeChild(child)
        }

        if (!nextVisible) {
          lastVisibleChild = child
        } else if (!delimiterNodes.has(nextVisible)) {
          insertDelimiterBeforeChild(nextVisible)
        }
      } else {
        const prevVisible = findPrevVisibleChild(index)
        const nextVisible = findNextVisibleChild(index)

        meta.isVisible = false
        if (visibleCount > 0) visibleCount--

        if (!prevVisible) {
          firstVisibleChild = nextVisible ?? null
        }

        if (!nextVisible) {
          lastVisibleChild = prevVisible ?? null
        }

        removeDelimiterBeforeChild(child)

        if (nextVisible) {
          if (!prevVisible) {
            removeDelimiterBeforeChild(nextVisible)
          } else if (!delimiterNodes.has(nextVisible)) {
            insertDelimiterBeforeChild(nextVisible)
          }
        }
      }

      syncTrailingDelimiter()
    }

    /**
     * Create a child entity for an item using the provided transform.
     * Ensures internals.data is set and filters are applied.
     */
    const createChildEntity = (item, index) => {
      const content = transform(item, index, observer.value),
        result = renderEntity({ content, parent: entity }),
        { internals } = result

      // Set up visibility change listener to update delimiters
      if (internals) {
        internals.onVisibilityChange = isVisible => handleChildVisibilityChange(result, isVisible)
      }

      // TODO: Should we map the data to the result instead
      // of storing it on the internals object?
      internals.data = item
      internals.setParent(entity)
      applyFiltersToChild(internals)
      return result
    }

    const insertBeforeEnd = fragment => end.before(fragment)
    const insertAfterStart = fragment => start.after(fragment)

    /**
     * Render a list of items and register them as children.
     * indexOffset allows callers (e.g., lazy range) to pass the true array index.
     */
    const renderEntities = (items, render, cb, indexOffset = 0) => {
      const entities = []
      const fragment = document.createDocumentFragment()
      const pendingNodes = new Array(items.length)

      for (let i = 0, { length } = items; i < length; i++) {
        const result = createChildEntity(items[i], indexOffset + i)
        pendingNodes[i] = result.content
        result.content = null
        entities.push(result)
      }

      if (pendingNodes.length === 1) {
        fragment.append(pendingNodes[0])
      } else if (pendingNodes.length > 1) {
        fragment.append(...pendingNodes)
      }

      render(fragment)
      cb(...entities)

      if (config.delimiter) {
        requestDelimiterSync()
      }

      // Schedule per-child render events once DOM insertion completes
      queueMicrotask(() => {
        for (const entity of entities) {
          entity?.client?.emit?.('render')
        }
      })

      return entities
    }

    const resortDOM = () => children.forEach((child, index) => {
      if (index === 0) return child.internals.moveAfter(start)

      const prevChild = children[index - 1]
      child.internals.moveAfter(prevChild.internals.markers.end)
    })

    const handlers = {
      // copyWithin: (target, start, end) => {
      //   const copies = observer.value.slice(start, end).map((item, i) => {
      //     const content = transform(item, target + i)
      //     const result = renderEntity({ content, parent: entity })
      //     result.internals.data = item
      //     result.internals.setParent(entity)
      //     return result
      //   })

      //   const targetEntity = children[target]
      //   targetEntity.internals.replaceWith(...copies)
      //   targetEntity.internals.destroy()

      //   return true
      // },

      // TODO: In the future we could send back actual change operations instead of just the filter functions.
      // This would be more efficient because we wouldn't have to execute the filters twice.
      //
      // Events emitted by filtering/mutations:
      //  - 'filter.change' (start-of-filtering): { length: observer.value.length, filters: activeFilters }
      //  - 'render' (after all operations complete)
      filterChange: ({ activeFilters }) => {
        entity.client.emit('filter.change', { length: value.length, filters: activeFilters })

        const nextFilters = activeFilters?.length ? [...activeFilters] : []
        const sameLength = currentFilters?.length === nextFilters.length
        const sameRefs = sameLength && currentFilters.every((fn, idx) => fn === nextFilters[idx])

        currentFilters = nextFilters
        combinedFilterFn = currentFilters && currentFilters.length
          ? data => {
            for (let i = 0; i < currentFilters.length; i++) {
              if (!currentFilters[i](data)) return false
            }
            return true
          }
          : null

        if (!sameRefs) {
          filterVersion++
        }

        // Apply filtering to all currently mounted children
        children.forEach(({ internals }) => applyFiltersToChild(internals))

        return true
      },

      pop: () => {
        const child = children.pop()
        child.internals.destroy()
        requestDelimiterSync()
        return child
      },

      push: (...args) => {
        return renderEntities(
          args,
          insertBeforeEnd,
          (...elements) => children.push(...elements)
        )
      },

      replace: (newArray) => {
        // Keyed reconcile — active when a key function is provided
        // if (USE_KEYED_RECONCILE) {
        //   // Fast path: initial mount — no existing children yet
        //   if (children.length === 0) {
        //     if (newArray.length > 0) {
        //       renderEntities(
        //         newArray,
        //         insertBeforeEnd,
        //         (...elements) => children.push(...elements)
        //       )

        //     }
        //     return true
        //   }
        //   // Map existing children by key
        //   const htmlCache = new Map(),
        //         tokenListCache = new Map()

        //   for (let i = 0; i < children.length; i++) {
        //     const child = children[i]
        //     try {
        //       const k = keyFn(child.internals.data, i)
        //       oldByKey.set(k, child)
        //     } catch {}
        //   }

        //   const newChildren = []

        //   // Build new order, reusing where possible
        //   for (let i = 0; i < newArray.length; i++) {
        //     const item = newArray[i]
        //     let child = null
        //     if (oldByKey.size) {
        //       try {
        //         const k = keyFn(item, i)
        //         const existing = oldByKey.get(k)
        //         if (existing && !used.has(existing)) {
        //           child = existing
        //           used.add(existing)
        //           // Update data and re-apply filters
        //           child.internals.data = item
        //           applyFiltersToChild(child.internals)
        //         }
        //       } catch {}
        //     }

        //     if (!child) {
        //       // Create new child entity at the appropriate index
        //       child = createChildEntity(item, i)
        //       child.__isNew = true
        //     }

        //     newChildren.push(child)
        //   }

        //   // Destroy any old children not reused
        //   for (let i = 0; i < children.length; i++) {
        //     const c = children[i]
        //     if (!used.has(c) && !newChildren.includes(c)) {
        //       c.internals.destroy()
        //     }
        //   }

        //   // Reorder DOM to match newChildren deterministically
        //   let anchorEnd = start
        //   for (let i = 0; i < newChildren.length; i++) {
        //     const child = newChildren[i]
        //     if (child.__isNew && child.content) {
        //       // Insert new content after current anchor
        //       const frag = document.createDocumentFragment()
        //       frag.append(child.content)
        //       child.content = null
        //       anchorEnd.after(frag)
        //     } else {
        //       // Move existing child range after current anchor
        //       child.internals.moveAfter(anchorEnd)
        //     }
        //     // Advance anchor to this child's end marker
        //     anchorEnd = child.internals.markers.end
        //     // Cleanup marker
        //     if (child.__isNew) delete child.__isNew
        //   }

        //   // Replace children array
        //   children.length = 0
        //   children.push(...newChildren)
        //   return true
        // }

        // Fallback: destroy and rebuild

        children.forEach(({ internals }) => internals.destroy())
        children.length = 0

        newArray.length > 0 && renderEntities(
          newArray,
          fragment => end.before(fragment),
          (...elements) => children.push(...elements)
        )

        return true
      },

      reverse: () => {
        children.reverse()
        resortDOM()
        requestDelimiterSync()
        return true
      },

      shift: () => {
        const child = children.shift()
        child.internals.destroy()
        requestDelimiterSync()
        return child
      },

      sort: compareFn => {
        children.sort(({ internals: { data: a } }, { internals: { data: b } }) => (
          compareFn ? compareFn(a, b) : (a < b ? -1 : a > b ? 1 : 0)
        ))

        resortDOM()
        requestDelimiterSync()
        return true
      },

      splice: (startIndex, deleteCount, ...newItems) => {
        // TODO: Can we batch delete these by wrapping a range around the markers?
        // NOTE: That may make it trickier to cleanup the individual children.
        if (deleteCount > 0) {
          const removedElements = children.splice(startIndex, deleteCount)
          removedElements.forEach(element => element.internals.destroy())
        }
        if (newItems.length > 0) {
          let items = newItems

          return renderEntities(items, fragment => {
            const nextElement = children[startIndex]
            if (nextElement?.internals?.insertBefore) {
              nextElement.internals.insertBefore(fragment)
            } else {
              end.before(fragment)
            }
          }, (...elements) => children.splice(startIndex, 0, ...elements))
        } else if (deleteCount > 0) {
          requestDelimiterSync()
        }
      },

      unshift: (...args) => {
        // Shift existing delimiter indices up by the number of new items
        return renderEntities(
          args,
          insertAfterStart,
          (...elements) => children.unshift(...elements)
        )
      }
    }

    // (Virtualization removed)

    // rAF coalescer with latest-wins semantics
    let latestSeq = 0
    let pendingChange = null
    let queuedEarlyChange = null
    let rafId = 0
    let ready = false

    const markInitialRenderComplete = () => {
      if (ready) return
      requestAnimationFrame(() => {
        ready = true
        if (queuedEarlyChange) {
          pendingChange = queuedEarlyChange
          queuedEarlyChange = null
          if (!rafId) rafId = requestAnimationFrame(flush)
        }
      })
    }

    const flush = () => {
      rafId = 0
      const change = pendingChange
      pendingChange = null
      if (!change) return

      const { operations: incoming = [], seq = 0 } = change
      if (seq < latestSeq) return
      latestSeq = seq

      let operations = incoming

      if (!initialized) {
        initialized = true

        operations = operations.filter(op => {
          if (op.method === 'replace' && op.newLength === baselineLength) return false
          if (op.method === 'push' && op.newLength <= baselineLength) return false
          if (op.method === 'unshift' && op.newLength <= baselineLength) return false
          return true
        })

        if (operations.length === 0) {
          entity.client.emit('render')
          return
        }
      }

      for (const { method, args } of operations) {
        handlers[method]?.(...args)
      }

      // After applying ops, emit render
      entity.client.emit('render')
    }

    async function handleArrayChanges(event) {
      const { detail = {} } = event || {}
      const { operations = [], seq = 0 } = detail
      if (seq < latestSeq) return
      if (!ready) {
        // Queue the latest early change; we'll process after initial mount
        queuedEarlyChange = { operations, seq }
        return
      }
      pendingChange = { operations, seq }
      if (!rafId) rafId = requestAnimationFrame(flush)
    }

    // Init: subscribe-first, render current array
    fragment.append(end)
    entity.content = fragment
    fragment = null
    observer.on('change', handleArrayChanges)

    const runChunkedInitialRender = items => {
      if (!items.length) return markInitialRenderComplete()

      let cursor = 0
      const total = items.length

      const processChunk = () => {
        if (cursor >= total) return markInitialRenderComplete()

        const chunkEnd = Math.min(cursor + chunkSize, total)
        while (cursor < chunkEnd) {
          handlers.push(items[cursor])
          cursor++
        }

        if (cursor < total) {
          scheduleChunkStep(processChunk)
        } else {
          markInitialRenderComplete()
        }
      }

      processChunk()
    }

    const initialItems = [...value]

    if (shouldChunkInitialRender && initialItems.length > chunkSize) {
      runChunkedInitialRender(initialItems)
    } else {
      // Build initial DOM via handlers (same path as updates)
      handlers.replace(initialItems)
      markInitialRenderComplete()
    }

    entity.client.on('destroy', () => {
      observer.off('change', handleArrayChanges)

      for (const { internals } of children) {
        internals.destroy()
      }

      children.length = 0

      // No batching artifacts to clean up
    })

    return entity
  }, { install: false })

  return entity
}

export function renderAuthorUIComponent(entity, { spec }) {
  const { internals } = entity,
    { make } = spec

  const { render, api } = make()

  internals.renderContent(({ start, end }) => {
    const result = renderEntity({
      content: render(),
      parent: entity
    }), { content } = result

    scheduler.postTask(() => {
      content.before(start)
      content.after(end)
    })

    entity.content = content
    result.content = null
    return result
  })

  Object.defineProperty(entity.client, 'api', {
    get: () => api
  })

  console.log(entity)


  return entity
}

export function renderAuthorUIElementClient(entity, { spec: { config, content } }) {
  const { element } = entity.client
  entity.config = config

  entity.internals.renderContent(({ start, end }) => {
    const result = renderEntity({
      content,
      parent: entity
    })

    scheduler.postTask(() => {
      element.before(start)
      element.after(end)
    })

    element.replaceChildren(result.content)
    result.content = null
    return result
  })
  entity.content = element
  installTooltipForEntity(entity)
  return entity
}

export function renderAuthorUIFallbackController(entity, { spec: { fallback, promise }, parent }) {
  // TODO: If global default fallback exists, use it here
  const placeholder = renderEntity({ content: fallback ?? '', parent: entity }),
    { internals } = entity

  internals.renderContent(({ start, end }) => {
    const fragment = document.createDocumentFragment()
    fragment.append(start, placeholder.content, end)
    entity.content = fragment
    return placeholder
  })

  promise.then(content => {
    const result = renderEntity({
      content: content[Symbol.toStringTag] === 'Module' ? content.default : content,
      parent: entity
    })

    internals.replaceContent(result.content)
    internals.replaceChild(entity, placeholder, result)
    result.content = null
  })

  return entity
}

export function renderAuthorUISignalBinding(binding, { signal, parent }) {
  let currentEntity = renderEntity({
    content: signal.value,
    parent: binding
  })

  binding.internals.renderContent(({ start, end }) => {
    const fragment = document.createDocumentFragment()
    fragment.append(start, currentEntity.content, end)
    currentEntity.content = null
    binding.content = fragment
    return currentEntity
  })

  // Set up visibility propagation from child to binding
  const updateVisibility = () => {
    const childVisible = currentEntity.internals?.isVisible ?? true
    if (binding.internals.setVisibility) {
      binding.internals.setVisibility(childVisible)
    }
  }

  if (currentEntity.internals) {
    currentEntity.internals.onVisibilityChange = updateVisibility
  }
  updateVisibility()

  const listener = ({ target: { previousValue, value } }) => {
    const previousType = getType(previousValue),
      newType = getType(value)

    if (previousType === newType && getType(value, true) === 'Primitive') {
      currentEntity.client.value = String(value)
      // Text node value changed, recalculate visibility
      const text = currentEntity.client.node?.textContent ?? ''
      const isVisible = text.trim() !== '' && text !== 'null' && text !== 'undefined' && text !== 'false'
      // Text nodes don't have setVisibility, check before calling
      const oldVisibility = currentEntity.internals.isVisible
      currentEntity.internals.isVisible = isVisible
      if (oldVisibility !== isVisible && currentEntity.internals.onVisibilityChange) {
        currentEntity.internals.onVisibilityChange(isVisible)
      }
      return
    }

    const newEntity = renderEntity({ content: value, parent: binding })
    binding.internals.replaceChild(binding, currentEntity, newEntity)

    const currentNode = currentEntity.client?.node,
      canReuseTextNode = currentNode?.nodeType === Node.TEXT_NODE

    if (previousType !== newType && previousType === 'string' && canReuseTextNode) {
      currentNode.replaceWith(newEntity.content)
    } else {
      binding.internals.replaceContent(newEntity.content)
    }

    newEntity.content = null
    // Set up visibility tracking for new entity
    if (newEntity.internals) {
      newEntity.internals.onVisibilityChange = updateVisibility
    }
    currentEntity = newEntity
    updateVisibility()
    newEntity.client.emit?.('render')
  }

  signal.on('change', listener)
  binding.client.on('destroy', () => signal.off('change', listener))

  return binding
}

export function renderAuthorUITextNodeClient(entity) {
  entity.content = entity.client.node
  const { internals } = entity

  // Calculate initial visibility (text nodes don't have RendererInternals, so manually set)
  const text = entity.client.node.textContent ?? ''
  const isVisible = text.trim() !== '' && text !== 'null' && text !== 'undefined' && text !== 'false'

  // Text nodes don't have setVisibility, so set the flag directly
  internals.isVisible = isVisible

  return entity
}

export function renderEntity({ content, parent, ...rest }) {
  const type = getType(content, true)
  const entity = createEntityByType(type, content, { parent, ...rest })
  return entity
}

function createEntityByType(type, content, { parent, ...rest }) {
  switch (type) {
    case 'Primitive': return renderAuthorUITextNodeClient(createAuthorUITextNodeClient(content))
    case 'HTMLTemplateSpec': return renderHTMLTemplate(createAuthorUIHTMLTemplateInstance(), { template: content, parent, ...rest })
    case 'AuthorUIElementSpec': return renderAuthorUIElementClient(createAuthorUIElementEntity(content), { spec: content, parent, ...rest })
    case 'AuthorUISignal':
    case 'AuthorUIDerivedSignal': return renderAuthorUISignalBinding(createAuthorUISignalBinding(content), { signal: content, parent, ...rest })
    case 'AuthorUIArrayMappingSpec': return renderAuthorUIArrayMapping(createAuthorUIArrayMapping(content), { spec: content, parent, ...rest })
    case 'AuthorUIFallbackControllerSpec': return renderAuthorUIFallbackController(createAuthorUIFallbackController(content), { spec: content, parent, ...rest })

    case 'AuthorUIComponentSpec': return renderAuthorUIComponent(createAuthorUIComponent(content), { spec: content, parent, ...rest })

    case 'Promise':
      const spec = new AuthorUIFallbackControllerSpec({ promise: content })
      return renderAuthorUIFallbackController(createAuthorUIFallbackController(spec), { spec, parent, ...rest })

    case 'AuthorUIRootElementClient': throw new Error(`Cannot call render() inside a template.`)
    default: throw new Error(`Unknown content type: ${type}`)
  }
}

export function renderHTMLTemplate(entity, { template: { strings, values }, parent, ...rest }) {
  let template = htmlCache.get(strings)
  !template && htmlCache.set(strings, template = new HTMLTemplate(strings))

  entity.internals.renderContent(({ start, end }) => {
    const fragment = document.createDocumentFragment(),
      content = template.render({ parent: entity, values, ...rest })

    fragment.append(start, content, end)
    entity.content = fragment

    return entity
  }, { install: false })

  return entity
}

export function renderTokenList({ strings, values }, listen) {
  let tokenList = tokenListCache.get(strings)
  !tokenList && tokenListCache.set(strings, tokenList = new TokenList(strings))
  return tokenList.render(values, listen)
}

function installTooltipForEntity(entity) {
  const tooltipConfig = entity?.config?.tooltip
  const host = entity?.client?.element

  if (!host || typeof document === 'undefined') return

  // Ensure only one tooltip per host
  const previousCleanup = host.__authoruiTooltipCleanup
  previousCleanup?.()

  if (!tooltipConfig) return

  const options = normalizeTooltipOptions(tooltipConfig)
  if (!options) return

  const debugChannel = typeof window !== 'undefined' ? window.__AUTHORUI_DEBUG_TOOLTIPS__ : undefined

  const tooltipState = createTooltipState({ entity, host, options, debugChannel })
  host.__authoruiTooltipCleanup = tooltipState.cleanup

  entity.client.on('destroy', () => tooltipState.cleanup())
}

function normalizeTooltipOptions(input) {
  if (input == null) return null

  const config = typeof input === 'object' && !Array.isArray(input)
    ? input
    : { content: input }

  const { action, actions, position, offset, mode, className, classes, content, delay, variant, enabled } = config

  const resolvedContent = typeof content === 'function' ? content : content ?? config.body
  if (resolvedContent == null) return null

  const resolvedActions = normalizeTooltipActions(actions ?? action)
  if (!resolvedActions.length) return null

  return {
    actions: resolvedActions,
    position: normalizeTooltipPosition(position),
    offset: Number.isFinite(offset) ? Math.max(0, offset) : 8,
    mode: typeof mode === 'string' ? mode : typeof variant === 'string' ? variant : 'auto',
    classNames: normalizeClassList(className ?? classes),
    enabled: enabled ?? true,
    content: resolvedContent,
    hoverDelay: Number.isFinite(delay) ? Math.max(0, delay) : 120
  }
}

function isTooltipSignal(value) {
  const type = getType(value)
  return type === 'AuthorUISignal' || type === 'AuthorUIDerivedSignal'
}

function resolveTooltipEnabled(value) {
  let current = value

  while (isTooltipSignal(current)) {
    current = current.value
  }

  return current !== false
}

function normalizeTooltipActions(value) {
  if (!value) return ['hover', 'focus']
  const list = Array.isArray(value) ? value : String(value).split(/[\s,]+/)
  const normalized = list
    .map(token => String(token).trim().toLowerCase())
    .filter(token => ['hover', 'focus', 'click'].includes(token))
  return normalized.length ? Array.from(new Set(normalized)) : ['hover', 'focus']
}

function normalizeTooltipPosition(value) {
  if (!value) return { side: 'top', align: 'center' }

  if (typeof value === 'object' && value.side) {
    return {
      side: normalizeSide(value.side),
      align: normalizeAlign(value.align, normalizeSide(value.side))
    }
  }

  const tokens = String(value).trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (!tokens.length) return { side: 'top', align: 'center' }

  const side = normalizeSide(tokens[0])
  const align = normalizeAlign(tokens[1], side)
  return { side, align }
}

function normalizeSide(side) {
  switch (side) {
    case 'bottom':
    case 'left':
    case 'right':
    case 'center':
      return side
    default:
      return 'top'
  }
}

function normalizeAlign(align, side) {
  const fallback = 'center'
  if (!align) return fallback

  const map = {
    start: 'start',
    end: 'end',
    left: side === 'left' || side === 'right' ? 'start' : 'start',
    right: side === 'left' || side === 'right' ? 'end' : 'end',
    top: 'start',
    bottom: 'end',
    center: 'center',
    middle: 'center'
  }

  return map[align] || fallback
}

function normalizeClassList(value) {
  if (!value) return []
  if (Array.isArray(value)) {
    return value.map(v => String(v).trim()).filter(Boolean)
  }
  return String(value).split(/\s+/).map(v => v.trim()).filter(Boolean)
}

function createTooltipState({ entity, host, options, debugChannel }) {
  const popover = document.createElement('div')
  popover.dataset.authoruiTooltip = 'true'
  popover.setAttribute('popover', options.mode || 'auto')
  popover.setAttribute('role', 'tooltip')
  popover.classList.add('authorui-tooltip')
  options.classNames.forEach(cls => popover.classList.add(cls))
  Object.assign(popover.style, {
    position: 'fixed',
    inset: 'auto',
    zIndex: 2147483643,
    pointerEvents: 'auto',
    maxWidth: '320px'
  })

  const tooltipId = `authorui-tooltip-${crypto?.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2)}`
  popover.id = tooltipId

  const debugRecord = debugChannel
    ? {
        id: debugChannel.nextId = (debugChannel.nextId ?? 0) + 1,
        createdAt: performance?.now?.() ?? Date.now()
      }
    : null

  const emitDebug = (event, detail = {}) => {
    if (!debugChannel || !debugRecord) return
    const handler = debugChannel[event]
    typeof handler === 'function' && handler({
      id: debugRecord.id,
      host,
      popover,
      ...detail
    })
  }

  const incrementDebugCounter = key => {
    if (!debugChannel) return
    debugChannel[key] = (debugChannel[key] ?? 0) + 1
  }

  if (debugChannel && debugRecord) {
    debugChannel.active = (debugChannel.active ?? 0) + 1
    debugChannel.created = (debugChannel.created ?? 0) + 1
    emitDebug('onInstall', { createdAt: debugRecord.createdAt })
  }

  const describedBy = new Set((host.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean))
  describedBy.add(tooltipId)
  host.setAttribute('aria-describedby', Array.from(describedBy).join(' '))

  const contentResult = renderTooltipContentEntity(entity, options.content)
  if (contentResult?.node) {
    popover.appendChild(contentResult.node)
  }

  document.body.appendChild(popover)
  popover.hidden = true

  let isOpen = false
  let destroyed = false
  let hideTimer = null
  let isEnabled = resolveTooltipEnabled(options.enabled)

  const disposers = []
  const globalDisposers = []
  const addListener = (target, type, handler, opts) => {
    target.addEventListener(type, handler, opts)
    const disposer = () => target.removeEventListener(type, handler, opts)
    disposers.push(disposer)
    return disposer
  }
  const addGlobalListener = (target, type, handler, opts) => {
    target.addEventListener(type, handler, opts)
    const disposer = () => target.removeEventListener(type, handler, opts)
    globalDisposers.push(disposer)
    return disposer
  }

  const cancelHideTimer = () => {
    if (hideTimer) {
      clearTimeout(hideTimer)
      hideTimer = null
    }
  }

  const scheduleHide = () => {
    cancelHideTimer()
    hideTimer = setTimeout(hideTooltip, options.hoverDelay)
  }

  const reposition = () => {
    if (!isOpen || destroyed) return
    positionTooltipPopover(popover, host, options.position, options.offset)
  }

  const handleEscapeKey = evt => {
    if (evt.key === 'Escape') hideTooltip()
  }

  const handleOutsideClick = evt => {
    if (host.contains(evt.target) || popover.contains(evt.target)) return
    hideTooltip()
  }

  const syncEnabledState = () => {
    isEnabled = resolveTooltipEnabled(options.enabled)
    host.dataset.authoruiTooltipEnabled = isEnabled ? 'true' : 'false'

    if (!isEnabled && isOpen) {
      hideTooltip()
    }
  }

  if (isTooltipSignal(options.enabled)) {
    const handleEnabledChange = () => syncEnabledState()
    options.enabled.on('change', handleEnabledChange)
    disposers.push(() => options.enabled.off?.('change', handleEnabledChange))
  }

  syncEnabledState()

  let globalsAttached = false
  const attachGlobalListeners = () => {
    if (globalsAttached) return
    globalsAttached = true
    addGlobalListener(window, 'scroll', reposition, true)
    addGlobalListener(window, 'resize', reposition)
    addGlobalListener(document, 'keydown', handleEscapeKey, true)
    addGlobalListener(document, 'pointerdown', handleOutsideClick, true)
    host.dataset.authoruiTooltipGlobals = 'attached'
    incrementDebugCounter('globalAttachCount')
    emitDebug('onAttachGlobals', { globalListeners: globalDisposers.length })
  }

  const removeGlobalListeners = () => {
    if (!globalsAttached) return
    globalsAttached = false
    while (globalDisposers.length) {
      const dispose = globalDisposers.pop()
      dispose?.()
    }
    delete host.dataset.authoruiTooltipGlobals
    incrementDebugCounter('globalRemoveCount')
    emitDebug('onRemoveGlobals', {})
  }

  const openPopover = () => {
    if (destroyed || isOpen || !isEnabled || host.matches?.(':disabled, [aria-disabled="true"]')) return
    popover.hidden = false
    if (typeof popover.showPopover === 'function') {
      popover.showPopover()
    } else {
      popover.dataset.open = 'true'
    }
    positionTooltipPopover(popover, host, options.position, options.offset)
    isOpen = true
    popover.dataset.open = 'true'
    attachGlobalListeners()
    emitDebug('onOpen', {})
  }

  const hideTooltip = () => {
    cancelHideTimer()
    if (isOpen) {
      if (typeof popover.hidePopover === 'function') {
        popover.hidePopover()
      }
      popover.dataset.open = 'false'
      popover.hidden = true
      isOpen = false
      emitDebug('onClose', {})
    }
    removeGlobalListeners()
  }

  addListener(popover, 'toggle', evt => {
    if (destroyed) return

    if (evt.newState === 'open') {
      isOpen = true
      popover.dataset.open = 'true'
      attachGlobalListeners()
      reposition()
      return
    }

    isOpen = false
    popover.dataset.open = 'false'
    popover.hidden = true
    removeGlobalListeners()
  })

  if (options.actions.includes('hover')) {
    const handleHostEnter = () => {
      cancelHideTimer()
      openPopover()
    }

    addListener(host, 'pointerenter', handleHostEnter)
    addListener(host, 'pointerleave', scheduleHide)
    addListener(host, 'mouseenter', handleHostEnter)
    addListener(host, 'mouseleave', scheduleHide)

    addListener(popover, 'pointerenter', cancelHideTimer)
    addListener(popover, 'pointerleave', scheduleHide)
    addListener(popover, 'mouseenter', cancelHideTimer)
    addListener(popover, 'mouseleave', scheduleHide)
  }

  if (options.actions.includes('focus')) {
    addListener(host, 'focusin', openPopover)
    addListener(host, 'focusout', hideTooltip)
  }

  if (options.actions.includes('click')) {
    addListener(host, 'click', evt => {
      evt.preventDefault()
      evt.stopPropagation()
      if (isOpen) {
        hideTooltip()
      } else {
        openPopover()
      }
    })
  }

  if (debugRecord) {
    host.dataset.authoruiTooltipInstance = `${debugRecord.id}`
    popover.dataset.authoruiTooltipInstance = `${debugRecord.id}`
  }

  const cleanup = () => {
    if (destroyed) return
    destroyed = true
    cancelHideTimer()
    hideTooltip()
    while (disposers.length) {
      const dispose = disposers.pop()
      dispose?.()
    }
    describedBy.delete(tooltipId)
    if (describedBy.size === 0) {
      host.removeAttribute('aria-describedby')
    } else {
      host.setAttribute('aria-describedby', Array.from(describedBy).join(' '))
    }

    if (debugChannel && debugRecord) {
      debugChannel.active = Math.max(0, (debugChannel.active ?? 1) - 1)
      debugChannel.cleaned = (debugChannel.cleaned ?? 0) + 1
      debugChannel.lastCleanup = performance?.now?.() ?? Date.now()
      emitDebug('onCleanup', { cleanedAt: debugChannel.lastCleanup })
    }

    if (debugRecord) {
      delete host.dataset.authoruiTooltipInstance
    }

    delete host.dataset.authoruiTooltipEnabled

    contentResult?.entity?.internals?.destroy?.()
    popover.remove()
    delete host.__authoruiTooltipCleanup
  }

  return {
    popover,
    cleanup,
    show: openPopover,
    hide: hideTooltip
  }
}

function renderTooltipContentEntity(parentEntity, definition) {
  const value = typeof definition === 'function'
    ? definition(parentEntity.client, parentEntity)
    : definition

  if (value == null) return null

  try {
    const child = renderEntity({ content: value, parent: parentEntity })
    parentEntity.internals.appendChild?.(child)
    child.internals.setParent?.(parentEntity)
    const node = child.content
    child.content = null
    return { entity: child, node }
  } catch (error) {
    console.error('AuthorUI tooltip failed to render content:', error)
    return null
  }
}

function positionTooltipPopover(popover, anchor, { side, align }, offset) {
  if (!anchor?.isConnected) return
  const anchorRect = anchor.getBoundingClientRect()
  popover.style.left = '0px'
  popover.style.top = '0px'
  popover.style.maxWidth = popover.style.maxWidth || '320px'

  const tooltipRect = popover.getBoundingClientRect()
  const gap = offset ?? 8

  let top = anchorRect.top - tooltipRect.height - gap
  let left = anchorRect.left + (anchorRect.width - tooltipRect.width) / 2

  switch (side) {
    case 'bottom':
      top = anchorRect.bottom + gap
      break
    case 'left':
      left = anchorRect.left - tooltipRect.width - gap
      top = anchorRect.top + (anchorRect.height - tooltipRect.height) / 2
      break
    case 'right':
      left = anchorRect.right + gap
      top = anchorRect.top + (anchorRect.height - tooltipRect.height) / 2
      break
    case 'center':
      top = anchorRect.top + (anchorRect.height - tooltipRect.height) / 2
      break
  }

  if (side === 'top' || side === 'bottom' || side === 'center') {
    if (align === 'start') left = anchorRect.left
    if (align === 'end') left = anchorRect.right - tooltipRect.width
  } else {
    if (align === 'start') top = anchorRect.top
    if (align === 'end') top = anchorRect.bottom - tooltipRect.height
  }

  const clampValue = (value, min, max) => Math.min(Math.max(value, min), max)
  const maxLeft = window.innerWidth - tooltipRect.width - 8
  const maxTop = window.innerHeight - tooltipRect.height - 8

  left = clampValue(left, 8, Math.max(8, maxLeft))
  top = clampValue(top, 8, Math.max(8, maxTop))

  popover.style.left = `${Math.round(left)}px`
  popover.style.top = `${Math.round(top)}px`
}
