import React from 'react'
import ReactDOM from 'react-dom/client'
// Шрифты по дизайн-скиллам Sleek/Premium: Inter (интерфейс) + JetBrains Mono (лейблы/числа).
// Самохостинг через fontsource (грузятся с 'self', не нарушая CSP). Только latin+cyrillic — RU/EN.
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/inter/latin-600.css'
import '@fontsource/inter/latin-700.css'
import '@fontsource/inter/latin-800.css'
import '@fontsource/inter/cyrillic-400.css'
import '@fontsource/inter/cyrillic-500.css'
import '@fontsource/inter/cyrillic-600.css'
import '@fontsource/inter/cyrillic-700.css'
import '@fontsource/inter/cyrillic-800.css'
import '@fontsource/jetbrains-mono/latin-400.css'
import '@fontsource/jetbrains-mono/latin-500.css'
import '@fontsource/jetbrains-mono/latin-700.css'
import '@fontsource/jetbrains-mono/cyrillic-400.css'
import '@fontsource/jetbrains-mono/cyrillic-500.css'
import '@fontsource/jetbrains-mono/cyrillic-700.css'
// Тема Astoria: издательский serif — Noto Serif (текст) + Playfair Display (заголовки). Latin + Cyrillic.
import '@fontsource/noto-serif/latin-400.css'
import '@fontsource/noto-serif/latin-500.css'
import '@fontsource/noto-serif/latin-600.css'
import '@fontsource/noto-serif/latin-700.css'
import '@fontsource/noto-serif/cyrillic-400.css'
import '@fontsource/noto-serif/cyrillic-500.css'
import '@fontsource/noto-serif/cyrillic-600.css'
import '@fontsource/noto-serif/cyrillic-700.css'
import '@fontsource/playfair-display/latin-500.css'
import '@fontsource/playfair-display/latin-600.css'
import '@fontsource/playfair-display/latin-700.css'
import '@fontsource/playfair-display/latin-500-italic.css'
import '@fontsource/playfair-display/latin-600-italic.css'
import '@fontsource/playfair-display/cyrillic-500.css'
import '@fontsource/playfair-display/cyrillic-600.css'
import '@fontsource/playfair-display/cyrillic-700.css'
import '@fontsource/playfair-display/cyrillic-500-italic.css'
import '@fontsource/playfair-display/cyrillic-600-italic.css'
import App from './App'
import './styles/global.css'
import './styles/fonts-ppnm.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
