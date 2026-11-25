import { useEffect, useState } from 'react';
import {
  HashRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
} from 'react-router-dom';
import CounterSetup from './screens/CounterSetup';
import Login from './screens/Login';
import Wizard from './screens/Wizard';
import AppShell from './screens/AppShell';
import Dashboard from './screens/Dashboard';
import Settings from './screens/Settings';
import LiveStock from './screens/LiveStock';
import StockLedger from './screens/StockLedger';
import PurchaseEntry from './screens/PurchaseEntry';
import Purchases from './screens/Purchases';
import PurchaseDetail from './screens/PurchaseDetail';
import MilkCollection from './screens/MilkCollection';
import Categories from './screens/masters/Categories';
import Products from './screens/masters/Products';
import Suppliers from './screens/masters/Suppliers';
import Farmers from './screens/masters/Farmers';
import Billing from './screens/Billing';
import PrintProfiles from './screens/PrintProfiles';
import SalesReport from './screens/reports/SalesReport';
import ProductReport from './screens/reports/ProductReport';
import StockReport from './screens/reports/StockReport';
import ProfitReport from './screens/reports/ProfitReport';
import CreditLedger from './screens/CreditLedger';
import Customers from './screens/Customers';
import CustomerDetailPage from './screens/CustomerDetail';
import { useAuth } from './store/auth';
import { useTheme } from './store/theme';
import { useBusiness } from './store/business';
import { setApiBaseUrl } from './api/client';

function RequireAuth({ children }: { children: React.ReactNode }) {
  const token = useAuth((s) => s.token);
  const location = useLocation();
  if (!token) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  return <>{children}</>;
}

export default function App() {
  const restore = useAuth((s) => s.restore);
  const initTheme = useTheme((s) => s.init);
  const loadBusiness = useBusiness((s) => s.load);
  const [ready, setReady] = useState(false);
  const [firstLaunch, setFirstLaunch] = useState(false);

  useEffect(() => {
    initTheme();
    void (async () => {
      const cfg = await window.desktop.getConfig();
      setApiBaseUrl(cfg.apiBaseUrl);
      restore();
      void loadBusiness();
      // Show wizard if setup has never been completed
      setFirstLaunch(!cfg.setupDone && !cfg.counterId);
      setReady(true);
    })();
  }, [restore, initTheme, loadBusiness]);

  if (!ready) {
    return <div className="center-screen">Loading…</div>;
  }

  return (
    <HashRouter>
      <Routes>
        {/* First launch: redirect root to wizard */}
        {firstLaunch && <Route path="/" element={<Navigate to="/wizard" replace />} />}
        <Route path="/wizard" element={<Wizard />} />
        <Route path="/setup" element={<CounterSetup />} />
        <Route path="/login" element={<Login />} />
        <Route
          element={
            <RequireAuth>
              <AppShell />
            </RequireAuth>
          }
        >
          <Route path="/" element={<Dashboard />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/stock/live" element={<LiveStock />} />
          <Route path="/stock/ledger" element={<StockLedger />} />
          <Route path="/purchase" element={<Purchases />} />
          <Route path="/purchase/new" element={<PurchaseEntry />} />
          <Route path="/purchase/:id" element={<PurchaseDetail />} />
          <Route path="/milk" element={<MilkCollection />} />
          <Route path="/masters/categories" element={<Categories />} />
          <Route path="/masters/products" element={<Products />} />
          <Route path="/masters/suppliers" element={<Suppliers />} />
          <Route path="/masters/farmers" element={<Farmers />} />
          <Route path="/billing" element={<Billing />} />
          <Route path="/print-profiles" element={<PrintProfiles />} />
          <Route path="/reports/sales" element={<SalesReport />} />
          <Route path="/reports/products" element={<ProductReport />} />
          <Route path="/reports/stock" element={<StockReport />} />
          <Route path="/reports/profit" element={<ProfitReport />} />
          <Route path="/customers" element={<Customers />} />
          <Route path="/customers/:id" element={<CustomerDetailPage />} />
          <Route path="/credit-ledger" element={<CreditLedger />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </HashRouter>
  );
}
