/*
 * Editors with Paste event support.
 *
 * ProseMirror
 * https://prosemirror.net/
 * Used by: JIRA, ChatGPT, LinkedIn (TipTap)
 *
 * Draft.js rich text editor framework
 * https://draftjs.org/
 *
 * CKEditor5
 * https://ckeditor.com/ckeditor-5/
 *
 * Quill v2
 * https://quilljs.com/
 * Used by: LinkedIn Recruiter
 *
 * Squire
 * https://github.com/fastmail/Squire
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
 * Trix
 * https://trix-editor.org/
 *
 * wangEditor
 * https://www.wangeditor.com/
 *
 * Tried on any contenteditable, the list is only for reference.
 * Synthetic paste events don't change the document,
 * so if the page doesn't cancel the event, nothing was inserted.
 * https://w3c.github.io/clipboard-apis/#clipboard-event-paste
 *
 * Like the browser, we follow a paste the page didn't cancel
 * with a beforeinput insertFromPaste event.
 * Some editors (eg. trix, wangeditor) only insert html from that one.
 * https://w3c.github.io/input-events/#event-type-beforeinput
 */

import { getActiveElement } from '../utils/active-element.js'
import createDataTransferEvent from '../utils/data-transfer-event.js'
import observeMutation from '../utils/observe-mutation.js'
import { getSelectionRange } from '../utils/selection.js'
import { isContentEditable } from './editor-contenteditable.js'
import debug from '../../debug.js'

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

function dispatchPasteInput (element, { html, text }) {
  const props = {
    bubbles: true,
    cancelable: true,
    composed: true,
    inputType: 'insertFromPaste',
  }
  const range = getSelectionRange(element)
  if (range) {
    props.targetRanges = [new StaticRange(range)]
  }

  let e
  try {
    e = createDataTransferEvent({
      constructor: 'InputEvent',
      type: 'beforeinput',
      dataKey: 'dataTransfer',
      props,
      text,
      html,
    })
  } catch (err) {
    // safari does not support DataTransfer on synthetic beforeinput events
    debug(['dispatchPasteInput', err])
    return false
  }

  element.dispatchEvent(e)
  return e.defaultPrevented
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
    // editors can read the selection a frame after selectionchange (eg. wordgard),
    // and we just selected the shortcut.
    await new Promise((resolve) => requestAnimationFrame(resolve))
    if (!dispatchPasteInput(element, { html, text })) {
      mutation.stop()
      return false
    }
  }

  // the editor took the paste, even when it changed the dom outside the element.
  // eg. editor.js adds new blocks next to the focused one.
  try {
    await mutation.done
  } catch (err) {
    debug(['insertPasteTemplate', err])
  }

  return true
}
