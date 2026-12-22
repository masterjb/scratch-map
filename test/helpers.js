import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import net from 'node:net';
import { once } from 'node:events';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

export async function startApp({ db, dir: existingDir, env: extraEnv = {} } = {}) {
  const dir = existingDir || (await mkdtemp(path.join(tmpdir(), 'scratch-map-')));
  if (db !== undefined) {
    await writeFile(path.join(dir, 'db.json'), typeof db === 'string' ? db : JSON.stringify(db));
  }

  const port = await freePort();
  const child = spawn(process.execPath, ['server.js'], {
    cwd: root,
    env: {
      ...process.env,
      DATA_DIR: dir,
      PORT: String(port),
      ADDRESS: '127.0.0.1',
      LOG_LEVEL: 'INFO',
      ENABLE_SHARE: 'true',
      // No home country unless a test sets one, whatever the shell exports.
      HOME_COUNTRY: '',
      ...extraEnv
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  let log = '';
  child.stdout.on('data', (chunk) => {
    log += chunk;
  });
  child.stderr.on('data', (chunk) => {
    log += chunk;
  });

  const base = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 15000;
  let up = false;
  while (Date.now() < deadline) {
    if (child.exitCode != null) {
      throw new Error(`server exited ${child.exitCode}\n${log}`);
    }
    try {
      const response = await fetch(`${base}/`);
      if (response.status === 200) {
        up = true;
        break;
      }
    } catch {
      // not listening yet
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }

  if (!up) {
    child.kill('SIGKILL');
    throw new Error(`server did not start\n${log}`);
  }

  return {
    base,
    dir,
    log: () => log,
    async stopProcess() {
      if (child.exitCode != null) return;
      child.kill('SIGINT');
      const exited = await Promise.race([
        once(child, 'exit').then(() => true),
        new Promise((resolve) => setTimeout(() => resolve(false), 2000))
      ]);
      if (!exited) child.kill('SIGKILL');
    },
    async cleanup() {
      await this.stopProcess();
      await rm(dir, { recursive: true, force: true });
    }
  };
}

export async function readDb(dir) {
  const raw = await readFile(path.join(dir, 'db.json'), 'utf8');
  return JSON.parse(raw);
}

export async function backupNames(dir) {
  const names = await readdir(dir);
  return names.filter((name) => name.startsWith('db.json.bak-')).sort();
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close((error) => (error ? reject(error) : resolve(port)));
    });
    server.on('error', reject);
  });
}
