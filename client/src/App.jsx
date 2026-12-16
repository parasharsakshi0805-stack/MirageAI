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
import { ShellV3 } from './v3/ShellV3.jsx';
import { GateV3 } from './v3/GateV3.jsx';
import { LiveV3 } from './v3/LiveV3.jsx';
import { SessionDetailV3 } from './v3/SessionDetailV3.jsx';
import { TechniquesV3 } from './v3/TechniquesV3.jsx';
import { IndicatorsV3 } from './v3/IndicatorsV3.jsx';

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

function ProtectedShellV3() {
  if (!getToken()) {
    return <Navigate to="/" replace />;
  }
  return <ShellV3 />;
}

export function App() {
  const { layout } = useLayout();

  let gateEl = <GateV3 />;
  let shellEl = <ProtectedShellV3 />;
  let liveEl = <LiveV3 />;
  let detailEl = <SessionDetailV3 />;
  let techEl = <TechniquesV3 />;
  let indEl = <IndicatorsV3 />;

  if (layout === 'v1') {
    gateEl = <Gate />;
    shellEl = <ProtectedShellV1 />;
    liveEl = <Live />;
    detailEl = <SessionDetail />;
    techEl = <Techniques />;
    indEl = <Indicators />;
  } else if (layout === 'v2') {
    gateEl = <GateV2 />;
    shellEl = <ProtectedShellV2 />;
    liveEl = <LiveV2 />;
    detailEl = <SessionDetailV2 />;
    techEl = <TechniquesV2 />;
    indEl = <IndicatorsV2 />;
  }

  return (
    <Routes>
      <Route path="/" element={gateEl} />
      <Route element={shellEl}>
        <Route path="/live" element={liveEl} />
        <Route path="/sessions/:id" element={detailEl} />
        <Route path="/techniques" element={techEl} />
        <Route path="/indicators" element={indEl} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
export default App;
