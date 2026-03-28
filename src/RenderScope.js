let currentScope = null

export function withRenderScope(scope, fn) {
  const prev = currentScope
  currentScope = scope
  try { return fn() } finally { currentScope = prev }
}

export function getCurrentRenderScope() {
  return currentScope
}
