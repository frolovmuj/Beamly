import express from 'express';
import request from 'supertest';

import { configureProxy } from './proxy-config.js';

function proxyApp(trustProxy?: string) {
  const app = express();
  configureProxy(app, { TRUST_PROXY: trustProxy });
  app.get('/', (req, res) => res.json({ ip: req.ip }));
  return app;
}

describe('deployment proxy trust', () => {
  it('uses the canonical client address from the loopback proxy', async () => {
    const response = await request(proxyApp('loopback'))
      .get('/')
      .set('X-Forwarded-For', '203.0.113.42')
      .expect(200);
    expect(response.body.ip).toBe('203.0.113.42');
  });

  it('ignores a spoofed prefix before the first untrusted address', async () => {
    const response = await request(proxyApp('loopback'))
      .get('/')
      .set('X-Forwarded-For', '198.51.100.99, 203.0.113.42')
      .expect(200);
    expect(response.body.ip).toBe('203.0.113.42');
  });

  it.each([undefined, 'true', '1'])('does not trust forwarded addresses with TRUST_PROXY=%s', async (trustProxy) => {
    const response = await request(proxyApp(trustProxy))
      .get('/')
      .set('X-Forwarded-For', '203.0.113.42')
      .expect(200);
    expect(['127.0.0.1', '::ffff:127.0.0.1', '::1']).toContain(response.body.ip);
  });

  it('does not trust private network proxies beyond loopback', async () => {
    const response = await request(proxyApp('loopback'))
      .get('/')
      .set('X-Forwarded-For', '203.0.113.42, 10.0.0.2')
      .expect(200);
    expect(response.body.ip).toBe('10.0.0.2');
  });
});
