import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { parseAmount, addMoney, subMoney, nextPin } from './money.js'
import { mayLookup, noteLookup } from "./avatarCache.js"
import { DEFAULT_PROFILE, cleanName, cleanTag, nameError, tagError, initial, cashtagAvatarUrl } from "./profile.js"

const fmt = (n) => '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const AMOUNTS = [1, 10, 20, 50, 100]
// Demo contacts and history are made up. `demo: true` skips the real $Cashtag photo lookup.
const PEOPLE = [
  { name: 'Jordan K.', tag: '$jordank', color: '#5b7c99', demo: true },
  { name: 'Diego', tag: '$diegor', color: '#a62bd6', demo: true },
  { name: 'Sandy G.', tag: '$sandyg', color: '#f26b3a', demo: true },
  { name: 'Marcus Lee', tag: '$marcusl', color: '#2d68d9', demo: true },
  { name: 'Priya', tag: '$priyas', color: '#e0a400', demo: true },
]
const SEED_BALANCE = 188.44
const seedTx = () => {
  const now = Date.now(), d = 86400000
  return [
    { id: 'seed5', kind: 'added', name: 'Add money', icon: 'pay', color: '#4cd137', fg: '#000', amount: 10, method: 'Cash balance', ts: now - d * 0.6, status: 'completed' },
    { id: 'seed2', kind: 'received', name: 'Diego', tag: '$diegor', color: '#a62bd6', demo: true, amount: 25, note: 'Tacos 🌮', ts: now - d * 1.2, status: 'completed' },
    { id: 'seed4', kind: 'sent', name: 'Corner Café', icon: 'bag', color: '#5ac8fa', fg: '#000', amount: 6.5, method: 'Cash App Card', ts: now - d * 2.2, status: 'completed' },
    { id: 'seed3', kind: 'sent', name: 'Music Stream', color: '#fff', fg: '#000', amount: 10.99, method: 'Cash App Card', recurring: true, ts: now - d * 2.3, status: 'completed' },
    { id: 'seed1', kind: 'sent', name: 'Sandy G.', tag: '$sandyg', color: '#f26b3a', demo: true, amount: 12, note: 'Ride split', ts: now - d * 3, status: 'completed' },
  ]
}
const RENEW_GOAL = 500 // monthly card spend that keeps Green status
// $9 and $2.99, the way Activity shows amounts
const fmtShort = (n) => Number.isInteger(Number(n)) ? '$' + Number(n).toLocaleString('en-US') : fmt(n)
const sameDay = (a, b) => a.toDateString() === b.toDateString()
const day = (ts) => {
  if (Date.now() - ts < 60000) return 'Just now'
  const d = new Date(ts), n = new Date(), y = new Date(n); y.setDate(n.getDate() - 1)
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  if (sameDay(d, n)) return time
  if (sameDay(d, y)) return 'Yesterday at ' + time
  if (n - d < 6 * 86400000) return d.toLocaleDateString('en-US', { weekday: 'long' })
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}
const thisMonth = (ts) => { const d = new Date(ts), n = new Date(); return d.getMonth() === n.getMonth() && d.getFullYear() === n.getFullYear() }
const SEND_MS = 2500 // black spinner screen before "You sent"
const SETTLE_MS = 5000 // pending -> completed in Activity

const load = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d } catch { return d } }
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} }

/* ---------- icons ---------- */
const I = {
  home: <path d="M3 10 12 4l9 6M5 10v9m4-9v9m6-9v9m4-9v9M3 20h18" />,
  card: <><rect x="3" y="6" width="18" height="12" rx="2.5" /><path d="M7 14h4" /></>,
  pay: <g strokeLinecap="butt"><path d="M17.5 7.7C16.2 6.2 14.3 5.5 12 5.5c-3.1 0-5.1 1.3-5.1 3.4 0 4.7 10.2 2.2 10.2 6.7 0 2.1-2.1 3.5-5.2 3.5-2.5 0-4.7-1-6.1-2.7" strokeWidth="3.7" /><path d="m13.6 2-3.2 20" strokeWidth="3.1" /></g>,
  search: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m20 20-4.8-4.8" /></>,
  activity: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3.5 2" /></>,
  smile: <><path d="M7 7v2M17 7v2" strokeWidth="2.3" strokeLinecap="butt" /><path d="M4 16c4 3 12 3 16 0" transform="translate(-1.5 0)" strokeWidth="2.1" strokeLinecap="butt" /></>,
  qr: <><path d="M4 9V4h5M4 15v5h5v-5H4ZM15 4h5v5h-5V4ZM16 20h4v-4" strokeWidth="2.1" strokeLinecap="butt" /><path d="M11 10h2v3h-3v-2h1ZM15 13h3v3h-3ZM11 17h2v3h-2Z" fill="currentColor" stroke="none" /></>,
  x: <path d="M6 6l12 12M18 6 6 18" />,
  back: <path d="M15 5l-7 7 7 7" />,
  bell: <path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0" />,
  camera: <><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></>,
  trash: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />,
  reset: <path d="M4 12a8 8 0 1 0 2.5-5.8M4 4v4h4" />,
  chev: <path d="m9 5 7 7-7 7" />,
  arrow: <path d="M4 12h15m-6-6 6 6-6 6" />,
  eye: <><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></>,
  eyeoff: <><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /><path d="M4 21 20 3" /></>,
  bag: <path d="M5 8h14l-1 12H6L5 8Zm4 0V6a3 3 0 0 1 6 0v2" fill="currentColor" strokeWidth="1.5" />,
  repeat: <path d="M17 3l3 3-3 3M20 6H8a4 4 0 0 0-4 4v1M7 21l-3-3 3-3M4 18h12a4 4 0 0 0 4-4v-1" />,
  bank: <path d="M3 10 12 4l9 6M5 10v8m5-8v8m4-8v8m5-8v8M3 20h18" />,
  cardsm: <rect x="2" y="5" width="20" height="14" rx="2.5" fill="currentColor" stroke="none" />,
  star: <path d="m12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6-5.4-2.9-5.4 2.9 1.1-6L3.2 9.4l6.1-.8Z" fill="currentColor" stroke="none" />,
}
const Icon = ({ n, s = 26, w = 2 }) => (
  <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round">{I[n]}</svg>
)

function StatusBar({ dark }) {
  const [t, setT] = useState(() => new Date())
  useEffect(() => { const i = setInterval(() => setT(new Date()), 15000); return () => clearInterval(i) }, [])
  return (
    <div className={'status ' + (dark ? 'light' : '')}>
      <span className="clock">{t.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M/, '')}</span>
      <span className="island" />
      <span className="sys">
        <svg width="18" height="12" viewBox="0 0 18 12" fill="currentColor"><rect x="0" y="8" width="3" height="4" rx="1" /><rect x="5" y="5.5" width="3" height="6.5" rx="1" /><rect x="10" y="3" width="3" height="9" rx="1" /><rect x="15" y="0" width="3" height="12" rx="1" /></svg>
        <svg width="16" height="12" viewBox="0 0 16 12" fill="currentColor"><path d="M8 2.2c2.3 0 4.4.9 6 2.4l1.2-1.3A10.4 10.4 0 0 0 8 .4 10.4 10.4 0 0 0 .8 3.3L2 4.6a8.6 8.6 0 0 1 6-2.4Zm0 3.6c1.3 0 2.5.5 3.4 1.3l1.2-1.3A6.8 6.8 0 0 0 8 4a6.8 6.8 0 0 0-4.6 1.8l1.2 1.3c.9-.8 2.1-1.3 3.4-1.3ZM8 9.4 10.1 7.7a3.2 3.2 0 0 0-4.2 0Z" /></svg>
        <span className="batt"><i /></span>
      </span>
    </div>
  )
}

