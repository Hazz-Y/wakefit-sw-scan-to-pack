import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const ADMIN_PIN = '246810';
/** A private server on a throwaway database. */
export class TestServer {
  dir = mkdtempSync(join(tmpdir(), 'wsw-test-'));
  port: number; url: string; proc?: ChildProcess; cookie = '';
  constructor(port: number) { this.port = port; this.url = `http://127.0.0.1:${port}`; }
  async start() {
    this.proc = spawn(process.execPath, [join(import.meta.dirname, '..', 'server', 'index.ts')], { stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, PORT: String(this.port), HOST: '127.0.0.1', DB_PATH: join(this.dir, 'test.db')  } });
    let log = ''; for (const o of [this.proc.stdout!, this.proc.stderr!]) o.on('data', (d) => { log += d; });
    for (let i = 0; i < 150; i++) {
      if (this.proc.exitCode !== null) throw new Error(`Server exited:\n${log}`);
      if (log.includes('Open  http')) return;
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error(`Server did not start:\n${log}`);
  }
  async stop() { const p = this.proc; if (p && p.exitCode === null) await new Promise((r) => { p.once('exit', r); p.kill(); }); }
  async dispose() { await this.stop(); rmSync(this.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
  async req(method: string, path: string, body?: unknown, cookie = this.cookie): Promise<{ status: number; data: any; cookie: string }> {
    const r = await fetch(`${this.url}/api${path}`, { method, headers: { 'Content-Type': 'application/json', cookie }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: r.status, data: await r.json(), cookie: r.headers.get('set-cookie')?.split(';')[0] ?? '' };
  }
  async get(path: string) { return (await this.req('GET', path)).data; }
  /** First start: choose the admin PIN. Every later request is the master admin's. */
  async startAsAdmin() { await this.start(); this.cookie = (await this.req('POST', '/setup', { pin: ADMIN_PIN })).cookie; }
}
