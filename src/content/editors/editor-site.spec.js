import { expect, describe, it, beforeEach, afterEach } from 'vitest'

import { insertSiteTemplate } from './editor-site.js'

let editor = null

function createEditor (className = '') {
  editor = document.createElement('div')
  editor.contentEditable = 'true'
  editor.className = className
  document.body.appendChild(editor)
  editor.focus()
  return editor
}

describe('editor site', () => {
  let title

  beforeEach(() => {
    title = document.title
  })

  afterEach(() => {
    document.title = title
    editor?.remove()
    editor = null
  })

  it('should insert with execCommand in jira rich text editors', async () => {
    document.title = 'TEST-1 - Jira'
    createEditor('ProseMirror')

    expect(await insertSiteTemplate({
      html: '<b>hello</b>',
      text: 'hello',
    })).to.equal(true)
    expect(editor.textContent).to.equal('hello')
  })

  it('should not change editors on other websites', async () => {
    createEditor('ProseMirror')

    expect(await insertSiteTemplate({
      html: '<b>hello</b>',
      text: 'hello',
    })).to.equal(false)
    expect(editor.textContent).to.equal('')
  })
})
