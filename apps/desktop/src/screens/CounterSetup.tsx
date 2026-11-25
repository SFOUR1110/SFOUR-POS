import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { registerCounter } from '../api/endpoints';
import { setApiBaseUrl } from '../api/client';

/**
 * First-launch screen. Detects this PC's identifier (hostname), lets the user
 * name the counter and point at the server, then registers it with the backend
 * and persists the result locally so this PC remembers which counter it is.
 */
export default function CounterSetup() {
  const navigate = useNavigate();
  const [pcIdentifier, setPcIdentifier] = useState('');
  const [preferredName, setPreferredName] = useState('');
  const [apiBaseUrl, setApiBase] = useState('http://localhost:4000');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    void (async () => {
      const id = await window.desktop.getPcIdentifier();
      setPcIdentifier(id);
      setPreferredName(id);
      const cfg = await window.desktop.getConfig();
      if (cfg.apiBaseUrl) setApiBase(cfg.apiBaseUrl);
    })();
  }, []);

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      setApiBaseUrl(apiBaseUrl);
      const counter = await registerCounter(pcIdentifier, preferredName);
      await window.desktop.saveConfig({
        counterId: counter.id,
        counterName: counter.name,
        apiBaseUrl,
      });
      navigate('/login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="center-screen">
      <form className="card" onSubmit={handleRegister}>
        <h1>Set up this counter</h1>
        <p className="subtitle">
          Register this PC as a billing counter. This happens once per machine.
        </p>

        {error && <div className="error">{error}</div>}

        <div className="field">
          <label>PC identifier (auto-detected)</label>
          <input value={pcIdentifier} readOnly />
        </div>

        <div className="field">
          <label>Counter name</label>
          <input
            value={preferredName}
            onChange={(e) => setPreferredName(e.target.value)}
            placeholder="e.g. Counter 1"
            required
          />
        </div>

        <div className="field">
          <label>Server address</label>
          <input
            value={apiBaseUrl}
            onChange={(e) => setApiBase(e.target.value)}
            placeholder="http://localhost:4000"
            required
          />
        </div>

        <button className="btn" type="submit" disabled={loading}>
          {loading ? 'Registering…' : 'Register counter'}
        </button>
      </form>
    </div>
  );
}
