import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';

import { deploymentConfig, deploymentCommands, supervise } from './start.mjs';

const required = {
  DATABASE_URL: 'postgresql://test:test@db.invalid/test?sslmode=require',
  JWT_SECRET: 'test-only-jwt-secret',
  LIVEKIT_URL: 'wss://test.livekit.cloud',
  LIVEKIT_API_KEY: 'test-only-api-key',
  LIVEKIT_API_SECRET: 'test-only-api-secret',
  GITHUB_CLIENT_ID: 'test-only-client-id',
  GITHUB_CLIENT_SECRET: 'test-only-client-secret',
  TELEGRAM_CLIENT_ID: 'test-only-telegram-client-id',
  TELEGRAM_CLIENT_SECRET: 'test-only-telegram-client-secret',
};
const environment = { ...required, RENDER_EXTERNAL_URL: 'https://meeting.onrender.com' };

test('derives same-origin URLs and fixed loopback services from the Render origin', () => {
  const config = deploymentConfig({ ...environment, PORT: '12000' });
  assert.equal(config.backend.FRONTEND_URL, 'https://meeting.onrender.com');
  assert.equal(config.backend.GITHUB_CALLBACK_URL, 'https://meeting.onrender.com/api/auth/github/callback');
  assert.equal(config.backend.TELEGRAM_CALLBACK_URL, 'https://meeting.onrender.com/api/auth/telegram/callback');
  assert.equal(config.backend.HOST, '127.0.0.1');
  assert.equal(config.backend.PORT, '3000');
  assert.equal(config.backend.TRUST_PROXY, 'loopback');
  assert.equal(config.frontend.HOST, '127.0.0.1');
  assert.equal(config.frontend.PORT, '3001');
  assert.equal(config.proxy.PORT, '12000');
  assert.equal(deploymentConfig(environment).proxy.PORT, '10000');
});

test('explicit normalized frontend origin wins and callback must share its origin and exact path', () => {
  const config = deploymentConfig({ ...environment, FRONTEND_URL: 'https://custom.example/', GITHUB_CALLBACK_URL: 'https://custom.example/api/auth/github/callback' });
  assert.equal(config.backend.FRONTEND_URL, 'https://custom.example');
  for (const callback of ['https://other.example/api/auth/github/callback', 'https://custom.example/wrong', 'https://custom.example/api/auth/github/callback?token=hidden']) {
    assert.throws(() => deploymentConfig({ ...environment, FRONTEND_URL: 'https://custom.example', GITHUB_CALLBACK_URL: callback }), /GITHUB_CALLBACK_URL/);
  }
  assert.throws(() => deploymentConfig({ ...environment, FRONTEND_URL: 'https://custom.example', TELEGRAM_CALLBACK_URL: 'https://other.example/api/auth/telegram/callback' }), /TELEGRAM_CALLBACK_URL/);
});

test('rejects missing credentials, invalid origins, invalid ports and ambiguous initialization without values in errors', () => {
  for (const key of Object.keys(required)) {
    assert.throws(() => deploymentConfig({ ...environment, [key]: ' ' }), new RegExp(key));
  }
  for (const value of ['not-a-url-private-value', 'http://example.com', 'https://user:private-value@example.com', 'https://example.com/path', 'https://example.com/?private-value', 'https://example.com/#private-value']) {
    for (const key of ['FRONTEND_URL', 'RENDER_EXTERNAL_URL']) {
      assert.throws(() => deploymentConfig({ ...environment, [key]: value }), (error) => {
        assert.match(error.message, new RegExp(key));
        assert.ok(!error.message.includes(value));
        assert.ok(!error.message.includes('private-value'));
        return true;
      });
    }
  }
  assert.throws(() => deploymentConfig(required), /FRONTEND_URL|RENDER_EXTERNAL_URL/);
  for (const PORT of ['0', '3000', '3001', '65536', '10x', '10000\n']) {
    assert.throws(() => deploymentConfig({ ...environment, PORT }), /PORT/);
  }
  assert.throws(() => deploymentConfig({ ...environment, INITIALIZE_DATABASE: 'yes' }), /INITIALIZE_DATABASE/);
});

