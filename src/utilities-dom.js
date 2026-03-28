export function deleteRangeBetween (markers, { inner = false } = {}) {
  const range = getRangeBetween(markers, { inner })
  return range ? range.deleteContents() : undefined
}

export function extractRangeBetween (markers, options) {
  const range = getRangeBetween(markers, options)
  return range ? range.extractContents() : document.createDocumentFragment()
}

export function replaceRangeBetween (markers, content, options) {
  const range = getRangeBetween(markers, options)
  if (!range) return
  range.deleteContents()
  range.insertNode(content)
}

export function getRangeBetween ({ start, end } = {}, { inner = false } = {}) {
  if (!start || !end) return null
  if (!start.isConnected || !end.isConnected) return null

  const a = start.getRootNode?.() || start.ownerDocument
  const b = end.getRootNode?.() || end.ownerDocument
  if (a !== b) return null

  const range = document.createRange()
  range[`setStart${inner ? 'After' : 'Before'}`](start)
  range[`setEnd${inner ? 'Before' : 'After'}`](end)
  return range
}
