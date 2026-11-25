import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  registerCounter,
  setupBulkCounters,
  listCountersPublic,
  type Counter,
} from '../api/endpoints';
import { setApiBaseUrl } from '../api/client';
import { useBusiness, type BusinessType } from '../store/business';

// ── Types ──────────────────────────────────────────────────────────

interface CounterDraft {
  name: string;
  billPrefix: string;
}

type SetupMode = 'main' | 'join'; // main = server PC, join = counter PC

// ── Business type options ─────────────────────────────────────────
const BIZ_OPTIONS: { value: BusinessType; label: string; desc: string; icon: string }[] = [
  { value: 'GENERAL', label: 'General Retail / Kirana', desc: 'Grocery, stationery, any retail shop', icon: '🛒' },
  { value: 'DAIRY',   label: 'Dairy / Milk Shop',       desc: 'Milk, curd, ghee, farmer milk collection', icon: '🥛' },
  { value: 'SUPERMARKET', label: 'Supermarket',         desc: 'Barcode scanning, MRP, GST invoicing', icon: '🏪' },
];

// ── Step progress dots ────────────────────────────────────────────
function StepDots({ total, current }: { total: number; current: number }) {
  return (
    <div className="wizard-steps">
      {Array.from({ length: total }, (_, i) => (
        <div
          key={i}
          className={`wizard-step-dot ${i < current ? 'done' : i === current ? 'active' : ''}`}
        />
      ))}
    </div>
  );
}

