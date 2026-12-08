import { expect, describe, it, beforeEach, afterEach } from 'vitest'

import { insertBeforeInputTemplate } from './editor-beforeinput.js'

let editor = null

function createEditor () {
  editor = document.createElement('div')
  editor.contentEditable = 'true'
  document.body.appendChild(editor)
  editor.focus()
  return editor
}

describe('insertBeforeInputTemplate', () => {
  beforeEach(() => {
    createEditor()
  })

  afterEach(() => {
    editor.remove()
  })

  it('should insert in editors that handle beforeinput', async () => {
    editor.addEventListener('beforeinput', (e) => {
      e.preventDefault()
      editor.textContent = e.dataTransfer?.getData('text/plain') || e.data
    })

    const result = await insertBeforeInputTemplate({
      html: '<div>Hello</div>',
      text: 'Hello',
    })
    expect(result).to.equal(true)
    expect(editor.textContent).to.equal('Hello')
  })

  it('should skip editors that do not handle beforeinput', async () => {
    const start = performance.now()
    const result = await insertBeforeInputTemplate({
      html: '<div>Hello</div>',
      text: 'Hello',
    })
    expect(result).to.equal(false)
    expect(editor.textContent).to.equal('')
    expect(performance.now() - start).to.be.below(100)
  })

  it('should skip elements that are not editable', async () => {
    editor.contentEditable = 'false'
    const result = await insertBeforeInputTemplate({
      html: '<div>Hello</div>',
      text: 'Hello',
    })
    expect(result).to.equal(false)
  })
})
