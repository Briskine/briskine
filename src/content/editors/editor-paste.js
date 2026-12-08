/*
 * Editors with Paste event support.
 *
 * ProseMirror
 * https://prosemirror.net/
 * Used by: JIRA, ChatGPT
 *
 * Draft.js rich text editor framework
 * https://draftjs.org/
 *
 * CKEditor5
 * https://ckeditor.com/ckeditor-5/
 *
 * Quill v2
 * https://quilljs.com/
 *
 * Google Sheets
 * https://docs.google.com/spreadsheets/
 *
 * Google Docs
 * https://docs.google.com/document/
 *
 * Google Slides
 * https://docs.google.com/presentation/
 *
 * Also tried on any other contenteditable.
 * Synthetic paste events don't change the document,
 * so if the page doesn't cancel the event, nothing was inserted.
 * https://w3c.github.io/clipboard-apis/#clipboard-event-paste
 */

import { getActiveElement } from '../utils/active-element.js'
import createDataTransferEvent from '../utils/data-transfer-event.js'
import observeMutation from '../utils/observe-mutation.js'
import { getSelectionRange } from '../utils/selection.js'
import { isContentEditable } from './editor-contenteditable.js'
import { isQuill1 } from './editor-quill1.js'

export function isPasteEditor (element) {
  return (
    // prosemirror
    element?.classList?.contains?.('ProseMirror')
    // draft.js
    || element?.querySelector?.('[data-contents]')
    // ckeditor5
    || element?.classList?.contains?.('ck-editor__editable')
    // quill v2
    || (
      element?.classList?.contains?.('ql-editor')
      && !isQuill1(element)
    )

    // google sheets
    || element?.id === 'waffle-rich-text-editor'
    // google docs/slides
    || window?.frameElement?.classList?.contains?.('docs-texteventtarget-iframe')
  )
}

// the paste event target is the element containing the start of the selection.
// https://w3c.github.io/clipboard-apis/#fire-a-clipboard-event
function getPasteTarget (element) {
  const node = getSelectionRange(element)?.startContainer
  const target = node?.nodeType === Node.TEXT_NODE ? node.parentElement : node
  if (target && element.contains(target)) {
    return target
  }

  return element
}

export async function insertPasteTemplate ({ html, text }) {
  const element = getActiveElement()
  if (!isContentEditable(element)) {
    return false
  }

  const e = createDataTransferEvent({
    constructor: 'ClipboardEvent',
    type: 'paste',
    dataKey: 'clipboardData',
    props: {
      bubbles: true,
      cancelable: true,
      composed: true,
    },
    text,
    html,
  })
  // editors can insert asynchronously, eg. squire reads the data with getAsString.
  // wait for the insert, so we can find the cursors in the template.
  const mutation = observeMutation(element)
  getPasteTarget(element).dispatchEvent(e)

  if (!e.defaultPrevented) {
    mutation.stop()
    return false
  }

  await mutation.done

  return true
}
