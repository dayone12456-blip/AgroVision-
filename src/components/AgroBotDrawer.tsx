import { useRef, useState, type FormEvent } from 'react';
import { ImagePlus, Loader2, Send, Trash2, X } from 'lucide-react';
import type { ImagePayload, Language } from '../types';
import type { TranslationKey } from '../data/translations';
import { compressImageFile } from '../utils/image';
import { apiUrl, readApiJson } from '../utils/api';

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  imageUrl?: string;
}

interface AgroBotDrawerProps {
  open: boolean;
  onClose: () => void;
  language: Language;
  activeContext: string;
  t: (key: TranslationKey) => string;
}

const SUGGESTED_QUESTIONS = [
  'Why are my tomato leaves turning yellow?',
  'What causes maize leaf diseases?',
  'How can I identify weeds in my farm?',
  'How can I improve my soil naturally?',
];

export function AgroBotDrawer({ open, onClose, language, activeContext, t }: AgroBotDrawerProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      text: 'Hello! I am AgroBot. Ask me about crop diseases, weeds, soil fertility, irrigation, or upload a leaf photo for practical guidance in your preferred language.',
    },
  ]);
  const [input, setInput] = useState('');
  const [attached, setAttached] = useState<ImagePayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const sendMessage = async (textOverride?: string) => {
    const msgText = (textOverride ?? input).trim();
    if (!msgText && !attached) return;
    if (loading) return;

    const userText = msgText || 'Please inspect this photograph and advise me.';
    const nextUserMsg: ChatMessage = {
      role: 'user',
      text: userText,
      imageUrl: attached?.previewUrl,
    };

    const historySnapshot = messages.slice(-10).map((m) => ({ role: m.role, text: m.text }));
    const imageToSend = attached
      ? { base64Data: attached.base64Data, mimeType: attached.mimeType }
      : undefined;

    setMessages((prev) => [...prev, nextUserMsg]);
    setInput('');
    setAttached(null);
    setLoading(true);
    setError(null);

    try {
      const resp = await fetch(apiUrl('/api/ai/chat'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          language,
          message: userText,
          image: imageToSend,
          activeContext: activeContext || undefined,
          history: historySnapshot,
        }),
      });
      const data = await readApiJson<{ reply: string }>(
        resp,
        'Unable to get a response from AgroBot.'
      );
      setMessages((prev) => [...prev, { role: 'assistant', text: data.reply }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    sendMessage();
  };

  const handleFile = async (file?: File) => {
    if (!file) return;
    setError(null);
    try {
      const compressed = await compressImageFile(file);
      setAttached(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load image.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-xs">
      <div className="w-full max-w-md bg-white dark:bg-[#0F1813] border-l border-[#DCE3DD] dark:border-[#213229] flex flex-col h-full shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#DCE3DD] dark:border-[#1E2E26] flex items-center justify-between gap-3 bg-[#143628] text-white">
          <div className="min-w-0">
            <h2 className="text-base font-semibold truncate">{t('agroBotTitle')}</h2>
            {activeContext && (
              <p className="text-[11px] text-[#C5D8CC] truncate">
                Using active crop scan context
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AgroBot"
            className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
                  m.role === 'user'
                    ? 'bg-[#143628] text-white dark:bg-[#2E7D4F]'
                    : 'bg-[#F0F4F0] dark:bg-[#17251E] text-[#1A2B22] dark:text-[#E5EEE8]'
                }`}
              >
                {m.imageUrl && (
                  <img
                    src={m.imageUrl}
                    alt="Uploaded crop query"
                    className="rounded-lg mb-2 max-h-40 w-auto object-cover"
                  />
                )}
                {m.text}
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex items-center gap-2 text-xs text-[#54675D] dark:text-[#9EB0A6] px-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              AgroBot is thinking...
            </div>
          )}

          {error && (
            <div className="text-xs text-[#8F2D22] dark:text-[#F4A59B] bg-[#FDF2F1] dark:bg-[#261614] rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          {messages.length <= 1 && (
            <div className="space-y-2 pt-2">
              <div className="text-xs font-medium text-[#5B6F64] dark:text-[#96ABA0]">
                Try asking:
              </div>
              <div className="flex flex-col gap-1.5">
                {SUGGESTED_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => sendMessage(q)}
                    className="text-left text-xs px-3 py-2 rounded-lg border border-[#D4DDD6] dark:border-[#24372D] text-[#143628] dark:text-[#C4D1C9] hover:border-[#2E7D4F] cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Composer */}
        <form
          onSubmit={handleSubmit}
          className="p-3 border-t border-[#DCE3DD] dark:border-[#1E2E26] bg-[#F8FAF8] dark:bg-[#111B16] space-y-2"
        >
          {attached && (
            <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#E9F1EB] dark:bg-[#1A2D23] text-xs">
              <span className="truncate text-[#143628] dark:text-[#ECF2EE]">
                {attached.fileName} · {attached.sizeKB} KB
              </span>
              <button
                type="button"
                onClick={() => setAttached(null)}
                aria-label="Remove attachment"
                className="text-[#8F2D22] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="flex items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/jpg,image/png,image/webp"
              className="hidden"
              onChange={(e) => handleFile(e.target.files?.[0])}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              aria-label="Attach crop photograph"
              className="w-10 h-10 rounded-lg border border-[#CFD8D1] dark:border-[#24372D] bg-white dark:bg-[#15221B] flex items-center justify-center text-[#143628] dark:text-[#C4D1C9] shrink-0 cursor-pointer"
            >
              <ImagePlus className="w-4 h-4" />
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t('agroBotPlaceholder')}
              className="flex-1 min-w-0 px-3 py-2.5 text-sm rounded-lg border border-[#CFD8D1] dark:border-[#24372D] bg-white dark:bg-[#15221B] text-[#14201A] dark:text-[#ECF2EE] focus:outline-none focus:border-[#2E7D4F]"
            />
            <button
              type="submit"
              disabled={loading || (!input.trim() && !attached)}
              className="w-10 h-10 rounded-lg bg-[#143628] dark:bg-[#2E7D4F] text-white flex items-center justify-center shrink-0 disabled:opacity-50 cursor-pointer"
              aria-label={t('send')}
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
