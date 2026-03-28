import { renderTokenList } from './utilities-rendering.js'

// TODO: Generate a Set from the output for deduping
export default function TokenList (strings) {
  Object.defineProperties(this, {
    render: {
      value: (values, listen) => {
        const signals = []

        const output = strings.reduce((result, str, i) => {
          result.push(...normalizeString(str))

          const token = values[i]
          
          if (token === null || token === undefined) return result
          
          result.push(...normalizeString(processToken(token, signals)))
          return result
        }, [])

        listen(signals)
        return [...new Set(output)].join(' ')
      }
    }
  })
}

function normalizeString (str) {
  return str.split(' ').map(str => str.trim()).filter(Boolean)
}

// TODO: We may want to support other interpolations, like Arrays
function processToken (token, signals) {
  // Unwrap nested AuthorUI signals until we reach a concrete value
  while (token && token.constructor && (
    token.constructor.name === 'AuthorUISignal' ||
    token.constructor.name === 'AuthorUIDerivedSignal'
  )) {
    signals.push(token)
    token = token.value
  }

  if (token && token.constructor && token.constructor.name === 'TokenListSpec') {
    return renderTokenList(token, nestedSignals => {
      if (!Array.isArray(nestedSignals)) return
      signals.push(...nestedSignals)
    })
  }

  // Allow arrays of tokens (flattened and space-joined)
  if (Array.isArray(token)) {
    const parts = token
      .filter(t => t !== null && t !== undefined)
      .map(t => processToken(t, signals))
    return parts.join(' ')
  }

  // Coerce primitives and other values to string for normalizeString
  return token == null ? '' : String(token)
}