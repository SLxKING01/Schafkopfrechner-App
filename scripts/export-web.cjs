const { spawnSync } = require('node:child_process');
const path = require('node:path');
const project = require('../config/supabase-project.json');

// The exported web app must use the repository's project, even when an old
// .env file or the previous owner's EAS environment is still present.
function webEnvironment(environment) {
  return {
    ...environment,
    EXPO_PUBLIC_SUPABASE_URL: project.url,
    EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: project.publishableKey,
    EXPO_PUBLIC_SUPABASE_ANON_KEY: '',
  };
}

function exportWeb(spawn = spawnSync) {
  const expo = path.join(path.dirname(require.resolve('expo/package.json')), 'bin/cli');
  const result = spawn(
    process.execPath,
    [expo, 'export', '--platform', 'web', '--output-dir', 'dist-web'],
    { stdio: 'inherit', env: webEnvironment(process.env) },
  );
  if (result.error) {
    console.error(result.error.message);
    return 1;
  }
  return result.status ?? 1;
}

if (require.main === module) process.exitCode = exportWeb();
module.exports = { webEnvironment, exportWeb };
