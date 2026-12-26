import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bot, Send, Sparkles, X, ArrowRight, Lightbulb } from 'lucide-react';
import { aiService } from '../services';

function AIWidget() {
  const [query, setQuery] = useState('');
  const [insights, setInsights] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    aiService.getInsights()
      .then(({ data }) => {
        if (data && data.data && Array.isArray(data.data)) {
          setInsights(data.data);
        }
      })
      .catch((err) => {
        console.warn('Could not load AI insights:', err.message);
      })
      .finally(() => setLoading(false));
  }, []);

  const handleAsk = (e) => {
    e.preventDefault();
    if (!query.trim()) return;
    navigate(`/ai-assistant?prompt=${encodeURIComponent(query.trim())}`);
  };

  const handleSelectSuggestion = (s) => {
    navigate(`/ai-assistant?prompt=${encodeURIComponent(s)}`);
  };

  const handleDismissInsight = (index) => {
    setInsights((prev) => prev.filter((_, i) => i !== index));
  };

  const suggestions = [
    'Which invoices are overdue?',
    'Total tax collected this quarter',
    'Draft payment reminder',
  ];

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4 shadow-xs">
      <div className="flex items-center justify-between pb-2 border-b border-gray-100">
        <div className="flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center rounded bg-blue-50 text-blue-600">
            <Sparkles size={14} />
          </div>
          <div>
            <p className="text-xs font-semibold text-gray-900">AI Financial Insights</p>
            <p className="text-[10px] text-gray-400">Proactive ledger alerts & recommendations</p>
          </div>
        </div>
      </div>

      {/* Insights List */}
      <div className="mt-3 space-y-2">
        {loading ? (
          <div className="space-y-1.5 py-1">
            <div className="h-10 w-full animate-pulse rounded bg-gray-100" />
            <div className="h-10 w-full animate-pulse rounded bg-gray-100" />
          </div>
        ) : insights.length > 0 ? (
          insights.map((insight, idx) => (
            <div
              key={idx}
              className="relative flex items-start justify-between gap-2 rounded-md border border-blue-100 bg-blue-50/50 p-2.5 text-xs text-blue-900 transition"
            >
              <div className="flex items-start gap-1.5 flex-1">
                <Lightbulb size={13} className="shrink-0 text-blue-600 mt-0.5" />
                <span className="leading-snug text-[11px]">{insight}</span>
              </div>
              <button
                type="button"
                onClick={() => handleDismissInsight(idx)}
                className="shrink-0 rounded p-0.5 text-blue-400 hover:text-blue-700"
                title="Dismiss"
              >
                <X size={12} />
              </button>
            </div>
          ))
        ) : (
          <div className="rounded-md border border-gray-100 bg-gray-50 p-2.5 text-xs text-gray-600">
            All customer accounts and GST schedules are currently in order.
          </div>
        )}
      </div>

      {/* Natural Language Query Bar */}
      <form onSubmit={handleAsk} className="mt-3 flex items-center gap-1.5">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Ask copilot about finances..."
          className="flex-1 rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-xs text-gray-900 placeholder:text-gray-400 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
        />
        <button
          type="submit"
          className="flex h-7 w-7 items-center justify-center rounded-md bg-blue-600 text-white shadow-xs transition hover:bg-blue-700 shrink-0"
        >
          <Send size={11} />
        </button>
      </form>

      {/* Suggested Inquiries */}
      <div className="mt-2 flex flex-wrap gap-1">
        {suggestions.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => handleSelectSuggestion(s)}
            className="rounded border border-gray-200 bg-gray-50 px-2 py-0.5 text-[10px] text-gray-600 transition hover:border-blue-300 hover:text-blue-700 hover:bg-white"
          >
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}

export default AIWidget;
