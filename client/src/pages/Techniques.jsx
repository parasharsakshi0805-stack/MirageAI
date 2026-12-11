import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { clearToken, fetchStats, getToken, UnauthorizedError } from '../lib/api.js';
import { connectSocket } from '../lib/socket.js';
import { TechniqueMatrix } from '../components/TechniqueMatrix.jsx';
import { LoadingLine } from '../components/Wordmark.jsx';

export function Techniques() {
  const navigate = useNavigate();
  const [techniques, setTechniques] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadStats = useCallback(async () => {
    try {
      const stats = await fetchStats();
      setTechniques(stats.techniqueFrequency || []);
      setError('');
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        clearToken();
        navigate('/', { replace: true });
        return;
      }
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  useEffect(() => {
    const token = getToken();
    if (!token) return undefined;
    const socket = connectSocket(token);
    socket.on('event:classified', () => {
      loadStats();
    });
    return () => {
      socket.disconnect();
    };
  }, [loadStats]);

  return (
    <main className="page-container">
      <h1 className="page-title">MITRE ATT&amp;CK matrix</h1>
      {error ? (
        <p className="error-text" role="alert">
          {error}
        </p>
      ) : null}
      {loading ? (
        <LoadingLine label="Loading techniques" />
      ) : (
        <TechniqueMatrix techniques={techniques} />
      )}
    </main>
  );
}
