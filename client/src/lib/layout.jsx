import { createContext, useContext, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

const LAYOUT_KEY = 'mirage_layout';
const VALID_LAYOUTS = new Set(['v1', 'v2', 'v3']);
const LayoutContext = createContext({
  layout: 'v3',
  switchLayout: () => {},
});

function readInitialLayout() {
  const params = new URLSearchParams(window.location.search);
  const fromUrl = params.get('layout');
  if (VALID_LAYOUTS.has(fromUrl)) {
    sessionStorage.setItem(LAYOUT_KEY, fromUrl);
    return fromUrl;
  }
  const stored = sessionStorage.getItem(LAYOUT_KEY);
  if (VALID_LAYOUTS.has(stored)) {
    return stored;
  }
  return 'v3';
}

export function LayoutProvider({ children }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [layout, setLayout] = useState(readInitialLayout);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const fromUrl = params.get('layout');
    if (VALID_LAYOUTS.has(fromUrl)) {
      sessionStorage.setItem(LAYOUT_KEY, fromUrl);
      setLayout(fromUrl);
    }
  }, [location.search]);

  useEffect(() => {
    document.documentElement.dataset.layout = layout;
  }, [layout]);

  const switchLayout = (nextLayout) => {
    const normalized = VALID_LAYOUTS.has(nextLayout) ? nextLayout : 'v3';
    sessionStorage.setItem(LAYOUT_KEY, normalized);
    setLayout(normalized);

    const params = new URLSearchParams(location.search);
    params.set('layout', normalized);
    navigate(`${location.pathname}?${params.toString()}`, { replace: true });
  };

  return (
    <LayoutContext.Provider value={{ layout, switchLayout }}>
      {children}
    </LayoutContext.Provider>
  );
}

export function useLayout() {
  return useContext(LayoutContext);
}
