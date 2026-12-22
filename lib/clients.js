// Thin REST clients for Tavily (search and page reading) and Gemini (reasoning and writing).

export class AppError extends Error {
  constructor(message, status = 500) {
    super(message);
    this.status = status;
  }
}

async function postJson(url, headers, body, timeoutMs = 60000) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    // Non-JSON error pages are reported through the status code below.
  }
  return { ok: res.ok, status: res.status, data, text };
}

async function tavily(path, body) {
  const key = process.env.TAVILY_API_KEY;
  if (!key) throw new AppError('TAVILY_API_KEY is not set. Add it to the .env file.', 503);
  const r = await postJson(`https://api.tavily.com/${path}`, { Authorization: `Bearer ${key}` }, body);
  if ([429, 432, 433].includes(r.status)) {
    throw new AppError('The free search limit is used up for now. Saved guides still open.', 429);
  }
  if (r.status === 401) throw new AppError('Tavily rejected the API key.', 503);
  if (!r.ok || !r.data) throw new AppError(`Search failed (HTTP ${r.status}).`, 502);
  return r.data;
}

export async function search(query, { includeDomains, maxResults = 6 } = {}) {
  const body = { query, max_results: maxResults, search_depth: 'basic' };
  if (includeDomains?.length) body.include_domains = includeDomains;
  const data = await tavily('search', body);
  // Some results come back with a doubled scheme, as in https://https@host/path.
  return (data.results || []).map((r) => ({ url: r.url.replace('://https@', '://'), title: r.title, content: r.content || '' }));
}

export async function extract(urls) {
  if (!urls.length) return { pages: [], failed: [] };
  const data = await tavily('extract', { urls: urls.slice(0, 20), format: 'markdown' });
  return {
    pages: (data.results || []).map((r) => ({ url: r.url, content: r.raw_content || '' })),
    failed: (data.failed_results || []).map((r) => ({ url: r.url, error: r.error })),
  };
}

// Tried in order. A model over its free limit is skipped, and busy ones are tried again after a pause.
// Each model has its own small free daily limit, so a longer list means more guides per day.
const STRONG = [
  'gemini-4-helium', 'gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash', 'gemini-3-flash-preview', 'gemini-3.5-flash',
  'gemini-4-hydrogen',
];
const LIGHT = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
const BUSY = new Set([0, 500, 503]);
const TIME_BUDGET_MS = 120000;
const PAUSE = null;

// fast: use the lighter model first, for short sorting and checking steps.
export async function generateJson(system, prompt, schema, { fast = false } = {}) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new AppError('GEMINI_API_KEY is not set. Add it to the .env file.', 503);
  const strong = process.env.GEMINI_MODEL ? [process.env.GEMINI_MODEL, ...STRONG] : STRONG;
  // Writing waits for a strong model, because the light ones leave out important details.
  const attempts = fast
    ? [...LIGHT, ...strong, PAUSE, ...LIGHT, ...strong]
    : [...strong, PAUSE, ...strong, PAUSE, ...strong, ...LIGHT, PAUSE, ...LIGHT];
  const failures = [];
  const unavailable = new Set();
  const started = Date.now();
  for (const model of attempts) {
    if (model === PAUSE) {
      await new Promise((resolve) => setTimeout(resolve, 4000));
      continue;
    }
    const left = TIME_BUDGET_MS - (Date.now() - started);
    // The last 30 seconds are kept for the light models, so a slow day still ends with a guide.
    const usable = LIGHT.includes(model) || fast ? left : left - 30000;
    if (unavailable.has(model) || usable < 5000) continue;
    let r;
    try {
      r = await postJson(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        { 'x-goog-api-key': key },
        {
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            responseJsonSchema: schema,
            // Default thinking often runs past a minute on prompts this long.
            thinkingConfig: { thinkingLevel: 'low' },
          },
        },
        Math.min(45000, usable),
      );
    } catch (e) {
      failures.push({ model, status: 0, detail: e.message });
      continue;
    }
    if (!r.ok) {
      const detail = r.data?.error?.message || r.text.slice(0, 200);
      failures.push({ model, status: r.status, detail });
      if (!BUSY.has(r.status)) unavailable.add(model);
      if (r.status === 401 || r.status === 403) break;
      continue;
    }
    const text = (r.data?.candidates?.[0]?.content?.parts || [])
      .filter((p) => !p.thought)
      .map((p) => p.text || '')
      .join('');
    try {
      const value = JSON.parse(text);
      if (failures.length) console.warn('Gemini fallbacks:', JSON.stringify(failures));
      return { value, model };
    } catch {
      failures.push({ model, status: r.status, detail: 'returned text that was not valid JSON' });
    }
  }
  console.error('Gemini failures:', failures);
  if (failures.some((f) => f.status === 429)) {
    throw new AppError('The free AI limit is used up for now. Saved guides still open.', 429);
  }
  const last = failures.at(-1);
  throw new AppError(`The AI step failed: ${last.model} (${last.status}) ${last.detail}`, 502);
}
