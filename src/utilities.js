const { BUILD_VERSION } = window

export function getResourceURL (path, root = '') {
  let { origin } = location

  // Handle custom schemes (e.g. app://, authord://) which may not have a valid origin
  if (origin === 'null' || !origin) {
    origin = `app://test`
  }

  return new URL(`${root}${path}${BUILD_VERSION ? `?v=${BUILD_VERSION}` : ''}`, origin)
}

export function getType (target, groupPrimitives = false) {
  return target !== Object(target)
    ? groupPrimitives
      ? 'Primitive'
      : target === null
        ? 'null'
        : typeof target
    : Array.isArray(target)
      ? 'Array'
      : target?.constructor?.name
}