import { WebSocket } from 'ws';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    return res.status(401).json({
      error: 'OPENROUTER_API_KEY is not configured in environment variables.',
    });
  }

  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  if (!text) {
    return res.status(400).json({ error: 'Missing text to synthesize.' });
  }

  const model =
    process.env.OPENROUTER_TTS_MODEL || 'inworld/inworld-tts-2-flash-realtime:free';
  const upstreamUrl = `wss://openrouter.ai/api/alpha/realtime?model=${encodeURIComponent(model)}`;

  try {
    const mp3Buffer = await synthesizeViaWebSocket(upstreamUrl, apiKey, text.slice(0, 1800));
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).send(mp3Buffer);
  } catch (err) {
    return res.status(502).json({
      error: err instanceof Error ? err.message : 'TTS synthesis failed.',
    });
  }
}

function synthesizeViaWebSocket(url, apiKey, text) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });

    const chunks = [];
    const contextId = `vercel-${Date.now()}`;
    let settled = false;
    let idleTimer = null;

    const hardTimeout = setTimeout(() => {
      if (!settled) {
        settled = true;
        try {
          ws.close();
        } catch {
          // ignore
        }
        if (chunks.length > 0) {
          resolve(Buffer.concat(chunks));
        } else {
          reject(new Error('TTS WebSocket timed out.'));
        }
      }
    }, 18000);

    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(hardTimeout);
      if (idleTimer) clearTimeout(idleTimer);
      try {
        ws.close();
      } catch {
        // ignore
      }
      resolve(Buffer.concat(chunks));
    };

    ws.on('open', () => {
      ws.send(JSON.stringify({ contextId, create: { voiceId: 'Ashley' } }));
      ws.send(JSON.stringify({ contextId, sendText: { text } }));
      ws.send(JSON.stringify({ contextId, flushContext: {} }));
      ws.send(JSON.stringify({ contextId, closeContext: {} }));
    });

    ws.on('message', (data) => {
      try {
        const msg = JSON.parse(data.toString('utf8'));
        if (msg.error) {
          if (!settled) {
            settled = true;
            clearTimeout(hardTimeout);
            ws.close();
            reject(new Error(msg.error.message || 'Upstream TTS error.'));
          }
          return;
        }
        const b64 = msg.result?.audioChunk?.audioContent;
        if (b64) {
          chunks.push(Buffer.from(b64, 'base64'));
          if (idleTimer) clearTimeout(idleTimer);
          idleTimer = setTimeout(finish, 900);
        }
        if (msg.result?.contextClosed || msg.result?.flushCompleted) {
          finish();
        }
      } catch {
        // ignore malformed frames
      }
    });

    ws.on('error', (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(hardTimeout);
        reject(err);
      }
    });

    ws.on('close', () => {
      if (!settled) {
        if (chunks.length > 0) {
          finish();
        } else {
          settled = true;
          clearTimeout(hardTimeout);
          reject(new Error('TTS WebSocket closed without audio.'));
        }
      }
    });
  });
}