function Avatar({ p, size = 46 }) {
  const [failedUrl, setFailedUrl] = useState(null)
  const tag = p.icon || p.demo ? null : cleanTag(p.tag)
  const url = tag && mayLookup(tag) ? cashtagAvatarUrl(tag) : null
  return (
    <div className="av" style={{ background: p.color, color: p.fg, width: size, height: size, fontSize: size * 0.42 }}>
      {p.icon ? <Icon n={p.icon} s={size * 0.46} w={2.6} /> : p.name?.[0] || '$'}
      {url && failedUrl !== url && (
        <img key={url} src={url} alt="" referrerPolicy="no-referrer" onLoad={() => noteLookup(tag, true)} onError={() => { noteLookup(tag, false); setFailedUrl(url) }} />
      )}
    </div>
  )
}

// top-right profile button; shows the uploaded photo when there is one
function Me({ photo, letter = "U", light, onClick, size = 38 }) {
  return (
    <button className={'me ' + (light ? 'light' : '')} style={{ width: size, height: size, fontSize: size * 0.42 }} onClick={onClick} aria-label="Settings">
      {photo ? <img src={photo} alt="" referrerPolicy="no-referrer" /> : letter}
    </button>
  )
}

// Cash App style loader: broken white ring that spins and morphs
function Spinner({ out }) {
  return (
    <svg className={'cspin' + (out ? ' out' : '')} viewBox="0 0 44 44" aria-label="Sending" role="img">
      <circle cx="22" cy="22" r="17" />
    </svg>
  )
}

// bottom sheet to edit display name + $Cashtag
function ProfileSheet({ profile, onSave, onClose }) {
  const [name, setName] = useState(profile.name)
  const [tag, setTag] = useState(profile.tag)
  const nErr = nameError(name), tErr = tagError(tag)
  const valid = !nErr && !tErr
  return (
    <div className="overlay" onClick={onClose}>
      <form className="sheet" onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => { e.preventDefault(); if (valid) onSave({ ...profile, name: cleanName(name), tag: cleanTag(tag) }) }}>
        <div className="grab" />
        <h4>Edit profile</h4>
        <div className="profile-form">
          <label>Name
            <input value={name} maxLength={30} autoComplete="name" onChange={(e) => setName(e.target.value)} aria-invalid={!!nErr} />
            {nErr && <span className="err">{nErr}</span>}
          </label>
          <label>$Cashtag
            <span className="tag-input"><span>$</span>
              <input value={tag} maxLength={21} autoCapitalize="none" autoCorrect="off" spellCheck={false}
                onChange={(e) => setTag(e.target.value.replace(/\s/g, ''))} aria-invalid={!!tErr} />
            </span>
            {tErr ? <span className="err">{tErr}</span> : <span className="sub">1–20 letters or numbers</span>}
          </label>
        </div>
        <button type="submit" className="btn full green" disabled={!valid}>Save</button>
        <button type="button" className="btn full ghost" style={{ marginTop: 10 }} onClick={onClose}>Cancel</button>
      </form>
    </div>
  )
}

// smiley + optional extras on the left, search + profile on the right (every main screen)
function TopBar({ photo, letter, onSmile, onSearch, onMe, extra }) {
  return (
    <div className="topbar">
      <div className="tb-side">
        <button className="tb-btn" onClick={onSmile} aria-label="Profile"><Icon n="smile" s={28} /></button>
        {extra}
      </div>
      <div className="tb-side">
        <button className="tb-btn" onClick={onSearch} aria-label="Search"><Icon n="search" s={24} w={2.7} /></button>
        <Me photo={photo} letter={letter} size={44} onClick={onMe} />
      </div>
    </div>
  )
}

// center-crop to a square and shrink so it fits comfortably in localStorage
const toAvatar = (file) => new Promise((resolve, reject) => {
  const img = new Image()
  const url = URL.createObjectURL(file)
  img.onload = () => {
    const S = 256, c = document.createElement('canvas'); c.width = c.height = S
    const m = Math.min(img.width, img.height)
    c.getContext('2d').drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, S, S)
    URL.revokeObjectURL(url); resolve(c.toDataURL('image/jpeg', 0.85))
  }
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('bad image')) }
  img.src = url
})

function Confirm({ title, body, action, danger, onYes, onClose }) {
  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="grab" />
        <h4>{title}</h4>
        <p className="sub" style={{ margin: '10px 0 28px' }}>{body}</p>
        <button className={'btn full ' + (danger ? 'red' : 'green')} onClick={onYes}>{action}</button>
        <button className="btn full ghost" style={{ marginTop: 10 }} onClick={onClose}>Cancel</button>
      </div>
    </div>
  )
}

function Keypad({ onKey, dot = true }) {
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', dot ? '.' : '', '0', '⌫']
  return (
    <div className="pad">
      {keys.map((k, i) => (k ? <button key={i} onClick={() => onKey(k)} aria-label={k === '⌫' ? 'Delete' : k}><span className="key-label">{k === '⌫' ? <Icon n="back" s={22} w={2.4} /> : k}</span></button> : <span key={i} />))}
    </div>
  )
}

// Damped wobble traced frame by frame from a recording of the real app (points of horizontal offset over 600ms).
const SHAKE = [[0, 0], [.05, -5], [.1, -9], [.17, -8], [.22, 1], [.27, 7], [.33, 5], [.38, -1], [.43, -4], [.5, -1], [.55, 3], [.67, 1], [.72, -1], [.85, 1], [1, 0]]
  .map(([offset, x]) => ({ offset, transform: `translateX(${x}px)` }))

// Slide progress of the digits that stay, traced from the same recording: nearly linear with a soft finish.
const SLIDE = [[0, 0], [.06, .04], [.145, .19], [.225, .3], [.31, .41], [.395, .52], [.475, .63], [.56, .7], [.645, .78], [.725, .85], [.81, .93], [.895, .96], [1, 1]]
const BASELINE = '50% 86%' // digits grow and shrink from the baseline
const DIGIT_SPEED = 1 // >1 = slower; 1 matches the real app's recording

