import { useNavigate, NavLink } from 'react-router-dom';
import { Plus, Menu, LogOut, LayoutDashboard, ReceiptText, Users, Package, CreditCard, Settings, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

function TopNavbar({ onMenuToggle, isMobileMenuOpen }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const greetingName = user?.name ? user.name.split(' ')[0] : (user?.business_name || '');

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const mobileNav = [
    { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
    { name: 'Invoices', href: '/invoices', icon: ReceiptText },
    { name: 'Customers', href: '/customers', icon: Users },
    { name: 'Products', href: '/products', icon: Package },
    { name: 'Payments', href: '/payments', icon: CreditCard },
    { name: 'Settings', href: '/settings', icon: Settings },
  ];

  return (
    <header className="sticky top-0 z-20 border-b border-gray-200 bg-white">
      <div className="flex items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <button
            onClick={onMenuToggle}
            aria-label="Toggle navigation menu"
            className="rounded-md border border-gray-200 p-1.5 text-gray-600 hover:bg-gray-50 lg:hidden"
          >
            {isMobileMenuOpen ? <X size={16} /> : <Menu size={16} />}
          </button>
          <div>
            <h2 className="text-sm font-semibold text-gray-900">
              {greetingName ? `Hi, ${greetingName}` : 'InvoiceAI Workspace'}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => navigate('/invoices/new')}
            className="flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white shadow-xs transition hover:bg-blue-700"
          >
            <Plus size={14} />
            <span>New Invoice</span>
          </button>

          {/* User profile link */}
          <button
            onClick={() => navigate('/settings')}
            title="Profile & Settings"
            className="hidden sm:flex items-center gap-2 rounded-md border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 transition hover:bg-gray-50"
          >
            <div className="flex h-5 w-5 items-center justify-center rounded-full bg-gray-100 text-[10px] font-semibold text-gray-700">
              {user?.name ? user.name.charAt(0).toUpperCase() : 'U'}
            </div>
            <span className="max-w-[120px] truncate">{user?.name || 'Account'}</span>
          </button>

          {/* Logout Button */}
          <button
            type="button"
            onClick={handleLogout}
            title="Sign Out"
            className="flex items-center gap-1 rounded-md border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-600 transition hover:bg-gray-50 hover:text-gray-900"
          >
            <LogOut size={13} />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </div>

      {/* Mobile drawer */}
      {isMobileMenuOpen && (
        <div className="border-t border-gray-200 bg-white px-4 py-3 lg:hidden space-y-2">
          <div className="flex items-center justify-between pb-2 border-b border-gray-100">
            <div>
              <p className="text-xs font-semibold text-gray-900">{user?.name || 'User'}</p>
              <p className="text-[11px] text-gray-500">{user?.email}</p>
            </div>
            <button
              onClick={handleLogout}
              className="text-xs font-medium text-red-600 hover:text-red-700"
            >
              Sign Out
            </button>
          </div>

          <nav className="grid grid-cols-2 gap-1.5 pt-1">
            {mobileNav.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.href}
                  to={item.href}
                  onClick={onMenuToggle}
                  className={({ isActive }) =>
                    `flex items-center gap-2 rounded-md p-2 text-xs font-medium transition ${
                      isActive
                        ? 'bg-blue-50 text-blue-700 font-semibold'
                        : 'text-gray-600 hover:bg-gray-50'
                    }`
                  }
                >
                  <Icon size={14} />
                  <span>{item.name}</span>
                </NavLink>
              );
            })}
          </nav>
        </div>
      )}
    </header>
  );
}

export default TopNavbar;
