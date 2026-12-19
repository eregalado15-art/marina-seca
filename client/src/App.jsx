import { useEffect, useState, createContext, useContext, lazy, Suspense, Fragment } from 'react';
import { Routes, Route, NavLink, useNavigate, Navigate, useLocation } from 'react-router-dom';
import { api, publicInfo } from './api.js';
import { LangSwitch } from './ui.jsx';
import StaffLogin, { ResetPassword } from './pages/Login.jsx';
import PublicPage, { PrivacyPage, BrandLoader } from './pages/Public.jsx';
import { NotesLayer } from './info.jsx';
import { DemoBanner } from './demo.jsx';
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
import { t, L, useLang } from './i18n.js';

// Fondo de mar animado, uno solo para toda la app (no se recarga al cambiar de página)
const SeaBackground = lazy(() => import('./SeaBackground.jsx'));
function SeaLayer({ variant }) {
  return <><Suspense fallback={null}><SeaBackground /></Suspense><div className={`sea-scrim ${variant}`} aria-hidden="true" /></>;
}

const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);

const NAV = L([
  ['/panel', "Inicio", '⌂', true],
  ['/botaduras', "Botaduras", '⚓', true],
  ['/mar', "Estado del mar", '🌊', false],
  ['/clientes', "Clientes", '👤', true],
  ['/autorizados', "Autorizados", '🪪', false],
  ['/documentacion', "Documentación", '🗂', false],
  ['/plazas', "Plazas", '▦', false],
  ['/contratos', "Contratos", '📄', false],
  ['/cobros', "Cobros", '€', true],
  ['/morosos', "Morosos", '⚠', false],
  ['/incidencias', "Incidencias", '✚', false],
  ['/estadisticas', "Estadísticas", '📊', false],
  ['/ajustes', "Ajustes", '⚙', false],
  ['/ayuda', "Ayuda y formación", '❓', false],
]);

// Rutas públicas: se ven sin iniciar sesión (y también con sesión)
const PUBLIC = ['/', '/solicitar-botadura', '/solicitar-botada', '/privacidad', '/restablecer'];

export default function App() {
  const lg = useLang();
  const [user, setUser] = useState(undefined);
  const [demo, setDemo] = useState(false);
  const [menu, setMenu] = useState(false);
  const nav = useNavigate();
  const loc = useLocation();

  useEffect(() => {
    api.get('/auth/me').then(setUser).catch(() => setUser(null));
    publicInfo().then((i) => setDemo(!!i.demo)).catch(() => {});
    const out = () => setUser(null);
    window.addEventListener('auth:logout', out);
    return () => window.removeEventListener('auth:logout', out);
  }, []);

  const path = loc.pathname.replace(/\/+$/, '') || '/';
  const isPublic = PUBLIC.includes(path);
  // El fondo va siempre en la misma posición del árbol: no se recrea al entrar, al cambiar de página ni de idioma
  const variant = isPublic || !user || path === '/panel' ? 'dark' : 'light';

  let content;
  if (isPublic) {
    content = (
      <Routes>
        <Route path="/privacidad" element={<PrivacyPage user={user} />} />
        <Route path="/restablecer" element={<ResetPassword />} />
        <Route path="*" element={<PublicPage user={user} />} />
      </Routes>
    );
  } else if (user === undefined) {
    content = <div className="splash"><BrandLoader /></div>;
  } else if (!user) {
    content = <StaffLogin onLogin={(u) => { setUser(u); if (path === '/acceso') nav('/panel', { replace: true }); }} />;
  } else {
    const logout = async () => { await api.post('/auth/logout'); setUser(null); nav('/acceso'); };
    content = (
      <AuthCtx.Provider value={user}>
        <div className="layout">
          <aside className={`sidebar ${menu ? 'open' : ''}`} onClick={() => setMenu(false)}>
            <div className="brand"><img src="/icon.svg" alt="" /> Marina seca</div>
            <nav>
              {NAV.map(([to, label, icon]) => (
                <NavLink key={to} to={to} end={to === '/panel'}><span className="ni">{icon}</span>{label}</NavLink>
              ))}
              <NavLink to="/" end><span className="ni">🔗</span>{t("Portada pública")}</NavLink>
            </nav>
            <div className="side-lang"><span>🌐</span><LangSwitch dark /></div>
            <div className="me">
              <span>{user.name}<small>{user.role === 'admin' ? t("Administrador") : t("Personal")}</small></span>
              <button className="link" onClick={logout}>{t("Salir")}</button>
            </div>
          </aside>
          {menu && <div className="scrim" onClick={() => setMenu(false)} />}
          <main>
            <div className="topbar">
              <button className="icon-btn" onClick={() => setMenu(true)} aria-label={t("Menú")}>☰</button>
              <span>Marina seca</span>
            </div>
            {demo && <DemoBanner />}
            <Routes>
              <Route path="/panel" element={<Dashboard />} />
              <Route path="/acceso" element={<Navigate to="/panel" replace />} />
              <Route path="/botaduras" element={<Launches />} />
              {/* enlaces antiguos */}
              <Route path="/botadas" element={<Navigate to="/botaduras" replace />} />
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
              <Route path="*" element={<Navigate to="/panel" />} />
            </Routes>
          </main>
          <nav className="tabbar">
            {NAV.filter((n) => n[3]).map(([to, label, icon]) => (
              <NavLink key={to} to={to} end={to === '/panel'}><span className="ni">{icon}</span>{label}</NavLink>
            ))}
            <button onClick={() => setMenu(true)}><span className="ni">☰</span>{t("Más")}</button>
          </nav>
        </div>
      </AuthCtx.Provider>
    );
  }

  return (
    <>
      <SeaLayer variant={variant} />
      {/* Al cambiar de idioma se vuelven a montar las pantallas (sin recargar la página) */}
      <Fragment key={lg}>
        {content}
        <NotesLayer showButton={demo || (!!user && !isPublic)} />
      </Fragment>
    </>
  );
}
