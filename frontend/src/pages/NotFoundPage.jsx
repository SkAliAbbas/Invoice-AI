import { Link } from 'react-router-dom';

function NotFoundPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] px-4">
      <div className="max-w-md w-full rounded-lg border border-gray-200 bg-white p-8 text-center shadow-xs">
        <p className="text-xs font-semibold uppercase tracking-widest text-blue-600">404 Error</p>
        <h1 className="mt-2 text-xl font-semibold text-gray-900">Page not found</h1>
        <p className="mt-1 text-xs text-gray-500">The page you are looking for does not exist or has been moved.</p>
        <div className="mt-6">
          <Link
            to="/dashboard"
            className="inline-flex rounded-md bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 shadow-xs transition"
          >
            Return to Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}

export default NotFoundPage;