test('frontend and proxy receive only allowlisted runtime variables, never server secrets', () => {
  const config = deploymentConfig({ ...environment, PATH: '/bin', NODE_OPTIONS: '--inspect', UNRELATED_SECRET: 'private-value' });
  assert.deepEqual(config.frontend, { PATH: '/bin', NODE_ENV: 'production', HOST: '127.0.0.1', PORT: '3001' });
  assert.deepEqual(config.proxy, { PATH: '/bin', PORT: '10000' });
  assert.equal(config.backend.DATABASE_URL, required.DATABASE_URL);
  const commands = deploymentCommands(config, '/app');
  assert.equal(commands.services[0].cwd, '/app/backend');
  assert.deepEqual(commands.services[0].args, ['dist/main.js']);
  assert.equal(commands.services[1].cwd, '/app/frontend');
  assert.deepEqual(commands.services[1].args, ['node_modules/@react-router/serve/dist/cli.js', './build/server/index.js']);
  assert.equal(commands.initialize, undefined);
  const withInitialization = deploymentCommands(deploymentConfig({ ...environment, INITIALIZE_DATABASE: 'true' }), '/app');
  assert.equal(withInitialization.initialize.command, 'yarn');
  assert.deepEqual(withInitialization.initialize.args, ['prisma', 'db', 'init', '--yes', '--quiet']);
  assert.equal(withInitialization.initialize.cwd, '/app/backend');
  assert.equal(withInitialization.initialize.env.DATABASE_URL, required.DATABASE_URL);
  assert.equal(withInitialization.initialize.env.JWT_SECRET, undefined);
});

function nodeCommand(source) {
  return { command: process.execPath, args: ['--input-type=module', '-e', source], env: {} };
}

async function waitForFile(path) {
  for (let attempt = 0; attempt < 200; attempt++) {
    try { return await readFile(path, 'utf8'); } catch { await delay(10); }
  }
  assert.fail('Child did not become ready');
}

function waitingChild(path, { ignoreTermination = false } = {}) {
  return nodeCommand(`
    import { writeFileSync } from 'node:fs';
    writeFileSync(${JSON.stringify(path)}, String(process.pid));
    process.on('SIGTERM', () => { ${ignoreTermination ? '' : 'process.exit(0);'} });
    setInterval(() => {}, 1000);
  `);
}

