import { renderEntity } from './utilities-rendering.js'

const stripComments = html => html.replace(/<!--[\s\S]*?-->/g, '')

export default function HTMLTemplate (strings) {
  let html = ''

  for (let i = 0, { length } = strings; i < length; i++) {
    html += strings[i]
    i < length - 1 && (html += `<template id="marker_${i}"></template>`)
  }

  const template = document.createElement('template')
  template.innerHTML = stripComments(html.trim())

  Object.defineProperties(this, {
    render: {
      value: ({ values, parent }) => {
        const fragment = template.content.cloneNode(true),
              replacements = []

        for (const [i, value] of values.entries()) {
          const marker = fragment.getElementById(`marker_${i}`)
          if (!marker) continue
          
          marker.removeAttribute('id')

          // TODO: Generate a visual placeholder for the marker and render it to the fragment

          replacements.push({ marker, value })
        }

        for (let { marker, value } of replacements) {
          const entity = renderEntity({ content: value, parent }),
                { client } = entity

          parent.internals.appendChild(entity)
          entity.internals.setParent(parent)
          marker.replaceWith(entity.content)
          entity.content = null
          client.emit && scheduler.postTask(() => client.emit('render'))
        }
        
        return fragment
      }
    }
  })
}