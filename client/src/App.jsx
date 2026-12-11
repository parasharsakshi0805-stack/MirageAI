import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { getToken } from './lib/api.js';
import { Masthead } from './components/Masthead.jsx';
import { Gate } from './pages/Gate.jsx';
import { Live } from './pages/Live.jsx';
import { SessionDetail } from './pages/SessionDetail.jsx';
import { Techniques } from './pages/Techniques.jsx';
import { Indicators } from './pages/Indicators.jsx';

function ProtectedShell() {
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

export function App() {
  return (
    <Routes>
      <Route path="/" element={<Gate />} />
      <Route element={<ProtectedShell />}>
        <Route path="/live" element={<Live />} />
        <Route path="/sessions/:id" element={<SessionDetail />} />
        <Route path="/techniques" element={<Techniques />} />
        <Route path="/indicators" element={<Indicators />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
export default App;
