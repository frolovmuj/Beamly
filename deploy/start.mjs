import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const required = [
  'DATABASE_URL', 'JWT_SECRET', 'LIVEKIT_URL', 'LIVEKIT_API_KEY',
  'LIVEKIT_API_SECRET', 'GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET',
  'TELEGRAM_CLIENT_ID', 'TELEGRAM_CLIENT_SECRET',
];

function httpsUrl(value, name) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) throw new Error();
    return url;
  } catch {
    throw new Error(`Invalid ${name}; expected a public HTTPS URL`);
  }
}

export function deploymentConfig(env) {
  for (const name of required) {
    if (typeof env[name] !== 'string' || !env[name].trim()) throw new Error(`Missing required ${name}`);
  }
  const originName = env.FRONTEND_URL ? 'FRONTEND_URL' : 'RENDER_EXTERNAL_URL';
  const publicUrl = httpsUrl(env[originName], originName);
  if (publicUrl.href !== `${publicUrl.origin}/`) throw new Error(`Invalid ${originName}; expected an HTTPS origin`);
  const frontendUrl = publicUrl.origin;
  const callback = `${frontendUrl}/api/auth/github/callback`;
  if (env.GITHUB_CALLBACK_URL && httpsUrl(env.GITHUB_CALLBACK_URL, 'GITHUB_CALLBACK_URL').href !== callback) {
    throw new Error('Invalid GITHUB_CALLBACK_URL; expected the same-origin GitHub callback');
  }
  const telegramCallback = `${frontendUrl}/api/auth/telegram/callback`;
  if (env.TELEGRAM_CALLBACK_URL && httpsUrl(env.TELEGRAM_CALLBACK_URL, 'TELEGRAM_CALLBACK_URL').href !== telegramCallback) {
    throw new Error('Invalid TELEGRAM_CALLBACK_URL; expected the same-origin Telegram callback');
  }
  const port = env.PORT ?? '10000';
  if (!/^[1-9]\d*$/.test(port) || Number(port) > 65535 || ['3000', '3001'].includes(port)) throw new Error('Invalid PORT');
  if (env.INITIALIZE_DATABASE && !['true', 'false'].includes(env.INITIALIZE_DATABASE)) throw new Error('Invalid INITIALIZE_DATABASE');

  // An allowlist prevents backend credentials and injected Node options from
  // reaching the SSR server, proxy, or database CLI.
  const base = Object.fromEntries(['PATH', 'HOME', 'LANG', 'TMPDIR', 'TZ'].filter((key) => env[key] !== undefined).map((key) => [key, env[key]]));
  return {
    backend: { ...env, NODE_ENV: 'production', HOST: '127.0.0.1', PORT: '3000', TRUST_PROXY: 'loopback', FRONTEND_URL: frontendUrl, GITHUB_CALLBACK_URL: callback, TELEGRAM_CALLBACK_URL: telegramCallback },
    frontend: { ...base, NODE_ENV: 'production', HOST: '127.0.0.1', PORT: '3001' },
    proxy: { ...base, PORT: port },
    initialize: env.INITIALIZE_DATABASE === 'true' ? { ...base, NODE_ENV: 'production', CI: 'true', DATABASE_URL: env.DATABASE_URL } : undefined,
  };
}

export function deploymentCommands(config, root) {
  return {
    initialize: config.initialize ? {
      command: 'yarn', args: ['prisma', 'db', 'init', '--yes', '--quiet'], cwd: resolve(root, 'backend'), env: config.initialize,
    } : undefined,
    services: [
      { command: process.execPath, args: ['dist/main.js'], cwd: resolve(root, 'backend'), env: config.backend },
      { command: process.execPath, args: ['node_modules/@react-router/serve/dist/cli.js', './build/server/index.js'], cwd: resolve(root, 'frontend'), env: config.frontend },
      { command: 'caddy', args: ['run', '--config', resolve(root, 'deploy/Caddyfile'), '--adapter', 'caddyfile'], cwd: root, env: config.proxy },
    ],
  };
}

export async function supervise({ initialize, services, signalSource = process, shutdownTimeoutMs = 10000, log = console.error }) {
  const children = [];
  let stopping = false;
  let requestStop;
  const stopped = new Promise((resolveStop) => { requestStop = resolveStop; });
  const onSignal = () => { stopping = true; requestStop({ stopped: true }); };
  signalSource.on('SIGTERM', onSignal);
  signalSource.on('SIGINT', onSignal);

  function launch(command) {
    let child;
    const done = new Promise((resolveChild) => {
      try {
        child = spawn(command.command, command.args, {
          cwd: command.cwd, env: command.env, detached: true,
          // Dependency diagnostics can contain connection strings or tokens.
          // Only the supervisor's fixed lifecycle messages reach platform logs.
          stdio: 'ignore',
        });
        child.once('error', () => resolveChild({ failed: true }));
        child.once('exit', (code) => resolveChild({ failed: code !== 0 }));
      } catch {
        resolveChild({ failed: true });
      }
    });
    children.push({ child, done });
    return done;
  }

  function signalChildren(signal) {
    for (const { child } of children) {
      if (!child?.pid) continue;
      try { process.kill(-child.pid, signal); } catch { /* The process group already exited. */ }
    }
  }

  let status = 1;
  try {
    if (initialize) {
      log('Initializing database');
      const result = await Promise.race([launch(initialize), stopped]);
      if (result.stopped || stopping) return 0;
      if (result.failed) { log('Database initialization failed'); return 1; }
    }
    if (stopping) return 0;
    log('Starting application services');
    const result = await Promise.race([...services.map(launch), stopped]);
    status = result.stopped || stopping ? 0 : 1;
    log(status === 0 ? 'Stopping application services' : 'Application service exited; stopping all services');
    return status;
  } finally {
    signalChildren('SIGTERM');
    const escalation = setTimeout(() => signalChildren('SIGKILL'), shutdownTimeoutMs);
    await Promise.all(children.map(({ done }) => done));
    clearTimeout(escalation);
    // Yarn can exit before a descendant; do not leave its process group behind.
    signalChildren('SIGKILL');
    signalSource.removeListener('SIGTERM', onSignal);
    signalSource.removeListener('SIGINT', onSignal);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const config = deploymentConfig(process.env);
    process.exitCode = await supervise(deploymentCommands(config, resolve(fileURLToPath(new URL('..', import.meta.url)))));
  } catch {
    // Never emit a raw exception: even dependency error messages may hold secrets.
    console.error('Deployment startup failed; check required environment configuration');
    process.exitCode = 1;
  }
}
