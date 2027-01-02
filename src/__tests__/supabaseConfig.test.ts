import project from '../../config/supabase-project.json';
import { resolveSupabaseConfig } from '../lib/supabaseConfig';

it('uses the owned project without a local environment or EAS login', () => {
  expect(resolveSupabaseConfig({})).toEqual({
    url: project.url,
    key: project.publishableKey,
    error: null,
  });
});

it('refuses a stale environment pointing at the previous project', () => {
  const configuration = resolveSupabaseConfig({
    url: 'https://previous-project.supabase.co',
    publishableKey: 'old-key',
  });
  expect(configuration.url).toBeUndefined();
  expect(configuration.key).toBeUndefined();
  expect(configuration.error).toContain('anderes Projekt');
});

it('accepts a rotated key for the owned project and prefers publishable keys', () => {
  expect(
    resolveSupabaseConfig({
      url: ` ${project.url}/ `,
      publishableKey: 'rotated-publishable-key',
      anonKey: 'stale-legacy-key',
    }),
  ).toEqual({
    url: project.url,
    key: 'rotated-publishable-key',
    error: null,
  });
});
