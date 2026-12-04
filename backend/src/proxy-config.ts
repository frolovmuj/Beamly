import type { Express } from 'express';

export function configureProxy(
  app: Express,
  env: NodeJS.ProcessEnv = process.env,
) {
  app.set('trust proxy', env.TRUST_PROXY === 'loopback' ? 'loopback' : false);
}
