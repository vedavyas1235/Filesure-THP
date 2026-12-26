import fs from 'node:fs';
import path from 'node:path';
import { WebSocket, WebSocketServer } from 'ws';

/**
 * Loads key=value pairs from .env without overriding existing process.env variables.
 */
export function loadLocalEnv(rootDir) {
  const envPath = path.join(rootDir, '.env');
  const fileEnv = {};
  if (fs.existsSync(envPath)) {
    const raw = fs.readFileSync(envPath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx === -1) continue;
      const k = trimmed.slice(0, eqIdx).trim();
      const v = trimmed.slice(eqIdx + 1).trim();
      if (k) fileEnv[k] = v;
    }
  }
  return {
    apiKey: process.env.OPENROUTER_API_KEY || fileEnv.OPENROUTER_API_KEY || '',
    llmModel:
      process.env.OPENROUTER_MODEL ||
      fileEnv.OPENROUTER_MODEL ||
      'nvidia/nemotron-3.5-super-vl:free',
    ttsModel:
      process.env.OPENROUTER_TTS_MODEL ||
      fileEnv.OPENROUTER_TTS_MODEL ||
      'inworld/inworld-tts-2-flash-realtime:free',
    ttsFallback:
      process.env.OPENROUTER_TTS_FALLBACK ||
      fileEnv.OPENROUTER_TTS_FALLBACK ||
      'heygen/heygen-voice-1-turbo:free',
  };
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? JSON.parse(text) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
}

