// resolves on the first change inside the element.
// start observing before triggering the change,
// editors can change the dom synchronously.
export default function observeMutation (element, timeout = 1000) {
  let observer
  let timer

  function stop () {
    observer.disconnect()
    clearTimeout(timer)
  }

  const done = new Promise((resolve, reject) => {
    observer = new MutationObserver(() => {
      stop()
      resolve()
    })

    timer = setTimeout(() => {
      stop()
      reject(new Error('the editor did not change'))
    }, timeout)

    observer.observe(element, {
      childList: true,
      characterData: true,
      subtree: true,
    })
  })

  return {
    done,
    stop,
  }
}
