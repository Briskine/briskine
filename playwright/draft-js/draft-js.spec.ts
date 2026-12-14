import {test, expect, openPage, insertFromDialog} from '../fixtures.ts'

test.describe('Draft.js', () => {
  test.beforeEach(async ({page}) => {
    await openPage(page, '/draft-js/draft-js.html')
  })

  test.afterEach(async ({page}) => {
    await page.getByRole('textbox').fill('')
  })

  test('should insert template with keyboard shortcut', async ({page}) => {
    const textbox = page.getByRole('textbox')
    // fill leaves draft.js in composition mode on firefox,
    // where it doesn't render changes.
    await textbox.pressSequentially('kr')
    await textbox.press('Tab')
    await expect(textbox).toHaveText('Kind regards,\n.', {useInnerText: true})
  })

  test('should insert template from dialog', async ({page, browserName}) => {
    // skip dialog tests on Firefox,
    // until they fix the Permission Denied bug when accessing any properties
    // on custom elements in content scripts.
    // https://bugzilla.mozilla.org/show_bug.cgi?id=1492002
    test.skip(browserName === 'firefox', 'Dialog testing not supported in Firefox.')

    const textbox = page.getByRole('textbox')
    await insertFromDialog(page, textbox)
    const template = 'It was nice talking to you.'
    await expect(textbox).toHaveText(template)
  })
})
