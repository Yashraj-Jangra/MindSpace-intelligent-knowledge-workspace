import { after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import Module from 'node:module';

// The project's tsx test runner loads this route as CommonJS.
// Install doubles before loading POST so no database or network is used.
const originals = new Map<string, NodeJS.Module | undefined>();

function stub(id: string, exports: object) {
  const path = require.resolve(id);
  originals.set(path, require.cache[path]);
  const replacement = new Module(path);
  replacement.exports = exports;
  replacement.loaded = true;
  require.cache[path] = replacement;
}

const routePath = require.resolve('../app/api/notes/[id]/convert-canvas/route');
const loaderPath = require.resolve('../lib/gemini');
for (const path of [routePath, loaderPath]) {
  originals.set(path, require.cache[path]);
  delete require.cache[path];
}

after(() => {
  for (const [path, original] of originals) {
    if (original) require.cache[path] = original;
    else delete require.cache[path];
  }
});

const note = { id: 'n1', userId: 'u1', title: 'Planets', content: 'Mars' };
const modelName = 'gemini-test-configured';
const settings: Record<string, string> = {
  AI_ENABLED: 'true',
  GEMINI_MODEL: modelName,
  GEMINI_API_KEY: 'test-only',
};
let consent = true;
const calls: unknown[] = [];
const providers: unknown[] = [];

beforeEach(() => {
  settings.AI_ENABLED = 'true';
  consent = true;
  calls.length = 0;
  providers.length = 0;
});

stub('../lib/session', {
  getSessionFromCookie: async () => ({ id: note.userId }),
});

stub('../lib/notes-storage', {
  getNoteById: async (id: string) => id === note.id ? note : null,
  updateNote: async () => undefined,
});

stub('../lib/db', {
  prisma: {
    user: {
      findUnique: async () => ({ aiEnabled: consent }),
    },
    canvas: {
      create: async () => ({ id: 'canvas-1' }),
    },
  },
});

stub('../lib/settings', {
  getSystemSetting: async (key: string) => settings[key] ?? null,
});

stub('@ai-sdk/openai', {
  createOpenAI: (options: { baseURL: string; apiKey: string }) => {
    providers.push({
      url: options.baseURL,
      configured: options.apiKey === 'test-only',
    });
    return (modelId: string) => ({ modelId });
  },
});

stub('ai', {
  generateObject: async ({ model }: { model: unknown }) => {
    calls.push(model);
    return { object: { nodes: [], edges: [] } };
  },
});

stub('../lib/graph/transformer', {
  transformAiResponseToReactFlow: () => ({
    nodes: [],
    edges: [],
  }),
});

stub('../lib/graph/layout', {
  calculateElkLayout: async () => [],
});

const { POST }: typeof import('../app/api/notes/[id]/convert-canvas/route') =
  require(routePath);

function convert() {
  const request = new Request(
    'http://localhost/api/notes/n1/convert-canvas',
    { method: 'POST' }
  );

  return POST(request, {
    params: Promise.resolve({ id: note.id }),
  });
}

test('Global AI disabled prevents model calls', async () => {
  settings.AI_ENABLED = 'false';

  const response = await convert();

  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), {
    error: 'AI features are disabled',
  });
  assert.equal(providers.length, 0);
  assert.equal(calls.length, 0);
});

test('Individual opt-out prevents model calls', async () => {
  consent = false;

  const response = await convert();

  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), {
    error: 'AI consent is required',
  });
  assert.equal(providers.length, 0);
  assert.equal(calls.length, 0);
});

test('Opted-in user uses configured Gemini model', async () => {
  const response = await convert();

  assert.equal(response.status, 200);

  assert.deepEqual(providers, [{
    url: 'https://generativelanguage.googleapis.com/v1beta/openai',
    configured: true,
  }]);

  assert.deepEqual(calls, [{ modelId: modelName }]);
  assert.equal((await response.json()).canvasId, 'canvas-1');
});
test('Missing Gemini API key prevents model calls', async () => {
  const original = settings.GEMINI_API_KEY;
  settings.GEMINI_API_KEY = '';

  try {
    const response = await convert();

    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), {
      error: 'Gemini is not configured',
    });
    assert.equal(providers.length, 0);
    assert.equal(calls.length, 0);
  } finally {
    settings.GEMINI_API_KEY = original;
  }
});

test('Missing Gemini model prevents model calls', async () => {
  const original = settings.GEMINI_MODEL;
  settings.GEMINI_MODEL = '';

  try {
    const response = await convert();

    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), {
      error: 'Gemini is not configured',
    });
    assert.equal(providers.length, 0);
    assert.equal(calls.length, 0);
  } finally {
    settings.GEMINI_MODEL = original;
  }
});