async function fixture(t) {
  const directory = await mkdtemp(join(tmpdir(), 'meeting-supervisor-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return directory;
}

function assertGone(pid) {
  assert.throws(() => process.kill(Number(pid), 0), { code: 'ESRCH' });
}

test('failed initialization does not start services and suppresses child diagnostics', { timeout: 5000 }, async (t) => {
  const directory = await fixture(t);
  const marker = join(directory, 'service');
  const logs = [];
  const status = await supervise({
    initialize: nodeCommand("console.error('test-private-value'); process.exit(23)"),
    services: [waitingChild(marker)],
    log: (message) => logs.push(message),
  });
  assert.equal(status, 1);
  await assert.rejects(readFile(marker), { code: 'ENOENT' });
  assert.ok(logs.length > 0);
  assert.ok(!logs.join('\n').includes('test-private-value'));
});

test('the frontend subprocess sees its isolated environment', { timeout: 5000 }, async (t) => {
  const directory = await fixture(t);
  const marker = join(directory, 'environment');
  const config = deploymentConfig({ ...environment, ADDITIONAL_BACKEND_SECRET: 'test-private-value' });
  const child = nodeCommand(`
    import { writeFileSync } from 'node:fs';
    const keys = ['DATABASE_URL', 'JWT_SECRET', 'LIVEKIT_API_KEY', 'LIVEKIT_API_SECRET', 'GITHUB_CLIENT_SECRET', 'ADDITIONAL_BACKEND_SECRET'];
    writeFileSync(${JSON.stringify(marker)}, JSON.stringify({
      isolated: keys.every((key) => process.env[key] === undefined),
      port: process.env.PORT, host: process.env.HOST, mode: process.env.NODE_ENV,
    }));
  `);
  child.env = config.frontend;
  await supervise({ services: [child], log: () => {} });
  assert.deepEqual(JSON.parse(await readFile(marker, 'utf8')), { isolated: true, port: '3001', host: '127.0.0.1', mode: 'production' });
});

test('initialization completes before services start', { timeout: 5000 }, async (t) => {
  const directory = await fixture(t);
  const marker = join(directory, 'initialized');
  const status = await supervise({
    initialize: nodeCommand(`import {writeFileSync} from 'node:fs'; writeFileSync(${JSON.stringify(marker)}, 'ready')`),
    services: [nodeCommand(`import {readFileSync} from 'node:fs'; process.exit(readFileSync(${JSON.stringify(marker)}, 'utf8') === 'ready' ? 0 : 7)`)],
    log: () => {},
  });
  // Even an unexpected clean service exit stops the container as a failure.
  assert.equal(status, 1);
  assert.equal(await readFile(marker, 'utf8'), 'ready');
});

test('child failure terminates running siblings and returns a failing status', { timeout: 5000 }, async (t) => {
  const directory = await fixture(t);
  const marker = join(directory, 'sibling');
  const running = supervise({
    services: [waitingChild(marker), nodeCommand(`
      import { existsSync } from 'node:fs';
      const timer = setInterval(() => { if (existsSync(${JSON.stringify(marker)})) { clearInterval(timer); process.exit(7); } }, 10);
    `)],
    log: () => {},
  });
  const pid = await waitForFile(marker);
  assert.equal(await running, 1);
  assertGone(pid);
});

test('spawn errors stop siblings and do not expose error details', { timeout: 5000 }, async (t) => {
  const directory = await fixture(t);
  const marker = join(directory, 'sibling');
  const logs = [];
  const status = await supervise({ services: [waitingChild(marker), { command: '/missing/private-value', args: [], env: {} }], log: (message) => logs.push(message) });
  assert.equal(status, 1);
  assert.ok(!logs.join('\n').includes('private-value'));
  try { assertGone(await readFile(marker, 'utf8')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
});

test('SIGTERM stops every service and removes handlers', { timeout: 5000 }, async (t) => {
  const directory = await fixture(t);
  const signals = new EventEmitter();
  const markers = [join(directory, 'one'), join(directory, 'two'), join(directory, 'three')];
  const running = supervise({ services: markers.map((marker) => waitingChild(marker)), signalSource: signals, log: () => {} });
  const pids = await Promise.all(markers.map(waitForFile));
  signals.emit('SIGTERM');
  assert.equal(await running, 0);
  pids.forEach(assertGone);
  assert.equal(signals.listenerCount('SIGTERM'), 0);
  assert.equal(signals.listenerCount('SIGINT'), 0);
});

test('SIGTERM during initialization stops it and never starts services', { timeout: 5000 }, async (t) => {
  const directory = await fixture(t);
  const signals = new EventEmitter();
  const initializer = join(directory, 'initializer');
  const service = join(directory, 'service');
  const running = supervise({ initialize: waitingChild(initializer), services: [waitingChild(service)], signalSource: signals, log: () => {} });
  const pid = await waitForFile(initializer);
  signals.emit('SIGTERM');
  assert.equal(await running, 0);
  assertGone(pid);
  await assert.rejects(readFile(service), { code: 'ENOENT' });
});

test('termination reaches initializer descendants in the same process group', { timeout: 5000 }, async (t) => {
  const directory = await fixture(t);
  const signals = new EventEmitter();
  const marker = join(directory, 'descendant');
  const descendant = waitingChild(marker);
  const initializer = nodeCommand(`
    import { spawn } from 'node:child_process';
    const child = spawn(${JSON.stringify(descendant.command)}, ${JSON.stringify(descendant.args)}, { stdio: 'ignore' });
    process.on('SIGTERM', () => {});
    child.on('exit', () => process.exit(0));
  `);
  const running = supervise({ initialize: initializer, services: [], signalSource: signals, shutdownTimeoutMs: 100, log: () => {} });
  const pid = await waitForFile(marker);
  t.after(() => { try { process.kill(Number(pid), 'SIGKILL'); } catch { /* Already stopped. */ } });
  signals.emit('SIGTERM');
  assert.equal(await running, 0);
  assertGone(pid);
});

test('termination escalates for an unresponsive child', { timeout: 5000 }, async (t) => {
  const directory = await fixture(t);
  const signals = new EventEmitter();
  const marker = join(directory, 'unresponsive');
  const running = supervise({ services: [waitingChild(marker, { ignoreTermination: true })], signalSource: signals, shutdownTimeoutMs: 50, log: () => {} });
  const pid = await waitForFile(marker);
  signals.emit('SIGTERM');
  assert.equal(await running, 0);
  assertGone(pid);
});

test('a real supervisor process handles SIGTERM and stops its child', { timeout: 5000 }, async (t) => {
  const directory = await fixture(t);
  const marker = join(directory, 'child');
  const source = `
    import { supervise } from ${JSON.stringify(new URL('./start.mjs', import.meta.url).href)};
    process.exitCode = await supervise({ services: [${JSON.stringify(waitingChild(marker))}], log: () => {} });
  `;
  const child = spawn(process.execPath, ['--input-type=module', '-e', source], { stdio: 'ignore' });
  t.after(() => child.kill('SIGKILL'));
  const exited = new Promise((resolve) => child.once('exit', (code, signal) => resolve({ code, signal })));
  const pid = await waitForFile(marker);
  child.kill('SIGTERM');
  assert.deepEqual(await exited, { code: 0, signal: null });
  assertGone(pid);
});
