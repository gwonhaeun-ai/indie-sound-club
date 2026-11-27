import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare, Send, X } from 'lucide-react';
import { ChatMessage, SCHEMA_LIMITS } from '../types/metaverse';

interface Props {
  open: boolean;
  onClose: () => void;
  roomName: string;
  messages: ChatMessage[];
  currentUid: string;
  onSendMessage: (text: string) => Promise<void>;
}

function formatTime(msg: ChatMessage): string {
  const ms = msg.createdAt && typeof msg.createdAt.toMillis === 'function' ? msg.createdAt.toMillis() : 0;
  if (!ms) return '';
  return new Date(ms).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
}

export function ChatDrawer({ open, onClose, roomName, messages, currentUid, onSendMessage }: Props) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [open, messages.length]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || sending) return;
    setSending(true);
    const value = text;
    setText('');
    try {
      await onSendMessage(value);
    } finally {
      setSending(false);
    }
  };

  return (
    <aside
      aria-hidden={!open}
      className={`fixed top-16 right-0 bottom-0 z-40 w-[min(380px,100vw)] bg-[#0b0f19]/96 border-l border-white/10 shadow-2xl flex flex-col transition-transform duration-300 ${
        open ? 'translate-x-0' : 'translate-x-full pointer-events-none'
      }`}
    >
      <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
        <div className="flex items-center gap-2 min-w-0">
          <MessageSquare className="w-4 h-4 text-amber-400 shrink-0" />
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-100">클럽 채팅</h2>
            <p className="text-[11px] text-slate-400 truncate">{roomName}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="채팅 닫기"
          className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div ref={listRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
        {messages.length === 0 && (
          <p className="text-xs text-slate-500 text-center mt-10">
            아직 대화가 없어요. 첫 인사를 남겨 보세요.
          </p>
        )}
        {messages.map((m) => {
          const mine = m.uid === currentUid;
          return (
            <div key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mb-1">
                <span className={mine ? 'text-amber-400 font-medium' : 'font-medium text-slate-300'}>
                  {m.nickname}
                </span>
                <span className="font-mono-num">{formatTime(m)}</span>
              </div>
              <p
                className={`max-w-[85%] text-sm leading-relaxed px-3 py-2 rounded-xl break-words ${
                  mine ? 'bg-amber-500 text-slate-950 rounded-tr-sm' : 'bg-[#182032] text-slate-100 rounded-tl-sm'
                }`}
              >
                {m.text}
              </p>
            </div>
          );
        })}
      </div>

      <form onSubmit={submit} className="p-4 border-t border-white/10 flex items-center gap-2">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={SCHEMA_LIMITS.CHAT_MESSAGE_MAX}
          placeholder="메시지를 입력하세요 (내 캐릭터 말풍선에도 떠요)"
          className="flex-1 px-3 py-2.5 text-sm bg-[#151b2b] border border-white/10 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
        />
        <button
          type="submit"
          disabled={!text.trim() || sending}
          aria-label="보내기"
          className="p-2.5 bg-amber-500 text-slate-950 hover:bg-amber-400 disabled:opacity-40 rounded-lg cursor-pointer"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </aside>
  );
}
