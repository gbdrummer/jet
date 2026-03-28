const filterSets = new WeakMap(),
      updateTriggers = new WeakMap(),
      operationTrackers = new WeakMap(),
      collectionFilters = new WeakMap(),
      pendingUpdates = new WeakMap()

// Export functions directly for cleaner API
export function setupFiltering (instance, triggerUpdate, trackOperation, collectionFilterFn) {
  updateTriggers.set(instance, triggerUpdate)
  operationTrackers.set(instance, trackOperation)
  collectionFilterFn && collectionFilters.set(instance, collectionFilterFn)
}

export function getFilter (instance) {
  return collectionFilters.get(instance)
}

/**
 * Filtering mixin for observable collections
 * Provides composable filtering functionality for arrays, objects, maps, sets, etc.
 */
export function withFiltering (superclass) {
  return class AuthorUIFilteringManager extends superclass {
    constructor(...args) {
      super(...args)
      
      // Set up private filtering state
      filterSets.set(this, new Set())
      
      // Default update trigger (will be overridden by setupCommunication if needed)
      updateTriggers.set(this, () => {
        if (typeof this.scheduleUpdate === 'function') {
          this.scheduleUpdate()
        }
      })
      
      // Default collection filter (will be overridden by setupCommunication if observer provides one)
      collectionFilters.set(this, collection => this.#applyFiltersToCollection(collection))
      
      // Initialize batching state
      pendingUpdates.set(this, false)
    }
    
    // Smart batching: immediate update for single operations, batched for multiple
    #smartFilterUpdate() {
      if (pendingUpdates.get(this)) {
        // Already pending - this is a batch scenario, let the existing microtask handle it
        return
      }
      
      // Mark as pending and check if more operations come in quickly
      pendingUpdates.set(this, true)
      
      // Use a very short timeout to detect rapid successive operations
      setTimeout(() => {
        if (pendingUpdates.get(this)) {
          pendingUpdates.set(this, false)
          const triggerUpdate = updateTriggers.get(this)
          triggerUpdate()
        }
      }, 0) // Immediate timeout - batches only if multiple ops in same event loop
    }
    
    applyFilter (filterFn) {
      if (typeof filterFn !== 'function') {
        throw new Error('Filter must be a function')
      }
      
      const filters = filterSets.get(this)
      filters.add(filterFn)
      
      // Track the filter operation via WeakMap
      const trackOperation = operationTrackers.get(this)
      trackOperation?.('applyFilter', [filterFn])
      
      // Use smart batching - immediate for single ops, batched for multiple
      this.#smartFilterUpdate()
      
      return this
    }
    
    removeFilter (filterFn) {
      const filters = filterSets.get(this)
      const removed = filters.delete(filterFn)
      
      if (removed) {
        // Track the filter operation via WeakMap
        const trackOperation = operationTrackers.get(this)
        trackOperation?.('removeFilter', [filterFn])
        
        // Use smart batching - immediate for single ops, batched for multiple
        this.#smartFilterUpdate()
      }
      
      return this
    }
    
    removeAllFilters () {
      const filters = filterSets.get(this)
      
      if (filters.size > 0) {
        filters.clear()
        operationTrackers.get(this)?.('removeAllFilters', [])
        
        // Use smart batching - immediate for single ops, batched for multiple
        this.#smartFilterUpdate()
      }
      
      return this
    }
    
    get activeFilters () {
      return filterSets.get(this) || new Set
    }
    
    passesAllFilters (item) {
      const filters = filterSets.get(this)
      
      if (!filters || filters.size === 0) {
        return true
      }
      
      for (const filterFn of filters) {
        if (!filterFn(item)) {
          return false
        }
      }
      
      return true
    }
    
    #applyFiltersToCollection (collection) {
      const filters = filterSets.get(this)
      
      if (!filters || filters.size === 0) return collection
      
      if (Array.isArray(collection)) {
        return collection.filter(item => this.passesAllFilters(item))
      }
      
      return collection
    }
  }
}