// Keep existing digits moving smoothly as the centered amount grows or shrinks.
function AnimatedAmount({ value, size, shake }) {
  const root = useRef(null)
  const previous = useRef([])
  const overlays = useRef(new Set())
  const [whole, fraction] = value.split('.')
  const formatted = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (fraction !== undefined ? '.' + fraction : '')
  let digitIndex = 0
  const chars = ['$' + formatted].join('').split('').map((char) => ({
    char,
    key: /[0-9]/.test(char) ? 'digit-' + digitIndex++ : char + '-' + digitIndex,
  }))

  useLayoutEffect(() => {
    const el = root.current
    const before = previous.current
    overlays.current.forEach((node) => node.remove())
    overlays.current.clear()
    const nodes = Array.from(el.querySelectorAll('[data-amount-char]'))
    nodes.forEach((node) => node.getAnimations().forEach((animation) => animation.cancel()))
    const box = el.getBoundingClientRect()
    const now = nodes.map((node) => ({
      key: node.dataset.amountChar, char: node.textContent,
      rect: node.getBoundingClientRect(), fontSize: getComputedStyle(node).fontSize,
    }))
    if (before.length) { // runs even with Reduce Motion: the real app animates digits regardless
      const grew = now.length >= before.length
      nodes.forEach((node, index) => {
        const next = now[index]
        const old = before.find((item) => item.key === next.key && item.char === next.char)
        if (old) {
          const dx = old.rect.left - next.rect.left
          if (Math.abs(dx) > .5) node.animate(
            SLIDE.map(([offset, p]) => ({ offset, transform: `translateX(${dx * (1 - p)}px)` })),
            { duration: (grew ? 200 : 175) * DIGIT_SPEED, easing: 'linear' })
        } else {
          // new digit appears in place: quick fade, slightly longer grow from the baseline
          node.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 115 * DIGIT_SPEED, easing: 'linear' })
          node.animate([{ transform: 'scale(.68)' }, { transform: 'scale(1)' }], { duration: 185 * DIGIT_SPEED, easing: 'cubic-bezier(.3,.5,.5,1)' })
        }
      })
      before.filter((old) => !now.some((item) => item.key === old.key && item.char === old.char)).forEach((old) => {
        const ghost = document.createElement('span')
        ghost.textContent = old.char
        ghost.setAttribute('aria-hidden', 'true')
        Object.assign(ghost.style, {
          position: 'absolute', pointerEvents: 'none', left: `${old.rect.left - box.left}px`,
          top: `${old.rect.top - box.top}px`, fontSize: old.fontSize,
          transformOrigin: BASELINE,
        })
        el.appendChild(ghost)
        overlays.current.add(ghost)
        // deleted digit stays put, shrinking and fading out quickly
        const animation = ghost.animate([
          { opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(.72)' },
        ], { duration: 100 * DIGIT_SPEED, easing: 'linear', fill: 'forwards' })
        animation.onfinish = () => { ghost.remove(); overlays.current.delete(ghost) }
      })
    }
    previous.current = now
  }, [value, size])

  useEffect(() => () => {
    overlays.current.forEach((node) => node.remove())
    overlays.current.clear()
  }, [])

  // `shake` is a counter: every rejected key press restarts the wobble, like the real app
  useEffect(() => {
    const el = root.current
    if (!shake || !el) return // short rejection feedback: runs even with Reduce Motion, as the CSS shake did
    el.getAnimations().forEach((a) => a.cancel())
    el.animate(SHAKE, { duration: 600, easing: 'linear' })
  }, [shake])

  return <div ref={root} className="amount" style={{ fontSize: size }} aria-label={'$' + formatted}>
    {chars.map(({ char, key }) => <span className="amount-digit" aria-hidden="true" data-amount-char={key} key={key}>{char}</span>)}
  </div>
}

function Sheet({ title, sub, color, value, setValue, onAdd, onClose }) {
  const [custom, setCustom] = useState(false)
  const amount = parseAmount(value)
  const valid = amount !== null
  return (
    <div className="overlay" onClick={onClose}>
      <form className="sheet" onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); if (valid) onAdd(amount) }}>
        <div className="grab" />
        <h4>{title}</h4>
        {sub && <p className="sub">{sub}</p>}
        <div className={'chips ' + (color === 'green' ? 'g' : '')}>
          {AMOUNTS.map((a) => <button type="button" key={a} className={!custom && value === a ? 'on' : ''} onClick={() => { setCustom(false); setValue(a) }}>${a}</button>)}
          <button type="button" aria-label="Custom amount" className={custom ? 'on' : ''} onClick={() => { setCustom(true); setValue('') }}>…</button>
        </div>
        {custom && (
          <label className="custom-amount">
            Custom amount ($)
            <input autoFocus inputMode="decimal" type="text" value={value} onChange={(e) => setValue(e.target.value)} placeholder="0.00" aria-describedby="amount-help" />
            <span id="amount-help" className="sub">Enter a positive amount with up to 2 decimal places.</span>
          </label>
        )}
        <button type="submit" className={'btn full ' + color} disabled={!valid}>Add</button>
      </form>
    </div>
  )
}

/* ---------- pull to refresh ---------- */
const PTR_THRESH = 70 // px pulled (after resistance) needed to trigger
const PTR_MAX = 120
const PTR_HOLD = 56 // indicator height while refreshing

function usePullToRefresh(ref, enabled, onRefresh) {
  const [pull, setPull] = useState(0)
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)
  const cb = useRef(onRefresh)
  cb.current = onRefresh

  useEffect(() => {
    const el = ref.current
    if (!el || !enabled || busy) return
    const s = { y0: null, d: 0, moved: false }

    const start = (y) => { if (el.scrollTop <= 0) { s.y0 = y; s.d = 0; s.moved = false } }
    const move = (y, e) => {
      if (s.y0 == null) return
      const dy = y - s.y0
      if (dy <= 0 || el.scrollTop > 0) {
        if (s.d) { s.d = 0; setPull(0) }
        if (el.scrollTop > 0) s.y0 = null
        return
      }
      if (e.cancelable) e.preventDefault() // stop native scroll / browser refresh
      s.moved = s.moved || dy > 6
      s.d = Math.min(PTR_MAX, dy * 0.5) // rubber-band resistance
      setDragging(true)
      setPull(s.d)
    }
    const end = () => {
      if (s.y0 == null) return
      s.y0 = null
      setDragging(false)
      if (s.d >= PTR_THRESH) {
        setBusy(true); setPull(PTR_HOLD)
        Promise.resolve(cb.current()).finally(() => { setBusy(false); setPull(0) })
      } else setPull(0)
      s.d = 0
    }

    const ts = (e) => start(e.touches[0].clientY)
    const tm = (e) => move(e.touches[0].clientY, e)
    const md = (e) => { if (e.button === 0) start(e.clientY) }
    const mm = (e) => move(e.clientY, e)
    const noClick = (e) => { if (s.moved) { e.stopPropagation(); e.preventDefault(); s.moved = false } }

    el.addEventListener('touchstart', ts, { passive: true })
    el.addEventListener('touchmove', tm, { passive: false })
    el.addEventListener('touchend', end)
    el.addEventListener('touchcancel', end)
    el.addEventListener('mousedown', md)
    window.addEventListener('mousemove', mm)
    window.addEventListener('mouseup', end)
    el.addEventListener('click', noClick, true) // a drag on desktop shouldn't click a button
    return () => {
      el.removeEventListener('touchstart', ts)
      el.removeEventListener('touchmove', tm)
      el.removeEventListener('touchend', end)
      el.removeEventListener('touchcancel', end)
      el.removeEventListener('mousedown', md)
      window.removeEventListener('mousemove', mm)
      window.removeEventListener('mouseup', end)
      el.removeEventListener('click', noClick, true)
    }
  }, [ref, enabled, busy])

  return { pull, busy, dragging }
}

