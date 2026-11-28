import React, { useEffect, useRef, useState } from 'react';
import { Bot, Send, Sparkles, Undo2, User, Wand2 } from 'lucide-react';
import { ChatMessage } from '../types/floorplan';

interface ChatbotSidebarProps {
  messages: ChatMessage[];
  isThinking: boolean;
  canUndo: boolean;
  onSendMessage: (text: string) => void;
  onUndo: () => void;
}

const QUICK_PROMPTS = [
  'Increase the width of the living room by 20%',
  'Paint the master bedroom walls sage green',
  'Add an extra bedroom',
  'Add a covered porch',
  'Change living room floor to marble',
  'What colour are the walls?',
];

export const ChatbotSidebar: React.FC<ChatbotSidebarProps> = ({
  messages,
  isThinking,
  canUndo,
  onSendMessage,
  onUndo,
}) => {
  const [input, setInput] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isThinking]);

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isThinking) return;
    setInput('');
    onSendMessage(trimmed);
  };

  return (
    <aside className="flex flex-col h-full bg-slate-900/95 border-l border-slate-800 select-text">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-slate-900">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-500 to-indigo-600 flex items-center justify-center shadow-md shadow-cyan-500/20">
            <Bot className="w-4 h-4 text-white" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-100 leading-tight">
              AI Architect Assistant
            </h2>
            <p className="text-[11px] text-cyan-400/90">
              Live 2D/3D Plan Editor
            </p>
          </div>
        </div>
        {canUndo && (
          <button
            onClick={onUndo}
            title="Undo last change"
            className="flex items-center gap-1 px-2 py-1 rounded-md text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition"
          >
            <Undo2 className="w-3.5 h-3.5" />
            Undo
          </button>
        )}
      </div>

      {/* Chat Messages */}
      <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-3">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex gap-2.5 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            {msg.role === 'assistant' && (
              <div className="w-6 h-6 rounded-full bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center shrink-0 mt-0.5">
                <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
              </div>
            )}
            <div
              className={`max-w-[86%] rounded-xl px-3 py-2 text-xs leading-relaxed ${
                msg.role === 'user'
                  ? 'bg-cyan-600 text-white rounded-br-sm'
                  : 'bg-slate-800/90 text-slate-200 border border-slate-700/70 rounded-bl-sm'
              }`}
            >
              <div className="whitespace-pre-line">
                {msg.text.split('**').map((part, idx) =>
                  idx % 2 === 1 ? (
                    <strong key={idx} className="font-semibold text-white">
                      {part}
                    </strong>
                  ) : (
                    <React.Fragment key={idx}>{part}</React.Fragment>
                  )
                )}
              </div>

              {msg.actionLog && msg.actionLog.changesCount > 0 && (
                <div className="mt-2 flex items-center gap-1.5 rounded-md bg-emerald-500/10 border border-emerald-500/30 px-2 py-1 text-[11px] text-emerald-300">
                  <Wand2 className="w-3 h-3 shrink-0" />
                  <span>{msg.actionLog.summary}</span>
                </div>
              )}

              {msg.suggestions && msg.suggestions.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {msg.suggestions.map((sug) => (
                    <button
                      key={sug}
                      onClick={() => onSendMessage(sug)}
                      className="text-left text-[10px] px-2 py-1 rounded-md bg-slate-900/80 hover:bg-cyan-500/20 border border-slate-700 hover:border-cyan-500/40 text-cyan-300 transition"
                    >
                      {sug}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {msg.role === 'user' && (
              <div className="w-6 h-6 rounded-full bg-slate-700 flex items-center justify-center shrink-0 mt-0.5">
                <User className="w-3.5 h-3.5 text-slate-300" />
              </div>
            )}
          </div>
        ))}

        {isThinking && (
          <div className="flex items-center gap-2 text-xs text-slate-400 px-2">
            <Sparkles className="w-3.5 h-3.5 text-cyan-400 animate-spin" />
            <span>Updating architectural layout...</span>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Quick Prompts */}
      <div className="px-3 py-2 border-t border-slate-800/80 bg-slate-900/60">
        <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold mb-1.5">
          Try AI Design Commands
        </div>
        <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto">
          {QUICK_PROMPTS.map((q) => (
            <button
              key={q}
              onClick={() => onSendMessage(q)}
              className="text-[11px] px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-cyan-200 border border-slate-700/80 transition truncate max-w-full"
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      {/* Input Form */}
      <form onSubmit={submit} className="p-3 border-t border-slate-800 bg-slate-900">
        <div className="flex items-center gap-2 rounded-xl bg-slate-950 border border-slate-700/80 focus-within:border-cyan-500 px-3 py-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder='e.g. "increase living room width by 20%"'
            className="flex-1 bg-transparent text-xs text-slate-100 placeholder-slate-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!input.trim() || isThinking}
            aria-label="Send AI command"
            className="p-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 disabled:hover:bg-cyan-500 text-slate-950 transition"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </div>
      </form>
    </aside>
  );
};
