export default function AuthorUIFallbackControllerSpec ({ config, fallback, promise }) {
  Object.defineProperties(this, { 
    config: { get: () => config },
    fallback: { get: () => fallback },
    promise: { get: () => promise }
  })
}