export function attachOpenRouterProxy(server, rootDir) {
  server.middlewares.use(async (req, res, next) => {
    const url = req.url || '';

    if (url === '/api/chat' && req.method === 'POST') {
      const cfg = loadLocalEnv(rootDir);
      const headerKey = req.headers['x-openrouter-key'];
      const apiKey =
        (typeof headerKey === 'string' && headerKey.trim()) || cfg.apiKey;

      if (!apiKey) {
        return sendJson(res, 401, {
          error:
            'No OpenRouter API key configured on the server (.env) or provided in the request.',
        });
      }

      try {
        const body = await readJsonBody(req);
        const reasoningEnabled = Boolean(body.reasoningEnabled);
        const messages = Array.isArray(body.messages) ? body.messages : [];
        const model =
          typeof body.model === 'string' && body.model.trim()
            ? body.model.trim()
            : cfg.llmModel;

        const t0 = Date.now();
        const upstream = await fetch(
          'https://openrouter.ai/api/v1/chat/completions',
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${apiKey}`,
              'Content-Type': 'application/json',
              'HTTP-Referer': 'https://filesure.in',
              'X-Title': 'FileSure Company Story Analyst',
            },
            body: JSON.stringify({
              model,
              messages,
              reasoning: { enabled: reasoningEnabled },
              max_tokens: reasoningEnabled ? 1600 : 800,
              temperature: 0.2,
            }),
          }
        );

        const data = await upstream.json();
        const llmMs = Date.now() - t0;

        if (!upstream.ok) {
          return sendJson(res, upstream.status, {
            error: data?.error?.message || 'OpenRouter request failed.',
            raw: data,
            llmMs,
          });
        }

        const msg = data?.choices?.[0]?.message ?? {};
        return sendJson(res, 200, {
          content: msg.content || '',
          reasoning: msg.reasoning || '',
          reasoningEnabled,
          reasoningTokens:
            data?.usage?.completion_tokens_details?.reasoning_tokens ?? 0,
          completionTokens: data?.usage?.completion_tokens ?? 0,
          llmMs,
          model: data?.model || model,
        });
      } catch (err) {
        return sendJson(res, 500, {
          error: err instanceof Error ? err.message : 'Chat proxy failure.',
        });
      }
    }

    if (url === '/api/tts-fallback' && req.method === 'POST') {
      const cfg = loadLocalEnv(rootDir);
      const headerKey = req.headers['x-openrouter-key'];
      const apiKey =
        (typeof headerKey === 'string' && headerKey.trim()) || cfg.apiKey;

      if (!apiKey) {
        return sendJson(res, 401, { error: 'Missing OpenRouter API key.' });
      }

      try {
        const body = await readJsonBody(req);
        const text = typeof body.text === 'string' ? body.text.trim() : '';
        if (!text) {
          return sendJson(res, 400, { error: 'Missing text to synthesize.' });
        }

        const upstream = await fetch(
          'https://openrouter.ai/api/v1/audio/speech',
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${apiKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              model: cfg.ttsFallback,
              input: text,
              voice: 'bram',
              response_format: 'pcm',
              provider: { only: ['heygen'] },
            }),
          }
        );

        if (!upstream.ok) {
          const errText = await upstream.text();
          return sendJson(res, upstream.status, { error: errText });
        }

        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/octet-stream');
        const arrayBuf = await upstream.arrayBuffer();
        res.end(Buffer.from(arrayBuf));
        return;
      } catch (err) {
        return sendJson(res, 500, {
          error: err instanceof Error ? err.message : 'HeyGen TTS fallback failed.',
        });
      }
    }

    return next();
  });

  if (!server.httpServer) return;

  const wss = new WebSocketServer({ noServer: true });

  server.httpServer.on('upgrade', (req, socket, head) => {
    const reqUrl = req.url || '';
    if (!reqUrl.startsWith('/ws/tts')) return;

    wss.handleUpgrade(req, socket, head, (clientWs) => {
      const cfg = loadLocalEnv(rootDir);
      const parsed = new URL(reqUrl, 'http://localhost');
      const requestedModel =
        parsed.searchParams.get('model') || cfg.ttsModel;
      const apiKey = cfg.apiKey;

      if (!apiKey) {
        clientWs.send(
          JSON.stringify({
            error: { message: 'Server .env OPENROUTER_API_KEY is not configured.' },
          })
        );
        clientWs.close();
        return;
      }

      const upstreamUrl = `wss://openrouter.ai/api/alpha/realtime?model=${encodeURIComponent(
        requestedModel
      )}`;

      const upstreamWs = new WebSocket(upstreamUrl, {
        headers: {
          Authorization: `Bearer ${apiKey}`,
        },
      });

      const pendingMessages = [];

      upstreamWs.on('open', () => {
        if (clientWs.readyState === WebSocket.OPEN) {
          clientWs.send(
            JSON.stringify({
              proxyReady: true,
              model: requestedModel,
            })
          );
        }
        while (pendingMessages.length > 0 && upstreamWs.readyState === WebSocket.OPEN) {
          upstreamWs.send(pendingMessages.shift());
        }
      });

      upstreamWs.on('message', (data, isBinary) => {
        if (clientWs.readyState === WebSocket.OPEN) {
          clientWs.send(isBinary ? data : data.toString('utf8'));
        }
      });

      upstreamWs.on('error', (err) => {
        if (clientWs.readyState === WebSocket.OPEN) {
          clientWs.send(
            JSON.stringify({
              error: { message: err.message || 'Upstream TTS WebSocket error.' },
            })
          );
        }
      });

      upstreamWs.on('close', () => {
        if (clientWs.readyState === WebSocket.OPEN) {
          clientWs.close();
        }
      });

      clientWs.on('message', (data) => {
        const text = data.toString('utf8');
        if (upstreamWs.readyState === WebSocket.OPEN) {
          upstreamWs.send(text);
        } else if (upstreamWs.readyState === WebSocket.CONNECTING) {
          pendingMessages.push(text);
        }
      });

      clientWs.on('close', () => {
        if (
          upstreamWs.readyState === WebSocket.OPEN ||
          upstreamWs.readyState === WebSocket.CONNECTING
        ) {
          upstreamWs.close();
        }
      });
    });
  });
}
