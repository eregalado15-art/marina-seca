import { useEffect, useState, createContext, useContext, lazy, Suspense } from 'react';
import { Routes, Route, NavLink, useNavigate, Navigate, useLocation } from 'react-router-dom';
import { api } from './api.js';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Launches from './pages/Launches.jsx';
import Clients from './pages/Clients.jsx';
import ClientDetail from './pages/ClientDetail.jsx';
import Spaces from './pages/Spaces.jsx';
import Contracts from './pages/Contracts.jsx';
import Billing from './pages/Billing.jsx';
import Debtors from './pages/Debtors.jsx';
import Incidents from './pages/Incidents.jsx';
import Stats from './pages/Stats.jsx';
import Settings from './pages/Settings.jsx';
import Authorized from './pages/Authorized.jsx';
import Documents from './pages/Documents.jsx';
import Sea from './pages/Sea.jsx';
import Help from './pages/Help.jsx';

// Fondo de mar animado, uno solo para toda la app (no se recarga al cambiar de página)
const SeaBackground = lazy(() => import('./SeaBackground.jsx'));
function SeaLayer({ variant }) {
  return <><Suspense fallback={null}><SeaBackground /></Suspense><div className={`sea-scrim ${variant}`} aria-hidden="true" /></>;
}

const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);

const NAV = [
  ['/', 'Inicio', '⌂', true],
  ['/botaduras', 'Botaduras', '⚓', true],
  ['/mar', 'Estado del mar', '🌊', false],
  ['/clientes', 'Clientes', '👤', true],
  ['/autorizados', 'Autorizados', '🪪', false],
  ['/documentacion', 'Documentación', '🗂', false],
  ['/plazas', 'Plazas', '▦', false],
  ['/contratos', 'Contratos', '📄', false],
  ['/cobros', 'Cobros', '€', true],
  ['/morosos', 'Morosos', '⚠', false],
  ['/incidencias', 'Incidencias', '✚', false],
  ['/estadisticas', 'Estadísticas', '📊', false],
  ['/ajustes', 'Ajustes', '⚙', false],
  ['/ayuda', 'Ayuda y formación', '❓', false],
];

export default function App() {
  const [user, setUser] = useState(undefined);
  const [menu, setMenu] = useState(false);
  const nav = useNavigate();
  const loc = useLocation();

  useEffect(() => {
    api.get('/auth/me').then(setUser).catch(() => setUser(null));
    const out = () => setUser(null);
    window.addEventListener('auth:logout', out);
    return () => window.removeEventListener('auth:logout', out);
  }, []);

  // El fondo va siempre en la misma posición del árbol: no se recrea al entrar ni al cambiar de página
  const variant = !user || loc.pathname === '/' ? 'dark' : 'light';
  if (user === undefined) return <><SeaLayer variant={variant} /><div className="empty">Cargando…</div></>;
  if (!user) return <><SeaLayer variant={variant} /><Login onLogin={setUser} /></>;

  const logout = async () => { await api.post('/auth/logout'); setUser(null); nav('/'); };

  return (
    <><SeaLayer variant={variant} /><AuthCtx.Provider value={user}>
      <div className="layout">
        <aside className={`sidebar ${menu ? 'open' : ''}`} onClick={() => setMenu(false)}>
          <div className="brand"><img src="/icon.svg" alt="" /> Marina seca</div>
          <nav>
            {NAV.map(([to, label, icon]) => (
              <NavLink key={to} to={to} end={to === '/'}><span className="ni">{icon}</span>{label}</NavLink>
            ))}
          </nav>
          <div className="me">
            <span>{user.name}<small>{user.role === 'admin' ? 'Administrador' : 'Personal'}</small></span>
            <button className="link" onClick={logout}>Salir</button>
          </div>
        </aside>
        {menu && <div className="scrim" onClick={() => setMenu(false)} />}
        <main>
          <div className="topbar">
            <button className="icon-btn" onClick={() => setMenu(true)} aria-label="Menú">☰</button>
            <span>Marina seca</span>
          </div>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/botaduras" element={<Launches />} />
            <Route path="/solicitar-botadura" element={<Navigate to="/botaduras" replace />} />
            {/* enlaces antiguos */}
            <Route path="/botadas" element={<Navigate to="/botaduras" replace />} />
            <Route path="/solicitar-botada" element={<Navigate to="/botaduras" replace />} />
            <Route path="/mar" element={<Sea />} />
            <Route path="/clientes" element={<Clients />} />
            <Route path="/clientes/:id" element={<ClientDetail />} />
            <Route path="/autorizados" element={<Authorized />} />
            <Route path="/documentacion" element={<Documents />} />
            <Route path="/plazas" element={<Spaces />} />
            <Route path="/contratos" element={<Contracts />} />
            <Route path="/cobros" element={<Billing />} />
            <Route path="/morosos" element={<Debtors />} />
            <Route path="/incidencias" element={<Incidents />} />
            <Route path="/estadisticas" element={<Stats />} />
            <Route path="/ajustes" element={<Settings />} />
            <Route path="/ayuda" element={<Help />} />
            <Route path="*" element={<Navigate to="/" />} />
          </Routes>
        </main>
        <nav className="tabbar">
          {NAV.filter((n) => n[3]).map(([to, label, icon]) => (
            <NavLink key={to} to={to} end={to === '/'}><span className="ni">{icon}</span>{label}</NavLink>
          ))}
          <button onClick={() => setMenu(true)}><span className="ni">☰</span>Más</button>
        </nav>
      </div>
    </AuthCtx.Provider></>
  );
}
