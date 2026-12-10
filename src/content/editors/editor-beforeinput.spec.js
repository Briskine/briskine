import { expect, describe, it, beforeEach, afterEach } from 'vitest'
import { server } from 'vitest/browser'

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

  it('should send the selection as the target range', async () => {
    editor.textContent = 'hello kr'
    const textNode = editor.firstChild
    window.getSelection().setBaseAndExtent(textNode, 6, textNode, 8)

    let targetRanges = []
    editor.addEventListener('beforeinput', (e) => {
      e.preventDefault()
      targetRanges = e.getTargetRanges()
      editor.textContent = 'hello Hello'
    })

    await insertBeforeInputTemplate({
      html: '<div>Hello</div>',
      text: 'Hello',
    })
    // webkit doesn't support targetRanges on synthetic events
    if (server.browser === 'webkit') {
      expect(targetRanges).to.have.length(0)
      return
    }

    expect(targetRanges).to.have.length(1)
    expect(targetRanges[0].startContainer).to.equal(textNode)
    expect(targetRanges[0].startOffset).to.equal(6)
    expect(targetRanges[0].endOffset).to.equal(8)
  })

  it('should not insert again when the editor changes the dom outside the element', async () => {
    const sibling = document.createElement('div')
    editor.after(sibling)
    editor.addEventListener('beforeinput', (e) => {
      e.preventDefault()
      sibling.textContent = e.dataTransfer?.getData('text/plain') || e.data
    })

    const result = await insertBeforeInputTemplate({
      html: '<div>Hello</div>',
      text: 'Hello',
    })
    expect(result).to.equal(true)
    expect(sibling.textContent).to.equal('Hello')
    expect(editor.textContent).to.equal('')
    sibling.remove()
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
