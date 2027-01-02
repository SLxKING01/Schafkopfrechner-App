import project from '../../config/supabase-project.json';

type ClientEnvironment = {
  url?: string;
  publishableKey?: string;
  anonKey?: string;
};

export function resolveSupabaseConfig(environment: ClientEnvironment) {
  const configuredUrl = environment.url?.trim().replace(/\/$/, '');
  if (configuredUrl && configuredUrl !== project.url) {
    return {
      url: undefined,
      key: undefined,
      error:
        'Die Supabase-Umgebung zeigt auf ein anderes Projekt. Bitte die EAS- oder Hosting-Variablen auf das Projekt aus config/supabase-project.json umstellen.',
    };
  }

  return {
    url: project.url,
    key:
      environment.publishableKey?.trim() ||
      environment.anonKey?.trim() ||
      project.publishableKey,
    error: null,
  };
}
