import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Send,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Sparkles,
  Loader2,
  Square,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { CompanyParseResult } from '../types/filings';
import { DisplayUnit } from '../utils/formatters';
import {
  buildCompanySystemPrompt,
  SUGGESTED_ANALYST_QUESTIONS,
} from '../utils/aiGrounding';
import { TtsEngine, VoiceAssistantPlayer } from '../utils/voicePlayer';

interface AiAnalystDrawerProps {
  data: CompanyParseResult;
  fixUnitAnomaly: boolean;
  displayUnit: DisplayUnit;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  error?: string;
}

interface SpeechRecognitionResultEventLike {
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((ev: SpeechRecognitionResultEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
}

export const AiAnalystDrawer: React.FC<AiAnalystDrawerProps> = ({
  data,
  fixUnitAnomaly,
  displayUnit,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);

  // Autonomous Voice Mode state (no technical labels shown)
  const [voiceMode, setVoiceMode] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [spokenPopupText, setSpokenPopupText] = useState('');

  const voicePlayerRef = useRef<VoiceAssistantPlayer | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const preferredEngineRef = useRef<TtsEngine>('inworld-flash');

  // Refs to prevent stale closures inside SpeechRecognition & audio callbacks
  const voiceModeRef = useRef(voiceMode);
  const micMutedRef = useRef(micMuted);
  const isSendingRef = useRef(isSending);
  const isSpeakingRef = useRef(isSpeaking);
  const messagesRef = useRef(messages);

  voiceModeRef.current = voiceMode;
  micMutedRef.current = micMuted;
  isSendingRef.current = isSending;
  isSpeakingRef.current = isSpeaking;
  messagesRef.current = messages;

  if (!voicePlayerRef.current) {
    voicePlayerRef.current = new VoiceAssistantPlayer();
  }

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onresult = null;
        recognitionRef.current.stop();
      } catch {
        // ignore stop errors
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
    setLiveTranscript('');
  }, []);

  const systemPrompt = useMemo(
    () =>
      buildCompanySystemPrompt(data, {
        fixUnitAnomaly,
        displayUnit,
        voiceOptimized: voiceMode,
      }),
    [data, fixUnitAnomaly, displayUnit, voiceMode]
  );

  const systemPromptRef = useRef(systemPrompt);
  systemPromptRef.current = systemPrompt;

  const startListeningRef = useRef<() => void>(() => {});

  const speakText = useCallback(
    async (text: string) => {
      if (!voicePlayerRef.current) return;
      stopListening();
      setIsSpeaking(true);
      isSpeakingRef.current = true;
      setSpokenPopupText(stripMarkdownForCaption(text));

      const resumeMicIfLive = () => {
        setIsSpeaking(false);
        isSpeakingRef.current = false;
        setSpokenPopupText('');
        if (voiceModeRef.current && !micMutedRef.current && !isSendingRef.current) {
          window.setTimeout(() => {
            startListeningRef.current();
          }, 250);
        }
      };

      try {
        await voicePlayerRef.current.speak(text, preferredEngineRef.current, {
          onPlaybackEnd: resumeMicIfLive,
        });
      } catch {
        // Silent automatic fallback to Vercel /api/tts, HeyGen REST, or browser speech
        try {
          const fallbackEngine: TtsEngine =
            preferredEngineRef.current === 'inworld-flash'
              ? 'inworld-http'
              : preferredEngineRef.current === 'inworld-http'
              ? 'browser'
              : 'browser';
          await voicePlayerRef.current.speak(text, fallbackEngine, {
            onPlaybackEnd: resumeMicIfLive,
          });
        } catch {
          try {
            await voicePlayerRef.current.speak(text, 'browser', {
              onPlaybackEnd: resumeMicIfLive,
            });
          } catch {
            resumeMicIfLive();
          }
        }
      }
    },
    [stopListening]
  );