// ── Main wizard component ─────────────────────────────────────────
export default function Wizard() {
  const navigate = useNavigate();
  const { setType: setBizType } = useBusiness();

  const TOTAL_STEPS = 5;
  const [step, setStep] = useState(0);

  // Step 2 — business type
  const [bizType, setBizTypeLocal] = useState<BusinessType>('GENERAL');

  // Step 3 — shop details
  const [shopName, setShopName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [shopPhone, setShopPhone] = useState('');
  const [shopAddress, setShopAddress] = useState('');
  const [shopGstin, setShopGstin] = useState('');

  // Step 4 — counter setup
  const [serverAddress, setServerAddress] = useState('http://localhost:4000');
  const [setupMode, setSetupMode] = useState<SetupMode>('main');
  const [pcIdentifier, setPcIdentifier] = useState('');
  const [counterCount, setCounterCount] = useState(1);
  const [counters, setCounters] = useState<CounterDraft[]>([
    { name: 'Counter 1', billPrefix: 'C1' },
  ]);
  // For join mode — existing counters to pick from
  const [existingCounters, setExistingCounters] = useState<Counter[]>([]);
  const [selectedCounterId, setSelectedCounterId] = useState<number | ''>('');
  const [fetchingCounters, setFetchingCounters] = useState(false);

  // Status
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    void window.desktop.getPcIdentifier().then(setPcIdentifier);
    void window.desktop.getConfig().then((cfg) => {
      if (cfg.apiBaseUrl) setServerAddress(cfg.apiBaseUrl);
    });
  }, []);

  // ── Counter draft helpers ───────────────────────────────────────

  function syncCounterDrafts(n: number) {
    setCounterCount(n);
    setCounters((prev) => {
      const result: CounterDraft[] = [];
      for (let i = 0; i < n; i++) {
        result.push(prev[i] ?? { name: `Counter ${i + 1}`, billPrefix: `C${i + 1}` });
      }
      return result;
    });
  }

  function updateCounter(i: number, patch: Partial<CounterDraft>) {
    setCounters((prev) => prev.map((c, idx) => idx === i ? { ...c, ...patch } : c));
  }

  // ── Fetch existing counters (join mode) ─────────────────────────

  async function fetchExistingCounters() {
    setFetchingCounters(true);
    setError('');
    try {
      setApiBaseUrl(serverAddress);
      const list = await listCountersPublic();
      setExistingCounters(list);
      if (list.length > 0) setSelectedCounterId(list[0].id);
    } catch {
      setError('Could not connect to server. Check the server address and make sure the server is running.');
      setExistingCounters([]);
    } finally { setFetchingCounters(false); }
  }

  // ── Navigation ─────────────────────────────────────────────────

  function next() { setError(''); setStep((s) => s + 1); }
  function back() { setError(''); setStep((s) => s - 1); }

  function validateStep3() {
    if (!shopName.trim()) { setError('Shop name is required'); return false; }
    return true;
  }

  async function validateAndProceedStep4() {
    setError('');
    setApiBaseUrl(serverAddress);
    if (setupMode === 'main') {
      next();
    } else {
      // Join mode: fetch counters to confirm server is reachable
      await fetchExistingCounters();
      if (existingCounters.length > 0 || error === '') next();
    }
  }

  // ── Final step — complete setup ─────────────────────────────────

  async function completeSetup() {
    setLoading(true);
    setError('');
    try {
      setApiBaseUrl(serverAddress);

      let assignedCounter: Counter;

      if (setupMode === 'main') {
        // Create all counters
        const created = await setupBulkCounters(counters);
        // Bind this PC to the first counter. If that counter already exists,
        // the server returns it instead of failing the setup.
        assignedCounter = await registerCounter(pcIdentifier, counters[0].name);
        if (!assignedCounter?.id) assignedCounter = created[0];
      } else {
        // Join mode: register this PC to the selected existing counter
        const selected = existingCounters.find((c) => c.id === Number(selectedCounterId));
        if (!selected) { setError('Select a counter'); setLoading(false); return; }
        assignedCounter = await registerCounter(pcIdentifier, selected.name);
      }

      // Save local config
      await window.desktop.saveConfig({
        counterId: assignedCounter.id,
        counterName: assignedCounter.name,
        apiBaseUrl: serverAddress,
        setupDone: true,
        // Store wizard shop details to be flushed to server after first login
        pendingShopName: shopName,
        pendingShopPhone: shopPhone,
        pendingShopAddress: shopAddress,
        pendingShopGstin: shopGstin,
        pendingBusinessType: bizType,
      });

      // Update the business store
      setBizType(bizType);

      // Move to final step
      next();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Setup failed. Check server connection.');
    } finally { setLoading(false); }
  }

  // ── Steps rendering ────────────────────────────────────────────

  // Step 0 — Welcome
  if (step === 0) {
    return (
      <div className="wizard-wrap">
        <div className="wizard-card">
          <StepDots total={TOTAL_STEPS} current={0} />
          <div style={{ textAlign: 'center', padding: '20px 0' }}>
            <div style={{ fontSize: 64, marginBottom: 16 }}>🏪</div>
            <div className="wizard-title">Welcome to SFOUR</div>
            <div className="wizard-sub">
              Professional billing for every retail business.
              Let's set up your shop in 4 quick steps.
            </div>
            <button className="btn" onClick={next} style={{ maxWidth: 280, margin: '0 auto' }}>
              Get Started →
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Step 1 — Business type
  if (step === 1) {
    return (
      <div className="wizard-wrap">
        <div className="wizard-card">
          <StepDots total={TOTAL_STEPS} current={1} />
          <div className="wizard-title">What type of shop do you run?</div>
          <div className="wizard-sub">This sets which features appear in the app.</div>

          {BIZ_OPTIONS.map((opt) => (
            <div
              key={opt.value}
              className={`biz-option ${bizType === opt.value ? 'selected' : ''}`}
              onClick={() => setBizTypeLocal(opt.value)}
            >
              <div className="biz-option-icon">{opt.icon}</div>
              <div>
                <div className="biz-option-title">{opt.label}</div>
                <div className="biz-option-desc">{opt.desc}</div>
              </div>
              {bizType === opt.value && (
                <span style={{ marginLeft: 'auto', color: 'var(--accent)', fontSize: 20 }}>✓</span>
              )}
            </div>
          ))}

          <div className="wizard-nav">
            <button className="btn btn-sm btn-secondary" onClick={back}>← Back</button>
            <button className="btn btn-sm" onClick={next}>Next →</button>
          </div>
        </div>
      </div>
    );
  }

  // Step 2 — Shop details
  if (step === 2) {
    return (
      <div className="wizard-wrap">
        <div className="wizard-card">
          <StepDots total={TOTAL_STEPS} current={2} />
          <div className="wizard-title">Tell us about your shop</div>
          <div className="wizard-sub">These details appear on receipts and reports.</div>

          {error && <div className="error">{error}</div>}

          <div className="field">
            <label>Shop name *</label>
            <input
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
              placeholder="e.g. Krishna General Store"
              autoFocus
            />
          </div>
          <div className="field">
            <label>Owner name</label>
            <input
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
              placeholder="e.g. Ramesh Patel"
            />
          </div>
          <div className="row-2">
            <div className="field">
              <label>Phone</label>
              <input
                value={shopPhone}
                onChange={(e) => setShopPhone(e.target.value)}
                placeholder="9876543210"
              />
            </div>
            <div className="field">
              <label>GSTIN (optional)</label>
              <input
                value={shopGstin}
                onChange={(e) => setShopGstin(e.target.value)}
                placeholder="22AAAAA0000A1Z5"
              />
            </div>
          </div>
          <div className="field">
            <label>Address</label>
            <input
              value={shopAddress}
              onChange={(e) => setShopAddress(e.target.value)}
              placeholder="Shop address"
            />
          </div>

          <div className="wizard-nav">
            <button className="btn btn-sm btn-secondary" onClick={back}>← Back</button>
            <button
              className="btn btn-sm"
              onClick={() => { if (validateStep3()) next(); }}
            >
              Next →
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Step 3 — Counter setup
  if (step === 3) {
    return (
      <div className="wizard-wrap">
        <div className="wizard-card" style={{ maxWidth: 600 }}>
          <StepDots total={TOTAL_STEPS} current={3} />
          <div className="wizard-title">Set up billing counters</div>
          <div className="wizard-sub">
            Is this PC the main server, or is it joining an existing setup?
          </div>

          {/* Setup mode toggle */}
          <div style={{ display: 'flex', gap: 10, marginBottom: 20 }}>
            {[
              { v: 'main' as SetupMode, label: '🖥️ This is the main PC', desc: 'Create all counters here' },
              { v: 'join' as SetupMode, label: '🔗 Join existing setup', desc: 'Connect to an already-running server' },
            ].map(({ v, label, desc }) => (
              <div
                key={v}
                className={`biz-option ${setupMode === v ? 'selected' : ''}`}
                style={{ flex: 1, cursor: 'pointer' }}
                onClick={() => { setSetupMode(v); setError(''); }}
              >
                <div>
                  <div className="biz-option-title" style={{ fontSize: 13 }}>{label}</div>
                  <div className="biz-option-desc">{desc}</div>
                </div>
              </div>
            ))}
          </div>

          {/* Server address (always shown) */}
          <div className="field">
            <label>Server address</label>
            <input
              value={serverAddress}
              onChange={(e) => setServerAddress(e.target.value)}
              placeholder="http://localhost:4000"
            />
          </div>

          {/* Main PC mode — define all counters */}
          {setupMode === 'main' && (
            <>
              <div className="field">
                <label>Number of billing counters</label>
                <select
                  className="input-sm"
                  style={{ width: 120 }}
                  value={counterCount}
                  onChange={(e) => syncCounterDrafts(Number(e.target.value))}
                >
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>
              </div>

              <div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 100px', gap: 8, marginBottom: 6 }}>
                  <span className="muted" style={{ fontSize: 12 }}>Counter name</span>
                  <span className="muted" style={{ fontSize: 12 }}>Bill prefix</span>
                </div>
                {counters.map((c, i) => (
                  <div
                    key={i}
                    style={{ display: 'grid', gridTemplateColumns: '1fr 100px', gap: 8, marginBottom: 8 }}
                  >
                    <input
                      className="input-sm"
                      value={c.name}
                      onChange={(e) => updateCounter(i, { name: e.target.value })}
                      placeholder={`Counter ${i + 1}`}
                    />
                    <input
                      className="input-sm"
                      value={c.billPrefix}
                      onChange={(e) => updateCounter(i, { billPrefix: e.target.value })}
                      placeholder={`C${i + 1}`}
                    />
                  </div>
                ))}
                <p className="muted" style={{ fontSize: 11, marginTop: 4 }}>
                  Bill prefix is the code used in bill numbers (e.g. C1-0001, C2-0001).
                  This PC will be registered as: <strong>{counters[0]?.name}</strong>
                </p>
              </div>
            </>
          )}

          {/* Join mode — pick which counter this PC is */}
          {setupMode === 'join' && (
            <>
              <button
                type="button"
                className="btn btn-sm btn-secondary"
                style={{ marginBottom: 12 }}
                onClick={fetchExistingCounters}
                disabled={fetchingCounters}
              >
                {fetchingCounters ? 'Connecting…' : '🔄 Fetch counters from server'}
              </button>

              {existingCounters.length > 0 && (
                <div className="field">
                  <label>This PC is:</label>
                  <select
                    value={selectedCounterId}
                    onChange={(e) => setSelectedCounterId(Number(e.target.value))}
                  >
                    {existingCounters.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
              )}
            </>
          )}

          {error && <div className="error">{error}</div>}

          <div className="wizard-nav">
            <button className="btn btn-sm btn-secondary" onClick={back}>← Back</button>
            <button
              className="btn btn-sm"
              onClick={validateAndProceedStep4}
              disabled={fetchingCounters}
            >
              Next →
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Step 4 — Confirm + finish
  if (step === 4) {
    const selectedCounter =
      setupMode === 'join'
        ? existingCounters.find((c) => c.id === Number(selectedCounterId))
        : null;

    return (
      <div className="wizard-wrap">
        <div className="wizard-card">
          <StepDots total={TOTAL_STEPS} current={4} />
          <div className="wizard-title">Almost done!</div>
          <div className="wizard-sub">Review your setup and click Finish.</div>

          <div className="wizard-summary">
            <div className="wizard-summary-row">
              <span className="muted">Business type</span>
              <span>
                {BIZ_OPTIONS.find((b) => b.value === bizType)?.icon}{' '}
                {BIZ_OPTIONS.find((b) => b.value === bizType)?.label}
              </span>
            </div>
            <div className="wizard-summary-row">
              <span className="muted">Shop name</span>
              <span>{shopName}</span>
            </div>
            {shopPhone && (
              <div className="wizard-summary-row">
                <span className="muted">Phone</span>
                <span>{shopPhone}</span>
              </div>
            )}
            <div className="wizard-summary-row">
              <span className="muted">Server</span>
              <span>{serverAddress}</span>
            </div>
            {setupMode === 'main' ? (
              <div className="wizard-summary-row">
                <span className="muted">Counters to create</span>
                <span>{counters.map((c) => c.name).join(', ')}</span>
              </div>
            ) : (
              <div className="wizard-summary-row">
                <span className="muted">This PC is</span>
                <span>{selectedCounter?.name ?? '—'}</span>
              </div>
            )}
            <div className="wizard-summary-row">
              <span className="muted">This PC identifier</span>
              <span className="muted" style={{ fontSize: 12 }}>{pcIdentifier}</span>
            </div>
          </div>

          {error && <div className="error">{error}</div>}

          <div className="wizard-nav">
            <button className="btn btn-sm btn-secondary" onClick={back} disabled={loading}>
              ← Back
            </button>
            <button className="btn btn-sm" onClick={completeSetup} disabled={loading}>
              {loading ? 'Setting up…' : '✓ Finish Setup'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Step 5 — Success
  return (
    <div className="wizard-wrap">
      <div className="wizard-card" style={{ textAlign: 'center' }}>
        <StepDots total={TOTAL_STEPS} current={5} />
        <div className="wizard-success-icon">🎉</div>
        <div className="wizard-title">Setup complete!</div>
        <div className="wizard-sub" style={{ marginBottom: 24 }}>
          SFOUR is ready to use. Sign in with your owner credentials to continue.
          {setupMode === 'main' && (
            <><br /><br />
            <strong>Important:</strong> Other counter PCs can now run the wizard and join as Counter 2, 3, etc.
            Enter the server address: <strong>{serverAddress}</strong>
            </>
          )}
        </div>
        <button
          className="btn"
          style={{ maxWidth: 240, margin: '0 auto' }}
          onClick={() => navigate('/login')}
        >
          Go to Login →
        </button>
      </div>
    </div>
  );
}
