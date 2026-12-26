import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Users, Package, ReceiptText, CreditCard, BarChart3,
  Sparkles, Settings, CalendarClock, ChevronLeft, ChevronRight, LogOut
} from 'lucide-react';
import { navigationItems } from '../constants/navigation';
import { useAuth } from '../context/AuthContext';

const icons = { LayoutDashboard, Users, Package, ReceiptText, CreditCard, BarChart3, CalendarClock, Sparkles, Settings };

function Sidebar({ collapsed, onToggle }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <aside
      className={`hidden lg:flex flex-col border-r border-gray-200 bg-white transition-all duration-200 ${
        collapsed ? 'w-16' : 'w-64'
      }`}
    >
      {/* Brand Header */}
      <div className="flex items-center justify-between px-4 py-4 border-b border-gray-100">
        <NavLink to="/dashboard" className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white shadow-xs">
            <ReceiptText size={16} />
          </div>
          {!collapsed && (
            <div>
              <p className="text-sm font-semibold text-gray-900 leading-tight">InvoiceAI</p>
              <p className="text-[11px] text-gray-500">Billing & GST</p>
            </div>
          )}
        </NavLink>
        <button
          onClick={onToggle}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="rounded-md p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition"
        >
          {collapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
        </button>
      </div>

      {/* Main Navigation */}
      <nav className="flex-1 px-2.5 py-3 space-y-0.5">
        {navigationItems.map((item) => {
          const Icon = icons[item.icon];
          return (
            <NavLink
              key={item.href}
              to={item.href}
              title={collapsed ? item.name : undefined}
              className={({ isActive }) =>
                `flex items-center gap-2.5 rounded-md px-3 py-2 text-xs font-medium transition ${
                  isActive
                    ? 'bg-blue-50 text-blue-700 font-semibold'
                    : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                } ${collapsed ? 'justify-center px-2' : ''}`
              }
            >
              <Icon size={16} className="shrink-0" />
              {!collapsed && <span>{item.name}</span>}
            </NavLink>
          );
        })}
      </nav>

      {/* User Footer */}
      <div className="p-3 border-t border-gray-100">
        <div
          className={`flex items-center gap-2.5 rounded-lg border border-gray-100 bg-gray-50/70 p-2 ${
            collapsed ? 'justify-center' : 'justify-between'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-blue-600 text-xs font-semibold text-white">
              {user?.name ? user.name.charAt(0).toUpperCase() : 'U'}
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-gray-900">
                  {user?.name || 'Account'}
                </p>
                <p className="truncate text-[10px] text-gray-500">
                  {user?.business_name || user?.email || 'Logged In'}
                </p>
              </div>
            )}
          </div>

          <button
            onClick={handleLogout}
            title="Sign out"
            className="shrink-0 rounded-md p-1 text-gray-400 hover:bg-gray-200 hover:text-gray-700 transition"
          >
            <LogOut size={14} />
          </button>
        </div>
      </div>
    </aside>
  );
}

export default Sidebar;
