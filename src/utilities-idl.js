export function toKebabCase (prefix, key) {
  return `${prefix}-${key}`
}

export function toCamelCase (str) {
  return String(str ?? '').replace(/[-_\s]+([a-zA-Z0-9])/g, (_, c) => c.toUpperCase())
}