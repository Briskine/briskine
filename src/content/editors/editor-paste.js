/*
 * Editors that insert pasted content.
 *
 * We paste like the browser does, with synthetic events.
 * Synthetic events have no default action, so if the page doesn't cancel
 * an event, nothing was inserted and we try the next one.
 *
 * 1. paste
 * https://w3c.github.io/clipboard-apis/#clipboard-event-paste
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
 * Lexical editor from Facebook
 * https://lexical.dev/
 * Used on WhatsApp Web, Facebook Messenger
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
 * 2. beforeinput insertFromPaste, when the page didn't cancel the paste.
 * https://w3c.github.io/input-events/#event-type-beforeinput
 *
 * Slate
 * https://www.slatejs.org/
 *
 * Wordgard
 * https://wordgard.net/
 *
 * Trix
 * https://trix-editor.org/
 *
 * wangEditor
 * https://www.wangeditor.com/
 *
 * 3. beforeinput insertReplacementText,
 * with the text in data on Safari, which doesn't support DataTransfer
 * on synthetic beforeinput events.
 *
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

function dispatchPaste (element, { html, text }) {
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
  getPasteTarget(element).dispatchEvent(e)

  return e.defaultPrevented
}

function createBeforeInputEvent (element, inputType, { html, text }) {
  const props = {
    bubbles: true,
    cancelable: true,
    composed: true,
    inputType,
  }

  // editors can read the insert position from the target range (eg. wordgard),
  // which trusted events always have.
  const range = getSelectionRange(element)
  if (range) {
    props.targetRanges = [new StaticRange(range)]
  }

  try {
    return createDataTransferEvent({
      constructor: 'InputEvent',
      type: 'beforeinput',
      dataKey: 'dataTransfer',
      props,
      text,
      html,
    })
  } catch (err) {
    debug(['createBeforeInputEvent', inputType, err])
  }

  // safari doesn't support DataTransfer on synthetic beforeinput events
  if (inputType === 'insertReplacementText') {
    return new InputEvent('beforeinput', {
      ...props,
      data: text,
    })
  }

  return null
}

function dispatchBeforeInput (element, inputType, data) {
  const e = createBeforeInputEvent(element, inputType, data)
  if (!e) {
    return false
  }

  element.dispatchEvent(e)
  return e.defaultPrevented
}

async function dispatchPasteEvents (element, data) {
  if (dispatchPaste(element, data)) {
    return true
  }

  // editors can read the selection a frame after selectionchange (eg. wordgard),
  // and we just selected the shortcut.
  await new Promise((resolve) => requestAnimationFrame(resolve))

  return (
    dispatchBeforeInput(element, 'insertFromPaste', data)
    || dispatchBeforeInput(element, 'insertReplacementText', data)
  )
}

export async function insertPasteTemplate ({ html, text }) {
  const element = getActiveElement()
  if (!isContentEditable(element)) {
    return false
  }

  // editors can insert asynchronously, eg. squire reads the data with getAsString.
  // wait for the insert, so we can find the cursors in the template.
  const mutation = observeMutation(element)
  if (!await dispatchPasteEvents(element, { html, text })) {
    mutation.stop()
    return false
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
