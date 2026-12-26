import { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Bot, Send, ArrowRight, User, Loader2, Sparkles, Copy, Check } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import SectionCard from '../components/SectionCard';
import { aiService } from '../services';

function AIPage() {
  const [searchParams] = useSearchParams();
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState(null);
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: 'Hello! I am your InvoiceAI Financial Copilot. You can ask me to analyze overdue receivables, calculate upcoming GST tax liability, draft payment reminders, or summarize customer transactions.',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);

  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, loading]);

  // Handle query param from AIWidget suggestion
  useEffect(() => {
    const initialPrompt = searchParams.get('prompt');
    if (initialPrompt && initialPrompt.trim()) {
      handleSendMessage(initialPrompt.trim());
    }
  }, [searchParams]);

  const handleSendMessage = async (textToSend) => {
    const queryText = textToSend || prompt;
    if (!queryText || !queryText.trim() || loading) return;

    const userMsg = {
      role: 'user',
      text: queryText.trim(),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setPrompt('');
    setLoading(true);

    try {
      const history = messages.map((m) => ({
        role: m.role,
        content: m.text,
      }));

      const res = await aiService.chat(queryText.trim(), history);
      const replyText = res.data?.data?.reply || 'I could not generate an answer at this time.';

      const botMsg = {
        role: 'assistant',
        text: replyText,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      setMessages((prev) => [...prev, botMsg]);
    } catch (err) {
      const errorMsg = {
        role: 'assistant',
        text: err.response?.data?.message || 'Sorry, there was an issue communicating with the AI service. Please verify server connection.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = (text, idx) => {
    navigator.clipboard.writeText(text);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 2000);
  };

  const samplePrompts = [
    'Which invoices are currently overdue and require follow-up?',
    'What was my total taxable turnover and GST liability this quarter?',
    'Identify top customers by revenue volume.',
    'Draft a polite payment reminder email for outstanding invoices.',
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI Financial Copilot"
        subtitle="Conversational financial intelligence powered by Gemini — query revenue, draft reminders, and analyze cash flow."
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <SectionCard title="Live Conversation">
            {/* Chat Messages Container */}
            <div className="h-[460px] overflow-y-auto space-y-4 pr-1 mb-4">
              {messages.map((m, idx) => (
                <div
                  key={idx}
                  className={`flex items-start gap-2.5 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  {m.role === 'assistant' && (
                    <div className="flex h-7 w-7 items-center justify-center rounded-md bg-blue-50 text-blue-600 shrink-0 mt-0.5">
                      <Bot size={15} />
                    </div>
                  )}

                  <div
                    className={`max-w-[85%] rounded-lg px-3.5 py-2.5 text-xs shadow-xs ${
                      m.role === 'user'
                        ? 'bg-blue-600 text-white'
                        : 'border border-gray-200 bg-white text-gray-800'
                    }`}
                  >
                    <div className="whitespace-pre-line leading-relaxed">{m.text}</div>
                    <div
                      className={`mt-1.5 flex items-center justify-between text-[10px] ${
                        m.role === 'user' ? 'text-blue-200' : 'text-gray-400'
                      }`}
                    >
                      <span>{m.timestamp}</span>
                      {m.role === 'assistant' && (
                        <button
                          type="button"
                          onClick={() => handleCopy(m.text, idx)}
                          className="ml-3 hover:text-gray-700 transition"
                          title="Copy text"
                        >
                          {copiedIdx === idx ? <Check size={11} className="text-emerald-600" /> : <Copy size={11} />}
                        </button>
                      )}
                    </div>
                  </div>

                  {m.role === 'user' && (
                    <div className="flex h-7 w-7 items-center justify-center rounded-md bg-gray-100 text-gray-600 shrink-0 mt-0.5">
                      <User size={15} />
                    </div>
                  )}
                </div>
              ))}

              {loading && (
                <div className="flex items-center gap-2 text-xs text-gray-500">
                  <div className="flex h-7 w-7 items-center justify-center rounded-md bg-blue-50 text-blue-600">
                    <Loader2 size={14} className="animate-spin" />
                  </div>
                  <span>Analyzing ledger context and drafting response...</span>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Input Form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendMessage();
              }}
              className="flex items-center gap-2 border-t border-gray-100 pt-3"
            >
              <input
                type="text"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Ask anything about invoices, GST calculations, or overdue accounts..."
                className="flex-1 rounded-md border border-gray-300 bg-white px-3 py-2 text-xs text-gray-900 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 placeholder:text-gray-400"
                disabled={loading}
              />
              <button
                type="submit"
                disabled={loading || !prompt.trim()}
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-2 text-xs font-medium text-white shadow-xs hover:bg-blue-700 transition disabled:opacity-50"
              >
                <Send size={13} />
                <span>Send</span>
              </button>
            </form>
          </SectionCard>
        </div>

        <div className="space-y-6">
          <SectionCard title="Suggested Inquiries">
            <div className="space-y-2">
              {samplePrompts.map((p, idx) => (
                <button
                  key={idx}
                  onClick={() => handleSendMessage(p)}
                  disabled={loading}
                  className="w-full text-left rounded-md border border-gray-200 bg-gray-50/50 hover:bg-blue-50 hover:border-blue-200 p-2.5 text-xs text-gray-700 hover:text-blue-700 transition group flex items-start justify-between gap-2"
                >
                  <span>{p}</span>
                  <ArrowRight size={13} className="shrink-0 text-gray-400 group-hover:text-blue-600 mt-0.5" />
                </button>
              ))}
            </div>
          </SectionCard>

          <SectionCard title="Intelligence Engine">
            <div className="space-y-2 text-xs text-gray-600">
              <div className="flex justify-between py-1 border-b border-gray-100">
                <span>Model Engine</span>
                <span className="font-medium text-gray-900">Gemini 2.5 Flash</span>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-100">
                <span>Context Window</span>
                <span className="font-medium text-gray-900">Active Tenant Ledger</span>
              </div>
              <div className="flex justify-between py-1">
                <span>Compliance Standard</span>
                <span className="font-medium text-emerald-700">Indian CGST Rule 46</span>
              </div>
            </div>
          </SectionCard>
        </div>
      </div>
    </div>
  );
}

export default AIPage;
