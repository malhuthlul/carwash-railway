import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import './index.css';
import { LangProvider } from './i18n.jsx';

const theme = {
  token: {
    colorPrimary: '#1668dc',
    borderRadius: 10,
    fontFamily: "'Inter', 'Segoe UI', 'Noto Sans Arabic', 'Tahoma', system-ui, sans-serif",
  },
};

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <LangProvider theme={theme}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </LangProvider>
  </StrictMode>
);