  const sendQuestion = useCallback(
    async (questionText: string) => {
      const trimmed = questionText.trim();
      if (!trimmed || isSendingRef.current) return;

      stopListening();
      voicePlayerRef.current?.stop();
      setIsSpeaking(false);
      isSpeakingRef.current = false;
      setSpokenPopupText('');

      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        content: trimmed,
      };

      const nextHistory = [...messagesRef.current, userMsg];
      setMessages(nextHistory);
      setInput('');
      setIsSending(true);
      isSendingRef.current = true;

      const payloadMessages = [
        { role: 'system', content: systemPromptRef.current },
        ...nextHistory.slice(-8).map((m) => ({
          role: m.role,
          content: m.content,
        })),
      ];

      try {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messages: payloadMessages,
            reasoningEnabled: false,
          }),
        });

        const json = await res.json();
        if (!res.ok) {
          throw new Error(json?.error || `Request failed (${res.status})`);
        }

        const replyText = json.content || '';
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            content: replyText || 'Please try rephrasing your question.',
          },
        ]);
        setIsSending(false);
        isSendingRef.current = false;

        if (voiceModeRef.current && replyText) {
          await speakText(replyText);
        } else if (voiceModeRef.current && !micMutedRef.current) {
          startListeningRef.current();
        }
      } catch (err) {
        setIsSending(false);
        isSendingRef.current = false;
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: 'assistant',
            content:
              err instanceof Error ? err.message : 'Unable to reach assistant.',
            error: 'Please check your server connection and try again.',
          },
        ]);
        if (voiceModeRef.current && !micMutedRef.current) {
          window.setTimeout(() => startListeningRef.current(), 600);
        }
      }
    },
    [speakText, stopListening]
  );

  const startListening = useCallback(() => {
    if (isSendingRef.current || isSpeakingRef.current || micMutedRef.current) return;

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      setMessages((prev) => [
        ...prev,
        {
          id: `mic-err-${Date.now()}`,
          role: 'assistant',
          content:
            'Voice microphone input is unavailable in this browser. You can still type your questions below.',
        },
      ]);
      setMicMuted(true);
      return;
    }

    stopListening();

    const rec = new SpeechRec();
    rec.lang = 'en-IN';
    rec.interimResults = true;
    rec.continuous = false;

    let finalTranscript = '';

    rec.onresult = (event) => {
      let interim = '';
      for (let i = 0; i < event.results.length; i++) {
        const res = event.results[i];
        const txt = res[0]?.transcript ?? '';
        if (res.isFinal) {
          finalTranscript += txt + ' ';
        } else {
          interim += txt;
        }
      }
      setLiveTranscript((finalTranscript + interim).trim());

      if (finalTranscript.trim()) {
        const question = finalTranscript.trim();
        stopListening();
        void sendQuestion(question);
      }
    };

    rec.onerror = (ev) => {
      setIsListening(false);
      recognitionRef.current = null;
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        setMicMuted(true);
        return;
      }
      if (
        voiceModeRef.current &&
        !micMutedRef.current &&
        !isSendingRef.current &&
        !isSpeakingRef.current
      ) {
        window.setTimeout(() => {
          startListeningRef.current();
        }, 300);
      }
    };

    rec.onend = () => {
      setIsListening(false);
      recognitionRef.current = null;
      if (
        !finalTranscript.trim() &&
        voiceModeRef.current &&
        !micMutedRef.current &&
        !isSendingRef.current &&
        !isSpeakingRef.current
      ) {
        window.setTimeout(() => {
          startListeningRef.current();
        }, 300);
      }
    };

    recognitionRef.current = rec;
    setIsListening(true);
    try {
      rec.start();
    } catch {
      setIsListening(false);
    }
  }, [sendQuestion, stopListening]);

  startListeningRef.current = startListening;

  useEffect(() => {
    if (!voiceMode) {
      stopListening();
      voicePlayerRef.current?.stop();
      setIsSpeaking(false);
      setSpokenPopupText('');
      return;
    }

    preferredEngineRef.current = 'inworld-flash';
    void voicePlayerRef.current?.warmup('inworld-flash').then((ok) => {
      if (!ok) preferredEngineRef.current = 'inworld-http';
    });

    if (!micMuted && !isSendingRef.current && !isSpeakingRef.current) {
      startListening();
    }
  }, [voiceMode, micMuted, startListening, stopListening]);

  useEffect(() => {
    return () => {
      stopListening();
      voicePlayerRef.current?.disconnect();
    };
  }, [stopListening]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isSending, liveTranscript]);

  useEffect(() => {
    setMessages([]);
    setInput('');
    if (data.state !== 'ok') {
      setIsOpen(false);
      setVoiceMode(false);
      setMicMuted(false);
      stopListening();
      voicePlayerRef.current?.stop();
    }
  }, [data.state, data.companyName, data.rawCount, stopListening]);

  if (data.state !== 'ok') {
    return null;
  }

  const toggleVoiceMode = () => {
    if (voiceMode) {
      setVoiceMode(false);
      setMicMuted(false);
    } else {
      setMicMuted(false);
      setVoiceMode(true);
    }
  };

  const interruptAndListen = () => {
    voicePlayerRef.current?.stop();
    setIsSpeaking(false);
    isSpeakingRef.current = false;
    setSpokenPopupText('');
    setMicMuted(false);
    micMutedRef.current = false;
    startListening();
  };

  return (
    <>
      {/* Minimal Floating Launcher When Drawer & Voice Are Closed */}
      {!isOpen && !voiceMode && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="fixed right-4 bottom-4 z-40 inline-flex items-center gap-2 rounded-full bg-slate-950 px-4 py-2.5 text-xs font-semibold text-white shadow-lg ring-1 ring-white/10 transition hover:bg-slate-800 sm:right-6 sm:bottom-6 cursor-pointer no-print"
        >
          <Sparkles className="h-3.5 w-3.5 text-blue-300" />
          <span>Ask FileSure</span>
        </button>
      )}

      {/* Compact Floating Voice Pill + Spoken Pop-up Bubble When Minimized */}
      {!isOpen && voiceMode && (
        <div
          className="fixed right-4 bottom-4 z-40 flex flex-col items-end gap-2 sm:right-6 sm:bottom-6 no-print"
          role="region"
          aria-label="Voice Assistant"
        >
          {/* Floating Spoken Text / Transcript Pop-up */}
          {(spokenPopupText || liveTranscript) && (
            <div className="max-w-[290px] rounded-2xl border border-slate-200/80 bg-white/95 px-3.5 py-2.5 text-xs leading-relaxed text-slate-700 shadow-xl backdrop-blur-xl sm:max-w-xs">
              {liveTranscript ? (
                <p className="line-clamp-3">
                  <span className="font-semibold text-blue-700">You: </span>
                  {liveTranscript}
                </p>
              ) : (
                <p className="line-clamp-4">{spokenPopupText}</p>
              )}
            </div>
          )}

          {/* Tiny Sleek Pill */}
          <div className="inline-flex h-11 items-center gap-2.5 rounded-full bg-slate-950/92 pr-1.5 pl-3.5 text-white shadow-xl ring-1 ring-white/10 backdrop-blur-xl">
            {/* Animated mini waveform */}
            <div className="flex h-3.5 items-center gap-0.5" aria-hidden="true">
              <span
                className={`h-3 w-0.5 rounded-full ${
                  isSpeaking
                    ? 'bg-emerald-400 voice-bar-1'
                    : isListening
                    ? 'bg-blue-400 voice-bar-1'
                    : isSending
                    ? 'bg-amber-400 voice-bar-1'
                    : 'bg-slate-500 h-1.5'
                }`}
              />
              <span
                className={`h-3.5 w-0.5 rounded-full ${
                  isSpeaking
                    ? 'bg-emerald-400 voice-bar-2'
                    : isListening
                    ? 'bg-blue-400 voice-bar-2'
                    : isSending
                    ? 'bg-amber-400 voice-bar-2'
                    : 'bg-slate-500 h-2'
                }`}
              />
              <span
                className={`h-2.5 w-0.5 rounded-full ${
                  isSpeaking
                    ? 'bg-emerald-400 voice-bar-3'
                    : isListening
                    ? 'bg-blue-400 voice-bar-3'
                    : isSending
                    ? 'bg-amber-400 voice-bar-3'
                    : 'bg-slate-500 h-1.5'
                }`}
              />
            </div>

            <span className="text-xs font-medium tracking-tight text-slate-100">
              {isSpeaking
                ? 'Speaking'
                : isSending
                ? 'Replying'
                : isListening
                ? 'Listening'
                : micMuted
                ? 'Paused'
                : 'Ready'}
            </span>

            <div className="flex items-center gap-1">
              {isSpeaking ? (
                <button
                  type="button"
                  onClick={interruptAndListen}
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25 cursor-pointer"
                  title="Interrupt and speak"
                >
                  <Square className="h-3 w-3 fill-current" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setMicMuted((m) => !m)}
                  className={`flex h-7 w-7 items-center justify-center rounded-full transition cursor-pointer ${
                    micMuted
                      ? 'bg-white/10 text-slate-300 hover:bg-white/20'
                      : 'bg-blue-600 text-white hover:bg-blue-500'
                  }`}
                  title={micMuted ? 'Resume mic' : 'Mute mic'}
                >
                  {micMuted ? (
                    <MicOff className="h-3.5 w-3.5" />
                  ) : (
                    <Mic className="h-3.5 w-3.5" />
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => setIsOpen(true)}
                className="flex h-7 w-7 items-center justify-center rounded-full text-slate-300 transition hover:bg-white/15 hover:text-white cursor-pointer"
                title="Open chat"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setVoiceMode(false);
                  setMicMuted(false);
                }}
                className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 transition hover:bg-rose-500/80 hover:text-white cursor-pointer"
                title="End voice"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clean Slide-Over Assistant Drawer */}
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/25 backdrop-blur-xs no-print"
          role="dialog"
          aria-modal="true"
          aria-label="FileSure Assistant"
        >
          <div className="flex h-full w-full max-w-md flex-col border-l border-slate-200/80 bg-white shadow-2xl">
            {/* Minimal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-slate-950 text-white">
                    <Sparkles className="h-3.5 w-3.5" />
                  </span>
                  <h2 className="text-sm font-bold tracking-tight text-slate-950">
                    FileSure Assistant
                  </h2>
                </div>
                <p className="mt-0.5 truncate text-[11px] text-slate-500">
                  {data.companyName}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={toggleVoiceMode}
                  className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    voiceMode
                      ? 'bg-slate-950 text-white'
                      : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {voiceMode ? (
                    <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5 text-slate-400" />
                  )}
                  <span>{voiceMode ? 'Voice On' : 'Voice'}</span>
                </button>

                {voiceMode && (
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    title="Minimize"
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                  >
                    <Minimize2 className="h-4 w-4" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Close assistant"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Subtle Voice Status Strip (only when Voice Mode is active) */}
            {voiceMode && (
              <div className="flex items-center justify-between border-b border-slate-100 bg-[#fafbfd] px-5 py-2 text-[11px] text-slate-600">
                <span className="flex items-center gap-2 font-medium">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      isSpeaking
                        ? 'bg-emerald-500 animate-pulse'
                        : isListening
                        ? 'bg-blue-600 animate-ping'
                        : isSending
                        ? 'bg-amber-500 animate-pulse'
                        : 'bg-slate-400'
                    }`}
                  />
                  {isSpeaking
                    ? 'Speaking reply…'
                    : isSending
                    ? 'Preparing answer…'
                    : isListening
                    ? 'Listening hands-free…'
                    : micMuted
                    ? 'Microphone muted'
                    : 'Ready'}
                </span>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="font-semibold text-slate-900 hover:underline cursor-pointer"
                >
                  Minimize
                </button>
              </div>
            )}

            {/* Messages Area */}
            <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto bg-[#fafbfd] p-5">
              {messages.length === 0 ? (
                <div className="space-y-4 py-2">
                  <div className="rounded-2xl border border-slate-200/80 bg-white p-4 text-xs leading-relaxed text-slate-600">
                    <p className="font-semibold text-slate-950">
                      Ask anything about {data.companyName}
                    </p>
                    <p className="mt-1">
                      Get instant answers on financials, director changes, or flagged data discrepancies. Turn on{' '}
                      <strong className="text-slate-900">Voice</strong> to speak hands-free while reviewing the page.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <div className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                      Suggested
                    </div>
                    {SUGGESTED_ANALYST_QUESTIONS.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => void sendQuestion(q)}
                        className="block w-full rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 text-left text-xs font-medium text-slate-700 transition hover:border-slate-300 hover:text-slate-950 cursor-pointer"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      msg.role === 'user' ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div
                      className={`max-w-[94%] rounded-2xl px-4 py-3 text-xs leading-relaxed sm:text-[13.5px] ${
                        msg.role === 'user'
                          ? 'bg-slate-950 text-white'
                          : 'w-full border border-slate-200/80 bg-white text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.03)]'
                      }`}
                    >
                      <div className="break-words">
                        {msg.role === 'assistant'
                          ? renderCleanMessage(msg.content)
                          : msg.content}
                      </div>

                      {msg.error && (
                        <div className="mt-2 rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-700">
                          {msg.error}
                        </div>
                      )}
                    </div>

                    {msg.role === 'assistant' && !msg.error && (
                      <button
                        type="button"
                        onClick={() => void speakText(msg.content)}
                        className="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-medium text-slate-400 transition hover:text-slate-800 cursor-pointer"
                      >
                        <Volume2 className="h-3 w-3" />
                        <span>Listen</span>
                      </button>
                    )}
                  </div>
                ))
              )}

              {liveTranscript && (
                <div className="flex justify-end">
                  <div className="max-w-[88%] rounded-2xl border border-slate-200 bg-white px-3.5 py-2 text-xs italic text-slate-600">
                    {liveTranscript}…
                  </div>
                </div>
              )}

              {isSending && (
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-600" />
                  <span>Thinking…</span>
                </div>
              )}
            </div>

            {/* Clean Input Bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendQuestion(input);
              }}
              className="border-t border-slate-100 bg-white p-3.5"
            >
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!voiceMode) {
                      setMicMuted(false);
                      setVoiceMode(true);
                    } else {
                      setMicMuted((m) => !m);
                    }
                  }}
                  title={
                    !voiceMode
                      ? 'Start Voice Mode'
                      : micMuted
                      ? 'Resume mic'
                      : 'Mute mic'
                  }
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition cursor-pointer ${
                    isListening
                      ? 'border-blue-200 bg-blue-600 text-white animate-pulse'
                      : voiceMode && !micMuted
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {voiceMode && micMuted ? (
                    <MicOff className="h-4 w-4" />
                  ) : (
                    <Mic className="h-4 w-4" />
                  )}
                </button>

                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={
                    isListening ? 'Listening…' : 'Ask a question…'
                  }
                  className="h-9 flex-1 rounded-xl border border-slate-200 bg-[#fafbfd] px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:bg-white focus:outline-none sm:text-sm"
                />

                {isSpeaking ? (
                  <button
                    type="button"
                    onClick={interruptAndListen}
                    title="Stop speaking"
                    className="flex h-9 items-center gap-1 rounded-xl bg-slate-950 px-3 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                  >
                    <Square className="h-3 w-3 fill-current" />
                    <span>Stop</span>
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={isSending || !input.trim()}
                    aria-label="Send question"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-950 text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                  >
                    <Send className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};

function stripMarkdownForCaption(text: string): string {
  return text
    .replace(/^\s*\|?(\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?\s*$/gm, ' ')
    .replace(/\|/g, ' ')
    .replace(/[*#`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function renderInlineFormatting(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-950">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px] text-slate-800"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function parseTableCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

function isMarkdownSeparatorRow(line: string): boolean {
  const trimmed = line.trim();
  return /^\|?(\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?$/.test(trimmed);
}

function renderCleanMessage(text: string): React.ReactNode {
  const lines = text.split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (
      line.includes('|') &&
      i + 1 < lines.length &&
      isMarkdownSeparatorRow(lines[i + 1])
    ) {
      const headers = parseTableCells(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim() !== '') {
        rows.push(parseTableCells(lines[i]));
        i++;
      }

      blocks.push(
        <div
          key={`tbl-${i}`}
          className="my-2.5 overflow-x-auto rounded-xl border border-slate-200/80 bg-white"
        >
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200/80 bg-slate-50">
                {headers.map((h, hIdx) => (
                  <th
                    key={hIdx}
                    className="px-3 py-2 font-semibold text-slate-700 whitespace-nowrap"
                  >
                    {renderInlineFormatting(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row, rIdx) => (
                <tr key={rIdx} className="hover:bg-slate-50/60">
                  {headers.map((_, cIdx) => (
                    <td
                      key={cIdx}
                      className={`px-3 py-2 text-slate-600 align-top ${
                        cIdx > 0 ? 'font-medium text-slate-900 tabular-nums' : ''
                      }`}
                    >
                      {renderInlineFormatting(row[cIdx] ?? '')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    const headingMatch = /^#{1,3}\s+(.+)$/.exec(line.trim());
    if (headingMatch) {
      blocks.push(
        <div key={`h-${i}`} className="mt-2.5 mb-1 text-xs font-bold text-slate-950 sm:text-sm">
          {renderInlineFormatting(headingMatch[1])}
        </div>
      );
      i++;
      continue;
    }

    if (line.trim() === '') {
      blocks.push(<div key={`sp-${i}`} className="h-2" />);
      i++;
      continue;
    }

    const bulletMatch = /^\s*[-*•]\s+(.+)$/.exec(line);
    if (bulletMatch) {
      blocks.push(
        <div key={`li-${i}`} className="flex items-start gap-2 pl-1">
          <span className="mt-0.5 text-slate-400">•</span>
          <span className="flex-1">{renderInlineFormatting(bulletMatch[1])}</span>
        </div>
      );
      i++;
      continue;
    }

    blocks.push(
      <div key={`p-${i}`} className="leading-relaxed">
        {renderInlineFormatting(line)}
      </div>
    );
    i++;
  }

  return blocks;
}
