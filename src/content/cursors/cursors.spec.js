import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { server, userEvent } from 'vitest/browser'
import { setup, destroy, selectFirstCursor, cursorMarker } from './cursors.js'
import { insertBeforeInputTemplate } from '../editors/editor-beforeinput.js'

function cursor (placeholder = '') {
  return cursorMarker + placeholder + cursorMarker
}

function loadEditor (source) {
  const script = document.createElement('script')
  script.type = 'module'
  script.textContent = source
  document.body.appendChild(script)
  return script
}

async function placeCaretAtEnd (editor) {
  editor.focus()
  const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT)
  let last = null
  while (walker.nextNode()) {
    last = walker.currentNode
  }
  window.getSelection().setBaseAndExtent(last, last.length, last, last.length)
  await new Promise((resolve) => setTimeout(resolve, 100))
}

describe('Cursors', () => {
  describe('textarea', () => {
    let textarea

    beforeEach(() => {
      textarea = document.createElement('textarea')
      document.body.appendChild(textarea)
      textarea.focus()

      setup()
    })

    afterEach(() => {
      destroy()
    })

    it('should navigate to the next cursor marker on Tab', () => {
      const text = `Hello ${cursor('world')}! Next ${cursor('here')}`
      textarea.value = text

      textarea.selectionStart = 0
      textarea.selectionEnd = 0

      const event = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true })
      textarea.dispatchEvent(event)

      expect(textarea.selectionStart).to.equal(6)
      expect(textarea.selectionEnd).to.equal(13)
    })

    it('should navigate backwards when Shift+Tab is pressed', () => {
      const text = `${cursor('first')} and ${cursor('second')}`
      textarea.value = text
      // select last cursor
      textarea.selectionStart = text.length - 8
      textarea.selectionEnd = text.length

      const event = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true })
      textarea.dispatchEvent(event)

      expect(textarea.selectionStart).to.equal(0)
      expect(textarea.selectionEnd).to.equal(7)
    })

    it('should jump to the first cursor in a newly inserted template, with pre-existing cursor', () => {
      const template = `cursor=${cursor('target')}`
      const text = `Pre-existing cursor=${cursor()} ${template}`
      textarea.value = text

      textarea.selectionStart = text.length
      textarea.selectionEnd = text.length

      selectFirstCursor({ text: template })

      // 7 is length of text before cursor
      const expectedStart = text.length - template.length + 7
      expect(textarea.selectionStart).to.equal(expectedStart)
      // 8 is cursor + placeholder length
      expect(textarea.selectionEnd).to.equal(expectedStart + 8)
    })

    it('should remove first empty cursor', () => {
      const text = `Text ${cursor()} ${cursor()}`
      textarea.value = text
      textarea.selectionStart = 0
      textarea.selectionEnd = 0

      const event = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true })
      textarea.dispatchEvent(event)

      expect(textarea.selectionStart).to.equal(5)
      expect(textarea.selectionEnd).to.equal(5)
      expect(textarea.value).to.equal(`Text  ${cursor()}`)
    })
  })

  describe('contentEditable', () => {
    let editable

    beforeEach(() => {
      editable = document.createElement('div')
      editable.contentEditable = 'true'
      document.body.appendChild(editable)
      editable.focus()

      setup()
    })

    afterEach(() => {
      destroy()
    })

    it('should navigate through text nodes across nested elements', async () => {
      editable.innerHTML = `<div>Go <b>${cursor('now')}</b></div>`

      // cursor is currently at the start
      const event = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true })
      editable.dispatchEvent(event)

      const range = window.getSelection().getRangeAt(0)
      expect(range.startContainer.textContent).to.equal('Go ')
      expect(range.startOffset).to.equal(3)
      expect(range.endContainer.textContent).to.equal(cursor('now'))
      expect(range.endOffset).to.equal(5)
    })

    it('should jump to the first cursor in a newly inserted template, with pre-existing cursor and whitespace', () => {
      const template = `
        <div>cursor=${cursor('target')}</div>
      `
      const text = `<div>
        Pre-existing cursor=
        <div>${cursor()}</div>
        ${template}
      </div>`
      editable.innerHTML = text

      // focus is at the end
      const cursorNode = editable.firstChild.children[1].firstChild
      window.getSelection().setBaseAndExtent(cursorNode, 15, cursorNode, 15)

      selectFirstCursor({ text: template })

      const range = window.getSelection().getRangeAt(0)
      expect(range.startContainer.textContent).to.equal(`cursor=${cursor('target')}`)
      expect(range.endContainer.textContent).to.equal(`cursor=${cursor('target')}`)
      expect(range.startOffset).to.equal(7)
      expect(range.endOffset).to.equal(15)
    })

    it('should navigate backwards when Shift+Tab is pressed', async () => {
      const html = `<div>cursor1=${cursor('cursor1')} <div>cursor2=${cursor()}</div> <div>cursor3=${cursor('cursor3')}</div></div>`
      editable.innerHTML = html

      // focus is in cursor3 container
      const cursorNode = editable.firstChild.children[1].firstChild
      window.getSelection().setBaseAndExtent(cursorNode, 0, cursorNode, 0)

      const event = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true })
      editable.dispatchEvent(event)

      await vi.waitFor(() => {
        expect(editable.textContent).not.to.include(cursor())
      })

      const range = window.getSelection().getRangeAt(0)

      expect(range.startContainer.textContent).to.equal('cursor2=')
      expect(range.endContainer.textContent).to.equal('cursor2=')
      // range is collapsed because empty cursor contents get deleted
      expect(range.startOffset).to.equal(8)
      expect(range.endOffset).to.equal(8)
    })

    it('should jump to the first cursor and preserve whitespace before the cursor', async () => {
      const text = `pre-text ${cursor()}`
      const html = `<div>${text}</div>`
      editable.innerHTML = html

      // focus is at the end
      const cursorNode = editable.firstChild.firstChild
      window.getSelection().setBaseAndExtent(cursorNode, 11, cursorNode, 11)

      const range = window.getSelection().getRangeAt(0)

      await selectFirstCursor({ text: text })
      expect(range.startOffset).to.equal(9)
      expect(range.endOffset).to.equal(9)

      // simulate typing,
      // to have the browser try to auto-collapse whitespace (without our workaround)
      document.execCommand('insertText', false, 'post-text')
      expect(range.startContainer.textContent).to.equal('pre-text post-text')
    })

    it('should jump to the first cursor and preserve whitespace before and after the cursor', async () => {
      const text = `pre-text ${cursor()} post-text`
      const html = `<div>${text}</div>`
      editable.innerHTML = html

      // focus is at the end
      const cursorNode = editable.firstChild.firstChild
      window.getSelection().setBaseAndExtent(cursorNode, 11, cursorNode, 11)

      const range = window.getSelection().getRangeAt(0)

      await selectFirstCursor({ text: text })
      expect(range.startOffset).to.equal(9)
      expect(range.endOffset).to.equal(9)

      // simulate typing
      document.execCommand('insertText', false, 'x')
      expect(range.startContainer.textContent).to.equal('pre-text x post-text')
    })

    it('should let the editor delete empty cursors', async () => {
      editable.innerHTML = `<p>ab${cursor()}cd</p>`
      const textNode = editable.firstChild.firstChild
      window.getSelection().setBaseAndExtent(textNode, 6, textNode, 6)

      const events = []
      editable.addEventListener('beforeinput', (e) => {
        events.push({
          inputType: e.inputType,
          cancelable: e.cancelable,
          targetRanges: e.getTargetRanges(),
        })
        e.preventDefault()
        window.getSelection().getRangeAt(0).deleteContents()
      })

      await selectFirstCursor({ text: `ab${cursor()}cd` })

      expect(events.length).to.equal(1)
      expect(events[0].inputType).to.equal('deleteContentBackward')
      expect(events[0].cancelable).to.equal(true)
      // webkit doesn't support target ranges on synthetic events
      if (server.browser !== 'webkit') {
        expect(events[0].targetRanges[0].startOffset).to.equal(2)
        expect(events[0].targetRanges[0].endOffset).to.equal(4)
      }
      expect(editable.textContent).to.equal('abcd')
    })

    it('should delete empty cursors when the editor does not', async () => {
      editable.innerHTML = `<p>ab${cursor()}cd</p>`
      const textNode = editable.firstChild.firstChild
      window.getSelection().setBaseAndExtent(textNode, 6, textNode, 6)

      let inputType = ''
      editable.addEventListener('beforeinput', (e) => {
        inputType = e.inputType
      })

      await selectFirstCursor({ text: `ab${cursor()}cd` })

      expect(inputType).to.equal('deleteContentBackward')
      expect(editable.textContent).to.equal('abcd')
      const range = window.getSelection().getRangeAt(0)
      expect(range.collapsed).to.equal(true)
      expect(range.startOffset).to.equal(2)
    })
  })
  describe('third-party editors', () => {
    const template = `ab${cursor()}cd`
    let container
    let script

    beforeEach(() => {
      container = document.createElement('div')
      container.id = 'cursors-editor'
      document.body.appendChild(container)
    })

    afterEach(() => {
      window._cursorsEditor?.destroy?.()
      window._cursorsEditor = null
      script?.remove()
      container.remove()
    })

    // ckeditor5 doesn't run on playwright's webkit, see editor-paste.spec.js
    it.skipIf(server.browser === 'webkit')('should delete empty cursors in ckeditor5', async () => {
      script = loadEditor(`
        import { ClassicEditor, Essentials, Paragraph } from '/vendor/ckeditor5.js'
        window._cursorsEditor = await ClassicEditor.create(document.getElementById('cursors-editor'), {
          plugins: [Essentials, Paragraph],
          licenseKey: 'GPL',
          initialData: '<p>${template}</p>',
        })
      `)
      await vi.waitFor(() => expect(window._cursorsEditor).to.be.ok, { timeout: 10000 })
      const editor = document.querySelector('.ck-editor__editable')

      await placeCaretAtEnd(editor)
      await selectFirstCursor({ text: template })
      await vi.waitFor(() => expect(editor.textContent).to.equal('abcd'))

      await userEvent.keyboard('X')
      expect(window._cursorsEditor.getData()).to.equal('<p>abXcd</p>')
    })

    it('should delete empty cursors in slate', async () => {
      script = loadEditor(`
        import { useMemo, createElement, createRoot, createEditor, Slate, Editable, withReact } from '/vendor/slate.js'
        function Editor () {
          const editor = useMemo(() => withReact(createEditor()), [])
          return createElement(Slate, {
            editor,
            initialValue: [{type: 'paragraph', children: [{text: '${template}'}]}],
          }, createElement(Editable))
        }
        const root = createRoot(document.getElementById('cursors-editor'))
        root.render(createElement(Editor))
        window._cursorsEditor = {destroy: () => root.unmount()}
      `)
      await vi.waitFor(() => expect(container.querySelector('[contenteditable=true]')).to.be.ok, { timeout: 10000 })
      const editor = container.querySelector('[contenteditable=true]')

      await placeCaretAtEnd(editor)
      await selectFirstCursor({ text: template })
      await vi.waitFor(() => expect(editor.textContent).to.equal('abcd'))

      // slate brings the cursor back when typing, if only the dom changed
      await userEvent.keyboard('X')
      await vi.waitFor(() => expect(editor.textContent).to.equal('abXcd'))
    })

    // wordgard needs target ranges, which webkit doesn't support
    it.skipIf(server.browser === 'webkit')('should delete empty cursors in wordgard', async () => {
      script = loadEditor(`
        import { Wordgard, basicSchema } from '/vendor/wordgard.js'
        window._cursorsEditor = Wordgard.create({
          config: [basicSchema()],
          parent: document.getElementById('cursors-editor'),
        })
      `)
      await vi.waitFor(() => expect(container.querySelector('[contenteditable=true]')).to.be.ok, { timeout: 10000 })
      const editor = container.querySelector('[contenteditable=true]')

      editor.focus()
      expect(await insertBeforeInputTemplate({
        html: template,
        text: template,
      })).to.equal(true)

      await placeCaretAtEnd(editor)
      await selectFirstCursor({ text: template })
      await vi.waitFor(() => expect(editor.textContent).to.equal('abcd'))

      // wordgard brings the cursor back when typing, if only the dom changed
      await userEvent.keyboard('X')
      await vi.waitFor(() => expect(editor.textContent).to.equal('abXcd'))
    })
  })
})
