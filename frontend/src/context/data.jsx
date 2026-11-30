import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import { fromApiVehicle, DEF_MARCAS } from '../lib/vehicle';

// Stock, clientes y marcas del concesionario, compartidos por todas las pantallas
const DataContext = createContext(null);

const fromApiClient = c => ({
  id: c.id, nombre: c.nombre || '', telefono: c.telefono || '', email: c.email || '', dni: c.dni || '',
  direccion: c.direccion || '', notas: c.notas || '', vehiculoId: c.vehicle_id ? String(c.vehicle_id) : '',
  createdAt: c.created_at,
});

export function DataProvider({ children }) {
  const [vehicles, setVehicles] = useState([]);
  const [clients, setClients] = useState([]);
  const [customMarcas, setCustomMarcas] = useState([]);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);

  const reloadVehicles = useCallback(async () => {
    setVehicles((await api.get('/vehicles')).map(fromApiVehicle));
  }, []);
  const reloadClients = useCallback(async () => {
    setClients((await api.get('/clients')).map(fromApiClient));
  }, []);

  const reload = useCallback(async () => {
    try {
      setError(null);
      const [v, c, m] = await Promise.all([api.get('/vehicles'), api.get('/clients'), api.get('/vehicles/stats/marcas')]);
      setVehicles(v.map(fromApiVehicle));
      setClients(c.map(fromApiClient));
      setCustomMarcas(m.custom || []);
      setStatus('ready');
    } catch (err) {
      setError(err.message);
      setStatus(s => (s === 'ready' ? 'ready' : 'error'));
    }
  }, []);

  useEffect(() => { reload(); }, [reload]);

  const addMarca = useCallback(async nombre => {
    const m = nombre.trim();
    if (!m) return;
    setCustomMarcas(prev => (prev.includes(m) ? prev : [...prev, m]));
    try { await api.post('/vehicles/stats/marcas', { nombre: m }); } catch { /* no crítico */ }
  }, []);

  const value = useMemo(() => ({
    vehicles, clients, status, error, reload, reloadVehicles, reloadClients, addMarca,
    marcas: [...new Set([...DEF_MARCAS, ...customMarcas, ...vehicles.map(v => v.marca).filter(Boolean)])].sort((a, b) => a.localeCompare(b, 'es')),
    stock: vehicles.filter(v => !v.vendido),
    sold: vehicles.filter(v => v.vendido),
  }), [vehicles, clients, status, error, reload, reloadVehicles, reloadClients, addMarca, customMarcas]);

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export const useData = () => useContext(DataContext);
