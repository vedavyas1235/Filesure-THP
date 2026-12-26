export type TtsEngine = 'inworld-flash' | 'inworld-http' | 'inworld' | 'heygen' | 'browser';

export interface TtsTimingResult {
  engine: TtsEngine;
  ttfaMs: number;
  totalMs: number;
  audioBytes: number;
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function wrapPcmAsWavBlob(pcmBytes: Uint8Array, sampleRate = 48000): Blob {
  const header = new ArrayBuffer(44);
  const view = new DataView(header);
  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + pcmBytes.byteLength, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, 'data');
  view.setUint32(40, pcmBytes.byteLength, true);
  const copy = new Uint8Array(pcmBytes.byteLength);
  copy.set(pcmBytes);
  return new Blob([header, copy], { type: 'audio/wav' });
}

export class VoiceAssistantPlayer {
  private ws: WebSocket | null = null;
  private wsModel: string | null = null;
  private wsReadyPromise: Promise<WebSocket> | null = null;
  private activeAudio: HTMLAudioElement | null = null;
  private activeObjectUrl: string | null = null;
  private ctxCounter = 0;

  stop(): void {
    if (this.activeAudio) {
      this.activeAudio.pause();
      this.activeAudio.src = '';
      this.activeAudio = null;
    }
    if (this.activeObjectUrl) {
      URL.revokeObjectURL(this.activeObjectUrl);
      this.activeObjectUrl = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  disconnect(): void {
    this.stop();
    if (this.ws) {
      this.ws.close();
      this.ws = null;
      this.wsReadyPromise = null;
      this.wsModel = null;
    }
  }

  async warmup(engine: 'inworld-flash' | 'inworld'): Promise<boolean> {
    const model =
      engine === 'inworld-flash'
        ? 'inworld/inworld-tts-2-flash-realtime:free'
        : 'inworld/inworld-tts-2-realtime:free';
    try {
      await this.ensureWebSocket(model);
      return true;
    } catch {
      return false;
    }
  }

  private ensureWebSocket(model: string): Promise<WebSocket> {
    if (
      this.ws &&
      this.ws.readyState === WebSocket.OPEN &&
      this.wsModel === model
    ) {
      return Promise.resolve(this.ws);
    }

    if (this.wsReadyPromise && this.wsModel === model) {
      return this.wsReadyPromise;
    }

    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }

    this.wsModel = model;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws/tts?model=${encodeURIComponent(model)}`;

    this.wsReadyPromise = new Promise<WebSocket>((resolve, reject) => {
      const socket = new WebSocket(url);
      const timeout = window.setTimeout(() => {
        socket.close();
        this.wsReadyPromise = null;
        reject(new Error('Timed out connecting to Inworld TTS WebSocket proxy.'));
      }, 10000);

      socket.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data));
          if (msg.proxyReady) {
            window.clearTimeout(timeout);
            this.ws = socket;
            resolve(socket);
          } else if (msg.error) {
            window.clearTimeout(timeout);
            this.wsReadyPromise = null;
            reject(new Error(msg.error.message || 'TTS proxy connection error.'));
          }
        } catch {
          // ignore non-JSON frames during handshake
        }
      };

      socket.onerror = () => {
        window.clearTimeout(timeout);
        this.wsReadyPromise = null;
        reject(new Error('WebSocket connection to /ws/tts failed.'));
      };

      socket.onclose = () => {
        if (this.ws === socket) {
          this.ws = null;
          this.wsReadyPromise = null;
        }
      };
    });

    return this.wsReadyPromise;
  }

  async speak(
    text: string,
    engine: TtsEngine,
    options?: {
      userOpenRouterKey?: string;
      onFirstAudio?: (ttfaMs: number) => void;
      onPlaybackEnd?: () => void;
    }
  ): Promise<TtsTimingResult> {
    this.stop();

    const cleanText = text
      .replace(/[|*_`#>-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 1800);

    if (!cleanText) {
      return { engine, ttfaMs: 0, totalMs: 0, audioBytes: 0 };
    }

    if (engine === 'browser') {
      return this.speakBrowser(cleanText, options?.onFirstAudio, options?.onPlaybackEnd);
    }

    if (engine === 'inworld-http') {
      return this.speakInworldHttp(
        cleanText,
        options?.onFirstAudio,
        options?.onPlaybackEnd
      );
    }

    if (engine === 'heygen') {
      return this.speakHeygen(
        cleanText,
        options?.userOpenRouterKey,
        options?.onFirstAudio,
        options?.onPlaybackEnd
      );
    }

    const model =
      engine === 'inworld-flash'
        ? 'inworld/inworld-tts-2-flash-realtime:free'
        : 'inworld/inworld-tts-2-realtime:free';

    return this.speakInworld(
      cleanText,
      engine,
      model,
      options?.onFirstAudio,
      options?.onPlaybackEnd
    );
  }

  private async speakInworld(
    text: string,
    engine: TtsEngine,
    model: string,
    onFirstAudio?: (ttfaMs: number) => void,
    onPlaybackEnd?: () => void
  ): Promise<TtsTimingResult> {
    const t0 = performance.now();
    const socket = await this.ensureWebSocket(model);
    const contextId = `fs-${Date.now()}-${++this.ctxCounter}`;

    const chunks: Uint8Array[] = [];
    let ttfaMs: number | null = null;
    let totalBytes = 0;
    let endedCalled = false;
    const notifyEnded = () => {
      if (!endedCalled) {
        endedCalled = true;
        onPlaybackEnd?.();
      }
    };

    // Stream playback via MediaSource when supported for instant first-word audio
    const supportsMse =
      typeof MediaSource !== 'undefined' &&
      MediaSource.isTypeSupported('audio/mpeg');

    let mediaSource: MediaSource | null = null;
    let sourceBuffer: SourceBuffer | null = null;
    const appendQueue: Uint8Array[] = [];
    let mseFailed = false;

    if (supportsMse) {
      mediaSource = new MediaSource();
      const url = URL.createObjectURL(mediaSource);
      this.activeObjectUrl = url;
      const audio = new Audio(url);
      this.activeAudio = audio;
      audio.onended = notifyEnded;
      audio.onerror = notifyEnded;

      await new Promise<void>((res) => {
        mediaSource!.addEventListener(
          'sourceopen',
          () => {
            try {
              sourceBuffer = mediaSource!.addSourceBuffer('audio/mpeg');
              sourceBuffer.addEventListener('updateend', () => {
                if (appendQueue.length > 0 && sourceBuffer && !sourceBuffer.updating) {
                  const next = appendQueue.shift()!;
                  const copy = new Uint8Array(next.byteLength);
                  copy.set(next);
                  sourceBuffer.appendBuffer(copy);
                }
              });
            } catch {
              mseFailed = true;
            }
            res();
          },
          { once: true }
        );
      });
    }

    const pushChunkToPlayer = (bytes: Uint8Array) => {
      if (!supportsMse || mseFailed || !sourceBuffer) return;
      try {
        if (sourceBuffer.updating || appendQueue.length > 0) {
          appendQueue.push(bytes);
        } else {
          const copy = new Uint8Array(bytes.byteLength);
          copy.set(bytes);
          sourceBuffer.appendBuffer(copy);
        }
        if (this.activeAudio && this.activeAudio.paused) {
          void this.activeAudio.play().catch(() => {});
        }
      } catch {
        mseFailed = true;
      }
    };

    const synthesisDone = new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => {
        reject(new Error('Inworld TTS timed out waiting for audio chunks.'));
      }, 25000);

      let flushTimer: number | null = null;
      const finish = () => {
        window.clearTimeout(timeout);
        if (flushTimer !== null) window.clearTimeout(flushTimer);
        socket.removeEventListener('message', onMsg);
        resolve();
      };

      const onMsg = (ev: MessageEvent) => {
        let parsed: Record<string, unknown>;
        try {
          parsed = JSON.parse(String(ev.data)) as Record<string, unknown>;
        } catch {
          return;
        }

        const errObj = parsed.error as { message?: string } | undefined;
        if (errObj) {
          window.clearTimeout(timeout);
          socket.removeEventListener('message', onMsg);
          reject(new Error(errObj.message || 'Inworld TTS returned an error.'));
          return;
        }

        const result = parsed.result as
          | {
              contextId?: string;
              audioChunk?: { audioContent?: string };
              flushCompleted?: unknown;
              contextClosed?: unknown;
              status?: { code?: number; message?: string };
            }
          | undefined;

        if (!result || (result.contextId && result.contextId !== contextId)) {
          return;
        }

        if (result.status && typeof result.status.code === 'number' && result.status.code !== 0) {
          window.clearTimeout(timeout);
          socket.removeEventListener('message', onMsg);
          reject(new Error(result.status.message || 'Inworld TTS synthesis error.'));
          return;
        }

        const b64 = result.audioChunk?.audioContent;
        if (b64) {
          const bytes = base64ToUint8Array(b64);
          chunks.push(bytes);
          totalBytes += bytes.byteLength;
          if (ttfaMs === null) {
            ttfaMs = Math.round(performance.now() - t0);
            onFirstAudio?.(ttfaMs);
          }
          pushChunkToPlayer(bytes);

          // Safety settle timer if flushCompleted frame isn't emitted explicitly
          if (flushTimer !== null) window.clearTimeout(flushTimer);
          flushTimer = window.setTimeout(() => {
            finish();
          }, 900);
        }

        if (result.flushCompleted || result.contextClosed) {
          finish();
        }
      };

      socket.addEventListener('message', onMsg);
    });

    const tSend = performance.now();
    socket.send(
      JSON.stringify({
        contextId,
        create: { voiceId: 'Ashley' },
      })
    );
    socket.send(
      JSON.stringify({
        contextId,
        sendText: { text },
      })
    );
    socket.send(
      JSON.stringify({
        contextId,
        flushContext: {},
      })
    );

    await synthesisDone;
    const totalMs = Math.round(performance.now() - tSend);
    const computedTtfa = ttfaMs ?? totalMs;

    // Close MediaSource stream cleanly or fall back to single MP3 Blob playback
    if (chunks.length === 0) {
      notifyEnded();
    } else if (supportsMse && !mseFailed && mediaSource && sourceBuffer) {
      const waitDrainAndEnd = () => {
        if (
          mediaSource &&
          mediaSource.readyState === 'open' &&
          !sourceBuffer?.updating &&
          appendQueue.length === 0
        ) {
          try {
            mediaSource.endOfStream();
            if (this.activeAudio && this.activeAudio.paused) {
              void this.activeAudio.play().catch(notifyEnded);
            }
          } catch {
            notifyEnded();
          }
        } else if (mediaSource?.readyState === 'open') {
          window.setTimeout(waitDrainAndEnd, 60);
        }
      };
      waitDrainAndEnd();
    } else {
      const merged = new Uint8Array(totalBytes);
      let offset = 0;
      for (const c of chunks) {
        merged.set(c, offset);
        offset += c.byteLength;
      }
      const blob = new Blob([merged], { type: 'audio/mpeg' });
      const url = URL.createObjectURL(blob);
      this.activeObjectUrl = url;
      const audio = new Audio(url);
      this.activeAudio = audio;
      audio.onended = notifyEnded;
      audio.onerror = notifyEnded;
      await audio.play().catch(notifyEnded);
    }

    return {
      engine,
      ttfaMs: computedTtfa,
      totalMs,
      audioBytes: totalBytes,
    };
  }

  private async speakInworldHttp(
    text: string,
    onFirstAudio?: (ttfaMs: number) => void,
    onPlaybackEnd?: () => void
  ): Promise<TtsTimingResult> {
    const t0 = performance.now();
    const res = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`TTS HTTP failed (${res.status}): ${errText}`);
    }

    const buf = new Uint8Array(await res.arrayBuffer());
    const totalMs = Math.round(performance.now() - t0);
    onFirstAudio?.(totalMs);

    const blob = new Blob([buf], { type: 'audio/mpeg' });
    const url = URL.createObjectURL(blob);
    this.activeObjectUrl = url;
    const audio = new Audio(url);
    this.activeAudio = audio;
    audio.onended = () => onPlaybackEnd?.();
    audio.onerror = () => onPlaybackEnd?.();
    await audio.play().catch(() => onPlaybackEnd?.());

    return {
      engine: 'inworld-http',
      ttfaMs: totalMs,
      totalMs,
      audioBytes: buf.byteLength,
    };
  }

  private async speakHeygen(
    text: string,
    userOpenRouterKey?: string,
    onFirstAudio?: (ttfaMs: number) => void,
    onPlaybackEnd?: () => void
  ): Promise<TtsTimingResult> {
    const t0 = performance.now();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (userOpenRouterKey) {
      headers['x-openrouter-key'] = userOpenRouterKey;
    }

    const res = await fetch('/api/tts-fallback', {
      method: 'POST',
      headers,
      body: JSON.stringify({ text }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`HeyGen TTS failed (${res.status}): ${errText}`);
    }

    const buf = new Uint8Array(await res.arrayBuffer());
    const totalMs = Math.round(performance.now() - t0);
    onFirstAudio?.(totalMs);

    const wavBlob = wrapPcmAsWavBlob(buf, 48000);
    const url = URL.createObjectURL(wavBlob);
    this.activeObjectUrl = url;
    const audio = new Audio(url);
    this.activeAudio = audio;
    audio.onended = () => onPlaybackEnd?.();
    audio.onerror = () => onPlaybackEnd?.();
    await audio.play().catch(() => onPlaybackEnd?.());

    return {
      engine: 'heygen',
      ttfaMs: totalMs,
      totalMs,
      audioBytes: buf.byteLength,
    };
  }

  private speakBrowser(
    text: string,
    onFirstAudio?: (ttfaMs: number) => void,
    onPlaybackEnd?: () => void
  ): Promise<TtsTimingResult> {
    return new Promise((resolve) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        resolve({ engine: 'browser', ttfaMs: 0, totalMs: 0, audioBytes: 0 });
        return;
      }
      const t0 = performance.now();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'en-IN';
      utter.rate = 1.02;
      utter.onstart = () => {
        onFirstAudio?.(Math.round(performance.now() - t0));
      };
      utter.onend = () => {
        onPlaybackEnd?.();
        const ms = Math.round(performance.now() - t0);
        resolve({ engine: 'browser', ttfaMs: ms, totalMs: ms, audioBytes: 0 });
      };
      utter.onerror = () => {
        onPlaybackEnd?.();
        const ms = Math.round(performance.now() - t0);
        resolve({ engine: 'browser', ttfaMs: ms, totalMs: ms, audioBytes: 0 });
      };
      window.speechSynthesis.speak(utter);
    });
  }
}
