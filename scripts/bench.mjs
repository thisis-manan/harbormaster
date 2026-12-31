// Measures how much time the gateway adds to a request.
// It calls a fake provider directly, then through the gateway, and compares the two.
// Run: docker compose up -d --wait postgres redis && npm test && npm run build && npm run bench
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';

const SAMPLES = 2000;
const THROUGHPUT_SECONDS = 10;
const CONCURRENCY = 32;
const GATEWAY = 'http://127.0.0.1:3100';

const answer = JSON.stringify({
  choices: [{ message: { content: 'Hello' }, finish_reason: 'stop' }],
  usage: { prompt_tokens: 10, completion_tokens: 5 },
});
const provider = createServer((req, res) => {
  req.resume().on('end', () => res.setHeader('Content-Type', 'application/json').end(answer));
});
await new Promise((resolve) => provider.listen(0, '127.0.0.1', resolve));
const providerUrl = `http://127.0.0.1:${provider.address().port}/v1`;

const gateway = spawn('node', ['dist/main.js'], {
  stdio: ['ignore', 'ignore', 'inherit'],
  env: {
    ...process.env,
    PORT: '3100',
    NODE_ENV: 'production',
    DATABASE_URL: 'postgres://harbormaster:harbormaster@localhost:5434/harbormaster_test',
    REDIS_URL: 'redis://localhost:6379/2',
    ADMIN_TOKEN: 'bench',
    OPENAI_API_KEY: 'bench',
    OPENAI_BASE_URL: providerUrl,
    CHEAP_MODEL: 'gpt-4o-mini',
    CHEAP_PROVIDER: 'openai',
  },
});

try {
  await waitUntilReady();
  const { key } = await post(`${GATEWAY}/v1/keys`, 'bench', {
    name: 'bench',
    allowedModels: ['gpt-4o-mini'],
    allowedTools: [],
    rateLimitPerMinute: 100_000_000,
  });
  const chat = { model: 'gpt-4o-mini', messages: [{ role: 'user', content: 'Hi' }] };
  const direct = () => post(`${providerUrl}/chat/completions`, 'x', chat);
  const viaGateway = () => post(`${GATEWAY}/v1/chat/completions`, key, chat);

  await latencies(viaGateway, 300); // warm up
  await latencies(direct, 300);
  const without = await latencies(direct, SAMPLES);
  const withGateway = await latencies(viaGateway, SAMPLES);
  for (const p of [50, 95]) {
    const added = percentile(withGateway, p) - percentile(without, p);
    console.log(`p${p} added latency: ${added.toFixed(2)} ms`);
  }
  console.log(`throughput: ${Math.round(await throughput(viaGateway))} requests/s`);
} finally {
  gateway.kill();
  provider.closeAllConnections();
  provider.close();
}

async function post(url, token, body) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`${url} returned ${response.status}`);
  return response.json();
}

async function waitUntilReady() {
  for (let attempt = 0; attempt < 100; attempt++) {
    const ready = await fetch(`${GATEWAY}/health`).catch(() => null);
    if (ready?.ok) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('The gateway did not start');
}

async function latencies(send, count) {
  const times = [];
  for (let i = 0; i < count; i++) {
    const start = performance.now();
    await send();
    times.push(performance.now() - start);
  }
  return times.sort((a, b) => a - b);
}

function percentile(sorted, p) {
  return sorted[Math.floor((sorted.length * p) / 100)];
}

async function throughput(send) {
  const end = performance.now() + THROUGHPUT_SECONDS * 1000;
  let done = 0;
  const worker = async () => {
    while (performance.now() < end) {
      await send();
      done++;
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  return done / THROUGHPUT_SECONDS;
}
