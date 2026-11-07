import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import { installTapHaptics } from './haptics.js'
import './styles.css'
installTapHaptics()
createRoot(document.getElementById('root')).render(<App />)
