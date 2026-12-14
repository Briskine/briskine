/* LinkedIn plugin
 */

import parseTemplate from '../utils/parse-template.js'
import createContact from '../utils/create-contact.js'
import { querySelectorDeep, closestDeep } from '../utils/selectors.js'
import currentUrl from '../utils/current-url.js'

var activeCache = null
function isActive () {
  if (activeCache !== null) {
    return activeCache
  }

  activeCache = false
  const url = currentUrl()
  if (
    url.hostname === 'www.linkedin.com'
    // exclude LinkedIn Sales Navigator
    && !url.pathname.startsWith('/sales/')
  ) {
    activeCache = true
  }

  return activeCache
}

async function actions ({ element, template, data, session }) {
  if (!isActive()) {
    return
  }

  const $parent = closestDeep('[role=dialog]', element)

  if ($parent) {
    // set subject field value.
    // subject is only available for inMail messaging.
    const $subjectField = querySelectorDeep('[name=subject], .compose-subject__input', $parent)
    if (template.subject && $subjectField) {
      const parsedSubject = await parseTemplate(template.subject, data, session)
      $subjectField.value = parsedSubject
      $subjectField.dispatchEvent(new Event('input', {bubbles: true}))
    }
  }
}

function getToName (element, doc) {
  // get the contact name from messages
  const messageThreadSelectors = [
    // message popup
    '[role=dialog]',
    // organization inbox thread
    '.org-inbox-thread__container',
    // recruiter message composer
    '.messaging-composer__content',
    // message thread in the Messaging page
    '[data-sdui-screen$="ConversationDetailScreenData"]',
    // message thread in the legacy Messaging page
    '.msg-thread',
    // post in the feed
    '[role=listitem][componentkey^="update-card"]',
  ]

  const contactNameSelectors = [
    // recipient in the recruiter message composer
    '.recipient-pill__recipient-name',
    // contact name in organization inbox message threads
    '.org-inbox-thread__link-to-profile',
    // 1. inMail message header
    // 2. Message header in messaging popup (at the top, when complete thread is loaded)
    '.artdeco-entity-lockup__title > *:first-child',
    // contact name in the legacy Messaging page header,
    // when the thread is lazy loaded
    '.msg-entity-lockup__entity-title',
    // contact name in new message
    '.artdeco-pill',
    // contact name in message popup title
    '.msg-overlay-bubble-header__title',
    // 1. contact name in the Messaging page header
    // 2. author name in a feed post
    'a[href*="/in/"] p, a[href*="/company/"] p',
  ]

  const $thread = element && closestDeep(messageThreadSelectors.join(','), element)

  // check if a message thread is visible,
  // otherwise we're in a non-messaging textfield.
  if ($thread) {
    let $contact
    // find the first element that matches,
    // where selector ordering in the array matters.
    contactNameSelectors.find((selector) => {
      $contact = querySelectorDeep(selector, $thread)
      return $contact
    })

    if ($contact) {
      // make sure we're not getting "New message" from the message dialog title.
      // in case the other selectors didn't match for new messages.
      const contactText = $contact.textContent || ''
      if (contactText.toLowerCase() !== 'new message') {
        return contactText
      }
    }
  }

  // get the to field from the currently viewed profile
  // eg. for the connect > add note field.

  // recruiter profile page
  const recruiterProfileName = querySelectorDeep(
    '[data-test-topcard-condensed-lockup] [data-test-row-lockup-full-name]',
    doc.body
  )?.textContent.trim()
  if (recruiterProfileName) {
    return recruiterProfileName
  }

  // the profile page title has the contact name
  // (e.g., "($NOTIFICATION_COUNT) First Name | LinkedIn"),
  // prefixed with the notification count when there are any.
  // other pages have titles like "Messaging | LinkedIn".
  const title = (doc.title || '').replace(/^\(\d+\)\s*/, '')
  const pathname = currentUrl().pathname
  if (pathname.startsWith('/in/') && title.includes('|')) {
    return title.split('|')[0].trim()
  }

  // the recruiter profile page title is only the contact name
  if (pathname.startsWith('/talent/profile/')) {
    return title.trim()
  }

  return ''
}

// message boxes and the connect invite note, either can be in a shadow root
function getLinkedInEditor ({ document: doc }) {
  return querySelectorDeep('[contenteditable=true][role=textbox]', doc.body)
}

// get all required data from the dom
function getData ({ element, document: doc = document } = {}) {
  if (!isActive()) {
    return
  }

  return getLinkedInData({ element: element || getLinkedInEditor({ document: doc }), document: doc })
}

// a profile page has no editor, but still has a contact,
// so only the message thread lookup needs the element
function getLinkedInData ({ element, document: doc = element?.ownerDocument }) {
  const vars = {
    from: {},
    to: [],
    subject: '',
  }

  if (!doc) {
    return vars
  }

  let fromName = ''
  const $fromContainer = querySelectorDeep([
    // our photo in the legacy global menu
    '.global-nav__me-photo',
    // our photo in the messaging list popup title
    '.presence-entity__image',
  ].join(','), doc.body)
  if ($fromContainer && $fromContainer.getAttribute('alt')) {
    fromName = $fromContainer.getAttribute('alt')
  }

  if (fromName) {
    vars.from = createContact({name: fromName})
  }

  const toName = getToName(element, doc)
  if (toName) {
    vars.to.push(createContact({name: toName}))
  }

  return vars
}

export default {
  data: getData,
  actions,
}
