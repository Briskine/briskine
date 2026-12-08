import { expect, describe, it, vi, beforeEach, afterEach } from 'vitest'

vi.mock('../utils/current-url.js', () => ({
  default: vi.fn(() => new URL('https://www.linkedin.com/in/briskine/')),
}))

import currentUrl from '../utils/current-url.js'
import { insertSiteTemplate } from './editor-site.js'

let editor = null
let container = null

function createEditor (className = '') {
  editor = document.createElement('div')
  editor.contentEditable = 'true'
  editor.className = className
  document.body.appendChild(editor)
  editor.focus()
  return editor
}

// keeps its own copy of the text, like a react editor,
// and undoes changes without a trusted input event.
function keepModel (element) {
  let model = element.textContent
  element.addEventListener('input', (e) => {
    if (e.isTrusted) {
      model = element.textContent
    }
  })

  const observer = new MutationObserver(() => {
    if (element.textContent !== model) {
      element.textContent = model
    }
  })
  observer.observe(element, {
    childList: true,
    characterData: true,
    subtree: true,
  })
}

describe('editor site', () => {
  beforeEach(() => {
    currentUrl.mockRestore()
  })

  afterEach(() => {
    container?.remove()
    editor?.remove()
    container = null
    editor = null
  })

  it('should insert in a linkedin editor that keeps its own copy of the text', async () => {
    keepModel(createEditor())

    expect(await insertSiteTemplate({text: 'hello'})).to.equal(true)
    await Promise.resolve()

    expect(editor.textContent).to.equal('hello')
  })

  it('should insert plain text in quill 1 editors on linkedin', async () => {
    container = document.createElement('div')
    container.className = 'ql-container'
    container.innerHTML = '<div class="ql-editor" contenteditable="true"></div><div class="ql-clipboard"></div>'
    document.body.appendChild(container)
    editor = container.querySelector('.ql-editor')
    editor.focus()

    expect(await insertSiteTemplate({
      html: '<b>hello</b>',
      text: 'hello',
    })).to.equal(true)
    expect(editor.innerHTML).to.not.contain('<b>')
    expect(editor.textContent).to.equal('hello')
  })

  for (const className of ['ql-editor', 'ProseMirror']) {
    it(`should insert plain text in ${className} editors on linkedin`, async () => {
      createEditor(className)

      expect(await insertSiteTemplate({
        html: '<b>hello</b>',
        text: 'hello',
      })).to.equal(true)
      expect(editor.innerHTML).to.not.contain('<b>')
      expect(editor.textContent).to.equal('hello')
    })
  }

  it('should leave textareas on linkedin to the textfield editor', async () => {
    editor = document.createElement('textarea')
    document.body.appendChild(editor)
    editor.focus()

    expect(await insertSiteTemplate({text: 'hello'})).to.equal(false)
    expect(editor.value).to.equal('')
  })

  it('should not change editors on other websites', async () => {
    currentUrl.mockReturnValue(new URL('https://example.com/'))
    createEditor()

    expect(await insertSiteTemplate({text: 'hello'})).to.equal(false)
    expect(editor.textContent).to.equal('')
  })
})
