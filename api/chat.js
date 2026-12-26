export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const headerKey = req.headers['x-openrouter-key'];
  const apiKey =
    (typeof headerKey === 'string' && headerKey.trim()) ||
    process.env.OPENROUTER_API_KEY;

  if (!apiKey) {
    return res.status(401).json({
      error: 'OPENROUTER_API_KEY is not configured in environment variables.',
    });
  }

  const body = req.body || {};
  const reasoningEnabled = Boolean(body.reasoningEnabled);
  const messages = Array.isArray(body.messages) ? body.messages : [];
  const model =
    (typeof body.model === 'string' && body.model.trim()) ||
    process.env.OPENROUTER_MODEL ||
    'nvidia/nemotron-3.5-super-vl:free';

  const t0 = Date.now();
  const upstream = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      messages,
      reasoning: { enabled: reasoningEnabled },
      max_tokens: reasoningEnabled ? 1600 : 800,
      temperature: 0.2,
    }),
  });

  const data = await upstream.json();
  const llmMs = Date.now() - t0;

  if (!upstream.ok) {
    return res.status(upstream.status).json({
      error: data?.error?.message || 'OpenRouter request failed.',
      llmMs,
    });
  }

  const msg = data?.choices?.[0]?.message ?? {};
  return res.status(200).json({
    content: msg.content || '',
    reasoning: msg.reasoning || '',
    reasoningEnabled,
    reasoningTokens: data?.usage?.completion_tokens_details?.reasoning_tokens ?? 0,
    completionTokens: data?.usage?.completion_tokens ?? 0,
    llmMs,
    model: data?.model || model,
  });
}
