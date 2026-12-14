/*
 * Site-specific meta editor.
 *
 * Used to force a specific editor for a specific site,
 * where we're having issues with the third-party editor-specific editors.
 * (e.g., because their paste handlers are broken or badly implemented).
 *
 */

import { getActiveElement } from '../utils/active-element.js'
import { insertExecCommandTemplate } from './editor-execcommand.js'

function isJiraRichTextEditor (element) {
  return (
    document.title.endsWith('- Jira')
    && element?.classList?.contains?.('ProseMirror')
  )
}

export async function insertSiteTemplate ({ html, text }) {
  const element = getActiveElement()
  if (isJiraRichTextEditor(element)) {
    // when pasting formatted (html) content over an existing selection
    // (e.g., after we select the shortcut)
    // after the content is pasted the cursor is placed at the *start*, not at the end.
    // also, their "floating paste button", that lets you customize the type of
    // pasted content (html, plain, markdown), will sometimes duplicate content
    // when selecting a different type.
    // this is a bug on their end and also happens when manually performing the action
    // (copy formatted - html text, select text in the editor, paste)
    // not only with our synthetic paste event.
    // using execCommand disables their "floating paste button", but fixes the issues.
    // we can use the paste editor later if they fix their paste handler.
    return insertExecCommandTemplate({
      html,
      text,
    })
  }

  return false
}
