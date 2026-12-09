/**
 * Jest stand-in for pg-boss, wired up by moduleNameMapper in both Jest configs.
 *
 * pg-boss and several of its dependencies are ESM-only, which Jest's CommonJS
 * runtime cannot load (Node itself can, so the app is unaffected). Jobs are
 * accepted and never run: tests exercise job handlers by calling them directly.
 */
export class PgBoss {
  on(): this {
    return this;
  }
  start(): Promise<this> {
    return Promise.resolve(this);
  }
  stop(): Promise<void> {
    return Promise.resolve();
  }
  getQueue(): Promise<null> {
    return Promise.resolve(null);
  }
  createQueue(): Promise<void> {
    return Promise.resolve();
  }
  send(): Promise<string> {
    return Promise.resolve('stub-job-id');
  }
  work(): Promise<string> {
    return Promise.resolve('stub-worker-id');
  }
}
