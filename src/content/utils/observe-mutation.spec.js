import { expect, describe, it, beforeEach, afterEach } from 'vitest'

import observeMutation from './observe-mutation.js'

describe('observeMutation', () => {
  let element

  beforeEach(() => {
    element = document.createElement('div')
    document.body.appendChild(element)
  })

  afterEach(() => {
    element.remove()
  })

  it('should resolve on the first change', async () => {
    const mutation = observeMutation(element)
    setTimeout(() => {
      element.textContent = 'changed'
    })

    await mutation.done
    expect(element.textContent).to.equal('changed')
  })

  it('should resolve on synchronous changes', async () => {
    const mutation = observeMutation(element)
    element.textContent = 'changed'

    await mutation.done
  })

  it('should reject when nothing changes', async () => {
    const mutation = observeMutation(element, 10)

    await expect(mutation.done).rejects.toThrow()
  })
})
