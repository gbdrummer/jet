/**
 * Smart debounce utility for AuthorUI framework
 * Provides intelligent debouncing with automatic performance optimization
 */

const debounceTimers = new WeakMap()

/**
 * Creates a debounced version of a function
 * @param {Function} fn - Function to debounce
 * @param {number} delay - Delay in milliseconds (default: 300)
 * @param {Object} options - Additional options
 * @param {boolean} options.leading - Execute on leading edge (default: false)
 * @param {boolean} options.trailing - Execute on trailing edge (default: true)
 * @returns {Function} Debounced function
 */
export function debounce(fn, delay = 300, options = {}) {
  const { leading = false, trailing = true } = options
  let timeoutId = null
  let lastCallTime = 0
  let leadingExecuted = false

  const debounced = function(...args) {
    const now = Date.now()
    const timeSinceLastCall = now - lastCallTime
    lastCallTime = now

    // Clear existing timeout
    if (timeoutId) {
      clearTimeout(timeoutId)
      timeoutId = null
    }

    // Leading edge execution
    if (leading && !leadingExecuted) {
      leadingExecuted = true
      fn.apply(this, args)
      
      // Reset leading flag after delay
      timeoutId = setTimeout(() => {
        leadingExecuted = false
        timeoutId = null
      }, delay)
      
      return
    }

    // Trailing edge execution
    if (trailing) {
      timeoutId = setTimeout(() => {
        leadingExecuted = false
        timeoutId = null
        fn.apply(this, args)
      }, delay)
    }
  }

  // Add utility methods
  debounced.cancel = () => {
    if (timeoutId) {
      clearTimeout(timeoutId)
      timeoutId = null
    }
    leadingExecuted = false
  }

  debounced.flush = function(...args) {
    if (timeoutId) {
      clearTimeout(timeoutId)
      timeoutId = null
      leadingExecuted = false
      fn.apply(this, args)
    }
  }

  debounced.pending = () => timeoutId !== null

  return debounced
}

/**
 * Smart debounce that automatically adjusts delay based on data size
 * @param {Function} fn - Function to debounce
 * @param {Object|Array} dataSource - Data source to analyze for size
 * @param {Object} options - Debounce options
 * @returns {Function} Smart debounced function
 */
export function smartDebounce(fn, dataSource, options = {}) {
  const getDataSize = () => {
    if (!dataSource) return 0
    if (Array.isArray(dataSource)) return dataSource.length
    if (dataSource.value && Array.isArray(dataSource.value)) return dataSource.value.length
    if (typeof dataSource.size === 'number') return dataSource.size
    if (typeof dataSource.length === 'number') return dataSource.length
    return Object.keys(dataSource).length
  }

  const getSmartDelay = () => {
    const size = getDataSize()
    
    // Smart delay calculation based on data size
    if (size < 100) return 0        // No debounce for small datasets
    if (size < 500) return 100      // Light debounce for medium datasets  
    if (size < 1000) return 200     // Medium debounce for larger datasets
    if (size < 5000) return 300     // Standard debounce for large datasets
    return 500                      // Heavy debounce for very large datasets
  }

  let currentDebounced = null
  let lastSize = -1

  const smartDebounced = function(...args) {
    const currentSize = getDataSize()
    
    // Recreate debounced function if data size changed significantly
    if (currentSize !== lastSize) {
      const newDelay = getSmartDelay()
      
      // Cancel previous debounced function
      if (currentDebounced && currentDebounced.cancel) {
        currentDebounced.cancel()
      }
      
      // Create new debounced function with smart delay
      currentDebounced = debounce(fn, newDelay, options)
      lastSize = currentSize
    }

    // Execute the current debounced function
    return currentDebounced.apply(this, args)
  }

  // Proxy utility methods
  smartDebounced.cancel = () => currentDebounced?.cancel?.()
  smartDebounced.flush = (...args) => currentDebounced?.flush?.(...args)
  smartDebounced.pending = () => currentDebounced?.pending?.() || false
  smartDebounced.getDelay = getSmartDelay

  return smartDebounced
}

/**
 * Creates a debounced filter function for observable arrays
 * @param {AuthorUIArrayObserver} observer - Array observer to filter
 * @param {number|Object} delayOrOptions - Delay in ms or options object
 * @returns {Function} Debounced filter function
 */
export function debouncedFilter(observer, delayOrOptions = {}) {
  const options = typeof delayOrOptions === 'number' 
    ? { delay: delayOrOptions }
    : delayOrOptions

  const { delay, smart = true, ...debounceOptions } = options

  const filterFn = (filterFunction) => {
    observer.removeAllFilters()
    if (filterFunction) {
      observer.applyFilter(filterFunction)
    }
  }

  if (smart) {
    return smartDebounce(filterFn, observer, debounceOptions)
  } else {
    return debounce(filterFn, delay || 300, debounceOptions)
  }
}

/**
 * Utility to wrap any function with performance-aware debouncing
 * @param {Function} fn - Function to wrap
 * @param {Object} options - Performance options
 * @returns {Function} Performance-optimized function
 */
export function performanceDebounce(fn, options = {}) {
  const { 
    maxExecutionsPerSecond = 10,
    adaptiveDelay = true,
    minDelay = 50,
    maxDelay = 1000 
  } = options

  let executionCount = 0
  let lastResetTime = Date.now()
  let currentDelay = minDelay

  const resetCounter = () => {
    executionCount = 0
    lastResetTime = Date.now()
  }

  const getAdaptiveDelay = () => {
    const now = Date.now()
    const timeSinceReset = now - lastResetTime

    // Reset counter every second
    if (timeSinceReset >= 1000) {
      resetCounter()
      currentDelay = minDelay
      return currentDelay
    }

    // Increase delay if we're executing too frequently
    const executionsPerSecond = (executionCount / timeSinceReset) * 1000
    
    if (executionsPerSecond > maxExecutionsPerSecond) {
      currentDelay = Math.min(currentDelay * 1.5, maxDelay)
    } else {
      currentDelay = Math.max(currentDelay * 0.9, minDelay)
    }

    return currentDelay
  }

  const performanceFn = function(...args) {
    executionCount++
    return fn.apply(this, args)
  }

  if (adaptiveDelay) {
    let debouncedFn = debounce(performanceFn, currentDelay)
    
    const adaptiveDebounced = function(...args) {
      const newDelay = getAdaptiveDelay()
      
      // Recreate debounced function if delay changed significantly
      if (Math.abs(newDelay - currentDelay) > 50) {
        debouncedFn.cancel()
        debouncedFn = debounce(performanceFn, newDelay)
        currentDelay = newDelay
      }
      
      return debouncedFn.apply(this, args)
    }

    adaptiveDebounced.cancel = () => debouncedFn.cancel()
    adaptiveDebounced.flush = (...args) => debouncedFn.flush(...args)
    adaptiveDebounced.pending = () => debouncedFn.pending()
    
    return adaptiveDebounced
  } else {
    return debounce(performanceFn, minDelay)
  }
}
