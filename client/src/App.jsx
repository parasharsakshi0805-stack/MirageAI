import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { getToken } from './lib/api.js';
import { useLayout } from './lib/layout.jsx';
import { Masthead } from './components/Masthead.jsx';
import { Gate } from './pages/Gate.jsx';
import { Live } from './pages/Live.jsx';
import { SessionDetail } from './pages/SessionDetail.jsx';
import { Techniques } from './pages/Techniques.jsx';
import { Indicators } from './pages/Indicators.jsx';
import { ShellV2 } from './v2/ShellV2.jsx';
import { GateV2 } from './v2/GateV2.jsx';
import { LiveV2 } from './v2/LiveV2.jsx';
import { SessionDetailV2 } from './v2/SessionDetailV2.jsx';
import { TechniquesV2 } from './v2/TechniquesV2.jsx';
import { IndicatorsV2 } from './v2/IndicatorsV2.jsx';

function ProtectedShellV1() {
  if (!getToken()) {
    return <Navigate to="/" replace />;
  }
  return (
    <div className="app-shell">
      <Masthead />
      <Outlet />
    </div>
  );
}

function ProtectedShellV2() {
  if (!getToken()) {
    return <Navigate to="/" replace />;
  }
  return <ShellV2 />;
}

export function App() {
  const { layout } = useLayout();
  const isV1 = layout === 'v1';

  return (
    <Routes>
      <Route path="/" element={isV1 ? <Gate /> : <GateV2 />} />
      <Route element={isV1 ? <ProtectedShellV1 /> : <ProtectedShellV2 />}>
        <Route path="/live" element={isV1 ? <Live /> : <LiveV2 />} />
        <Route path="/sessions/:id" element={isV1 ? <SessionDetail /> : <SessionDetailV2 />} />
        <Route path="/techniques" element={isV1 ? <Techniques /> : <TechniquesV2 />} />
        <Route path="/indicators" element={isV1 ? <Indicators /> : <IndicatorsV2 />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
export default App;
