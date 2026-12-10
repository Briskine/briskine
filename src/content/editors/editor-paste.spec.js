import { expect, describe, it, beforeAll, beforeEach, afterAll, afterEach } from 'vitest'
import { server } from 'vitest/browser'

import {insertPasteTemplate} from './editor-paste.js'

// ckeditor5's core EmitterMixin recurses infinitely on Playwright's
// webkit (WebKitGTK on Linux), even with a minimal plugin set and
// regardless of how ckeditor5 is loaded/bundled. Not reproducible on
// chromium, firefox, or real macOS Safari.
const isWebkit = server.browser === 'webkit'

async function setupProseMirror () {
  let containerId = 'prosemirror-container'

  const $container = document.createElement('div')
  $container.id = containerId
  document.body.appendChild($container)

  const $script = document.createElement('script')
  $script.type = 'module'
  $script.textContent = `
    import {EditorState, EditorView, Schema, DOMParser, schema, addListNodes} from '/vendor/prosemirror.js'

    const $editor = document.getElementById('${containerId}')
    const $content = document.createElement('div')
    document.body.appendChild($editor)

    // Mix the nodes from prosemirror-schema-list into the basic schema to
    // create a schema with list support.
    const mySchema = new Schema({
      nodes: addListNodes(schema.spec.nodes, 'paragraph block*', 'block'),
      marks: schema.spec.marks
    })

    // no extra plugins: avoids prosemirror-keymap's mismatched prosemirror-state
    // version which causes duplicate PluginKey strings.
    window._prosemirrorView = new EditorView($editor, {
      state: EditorState.create({
        doc: DOMParser.fromSchema(mySchema).parse($content),
      })
    })

    // reset to empty state between tests
    window._prosemirrorReset = () => {
      const view = window._prosemirrorView
      view.updateState(EditorState.create({schema: view.state.schema}))
      view.focus()
    }

    window.dispatchEvent(new Event('prosemirror-ready'))
  `

  function destroy() {
    window._prosemirrorView?.destroy()
    window._prosemirrorView = null
    window._prosemirrorReset = null
    $script.remove()
    $container.remove()
  }

  const promise = new Promise((resolve) => {
    window.addEventListener('prosemirror-ready', () => {
      const $editor = document.querySelector('[contenteditable]')
      $editor.focus()
      resolve([$editor, destroy])
    }, {once: true})
  })

  document.body.appendChild($script)

  return promise
}

async function setupCkEditor () {
  let containerId = 'ckeditor-container'

  const $container = document.createElement('div')
  $container.id = containerId
  document.body.appendChild($container)

  const $script = document.createElement('script')
  $script.type = 'module'
  $script.textContent = `
    import {ClassicEditor, Essentials, Bold, Italic, Paragraph, Image} from '/vendor/ckeditor5.js'

    window._ckeditorInstance = await ClassicEditor.create(document.getElementById('${containerId}'), {
      plugins: [Essentials, Bold, Italic, Paragraph, Image],
      licenseKey: 'GPL',
    })

    window._ckeditorReset = async () => {
      await window._ckeditorInstance.setData('')
      window._ckeditorInstance.editing.view.focus()
    }

    window._ckeditorGetData = () => window._ckeditorInstance.getData()

    window.dispatchEvent(new Event('ckeditor-ready'))
  `

  function destroy() {
    window._ckeditorInstance?.destroy()
    window._ckeditorInstance = null
    window._ckeditorReset = null
    $script.remove()
    $container.remove()
  }

  const promise = new Promise((resolve) => {
    window.addEventListener('ckeditor-ready', () => {
      const $editor = document.querySelector('[contenteditable]')
      $editor.focus()
      resolve([$editor, destroy])
    }, {once: true})
  })

  document.body.appendChild($script)

  return promise
}

