import { isContentEditable } from '../editors/editor-contenteditable.js'
import { getSelectionFocus, getSelectionRange, setSelectionRange } from './selection.js'
import debug from '../../debug.js'
import { isTextfieldEditor } from '../editors/editor-textfield.js'

// all regular and special whitespace chars we want to find.
// https://jkorpela.fi/chars/spaces.html
// we can't use regex \S to match the first non-whitespace character,
// because it also considers special chars like zero-width-whitespace as non-whitespace.
const spaces = [
  '\n', // newline
  '\t', // tab
  '\u0020', // space
  '\u00A0', // no-break space
  '\u200B', // zero width whitespace
  '\uFEFF', // zero width no-break space
]

// gets the word before the cursor
// and its start and end positions
export function getWord (element) {
  let beforeSelection = ''

  if (isContentEditable(element)) {
    // get the text before the selection,
    // only from the focusNode, not the entire
    // contenteditable.
    const [focusNode, focusOffset] = getSelectionFocus(element)

    // the editor can re-render and reset the selection while we fetch the template,
    // leaving us without a focusNode. treat it as an empty word.
    switch (focusNode?.nodeType) {
      // in most cases, the focusNode property refers to a Text Node.
      case (document.TEXT_NODE): {
        // for text nodes take the text until the focusOffset
        beforeSelection = focusNode.textContent.substring(0, focusOffset)
        break
      }
      case (document.ELEMENT_NODE): {
        // when we have an element node,
        // focusOffset returns the *number* of childNodes offset
        const focusChild = focusNode.childNodes[focusOffset - 1]
        if (focusChild) {
          beforeSelection = focusChild.textContent
        }
        break
      }
    }
  } else {
    // selectionEnd/selectionStart apply only to inputs of types text, search, URL, tel, and password.
    // returns null while accessing them property on non-text input elements (e.g., email).
    // https://developer.mozilla.org/en-US/docs/Web/API/HTMLInputElement/selectionEnd
    let caretIndex = element.selectionEnd
    if (element.selectionDirection === 'backward') {
      caretIndex = element.selectionStart
    }

    // for input type=email, consider the caret placed at the end
    if (caretIndex === null) {
      caretIndex = element.value?.length
    }

    beforeSelection = element.value.substring(0, caretIndex)
  }

  // will return -1 from lastIndexOf,
  // if no whitespace is present before the word.
  const lastWhitespace = Math.max(...spaces.map((char) => beforeSelection.lastIndexOf(char)))

  // first character is one index away from the last whitespace
  const start = 1 + lastWhitespace
  const text = beforeSelection.substring(start)
  const end = start + text.length

  return {
    start: start,
    end: end,
    text: text,
  }
}

// getWord reads the text of an element with textContent,
// find the text node at the same character offset.
// the start goes in the next text node, when the offset is between two of them.
function getTextPosition (node, offset, isStart = false) {
  if (node.nodeType !== document.ELEMENT_NODE) {
    return [node, offset]
  }

  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT)
  let remaining = offset
  let last = null
  while (walker.nextNode()) {
    last = walker.currentNode
    if (remaining < last.length || (!isStart && remaining === last.length)) {
      return [last, remaining]
    }
    remaining -= last.length
  }

  if (last) {
    return [last, last.length]
  }

  return [node, offset]
}

export function selectWord (element, word) {
  if (isTextfieldEditor(element)) {
    if (element.selectionStart !== null) {
      // only supported on inputs of types text, search, URL, tel and password.
      // https://developer.mozilla.org/en-US/docs/Web/API/HTMLInputElement/setSelectionRange
      element.setSelectionRange(word.start, word.end)
    } else {
      // manually remove the word, for input type=email support
      const value = element.value
      element.value = value.substr(0, word.start) + value.substr(word.end)
    }

    return
  }

  const range = getSelectionRange(element)
  try {
    const [focusNode, focusOffset] = getSelectionFocus(element, range)
    // getWord reads the word from the node before the caret,
    // when the caret is placed between child nodes.
    const wordNode = focusNode.nodeType === document.ELEMENT_NODE
      ? focusNode.childNodes[focusOffset - 1]
      : focusNode

    range.setStart(...getTextPosition(wordNode, word.start, true))
    range.setEnd(...getTextPosition(wordNode, word.end))

    return setSelectionRange(element, range)
  } catch (err) {
    // when the word was removed from the editor before we managed to remove it.
    // this can happen if the editor content changes before we fetch the template.
    debug(['selectWord', err])
  }

  return range
}
