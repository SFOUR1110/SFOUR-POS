import { useEffect, useState } from 'react';
import { Outlet, useNavigate, NavLink } from 'react-router-dom';
import { useAuth } from '../store/auth';
import { useTheme } from '../store/theme';
import { useSidebar } from '../store/sidebar';
import { useBusiness } from '../store/business';
import { logout } from '../api/endpoints';
import type { LocalConfig } from '../global';

export default function AppShell() {
  const navigate = useNavigate();
  const { user, clear } = useAuth();
  const { theme, toggle: toggleTheme } = useTheme();
  const { collapsed, toggle: toggleSidebar } = useSidebar();
  const [config, setConfig] = useState<LocalConfig>({});
  const [freezeHover, setFreezeHover] = useState(false);

  useEffect(() => {
    setFreezeHover(true);
  }, [collapsed]);

  useEffect(() => {
    void window.desktop.getConfig().then(setConfig);
  }, []);

  async function handleLogout() {
    try { await logout(); } catch { /* ignore */ }
    clear();
    navigate('/login');
  }

  const isOwner = user?.role === 'OWNER';
  const bizType = useBusiness((s) => s.type);
  const isDairy = bizType === 'DAIRY';
  const isSuper = bizType === 'SUPERMARKET';

  return (
    <div className="app-layout">
      {/* ── Sidebar ──────────────────────────────────────── */}
      <aside
        className={`sidebar${collapsed ? ' collapsed' : ''}${freezeHover ? ' freeze-hover' : ''}`}
        onMouseMove={() => { if (freezeHover) setFreezeHover(false); }}
      >
        <div className="brand">
          <span>🏪</span>
          {!collapsed && <span className="brand-text">SFOUR</span>}
        </div>

        {/* ── Billing (always visible) ─────────────────── */}
        <div className="nav-group">
          <div className="nav-group-label">Billing</div>
          <NavLink to="/billing" end>
            <span className="nav-icon">🧾</span>
            {!collapsed && <span className="nav-label">New Bill</span>}
          </NavLink>
        </div>

        {/* ── Reports (always visible) ─────────────────── */}
        <div className="nav-group">
          <div className="nav-group-label">Reports</div>
          <NavLink to="/reports/sales" end>
            <span className="nav-icon">📊</span>
            {!collapsed && <span className="nav-label">Sales Report</span>}
          </NavLink>
          <NavLink to="/reports/products" end>
            <span className="nav-icon">🏷️</span>
            {!collapsed && <span className="nav-label">Product Sales</span>}
          </NavLink>
          <NavLink to="/reports/profit" end>
            <span className="nav-icon">💰</span>
            {!collapsed && <span className="nav-label">Profit Report</span>}
          </NavLink>
          <NavLink to="/reports/stock" end>
            <span className="nav-icon">📦</span>
            {!collapsed && <span className="nav-label">Stock Report</span>}
          </NavLink>
        </div>

        {/* ── Overview (always visible) ────────────────── */}
        <div className="nav-group">
          <div className="nav-group-label">Overview</div>
          <NavLink to="/" end>
            <span className="nav-icon">🏠</span>
            {!collapsed && <span className="nav-label">Dashboard</span>}
          </NavLink>
          <NavLink to="/stock/live" end>
            <span className="nav-icon">📦</span>
            {!collapsed && <span className="nav-label">Live Stock</span>}
          </NavLink>
          <NavLink to="/stock/ledger" end>
            <span className="nav-icon">📋</span>
            {!collapsed && <span className="nav-label">Stock Ledger</span>}
          </NavLink>
          <NavLink to="/customers">
            <span className="nav-icon">💳</span>
            {!collapsed && <span className="nav-label">Customers</span>}
          </NavLink>
        </div>

        {/* ── Procurement (always visible) ─────────────── */}
        <div className="nav-group">
          <div className="nav-group-label">Procurement</div>
          <NavLink to="/purchase">
            <span className="nav-icon">🛒</span>
            {!collapsed && <span className="nav-label">Purchases</span>}
          </NavLink>
          {/* Milk Collection — DAIRY only */}
          {isDairy && (
            <NavLink to="/milk" end>
              <span className="nav-icon">🥛</span>
              {!collapsed && <span className="nav-label">Milk Collection</span>}
            </NavLink>
          )}
        </div>

        {/* ── Masters (owner only) ──────────────────────── */}
        {isOwner && (
          <div className="nav-group">
            <div className="nav-group-label">Masters</div>
            <NavLink to="/masters/categories" end>
              <span className="nav-icon">🏷️</span>
              {!collapsed && <span className="nav-label">Categories</span>}
            </NavLink>
            <NavLink to="/masters/products" end>
              <span className="nav-icon">🧴</span>
              {!collapsed && <span className="nav-label">Products</span>}
            </NavLink>
            <NavLink to="/masters/suppliers" end>
              <span className="nav-icon">🏭</span>
              {!collapsed && <span className="nav-label">Suppliers</span>}
            </NavLink>
            {/* Farmers — DAIRY only */}
            {isDairy && (
              <NavLink to="/masters/farmers" end>
                <span className="nav-icon">👨‍🌾</span>
                {!collapsed && <span className="nav-label">Farmers</span>}
              </NavLink>
            )}
            <NavLink to="/print-profiles" end>
              <span className="nav-icon">🖨️</span>
              {!collapsed && <span className="nav-label">Print Profiles</span>}
            </NavLink>
            <NavLink to="/settings" end>
              <span className="nav-icon">⚙️</span>
              {!collapsed && <span className="nav-label">Settings</span>}
            </NavLink>
          </div>
        )}
      </aside>

      {/* ── Main area ─────────────────────────────────────── */}
      <div className="main-area">
        <div className="topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {/* Sidebar toggle — always visible */}
            <button className="sidebar-toggle" onClick={toggleSidebar} title="Toggle sidebar">
              {collapsed ? '▶' : '◀'}
            </button>
            <div className="counter-name">{config.counterName ?? 'Counter'}</div>
          </div>
          <div className="meta">
            <span>{user?.name} · {user?.role}</span>
            <button className="theme-toggle" onClick={toggleTheme}>
              {theme === 'light' ? '🌙 Dark' : '☀️ Light'}
            </button>
            <button className="link-btn" onClick={handleLogout}>Log out</button>
          </div>
        </div>
        <div className="content">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
