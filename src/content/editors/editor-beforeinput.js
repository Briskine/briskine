/* Editors with beforeinput event support.
 *
 * Slate
 * https://www.slatejs.org/
 *
 * Lexical editor from Facebook
 * https://lexical.dev/
 * Used on WhatsApp Web, Facebook Messenger
 *
 * Wordgard
 * https://wordgard.net/
 *
 * Also tried on any other contenteditable.
 * Synthetic events have no default action,
 * so if the page doesn't cancel the event, nothing was inserted.
 */

import { getActiveElement } from '../utils/active-element.js'
import { isContentEditable } from './editor-contenteditable.js'
import { getSelectionRange } from '../utils/selection.js'
import createDataTransferEvent from '../utils/data-transfer-event.js'
import observeMutation from '../utils/observe-mutation.js'
import debug from '../../debug.js'

export function isBeforeInputEditor (element) {
  return (
    element?.hasAttribute?.('data-lexical-editor')
    || element?.hasAttribute?.('data-slate-editor')
  )
}

export async function insertBeforeInputTemplate ({ html, text }) {
  const element = getActiveElement()
  if (!isContentEditable(element)) {
    return false
  }

  let e
  const eventProps = {
    bubbles: true,
    cancelable: true,
    composed: true,
    inputType: 'insertReplacementText',
  }

  // wordgard reads the insert position from the target range,
  // which trusted insertReplacementText events always have.
  // https://w3c.github.io/input-events/
  const range = getSelectionRange(element)
  if (range) {
    eventProps.targetRanges = [new StaticRange(range)]
  }

  const mutation = observeMutation(element)

  try {
    e = createDataTransferEvent({
      constructor: 'InputEvent',
      type: 'beforeinput',
      dataKey: 'dataTransfer',
      props: eventProps,
      text,
      html,
    })
    element.dispatchEvent(e)
  } catch (err) {
    debug(['insertBeforeInputTemplate', err], 'warn')

    // Safari does not support DataTransfer on our synthetic beforeinput event
    e = new InputEvent('beforeinput', {
      ...eventProps,
      data: text,
    })
    element.dispatchEvent(e)
  }

  if (!e.defaultPrevented) {
    mutation.stop()
    return false
  }

  await mutation.done

  return true
}
