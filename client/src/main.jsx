import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import axios from 'axios'
import './index.css'
import './App.css'
import './i18n'
import App from './App.jsx'
import i18n from './i18n'

import { BrowserRouter } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext.jsx'
import { ThemeProvider } from './context/ThemeContext.jsx'

const syncApiLanguage = (lang) => {
  axios.defaults.headers.common['Accept-Language'] = lang || 'en';
};

syncApiLanguage(i18n.resolvedLanguage || i18n.language || 'en');
i18n.on('languageChanged', syncApiLanguage);

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  </StrictMode>,
)
