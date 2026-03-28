export default function MappingSpec (collection, renderItem) {
  Object.defineProperties(this, {
    collection: { get: () => collection },
    renderItem: { get: () => renderItem }
  })
}