const assert = require('node:assert/strict');
const test = require('node:test');
const { webEnvironment, exportWeb } = require('../export-web.cjs');
const project = require('../../config/supabase-project.json');

test('web export replaces stale backend variables and preserves unrelated settings', () => {
  const previous = {
    EXPO_PUBLIC_SUPABASE_URL: 'https://previous-project.supabase.co',
    EXPO_PUBLIC_SUPABASE_ANON_KEY: 'previous-anon-key',
    EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'previous-publishable-key',
    EXPO_PUBLIC_PRIVACY_URL: 'https://example.org/privacy',
  };
  const environment = webEnvironment(previous);
  assert.equal(environment.EXPO_PUBLIC_SUPABASE_URL, project.url);
  assert.equal(environment.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY, project.publishableKey);
  assert.equal(environment.EXPO_PUBLIC_SUPABASE_ANON_KEY, '');
  assert.equal(environment.EXPO_PUBLIC_PRIVACY_URL, previous.EXPO_PUBLIC_PRIVACY_URL);
  assert.equal(previous.EXPO_PUBLIC_SUPABASE_ANON_KEY, 'previous-anon-key');
});

test('web export passes the owned project to Expo and preserves a failed build status', () => {
  const status = exportWeb((command, args, options) => {
    assert.equal(command, process.execPath);
    assert.deepEqual(args.slice(1), ['export', '--platform', 'web', '--output-dir', 'dist-web']);
    assert.equal(options.env.EXPO_PUBLIC_SUPABASE_URL, project.url);
    assert.equal(options.env.EXPO_PUBLIC_SUPABASE_ANON_KEY, '');
    return { status: 7 };
  });
  assert.equal(status, 7);
});

test('an interrupted export fails instead of reporting success', () => {
  assert.equal(exportWeb(() => ({ status: null, signal: 'SIGTERM' })), 1);
});
