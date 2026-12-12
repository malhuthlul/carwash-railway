import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { Spin } from 'antd';
import { api } from './api';
import Login from './pages/Login.jsx';
import Cashier from './pages/Cashier.jsx';
import OwnerLayout from './owner/OwnerLayout.jsx';

const SessionCtx = createContext(null);
export const useSession = () => useContext(SessionCtx);

export default function App() {
  const [me, setMe] = useState(undefined); // undefined = loading, null = signed out

  const refresh = useCallback(() => api('/api/me').then(setMe).catch(() => setMe(null)), []);
  useEffect(() => { refresh(); }, [refresh]);

  const logout = async () => {
    await api('/api/logout', { method: 'POST' });
    setMe(null);
  };

  if (me === undefined) {
    return <div style={{ display: 'grid', placeItems: 'center', height: '100vh' }}><Spin size="large" /></div>;
  }
  if (!me) return <Login onSignedIn={refresh} />;

  const home = me.role === 'owner' ? '/owner' : '/cashier';
  return (
    <SessionCtx.Provider value={{ me, refresh, logout }}>
      <Routes>
        <Route path="/cashier" element={<Cashier />} />
        <Route path="/owner/*" element={me.role === 'owner' ? <OwnerLayout /> : <Navigate to="/cashier" replace />} />
        <Route path="*" element={<Navigate to={home} replace />} />
      </Routes>
    </SessionCtx.Provider>
  );
}
