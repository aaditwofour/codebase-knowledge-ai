const http = require('http');

function postJSON(url, body, timeoutMs = 60000) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const options = {
      hostname: u.hostname,
      port: u.port,
      path: u.pathname,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      timeout: timeoutMs
    };
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (c) => data += c);
      res.on('end', () => {
        try { resolve(JSON.parse(data)); }
        catch (e) { reject(new Error(`Invalid JSON from Ollama: ${data.slice(0, 200)}`)); }
      });
    });
    req.on('timeout', () => {
      req.destroy();
      reject(new Error(`Ollama request timed out after ${timeoutMs}ms`));
    });
    req.on('error', reject);
    req.write(JSON.stringify(body));
    req.end();
  });
}

function getJSON(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let data = '';
      res.on('data', (c) => data += c);
      res.on('end', () => {
        try { resolve(JSON.parse(data)); }
        catch (e) { resolve({ raw: data }); }
      });
    }).on('error', reject);
  });
}

function createClient(host = 'http://127.0.0.1:11434') {
  return {
    host,
    async chat(prompt, model = 'llama3') {
      const res = await postJSON(`${host}/api/generate`, { model, prompt, stream: false });
      if (res.error) throw new Error(`Ollama error: ${res.error}`);
      return res.response || '';
    },
    async embed(text, model = 'nomic-embed-text') {
      const res = await postJSON(`${host}/api/embeddings`, { model, prompt: text });
      if (res.error) throw new Error(`Ollama embed error: ${res.error}`);
      return res.embedding || [];
    },
    async checkRunning() {
      try {
        await new Promise((resolve, reject) => {
          http.get(host, (res) => { res.resume(); resolve(); }).on('error', reject);
        });
      } catch (e) {
        throw new Error(
          `Ollama is not running at ${host}. Start it with: ollama serve`
        );
      }
    },
    async checkModel(model) {
      const res = await getJSON(`${host}/api/tags`);
      const models = (res.models || []).map(m => m.name);
      const found = models.some(m => m === model || m.startsWith(`${model}:`));
      if (!found) {
        throw new Error(`Model '${model}' not found. Run: ollama pull ${model}`);
      }
    }
  };
}

module.exports = { createClient };