describe('editor Paste', function () {
  describe('probe', function () {
    let editor

    beforeEach(() => {
      editor = document.createElement('div')
      editor.contentEditable = 'true'
      editor.innerHTML = '<p>hello <b>kr</b></p>'
      document.body.appendChild(editor)
      editor.focus()
      const textNode = editor.querySelector('b').firstChild
      window.getSelection().setBaseAndExtent(textNode, 0, textNode, 2)
    })

    afterEach(() => {
      editor.remove()
    })

    it('should skip editors that do not handle paste or beforeinput', async () => {
      const start = performance.now()
      const result = await insertPasteTemplate({
        html: '<div>Hello</div>',
        text: 'Hello',
      })

      expect(result).to.equal(false)
      expect(editor.innerHTML).to.equal('<p>hello <b>kr</b></p>')
      expect(performance.now() - start).to.be.below(100)
    })

    it('should wait for editors that insert asynchronously', async () => {
      editor.addEventListener('paste', (e) => {
        e.preventDefault()
        e.clipboardData.items[0].getAsString((text) => {
          editor.textContent = text
        })
      })

      const result = await insertPasteTemplate({
        html: '<div>Hello</div>',
        text: 'Hello',
      })

      expect(result).to.equal(true)
      expect(editor.textContent).to.equal('Hello')
    })

    it('should not insert again when the editor changes the dom outside the element', async () => {
      const sibling = document.createElement('div')
      editor.after(sibling)
      editor.addEventListener('paste', (e) => {
        e.preventDefault()
        sibling.textContent = e.clipboardData.getData('text/plain')
      })

      const result = await insertPasteTemplate({
        html: '<div>Hello</div>',
        text: 'Hello',
      })

      expect(result).to.equal(true)
      expect(sibling.textContent).to.equal('Hello')
      expect(editor.innerHTML).to.equal('<p>hello <b>kr</b></p>')
      sibling.remove()
    })

    // webkit doesn't support DataTransfer on synthetic beforeinput events
    it.skipIf(isWebkit)('should follow an unhandled paste with beforeinput, like the browser does', async () => {
      const events = []
      editor.addEventListener('paste', (e) => {
        events.push(e.type)
      })
      editor.addEventListener('beforeinput', (e) => {
        events.push(e.inputType)
        e.preventDefault()
        editor.innerHTML = e.dataTransfer.getData('text/html')
      })

      const result = await insertPasteTemplate({
        html: '<div>Hello</div>',
        text: 'Hello',
      })

      expect(result).to.equal(true)
      expect(events).to.deep.equal(['paste', 'insertFromPaste'])
      expect(editor.innerHTML).to.equal('<div>Hello</div>')
    })

    it('should dispatch a paste event like the browser does', async () => {
      let event
      const target = editor.querySelector('b')
      editor.addEventListener('paste', (e) => {
        e.preventDefault()
        event = e
        editor.textContent = e.clipboardData.getData('text/plain')
      })

      const result = await insertPasteTemplate({
        html: '<div>Hello</div>',
        text: 'Hello',
      })

      expect(result).to.equal(true)
      expect(event.target).to.equal(target)
      expect(event.bubbles).to.equal(true)
      expect(event.cancelable).to.equal(true)
      expect(event.composed).to.equal(true)
      expect(event.clipboardData.getData('text/html')).to.equal('<div>Hello</div>')
      expect(event.clipboardData.getData('text/plain')).to.equal('Hello')
    })
  })

  describe('beforeinput', function () {
    let editor

    beforeEach(() => {
      editor = document.createElement('div')
      editor.contentEditable = 'true'
      document.body.appendChild(editor)
      editor.focus()
    })

    afterEach(() => {
      editor.remove()
    })

    it('should insert in editors that handle beforeinput', async () => {
      editor.addEventListener('beforeinput', (e) => {
        e.preventDefault()
        editor.textContent = e.dataTransfer?.getData('text/plain') || e.data
      })

      const result = await insertPasteTemplate({
        html: '<div>Hello</div>',
        text: 'Hello',
      })
      expect(result).to.equal(true)
      expect(editor.textContent).to.equal('Hello')
    })

    it('should fall back to insertReplacementText', async () => {
      const inputTypes = []
      editor.addEventListener('beforeinput', (e) => {
        inputTypes.push(e.inputType)
        if (e.inputType === 'insertReplacementText') {
          e.preventDefault()
          editor.textContent = e.dataTransfer?.getData('text/plain') || e.data
        }
      })

      const result = await insertPasteTemplate({
        html: '<div>Hello</div>',
        text: 'Hello',
      })
      expect(result).to.equal(true)
      expect(editor.textContent).to.equal('Hello')
      // webkit can't create the insertFromPaste event
      expect(inputTypes).to.deep.equal(isWebkit ? ['insertReplacementText'] : ['insertFromPaste', 'insertReplacementText'])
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

      await insertPasteTemplate({
        html: '<div>Hello</div>',
        text: 'Hello',
      })
      // webkit doesn't support targetRanges on synthetic events
      if (isWebkit) {
        expect(targetRanges).to.have.length(0)
        return
      }

      expect(targetRanges).to.have.length(1)
      expect(targetRanges[0].startContainer).to.equal(textNode)
      expect(targetRanges[0].startOffset).to.equal(6)
      expect(targetRanges[0].endOffset).to.equal(8)
    })

    it('should skip elements that are not editable', async () => {
      editor.contentEditable = 'false'
      const result = await insertPasteTemplate({
        html: '<div>Hello</div>',
        text: 'Hello',
      })
      expect(result).to.equal(false)
    })
  })

  describe('prosemirror', function () {
    let editor
    let destroyProseMirror

    beforeAll(async () => {
      [editor, destroyProseMirror] = await setupProseMirror()
    })

    afterAll(() => {
      destroyProseMirror?.()
    })

    beforeEach(() => {
      window._prosemirrorReset?.()
    })

    it('should insert template containing only anchor in prosemirror', async function () {
      const template = '<a href="https://www.briskine.com">briskine-two</a>'
      await insertPasteTemplate({
        html: template,
      })

      expect(editor.innerHTML).to.equal('<p><a href="https://www.briskine.com">briskine-two</a></p>')
    })

    it('should insert template containing anchor with div container in prosemirror', async () => {
      const template = '<div><a href="https://www.briskine.com">briskine-one</a></div>'
      await insertPasteTemplate({
        html: template,
      })

      expect(editor.innerHTML).to.equal('<p><a href="https://www.briskine.com">briskine-one</a></p>')
    })

    it('should insert template containing anchor with multiple containers in prosemirror', async () => {
      const template = '<div><div><p><a href="https://www.briskine.com">briskine-one</a></p></div></div>'
      await insertPasteTemplate({
        html: template,
      })

      expect(editor.innerHTML).to.equal('<p><a href="https://www.briskine.com">briskine-one</a></p>')
    })

    it('should insert template containing heading in prosemirror', async () => {
      const template = '<h1>heading 1</h1>'
      await insertPasteTemplate({
        html: template,
      })

      expect(editor.innerHTML).to.equal('<h1>heading 1</h1>')
    })

    it('should insert template containing list in prosemirror', async () => {
      const template = '<ul><li>item</li></ul>'
      await insertPasteTemplate({
        html: template,
      })

      expect(editor.innerHTML).to.equal('<ul><li><p>item</p></li></ul>')
    })
  })

  describe.skipIf(isWebkit)('ckeditor', function () {
    let destroyCkEditor

    beforeAll(async () => {
      [, destroyCkEditor] = await setupCkEditor()
    })

    afterAll(() => {
      destroyCkEditor?.()
    })

    beforeEach(async () => {
      await window._ckeditorReset?.()
    })

    it('should insert plain text in ckeditor', async () => {
      const template = 'Kind regards'
      await insertPasteTemplate({
        html: template,
      })

      expect(window._ckeditorGetData()).to.equal('<p>Kind regards</p>')
    })

    it('should insert rich text in ckeditor', async () => {
      const template = '<div><strong>Image</strong> <img src="#"></div>'
      await insertPasteTemplate({
        html: template,
      })

      expect(window._ckeditorGetData()).to.equal('<p><strong>Image</strong> <img src="#"></p>')
    })
  })
})
