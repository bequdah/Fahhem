import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import AccountGate from './components/AccountGate';
import './styles.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AccountGate />
  </StrictMode>
);
