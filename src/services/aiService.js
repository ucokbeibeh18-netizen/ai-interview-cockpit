const API_CONFIG_KEY = 'apiConfig';

export const DEFAULT_API_CONFIG = {
  baseUrl: 'https://agentrouter.org/v1',
  apiKey: '',
  model: 'deepseek-v4.1-flash',
  corsProxy: '',
};

export function getApiConfig() {
  try {
    const saved = JSON.parse(localStorage.getItem(API_CONFIG_KEY) || '{}');
    return { ...DEFAULT_API_CONFIG, ...saved };
  } catch {
    return { ...DEFAULT_API_CONFIG };
  }
}

export function saveApiConfig(config) {
  localStorage.setItem(API_CONFIG_KEY, JSON.stringify({
    ...DEFAULT_API_CONFIG,
    ...config,
  }));
}

function getRequestUrl(config) {
  const baseUrl = config.baseUrl.trim().replace(/\/+$/, '');
  if (!baseUrl) throw new Error('Base URL is required.');

  const targetUrl = `${baseUrl}/chat/completions`;
  const proxy = config.corsProxy.trim();
  if (!proxy) return targetUrl;
  return proxy.includes('{url}')
    ? proxy.replace('{url}', encodeURIComponent(targetUrl))
    : `${proxy}${encodeURIComponent(targetUrl)}`;
}

async function createRequest(config, messages, stream, signal) {
  if (!config.apiKey.trim()) throw new Error('API key is required to connect to AgentRouter.');
  const response = await fetch(getRequestUrl(config), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey.trim()}`,
      'HTTP-Referer': 'https://github.com/RooVetGit/Roo-Cline',
      'X-Title': 'Roo Code',
      'User-Agent': 'RooCode/3.0.0',
    },
    signal,
    body: JSON.stringify({
      model: config.model.trim() || DEFAULT_API_CONFIG.model,
      messages,
      stream,
    }),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`AgentRouter returned ${response.status}${detail ? `: ${detail.slice(0, 240)}` : ''}`);
  }
  return response;
}

export async function pingAgentRouter(config) {
  const startedAt = performance.now();
  await createRequest(config, [
    { role: 'user', content: 'Reply with OK.' },
  ], false);
  return Math.round(performance.now() - startedAt);
}

export async function* streamChatCompletion(config, messages, { signal } = {}) {
  const response = await createRequest(config, messages, true, signal);
  if (!response.body) throw new Error('Streaming response is not available in this browser.');

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const events = buffer.split('\n');
      buffer = events.pop() || '';
      for (const event of events) {
        const line = event.trim();
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        const chunk = JSON.parse(payload);
        const content = chunk.choices?.[0]?.delta?.content;
        if (content) yield content;
      }
    }
    const finalLine = buffer.trim();
    if (finalLine.startsWith('data:')) {
      const payload = finalLine.slice(5).trim();
      if (payload && payload !== '[DONE]') {
        const content = JSON.parse(payload).choices?.[0]?.delta?.content;
        if (content) yield content;
      }
    }
  } finally {
    reader.releaseLock();
  }
}