function PullIndicator({ pull, busy, dragging, tint }) {
  const ready = pull >= PTR_THRESH
  return (
    <div className={'ptr ' + (dragging ? '' : 'anim ') + (busy ? 'busy ' : '') + tint} style={{ height: pull }} aria-hidden={!busy}>
      <i style={busy ? undefined : { transform: `rotate(${pull * 4}deg)`, opacity: Math.min(1, pull / PTR_THRESH) }} />
      {!busy && pull > 20 && <span>{ready ? 'Release to refresh' : 'Pull to refresh'}</span>}
    </div>
  )
}

/* ---------- app ---------- */
export default function App() {
  const [screen, setScreen] = useState('home')
  const [pools, setPools] = useState(() => load('cc_pools', []))
  const [poolName, setPoolName] = useState('')
  const [poolGoal, setPoolGoal] = useState('')
  const [tab, setTab] = useState('home')
  const [balance, setBalance] = useState(() => load('cc_balance', SEED_BALANCE))
  const [txs, setTxs] = useState(() => load('cc_txs', seedTx()))
  const [photo, setPhoto] = useState(() => load('cc_avatar', null))
  const [profile, setProfile] = useState(() => ({ ...DEFAULT_PROFILE, ...load("cc_profile", {}) }))
  const letter = initial(profile.name)
  const tagUrl = cashtagAvatarUrl(profile.tag)
  const [tagOk, setTagOk] = useState(null) // tag avatar url that loaded
  const shown = profile.useTagPhoto && tagOk === tagUrl ? tagUrl : photo
  const [dark, setDark] = useState(() => load('cc_dark', true))
  const [hide, setHide] = useState(() => load('cc_hide', false)) // hide balance on Money
  const [alertOpen, setAlertOpen] = useState(() => load('cc_alert', true)) // new-device login row
  const [seen, setSeen] = useState(() => load('cc_seen', 0)) // last time Activity was opened
  const [ask, setAsk] = useState(null) // 'clear' | 'reset' confirm sheet
  const [back, setBack] = useState('home') // screen to return to from settings
  const fileRef = useRef(null)
  const [sheet, setSheet] = useState(null)
  const [pick, setPick] = useState(50)
  const [amount, setAmount] = useState('0')
  const [shake, setShake] = useState(0) // bump to shake the amount
  const [toast, setToast] = useState('')
  const [mode, setMode] = useState('pay') // pay | request
  const [to, setTo] = useState(null)
  const [query, setQuery] = useState('')
  const [note, setNote] = useState('')
  const [pin, setPin] = useState('')
  const [after, setAfter] = useState(null)
  const [last, setLast] = useState(null) // tx just created
  const [view, setView] = useState(null) // tx id in receipt
  const [range, setRange] = useState('1D')
  const [, setTick] = useState(0) // bump to re-render relative times
  const scrollRef = useRef(null)

  useEffect(() => save('cc_balance', balance), [balance])
  useEffect(() => save('cc_txs', txs), [txs])
  useEffect(() => save('cc_dark', dark), [dark])
  useEffect(() => save("cc_profile", profile), [profile])
  useEffect(() => {
    if (!profile.useTagPhoto || !tagUrl || tagOk === tagUrl) return
    const tag = cleanTag(profile.tag)
    if (!mayLookup(tag)) { flash(`No profile picture found for \$${profile.tag}`); return }
    let live = true
    const img = new Image()
    img.referrerPolicy = "no-referrer"
    img.onload = () => { noteLookup(tag, true); live && setTagOk(tagUrl) }
    img.onerror = () => { noteLookup(tag, false); live && flash(`No profile picture found for \$${profile.tag}`) }
    img.src = tagUrl
    return () => { live = false }
  }, [profile.useTagPhoto, tagUrl])
  useEffect(() => save('cc_hide', hide), [hide])
  useEffect(() => save('cc_alert', alertOpen), [alertOpen])
  useEffect(() => { if (screen === 'activity') { const n = Date.now(); setSeen(n); save('cc_seen', n) } }, [screen, txs.length])
  useEffect(() => { try { photo ? save('cc_avatar', photo) : localStorage.removeItem('cc_avatar') } catch {} }, [photo])

  // settle pending payments
  useEffect(() => {
    const timers = txs.filter((t) => t.status === 'pending').map((t) =>
      setTimeout(() => setTxs((all) => all.map((x) => (x.id === t.id ? { ...x, status: 'completed' } : x))), Math.max(0, t.ts + SETTLE_MS - Date.now())))
    return () => timers.forEach(clearTimeout)
  }, [txs])

  const flash = (m) => { setToast(m); setTimeout(() => setToast(''), 2200) }
  const buzz = () => { setShake((n) => n + 1); navigator.vibrate?.(60) }
  const goTab = (t) => {
    setTab(t)
    setScreen({ home: 'home', card: 'card', pay: 'pay', search: 'stocks', activity: 'activity' }[t])
  }
  const openSettings = () => { setBack(screen); setScreen('settings') }
  const pickPhoto = async (e) => {
    const f = e.target.files?.[0]; e.target.value = ''
    if (!f) return
    try { setPhoto(await toAvatar(f)); flash('Profile photo updated') } catch { flash('Could not read that image') }
  }
  const clearHistory = () => { setTxs([]); setView(null); setAsk(null); flash('Transaction history cleared') }
  const resetSample = () => { setTxs(seedTx()); setBalance(SEED_BALANCE); setView(null); setAsk(null); flash('Reset to sample data') }
  const needPin = (fn) => { setPin(''); setAfter(() => fn); setScreen('pin') }
  const simple = (m) => { setLast({ simple: m }); setScreen('success') }
  const resetPay = () => { setAmount('0'); setTo(null); setNote(''); setQuery('') }
  const logTx = (tx) => setTxs((t) => [{ id: 'tx' + Date.now(), ts: Date.now(), status: 'completed', ...tx }, ...t])
  const openSearch = () => { setQuery(''); setBack(screen); setScreen('find') }
  const payTo = (p) => { setTo(p); setQuery(''); setTab('pay'); setScreen('pay'); flash(`Enter an amount for ${p.name}`) }
  const invite = () => { navigator.clipboard?.writeText(location.origin).catch(() => {}); flash('Invite link copied') }
  const unseen = txs.filter((t) => t.ts > seen || t.status === 'pending').length
  const spent = txs.filter((t) => t.kind === 'sent' && thisMonth(t.ts)).reduce((s, t) => s + t.amount, 0)
  const toRenew = Math.max(0, Math.round((RENEW_GOAL - spent) * 100) / 100)
  const stories = [...PEOPLE, ...txs.filter((t) => !t.tag && t.kind === 'sent')
    .filter((t, i, a) => a.findIndex((x) => x.name === t.name) === i)]

  const pressPin = (k) => {
    const { pin: np, done } = nextPin(pin, k)
    setPin(np)
    if (done && after) {
      const fn = after
      setAfter(null) // run once: extra taps after the 4th digit must not repeat the action
      setTimeout(fn, 220)
    }
  }
  const pressAmt = (k) => {
    if (k === '⌫') return amount === '0' ? buzz() : setAmount(amount.length > 1 ? amount.slice(0, -1) : '0')
    if (k === '.' && amount.includes('.')) return buzz()
    if (amount.includes('.') && amount.split('.')[1].length >= 2) return buzz()
    if (k !== '.' && !amount.includes('.') && amount.length >= 5) return buzz() // real app stops at $22,222
    setAmount(amount === '0' && k !== '.' ? k : amount + k)
  }
  const startFlow = (m) => {
    const n = Number(amount)
    if (!n) return buzz()
    if (m === 'pay' && n > balance) { buzz(); return flash('Insufficient Cash balance') }
    setMode(m); setScreen('details')
  }
  const pickPerson = (p) => { setTo(p); setQuery('') }
  const typedTag = '$' + query.trim().replace(/^\$+/, '')
  const matches = PEOPLE.filter((p) => !query || (p.name + p.tag).toLowerCase().includes(query.toLowerCase().replace('$', '')))

  const submit = () => {
    if (!to) return flash('Choose who to ' + (mode === 'pay' ? 'pay' : 'request from'))
    const tx = { id: 'tx' + Date.now(), kind: mode === 'pay' ? 'sent' : 'request', ...to, amount: Number(amount), note: note.trim(), ts: Date.now(), status: mode === 'pay' ? 'pending' : 'requested' }
    if (mode === 'request') {
      setTxs((t) => [tx, ...t]); setLast(tx); resetPay(); return setScreen('success')
    }
    needPin(() => {
      setScreen('sending'); setLast(tx)
      setTimeout(() => {
        setBalance((b) => subMoney(b, tx.amount) ?? b)
        setTxs((t) => [{ ...tx, ts: Date.now() }, ...t])
        resetPay(); setScreen('success')
      }, SEND_MS)
    })
  }

  const green = screen === 'pay' || (screen === 'success' && last?.kind === 'request')
  const black = screen === 'sending' || (screen === 'success' && last && !last.simple && last.kind !== 'request')
  const showTabs = ['home', 'card', 'pay', 'stocks', 'stock', 'activity'].includes(screen)
  // Real app keeps one size up to $22,222 (7 characters); only longer amounts with cents shrink to fit.
  const amtChars = 1 + amount.length + Math.floor((amount.split('.')[0].length - 1) / 3)
  const amtSize = Math.round(97 * Math.min(1, 7 / amtChars)) // 97px = the real app's 70pt-tall digits
  const viewing = txs.find((t) => t.id === view)

  // pull down at the top of a list screen to reload its contents
  const canPull = ['home', 'card', 'activity', 'stocks', 'stock'].includes(screen) && !sheet
  const ptr = usePullToRefresh(scrollRef, canPull, () => new Promise((done) => setTimeout(() => {
    setBalance(load('cc_balance', balance))
    setTxs(load('cc_txs', txs))
    setTick((n) => n + 1)
    done()
  }, 900)))
  const ptrTint = ['home', 'card', 'activity'].includes(screen) ? 'grey' : ''

  // match the real browser/status bar color to the screen on phones
  const barColor = green ? '#00ae0e' : black || dark ? '#000000' : ['home', 'card', 'activity', 'settings', 'find'].includes(screen) ? '#f4f4f4' : '#ffffff'
  useEffect(() => {
    const c = barColor
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', c)
    document.body.style.background = window.innerWidth < 480 ? c : ''
  }, [green, black, screen, dark])

  return (
    <div className="stage">
      <div className="safe-top" style={{ background: barColor }} aria-hidden="true" />
      <div className={'phone ' + (green ? 'is-green ' : '') + (black ? 'is-black ' : '') + (dark ? 'dark' : '')}>
        <StatusBar dark={green || dark} />
        {toast && <div className="toast">{toast}</div>}
        <div className={'screen' + (showTabs ? ' with-tabs' : '') + (screen === 'pay' ? ' no-scroll' : '')} ref={scrollRef}>
          {canPull && <PullIndicator {...ptr} tint={ptrTint} />}
          {screen === 'home' && (
            <div className="money">
              <div className="cover" />
              <div className="money-top"><TopBar photo={shown} letter={letter} onSmile={openSettings} onSearch={openSearch} onMe={openSettings} /></div>
              <button className="cardtab" onClick={() => setScreen('card')}>
                <span className="cardchip"><Icon n="cardsm" s={22} /> •• 4821</span>
                <span>${profile.tag}</span>
              </button>
              <div className="msheet">
                <div className="balrow">
                  <button className="balhead" onClick={() => setScreen('card')}>Cash balance <span>•• 1067</span> <Icon n="chev" s={20} w={2.6} /></button>
                  <button className="eyebtn" onClick={() => setHide((h) => !h)} aria-label={hide ? 'Show balance' : 'Hide balance'}><Icon n={hide ? 'eye' : 'eyeoff'} s={28} w={2.2} /></button>
                </div>
                <div className="mbal">{hide ? '$••••' : fmt(balance)}</div>
                <button className="odlink" onClick={() => flash('Free overdraft coverage turned on')}>Turn on free overdraft coverage</button>
                <div className="row mbtns">
                  <button className="pill" onClick={() => { setPick(50); setSheet('cash') }}>Add money</button>
                  <button className="pill" onClick={() => balance > 0 ? needPin(() => { const b = balance; setBalance(0); logTx({ kind: 'withdraw', name: 'Withdraw', icon: 'bank', color: '#8e8e93', fg: '#000', amount: b, method: 'To bank' }); simple('You withdrew ' + fmt(b)) }) : buzz()}>Withdraw</button>
                </div>
                <div className="mcard">
                  <div className="gstatus"><span><i className="gdot" /> Green status</span><b>{toRenew > 0 ? fmt(toRenew) + ' to renew' : 'Renewed'}</b></div>
                  <div className="gbar"><i style={{ width: Math.max(6, Math.min(100, (spent / RENEW_GOAL) * 100)) + '%' }} /></div>
                </div>
                <div className="mcard split">
                  <div><h5>Savings</h5><div className="amt2">$0.00</div><div className="sub">Earn 3.5% interest</div></div>
                  <div className="bubbles" aria-hidden="true"><span>🎯</span><span>🐷</span></div>
                </div>
                <div className="mcard split">
                  <div><h5>Bitcoin</h5><div className="amt2">$0.00</div><div className="sub">0% today</div></div>
                  <div className="bubbles" aria-hidden="true"><span className="btc">₿</span></div>
                </div>
                <button className="mcard split" onClick={() => setScreen('stocks')}>
                  <div><h5>Stocks</h5><div className="amt2">$0.00</div><div className="sub">Invest with as little as $1</div></div>
                  <div className="bubbles" aria-hidden="true"><span>📈</span></div>
                </button>
              </div>
            </div>
          )}

          {screen === 'card' && (
            <div className="home">
              <div className="hdr"><button onClick={() => goTab('home')} aria-label="Back"><Icon n="back" /></button><h1>Card</h1><Me photo={shown} letter={letter} onClick={openSettings} /></div>
              <div className="cashcard"><span aria-hidden="true" /><b>{profile.name}</b></div>
              <div className="card" style={{ marginTop: 16 }}><h3>Card is active <span>›</span></h3><div className="sub">Spend your Cash balance anywhere Visa is accepted.</div></div>
            </div>
          )}

          {screen === 'pay' && (
            <div className="pay">
              <TopBar photo={shown} letter={letter} onSmile={openSettings} onSearch={openSearch} onMe={openSettings}
                extra={<button className="tb-btn" onClick={() => flash('Point your camera at a Cash App QR code')} aria-label="Scan QR code"><Icon n="qr" s={28} /></button>} />
              <AnimatedAmount value={amount} size={amtSize} shake={shake} />
              <Keypad onKey={pressAmt} />
              <div className="actions pay-actions">
                <div className="row">
                  <button className="pill2" onClick={() => setScreen('pool')}>Pool</button>
                  <button className="pill2" onClick={() => startFlow('request')}>Request</button>
                </div>
                <button className="pill2 pay-primary" onClick={() => startFlow('pay')}>Pay</button>
              </div>
            </div>
          )}

          {screen === 'pool' && (
            <div className="pool-screen">
              <div className="dhead"><button onClick={() => setScreen('pay')} aria-label="Back to Pay"><Icon n="back" /></button><b>Pools</b><span /></div>
              <h2>Collect for something together</h2>
              <p className="sub">Create a pool with a name and a savings goal.</p>
              <form onSubmit={(e) => {
                e.preventDefault()
                const goal = parseAmount(poolGoal)
                if (!poolName.trim() || goal === null) return
                const updated = [{ id: Date.now(), name: poolName.trim(), goal }, ...pools]
                setPools(updated); save('cc_pools', updated); setPoolName(''); setPoolGoal(''); flash('Pool created')
              }}>
                <label>Pool name<input value={poolName} onChange={(e) => setPoolName(e.target.value)} placeholder="Trip, dinner, or a gift" maxLength={60} required /></label>
                <label>Goal ($)<input value={poolGoal} onChange={(e) => setPoolGoal(e.target.value)} inputMode="decimal" placeholder="0.00" required /></label>
                <button className="btn green full" disabled={!poolName.trim() || parseAmount(poolGoal) === null}>Create pool</button>
              </form>
              {pools.map((pool) => <div className="card pool-card" key={pool.id}><h3>{pool.name}</h3><p className="sub">$0.00 of {fmt(pool.goal)}</p></div>)}
            </div>
          )}

          {screen === 'details' && (
            <div className="details">
              <div className="dhead">
                <button onClick={() => setScreen('pay')}><Icon n="x" s={26} /></button>
                <div style={{ textAlign: 'center' }}><b>${amount}</b><div className="sub" style={{ fontSize: 13, marginTop: 1 }}>{mode === 'pay' ? 'Cash balance' : 'Request'} ⌄</div></div>
                <button className={'paybtn ' + (to ? '' : 'off')} onClick={submit}>{mode === 'pay' ? 'Pay' : 'Request'}</button>
              </div>
              <div className="to">
                <b>To</b>
                {to ? (
                  <span className="chip" onClick={() => setTo(null)}>{to.name} <Icon n="x" s={14} w={2.6} /></span>
                ) : (
                  <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name, $Cashtag, Phone, Email" />
                )}
              </div>
              <div className="to"><b>For</b><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a note" maxLength={40} /></div>
              {!to && (
                <>
                  <div className="label">{query ? 'RESULTS' : 'SUGGESTED'}</div>
                  {matches.map((p) => (
                    <button key={p.tag} className="sug" onClick={() => pickPerson(p)}>
                      <Avatar p={p} /><div><b>{p.name}</b><div className="sub">{p.tag}</div></div>
                    </button>
                  ))}
                  {typedTag.length > 1 && !matches.some((p) => p.tag.toLowerCase() === typedTag.toLowerCase()) && (
                    <button className="sug" onClick={() => pickPerson({ name: typedTag, tag: typedTag, color: '#00d64f' })}>
                      <Avatar p={{ name: typedTag, tag: typedTag, color: '#00d64f' }} /><div><b>{typedTag}</b><div className="sub">Send to this $Cashtag</div></div>
                    </button>
                  )}
                </>
              )}
              {to && (
                <div className="confirm">
                  <Avatar p={to} size={72} />
                  <b>{to.name}</b><div className="sub">{to.tag}</div>
                  <div className="sub" style={{ marginTop: 18 }}>{mode === 'pay' ? `You'll send ${fmt(amount)} from your Cash balance` : `You'll request ${fmt(amount)}`}</div>
                </div>
              )}
            </div>
          )}

          {screen === 'pin' && (
            <div className="pin">
              <button className="x" onClick={() => setScreen(tab === 'pay' ? 'details' : 'home')}><Icon n="x" s={26} /></button>
              <h2>Confirm your Cash PIN</h2>
              <div className="dots">{[0, 1, 2, 3].map((i) => <i key={i} className={pin.length > i ? 'f' : ''} />)}</div>
              <Keypad onKey={pressPin} dot={false} />
            </div>
          )}

          {screen === 'sending' && last && (
            <div className="sending"><Spinner /></div>
          )}

          {screen === 'success' && last && (
            last.simple ? (
              <div className="ok">
                <button className="x" onClick={() => goTab('home')}><Icon n="x" s={26} /></button>
                <div className="check pop">✓</div>
                <h2>{last.simple}</h2>
                <div className="promo">
                  <div className="stripes" />
                  <b>Get paid up to 2 days faster with direct deposit</b>
                  <button className="pill full">Get Started</button>
                </div>
                <button className="btn green full" style={{ margin: '24px 0' }} onClick={() => goTab('home')}>Done</button>
              </div>
            ) : (last.kind === 'request' ? (
              <div className="sent">
                <svg className="tick" viewBox="0 0 52 52"><circle cx="26" cy="26" r="24" /><path d="M15 27l7 7 15-16" /></svg>
                <h2>{`You requested ${fmt(last.amount)} from ${last.name}`}</h2>
                {last.note && <div className="snote">“{last.note}”</div>}
                <div className="sent-actions">
                  <button className="pill2" onClick={() => { setView(last.id); setScreen('receipt') }}>View receipt</button>
                  <button className="pill2 solid" onClick={() => goTab('activity')}>Done</button>
                </div>
              </div>
            ) : (
              <div className="paid">
                <Spinner out />
                <div className="paid-body">
                  <button className="paid-x" onClick={() => goTab('pay')} aria-label="Close"><Icon n="x" s={24} w={2.4} /></button>
                  <span className="paid-check" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M6 12.5l4 4 8-9" /></svg></span>
                  <h2>You sent {fmtShort(last.amount)} to {last.name}</h2>
                  <div className="invite">
                    <div><b>Get $15 for every friend who joins Cash App.</b><span>Invite friends →</span></div>
                    <div className="invite-art" aria-hidden="true"><i /><i /><em><span className="av" style={{ background: '#a62bd6', width: 22, height: 22, fontSize: 10 }}>{letter}</span>${profile.tag}</em></div>
                  </div>
                  <button className="paid-btn" onClick={() => { setView(last.id); setScreen('receipt') }}>Receipt</button>
                  <button className="paid-btn light" onClick={() => goTab('pay')}>Done</button>
                </div>
              </div>
            ))
          )}

          {screen === 'activity' && (
            <div className="activity">
              <TopBar photo={shown} letter={letter} onSmile={openSettings} onSearch={openSearch} onMe={openSettings} />
              <div className="stories">
                <button className="story" onClick={invite}><span className="sav"><span className="av invite-av" style={{ width: 64, height: 64 }}>💵</span></span><span className="lbl">Get $25</span></button>
                {stories.map((p, i) => (
                  <button key={p.tag || p.name} className="story" onClick={() => p.tag ? payTo(p) : (setView(p.id), setScreen('receipt'))}>
                    <span className="sav"><Avatar p={p} size={64} />{i === 0 && <span className="star"><Icon n="star" s={16} /></span>}</span>
                    <span className="lbl">{p.name}</span>
                  </button>
                ))}
              </div>
              <div className="invite">
                <div className="itxt">
                  <b>Get $15 for every friend who joins Cash App.</b>
                  <button onClick={invite}>Invite Friends <Icon n="arrow" s={18} w={2.4} /></button>
                </div>
                <div className="art" aria-hidden="true"><i /><i /><em><span className="av" style={{ background: '#a62bd6', width: 22, height: 22, fontSize: 10 }}>{letter}</span>${profile.tag}</em></div>
              </div>
              {(() => {
                const open = (t) => () => { setView(t.id); setScreen('receipt') }
                const isToday = (t) => sameDay(new Date(t.ts), new Date())
                const today = txs.filter(isToday)
                const now = txs.filter((t) => thisMonth(t.ts) && !isToday(t)), old = txs.filter((t) => !thisMonth(t.ts))
                return <>
                  {today.length > 0 && <h2 className="sect">Today</h2>}
                  {today.map((t) => <TxRow key={t.id} t={t} open={open(t)} />)}
                  {(alertOpen || now.length > 0) && <h2 className="sect">This month</h2>}
                  {alertOpen && (
                    <div className="tx2">
                      <span className="av" style={{ width: 48, height: 48, background: '#f84652', fontSize: 22 }}>!</span>
                      <div className="txm"><b>New device login</b><div className="sub">Verification needed</div><div className="sub">Yesterday at 8:10 PM</div></div>
                      <button className="review" onClick={() => { setAlertOpen(false); flash('Thanks — login verified') }}>Review</button>
                    </div>
                  )}
                  {now.map((t) => <TxRow key={t.id} t={t} open={open(t)} />)}
                  {!txs.length && !alertOpen && <div className="empty">No activity yet</div>}
                  {old.length > 0 && <h2 className="sect">Earlier</h2>}
                  {old.map((t) => <TxRow key={t.id} t={t} open={open(t)} />)}
                </>
              })()}
            </div>
          )}

          {screen === 'find' && (
            <div className="activity find">
              <div className="findbar">
                <button onClick={() => setScreen(back)} aria-label="Back"><Icon n="back" /></button>
                <div className="search"><Icon n="search" s={18} /><input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name, $Cashtag, or activity" /></div>
              </div>
              <div className="label">PEOPLE</div>
              {matches.map((p) => (
                <button key={p.tag} className="sug" onClick={() => payTo(p)}><Avatar p={p} /><div><b>{p.name}</b><div className="sub">{p.tag}</div></div></button>
              ))}
              {typedTag.length > 1 && !matches.some((p) => p.tag.toLowerCase() === typedTag.toLowerCase()) && (
                <button className="sug" onClick={() => payTo({ name: typedTag, tag: typedTag, color: '#00d64f' })}>
                  <Avatar p={{ name: typedTag, tag: typedTag, color: '#00d64f' }} /><div><b>{typedTag}</b><div className="sub">Pay this $Cashtag</div></div>
                </button>
              )}
              {query && <>
                <div className="label">ACTIVITY</div>
                {txs.filter((t) => (t.name + (t.note || '')).toLowerCase().includes(query.toLowerCase())).map((t) => <TxRow key={t.id} t={t} open={() => { setView(t.id); setScreen('receipt') }} />)}
              </>}
            </div>
          )}

          {screen === 'receipt' && viewing && (
            <div className="receipt">
              <button className="rback" onClick={() => setScreen('activity')}><Icon n="x" s={24} /></button>
              <Avatar p={viewing} size={80} />
              <h3>{viewing.name}</h3>
              <div className="sub">{viewing.tag}</div>
              <div className="ramt">{['received', 'added'].includes(viewing.kind) ? '+' : ''}{fmt(viewing.amount)}</div>
              {viewing.note && <div className="rnote">{viewing.note}</div>}
              <div className={'status-chip ' + viewing.status}>
                <i />{{ pending: 'Sending', completed: 'Completed', requested: 'Requested' }[viewing.status]}
              </div>
              <div className="rtable">
                <div><span>Type</span><b>{{ sent: viewing.tag ? 'Payment sent' : 'Purchase', received: 'Payment received', request: 'Request', added: 'Added money', withdraw: 'Withdrawal' }[viewing.kind]}</b></div>
                <div><span>Source</span><b>{viewing.method || 'Cash balance'}</b></div>
                {viewing.recurring && <div><span>Repeats</span><b>Monthly</b></div>}
                <div><span>Date</span><b>{new Date(viewing.ts).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</b></div>
                <div><span>Identifier</span><b>#{viewing.id.slice(-8).toUpperCase()}</b></div>
              </div>
            </div>
          )}

          {screen === 'settings' && (
            <div className="settings">
              <div className="bar">
                <button onClick={() => setScreen(back)} aria-label="Back"><Icon n="back" /></button>
                <b>Settings</b><span style={{ width: 26 }} />
              </div>
              <div className="profile">
                <button className="pfp" onClick={() => fileRef.current?.click()} aria-label="Change profile photo">
                  {shown ? <img src={shown} alt="" referrerPolicy="no-referrer" /> : letter}
                  <span className="cam"><Icon n="camera" s={16} w={2.2} /></span>
                </button>
                <b>{profile.name}</b>
                <div className="sub">${profile.tag}</div>
                <input ref={fileRef} type="file" accept="image/*" hidden onChange={pickPhoto} />
              </div>
              <div className="label">PROFILE</div>
              <div className="group">
                <button onClick={() => fileRef.current?.click()}><Icon n="camera" s={20} /> {photo ? 'Change profile photo' : 'Add profile photo'}</button>
                {photo && <button onClick={() => { setPhoto(null); flash('Profile photo removed') }}><Icon n="x" s={20} /> Remove profile photo</button>}
                <button onClick={() => setAsk("profile")}><Icon n="smile" s={20} /> Edit name &amp; $Cashtag</button>
                <button role="switch" aria-checked={!!profile.useTagPhoto} onClick={() => setProfile((p) => ({ ...p, useTagPhoto: !p.useTagPhoto }))}>
                  <Icon n="smile" s={20} /> Use ${profile.tag} profile picture
                  <span className={"toggle " + (profile.useTagPhoto ? "on" : "")}><i /></span>
                </button>
              </div>
              <div className="label">APPEARANCE</div>
              <div className="group">
                <button role="switch" aria-checked={dark} onClick={() => setDark((d) => !d)}>
                  <span style={{ fontSize: 18, width: 20, textAlign: 'center' }}>☾</span> Dark mode
                  <span className={'toggle ' + (dark ? 'on' : '')}><i /></span>
                </button>
              </div>
              <div className="label">DATA</div>
              <div className="group">
                <button onClick={() => setAsk('reset')}><Icon n="reset" s={20} /> Reset to sample data</button>
                <button className="danger" onClick={() => setAsk('clear')}><Icon n="trash" s={20} /> Clear transaction history</button>
              </div>
              <p className="sub" style={{ padding: '10px 6px', fontSize: 13 }}>{txs.length} transactions · balance {fmt(balance)}</p>
            </div>
          )}

          {screen === 'stocks' && (
            <div>
              <div className="bar">
                <button onClick={() => goTab('home')}><Icon n="back" /></button>
                <b>Stocks</b><span style={{ color: 'var(--purple)' }}><Icon n="bell" s={24} /></span>
              </div>
              <div className="search" style={{ margin: '6px 16px 22px' }}><Icon n="search" s={18} /> Search Stocks and Categories</div>
              <div className="hero">Start investing with just $1</div>
              <p className="hero-s">Buy stocks in your favorite companies to give your money a chance to grow.</p>
              <div className="cards">
                {[['#111', 'Nike'], ['#4a6fb0', 'GE'], ['#d1352f', 'Coca-Cola'], ['#2f7cc6', 'Walmart']].map(([c, n]) => <div key={n} className="sc" style={{ background: c }}>{n}</div>)}
              </div>
              <div style={{ padding: '0 16px 16px' }}><button className="btn purple full" onClick={() => setScreen('stock')}>Buy stocks</button></div>
            </div>
          )}

          {screen === 'stock' && (
            <div className="stock">
              <button className="back" onClick={() => setScreen('stocks')}><Icon n="back" /></button>
              <div className="logo">∞</div>
              <h2>Meta</h2>
              <div className="chg">↓ 0.56%</div>
              <svg className="chart" viewBox="0 0 430 220" preserveAspectRatio="none" height="220">
                <polyline fill="none" stroke="#2d68d9" strokeWidth="4" strokeLinejoin="round"
                  points={{ '1D': '0,190 25,150 45,170 70,120 95,60 120,140 150,150 180,70 210,85 250,50 280,90 310,70 350,30 390,60 430,25', '1W': '0,150 60,120 120,160 180,100 240,110 300,60 360,80 430,40', '1M': '0,190 80,160 160,170 240,100 320,90 430,30', '1Y': '0,200 100,170 200,120 300,100 430,20', 'ALL': '0,210 120,180 240,140 340,80 430,10' }[range]} />
              </svg>
              <div className="ranges">{['1D', '1W', '1M', '1Y', 'ALL'].map((r) => <button key={r} className={range === r ? 'on' : ''} onClick={() => setRange(r)}>{r}</button>)}</div>
              <div className="btns">
                <button className="btn" onClick={() => { setPick(50); setSheet('buy') }}>Buy</button>
                <button className="btn">Follow</button>
              </div>
              <div className="news">
                <div className="card"><b>CNBC <span className="sub">8H AGO</span></b><p>Top Wall Street analysts like these stocks</p></div>
                <div className="card"><b>MarketWatch</b><p>Expectations build ahead of earnings</p></div>
              </div>
            </div>
          )}

          {ask === "profile" && (
            <ProfileSheet profile={profile} onClose={() => setAsk(null)} onSave={(p) => { setProfile(p); setAsk(null); flash("Profile updated") }} />
          )}
          {ask === 'clear' && (
            <Confirm title="Clear transaction history?" body="All payments and requests are removed from Activity. Your balance stays the same." action="Clear history" danger onYes={clearHistory} onClose={() => setAsk(null)} />
          )}
          {ask === 'reset' && (
            <Confirm title="Reset to sample data?" body={`Activity goes back to the sample payments and your balance resets to ${fmt(SEED_BALANCE)}.`} action="Reset" onYes={resetSample} onClose={() => setAsk(null)} />
          )}
          {sheet === 'cash' && (
            <Sheet title="Add Cash" color="green" value={pick} setValue={setPick} onClose={() => setSheet(null)}
              onAdd={(amount) => { if (addMoney(balance, amount) === null) return flash('Amount is too large for this balance'); setSheet(null); needPin(() => { setBalance((b) => addMoney(b, amount) ?? b); logTx({ kind: 'added', name: 'Add money', icon: 'pay', color: '#4cd137', fg: '#000', amount, method: 'Cash balance' }); simple(`You added ${fmt(amount)} to your balance`) }) }} />
          )}
          {sheet === 'buy' && (
            <Sheet title="Buy Meta" sub="One-Time Order" color="" value={pick} setValue={setPick} onClose={() => setSheet(null)}
              onAdd={(amount) => { setSheet(null); if (amount > balance) return flash('Insufficient Cash balance'); needPin(() => { setBalance((b) => subMoney(b, amount) ?? b); simple(`You bought ${fmt(amount)} of Meta`) }) }} />
          )}
        </div>

        {showTabs && (
          <nav className={'tabs' + (screen === 'pay' ? ' tabs-pay' : '')} aria-label="Main navigation">
            {['home', 'pay', 'activity'].map((id) => (
              <button key={id} className={tab === id ? 'on' : ''} onClick={() => goTab(id)} aria-label={id === 'home' ? 'Money' : id === 'pay' ? 'Pay or request' : 'Activity'} aria-current={tab === id ? 'page' : undefined}>
                {id === 'home' ? <span className="nav-balance">${new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 0 }).format(balance)}</span> : <Icon n={id} s={28} w={id === 'pay' ? 2.8 : 2.6} />}
                {id === 'activity' && unseen > 0 && screen !== 'activity' && <span className="badge" aria-label={unseen + ' new'}>{unseen}</span>}
              </button>
            ))}
          </nav>
        )}
        <div className="homebar" />
      </div>
    </div>
  )
}

function TxRow({ t, open }) {
  const incoming = t.kind === 'received' || t.kind === 'added'
  const line2 = t.kind === 'request' ? 'Request sent' : t.method || t.note || (incoming ? 'Payment received' : 'Cash balance')
  return (
    <button className="tx2" onClick={open}>
      <span className="txav">
        <Avatar p={t} size={48} />
        {t.recurring && <span className="rec" aria-label="Recurring"><Icon n="repeat" s={16} w={2.4} /></span>}
      </span>
      <div className="txm">
        <b>{t.name}</b>
        <div className="sub">{line2}</div>
        <div className="sub">{t.status === 'pending' ? <span className="pend">Sending…</span> : day(t.ts)}</div>
      </div>
      <div className="txa">{incoming ? '+ ' : ''}{fmtShort(t.amount)}</div>
    </button>
  )
}
