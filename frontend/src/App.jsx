import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import MainLayout from './layouts/MainLayout';
import LandingPage from './pages/LandingPage';
import DashboardPage from './pages/DashboardPage';
import CustomersPage from './pages/CustomersPage';
import ProductsPage from './pages/ProductsPage';
import InvoicesPage from './pages/InvoicesPage';
import CreateInvoicePage from './pages/CreateInvoicePage';
import InvoiceDetailPage from './pages/InvoiceDetailPage';
import PaymentsPage from './pages/PaymentsPage';
import ReportsPage from './pages/ReportsPage';
import RecurringInvoicesPage from './pages/RecurringInvoicesPage';
import AIPage from './pages/AIPage';
import SettingsPage from './pages/SettingsPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import NotFoundPage from './pages/NotFoundPage';

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC]">
      <div className="h-7 w-7 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
    </div>
  );
  return user ? children : <Navigate to="/auth/login" replace />;
}

function GuestRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  return !user ? children : <Navigate to="/dashboard" replace />;
}

function App() {
  return (
    <Routes>
      <Route path="/"                     element={<LandingPage />} />
      <Route path="/auth/login"           element={<GuestRoute><LoginPage /></GuestRoute>} />
      <Route path="/auth/register"        element={<GuestRoute><RegisterPage /></GuestRoute>} />
      <Route path="/auth/forgot-password" element={<GuestRoute><ForgotPasswordPage /></GuestRoute>} />

      <Route element={<ProtectedRoute><MainLayout /></ProtectedRoute>}>
        <Route path="/dashboard"      element={<DashboardPage />} />
        <Route path="/customers"      element={<CustomersPage />} />
        <Route path="/products"       element={<ProductsPage />} />
        <Route path="/invoices"       element={<InvoicesPage />} />
        <Route path="/invoices/new"   element={<CreateInvoicePage />} />
        <Route path="/invoices/:id"   element={<InvoiceDetailPage />} />
        <Route path="/payments"       element={<PaymentsPage />} />
        <Route path="/reports"        element={<ReportsPage />} />
        <Route path="/recurring"      element={<RecurringInvoicesPage />} />
        <Route path="/ai-assistant"   element={<AIPage />} />
        <Route path="/settings"       element={<SettingsPage />} />
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}

export default App;

