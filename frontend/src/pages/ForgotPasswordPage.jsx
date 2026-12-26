import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Send, Check } from 'lucide-react';

function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (email) setSubmitted(true);
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] px-4 py-12">
      <div className="w-full max-w-sm rounded-lg border border-gray-200 bg-white p-6 sm:p-8 shadow-xs">
        <div className="text-center">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-md bg-blue-600 text-white font-bold text-base shadow-xs">
            I
          </div>
          <h1 className="mt-4 text-lg font-semibold text-gray-900">Reset your password</h1>
          <p className="mt-1 text-xs text-gray-500">
            {submitted
              ? `We have sent password recovery instructions to ${email}.`
              : 'Enter your verified account email to receive a secure recovery link.'}
          </p>
        </div>

        {!submitted ? (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Email Address</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-xs text-gray-900 placeholder:text-gray-400 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                placeholder="name@business.com"
                required
              />
            </div>
            <button
              type="submit"
              className="flex w-full items-center justify-center gap-1.5 rounded-md bg-blue-600 py-2 text-xs font-medium text-white shadow-xs hover:bg-blue-700 transition"
            >
              <span>Send recovery link</span>
              <Send size={13} />
            </button>
          </form>
        ) : (
          <div className="mt-6 space-y-4 text-center">
            <div className="flex items-center justify-center gap-1.5 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md p-2.5">
              <Check size={14} />
              <span>Link dispatched to your inbox</span>
            </div>
            <button
              onClick={() => setSubmitted(false)}
              className="text-xs text-blue-600 hover:text-blue-700 font-medium"
            >
              Resend to a different email
            </button>
          </div>
        )}

        <div className="mt-6 border-t border-gray-100 pt-4 text-center">
          <Link
            to="/auth/login"
            className="inline-flex items-center gap-1.5 text-xs text-gray-600 hover:text-gray-900 font-medium transition"
          >
            <ArrowLeft size={13} />
            <span>Back to sign in</span>
          </Link>
        </div>
      </div>
    </div>
  );
}

export default ForgotPasswordPage;
