import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import './styles/party.css';
import './styles/pairs.css';
import './styles/popular.css';
import './styles/howto.css';
import './styles/version.css';
import './styles/phone.css';
import { guardDomAgainstExtensions } from './lib/domGuard';
import { ThemeProvider, applyTheme, savedTheme } from './theme/theme';

guardDomAgainstExtensions();

// 先把選用的風格載好再畫，才不會閃一下另一種畫面
const theme = savedTheme();
void applyTheme(theme).then(() =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <ThemeProvider initial={theme}>
        <App />
      </ThemeProvider>
    </StrictMode>,
  ),
);
