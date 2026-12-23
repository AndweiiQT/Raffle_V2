import { StrictMode, type ReactElement } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import './styles/glam.css';
import CheckIn from './pages/CheckIn';
import Wall from './pages/Wall';
import Admin from './pages/Admin';
import Raffle from './pages/Raffle';
import AdminGate from './components/AdminGate';
import Demo from './pages/Demo';
import { configError } from './lib/supabase';

const ConfigError = () => (
  <div className="page" style={{ justifyContent: 'center', textAlign: 'center' }}>
    <h1 className="chrome" style={{ fontSize: 40 }}>Amp not plugged in</h1>
    <p className="error" style={{ fontSize: 18 }}>{configError}</p>
    <p className="muted">Fix .env, then restart npm run dev.</p>
  </div>
);
const needsDb = (el: ReactElement) => (configError ? <ConfigError /> : el);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/checkin" element={needsDb(<CheckIn />)} />
        <Route path="/wall" element={needsDb(<Wall />)} />
        <Route path="/admin" element={needsDb(<AdminGate><Admin /></AdminGate>)} />
        <Route path="/raffle" element={needsDb(<AdminGate><Raffle /></AdminGate>)} />
        <Route path="/demo" element={<Demo />} />
        <Route path="*" element={<Navigate to="/checkin" replace />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>
);
