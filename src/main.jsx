import React from 'react'
import ReactDOM from 'react-dom/client'
import './global.css'
import './animations.css'
import App from './App.jsx'
import LiveApp from './live/LiveApp.jsx'
import { demoMode } from './api.js'
ReactDOM.createRoot(document.getElementById('root')).render(<React.StrictMode>{demoMode ? <App /> : <LiveApp />}</React.StrictMode>)
