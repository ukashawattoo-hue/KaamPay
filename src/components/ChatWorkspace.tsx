import React, { useEffect, useRef, useState } from 'react';
import {
  FileText,
  Image as ImageIcon,
  MessageSquare,
  Mic,
  Send,
  Square,
} from 'lucide-react';
import {
  sendChatMessage,
  subscribeChatMessages,
} from '../lib/marketplaceService';
import {
  compressImageToDataUrl,
  formatPKR,
  formatTimestamp,
} from '../lib/firebase';
import type {
  ChatMessage,
  ChatThread,
  UserPublicProfile,
} from '../types/kaampay';

interface ChatWorkspaceProps {
  currentUser: UserPublicProfile;
  role: 'employer' | 'worker';
  chats: ChatThread[];
  initialChatId?: string | null;
}

export function ChatWorkspace({
  currentUser,
  role,
  chats,
  initialChatId,
}: ChatWorkspaceProps) {
  const [selectedChatId, setSelectedChatId] = useState<string | null>(
    initialChatId || (chats[0]?.id ?? null)
  );
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [textInput, setTextInput] = useState('');
  const [sending, setSending] = useState(false);
  const [recording, setRecording] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (initialChatId) {
      setSelectedChatId(initialChatId);
    } else if (!selectedChatId && chats.length > 0) {
      setSelectedChatId(chats[0].id);
    }
  }, [initialChatId, chats, selectedChatId]);

  const activeChat = chats.find((c) => c.id === selectedChatId) || null;

  useEffect(() => {
    if (!activeChat) {
      setMessages([]);
      return;
    }
    const unsub = subscribeChatMessages(activeChat.id, (msgs) => {
      setMessages(msgs);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
    });
    return () => unsub();
  }, [activeChat]);

  const handleSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChat || !textInput.trim()) return;
    const text = textInput.trim();
    setTextInput('');
    setSending(true);
    try {
      await sendChatMessage({
        chat: activeChat,
        sender: currentUser,
        type: 'text',
        text,
      });
    } finally {
      setSending(false);
    }
  };

  const handleSendImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeChat) return;
    setSending(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, 720, 0.7);
      await sendChatMessage({
        chat: activeChat,
        sender: currentUser,
        type: 'image',
        mediaUrl: dataUrl,
        text: file.name,
      });
    } finally {
      setSending(false);
      e.target.value = '';
    }
  };

  const handleSendQuotationCard = async () => {
    if (!activeChat) return;
    setSending(true);
    try {
      await sendChatMessage({
        chat: activeChat,
        sender: currentUser,
        type: 'quotation_card',
        text: `Agreed quotation reference for ${activeChat.jobTitle}`,
        quotationCard: {
          jobTitle: activeChat.jobTitle,
          agreedAmount: activeChat.agreedAmount,
          status: 'Active Assignment',
          paymentNote: 'Direct payment between employer and worker (Cash or agreed transfer).',
        },
      });
    } finally {
      setSending(false);
    }
  };

  const startVoiceRecording = async () => {
    setVoiceError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setVoiceError('Voice recording is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size > 380000) {
          setVoiceError('Voice message too long; please keep voice notes concise (under 20s).');
          return;
        }
        const reader = new FileReader();
        reader.onloadend = async () => {
          if (activeChat && typeof reader.result === 'string') {
            setSending(true);
            try {
              await sendChatMessage({
                chat: activeChat,
                sender: currentUser,
                type: 'voice',
                mediaUrl: reader.result,
                text: 'Voice message',
              });
            } finally {
              setSending(false);
            }
          }
        };
        reader.readAsDataURL(blob);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setVoiceError('Microphone access was denied. Enable mic permission to send voice notes.');
    }
  };

  const stopVoiceRecording = () => {
    if (mediaRecorderRef.current && recording) {
      mediaRecorderRef.current.stop();
      setRecording(false);
    }
  };

  if (chats.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
        <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
          <MessageSquare className="w-6 h-6" />
        </div>
        <h3 className="text-base font-bold text-slate-900">No active chats yet</h3>
        <p className="text-sm text-slate-600 max-w-md mx-auto">
          In-app chat unlocks automatically once an employer accepts a worker&apos;s quotation and creates an assignment.
        </p>
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[540px] max-h-[75vh]">
      {/* Thread List */}
      <aside className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 overflow-y-auto max-h-56 lg:max-h-none">
        <div className="p-4 border-b border-slate-100">
          <h3 className="text-sm font-bold text-slate-900">
            Active Conversations ({chats.length})
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">Hired {role === 'employer' ? 'workers' : 'employers'}</p>
        </div>
        <div className="divide-y divide-slate-100">
          {chats.map((c) => {
            const partner = role === 'employer' ? c.workerName : c.employerName;
            const active = c.id === activeChat?.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedChatId(c.id)}
                className={`w-full text-left p-4 transition-colors cursor-pointer ${
                  active ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900 truncate">{partner}</span>
                  <span className="font-mono-num text-xs font-medium text-emerald-700 shrink-0">
                    {formatPKR(c.agreedAmount)}
                  </span>
                </div>
                <div className="text-xs text-slate-600 truncate mt-0.5">{c.jobTitle}</div>
                {c.lastMessage && (
                  <div className="text-xs text-slate-400 truncate mt-1">{c.lastMessage}</div>
                )}
              </button>
            );
          })}
        </div>
      </aside>

      {/* Active Chat Panel */}
      <section className="lg:col-span-8 flex flex-col min-h-[380px]">
        {activeChat ? (
          <>
            <div className="p-4 border-b border-slate-200 bg-slate-50/60 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h4 className="text-sm font-bold text-slate-900 truncate">
                  {role === 'employer' ? activeChat.workerName : activeChat.employerName}
                </h4>
                <p className="text-xs text-slate-600 truncate">
                  {activeChat.jobTitle} · Agreed {formatPKR(activeChat.agreedAmount)} (Direct payment)
                </p>
              </div>
              <button
                type="button"
                onClick={handleSendQuotationCard}
                disabled={sending}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-emerald-600" />
                Share Quotation Card
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/40">
              {messages.map((msg) => {
                const isMine = msg.senderId === currentUser.uid;
                if (msg.type === 'quotation_card' && msg.quotationCard) {
                  return (
                    <div key={msg.id} className="max-w-md mx-auto bg-white border border-emerald-200 rounded-xl p-3.5 shadow-2xs space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-emerald-800">Quotation Card</span>
                        <span className="font-mono-num text-slate-500">{formatTimestamp(msg.createdAt)}</span>
                      </div>
                      <div className="text-sm font-bold text-slate-900">{msg.quotationCard.jobTitle}</div>
                      <div className="flex items-center justify-between text-xs text-slate-700 pt-1 border-t border-slate-100">
                        <span>Agreed Amount</span>
                        <span className="font-mono-num font-bold text-emerald-700">
                          {formatPKR(msg.quotationCard.agreedAmount)}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500">{msg.quotationCard.paymentNote}</p>
                    </div>
                  );
                }

                return (
                  <div key={msg.id} className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                    <div
                      className={`max-w-[82%] sm:max-w-[70%] rounded-2xl px-3.5 py-2.5 text-sm ${
                        isMine
                          ? 'bg-emerald-600 text-white'
                          : 'bg-white border border-slate-200 text-slate-900'
                      }`}
                    >
                      {msg.type === 'image' && msg.mediaUrl && (
                        <img
                          src={msg.mediaUrl}
                          alt={msg.text || 'Shared photo'}
                          referrerPolicy="no-referrer"
                          className="rounded-lg max-h-56 object-cover mb-1.5"
                        />
                      )}
                      {msg.type === 'voice' && msg.mediaUrl && (
                        <audio controls src={msg.mediaUrl} className="max-w-full h-9" />
                      )}
                      {msg.text && msg.type === 'text' && <p className="whitespace-pre-wrap break-words">{msg.text}</p>}
                    </div>
                    <span className="text-[11px] text-slate-400 mt-1 px-1">
                      {msg.senderName} · {formatTimestamp(msg.createdAt)}
                    </span>
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>

            {voiceError && (
              <div className="px-4 py-2 bg-amber-50 border-t border-amber-200 text-xs text-amber-800">
                {voiceError}
              </div>
            )}

            <form onSubmit={handleSendText} className="p-3 border-t border-slate-200 bg-white flex items-center gap-2">
              <label
                className="p-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer shrink-0"
                title="Share image"
              >
                <ImageIcon className="w-4 h-4" />
                <input type="file" accept="image/*" onChange={handleSendImage} className="hidden" />
              </label>

              {!recording ? (
                <button
                  type="button"
                  onClick={startVoiceRecording}
                  title="Record voice message"
                  className="p-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer shrink-0"
                >
                  <Mic className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopVoiceRecording}
                  title="Stop & send voice note"
                  className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-red-600 text-white text-xs font-medium cursor-pointer shrink-0"
                >
                  <Square className="w-3.5 h-3.5 fill-white" />
                  Stop
                </button>
              )}

              <input
                type="text"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder="Write a message about timing, location, or details..."
                className="flex-1 min-w-0 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:bg-white"
              />

              <button
                type="submit"
                disabled={sending || !textInput.trim()}
                className="p-2.5 px-4 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 transition-colors disabled:opacity-50 cursor-pointer shrink-0"
                aria-label="Send message"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-sm text-slate-500 p-6">
            Select a conversation to view messages.
          </div>
        )}
      </section>
    </div>
  );
}
