import AuthorUIChangeManager from './AuthorUIChangeManager.js'
import AuthorUIFilter from './AuthorUIFilterClient.js'
import { createWeakRefRegistry } from './AuthorUIWeakRefManager.js'

export default class AuthorUIFilterableCollection extends AuthorUIChangeManager {
  #activeFilters = createWeakRefRegistry()
  #isFiltered = false

  constructor(initialValue, config = {}, methods = {}, internalOptions = {}) {
    super(initialValue, config, methods, internalOptions)
  }

  addFilter(filterOrFn, config = {}) {
    // Handle both filter objects and functions
    const filter = filterOrFn?.client instanceof AuthorUIFilter 
      ? filterOrFn 
      : this.#createFilterFromFunction(filterOrFn, config)
    
    this.#activeFilters.register(filter, {
      filter,
      filterId: filter.internals.id
    })
    
    this.#isFiltered = true
    this.#recomputeFiltered()
    return filter
  }

  removeFilter(filterOrName) {
    let targetId
    
    if (typeof filterOrName === 'string') {
      // Remove by name - find filter with matching name
      for (const entry of this.#activeFilters.getEntries()) {
        if (entry.filter.client.name === filterOrName) {
          targetId = entry.id
          break
        }
      }
    } else if (filterOrName?.internals?.id) {
      // Remove by filter object - find entry with matching filter ID
      for (const entry of this.#activeFilters.getEntries()) {
        if (entry.filterId === filterOrName.internals.id) {
          targetId = entry.id
          break
        }
      }
    }
    
    if (targetId && this.#activeFilters.remove(targetId)) {
      this.#isFiltered = this.#activeFilters.size > 0
      this.#recomputeFiltered()
      return true
    }
    
    return false
  }

  removeAllFilters() {
    this.#activeFilters.clear()
    this.#isFiltered = false
    this.#recomputeFiltered()
  }

  #createFilterFromFunction(filterFn, config) {
    // Create filter directly to avoid circular imports
    // This will be handled by the calling code that has access to createFilter
    throw new Error('Filter functions should be converted to filter objects before calling addFilter')
  }

  #cleanupDeadFilters() {
    this.#activeFilters.cleanupDead()
  }

  #recomputeFiltered() {
    // Clean up any dead filter references first
    this.#cleanupDeadFilters()
    
    if (!this.#isFiltered) {
      // No filters active - use original data
      this.#updateFilteredData(this.#getOriginalData())
      return
    }
    
    // Apply all active filters
    const originalData = this.#getOriginalData()
    const activeFilters = this.#activeFilters.getEntries()
      .map(entry => entry.ref.deref()?.filter || entry.filter)
      .filter(Boolean)
    
    const filteredData = this.#applyFilters(originalData, activeFilters)
    this.#updateFilteredData(filteredData)
  }

  // Abstract methods - subclasses must implement
  #getOriginalData() {
    throw new Error('Subclasses must implement #getOriginalData()')
  }

  #applyFilters(data, filters) {
    throw new Error('Subclasses must implement #applyFilters(data, filters)')
  }

  #updateFilteredData(filteredData) {
    throw new Error('Subclasses must implement #updateFilteredData(filteredData)')
  }
}
