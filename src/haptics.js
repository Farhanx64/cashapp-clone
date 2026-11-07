// Tap haptics.
//
// iPhone: Safari has no vibrate API, and clicking a hidden switch from code no
// longer buzzes. What does work (tested on device): the finger itself landing on
// an <input type="checkbox" switch>. So every <button> gets an invisible native
// switch stretched over it (.hx). The real tap toggles the switch (haptic) and
// the click bubbles up to the button, so its onClick still runs.
//
// Android/Chrome: plain navigator.vibrate on tap.

const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ||
  /[?&]hx=1\b/.test(location.search) // force the iPhone path for testing

// screens where taps should never sit on a switch, so scrolling stays smooth
const NO_HAPTIC_AREAS = '.activity'

function arm(btn) {
  if (btn.hasAttribute('data-nohaptic') || btn.closest(NO_HAPTIC_AREAS)) return
  for (const c of btn.children) if (c.classList.contains('hx')) return
  const i = document.createElement('input')
  i.type = 'checkbox'
  i.setAttribute('switch', '')
  i.className = 'hx'
  i.tabIndex = -1
  i.setAttribute('aria-hidden', 'true')
  btn.appendChild(i)
  if (getComputedStyle(btn).position === 'static') btn.style.position = 'relative'
}

const armAll = (root) => {
  if (root.nodeType !== 1) return
  if (root.tagName === 'BUTTON') arm(root)
  root.querySelectorAll?.('button').forEach(arm)
}

export function installTapHaptics() {
  if (isIOS()) {
    armAll(document.body)
    // React adds/re-renders buttons (and may wipe their children), so keep re-arming
    let queued = false
    new MutationObserver(() => {
      if (queued) return
      queued = true
      queueMicrotask(() => { queued = false; armAll(document.body) })
    }).observe(document.body, { childList: true, subtree: true })

    // A tap on the switch activates the switch, not the button, so a submit
    // button would no longer submit its form. Do that part by hand.
    document.addEventListener('click', (e) => {
      if (!e.target.classList?.contains('hx')) return
      const btn = e.target.parentElement
      if (btn?.type === 'submit' && btn.form && !btn.disabled) btn.form.requestSubmit(btn)
    }, true) // capture: sheets call stopPropagation on clicks
  } else if ('vibrate' in navigator) {
    document.addEventListener('click', (e) => {
      const btn = e.target.closest?.('button')
      if (btn && !btn.disabled && !btn.hasAttribute('data-nohaptic') && !btn.closest(NO_HAPTIC_AREAS)) navigator.vibrate(10)
    }, true)
  }
}
