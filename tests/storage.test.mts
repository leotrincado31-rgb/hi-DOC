import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
const { s3Provider } = await import('../src/lib/storage.ts');

test('S3: put/get contra un servidor S3 simulado, con SSE y clave sin ruta externa', async () => {
  const objs = new Map<string, { body: Buffer; sse?: string }>(); const auth: string[] = [];
  const srv = createServer(async (rq, rs) => { const ch: Buffer[] = []; for await (const c of rq) ch.push(c as Buffer);
    const path = decodeURIComponent(rq.url!.split('?')[0]); auth.push(String(rq.headers.authorization));
    if (rq.method === 'PUT') { objs.set(path, { body: Buffer.concat(ch), sse: String(rq.headers['x-amz-server-side-encryption']) }); rs.writeHead(200, { etag: '"x"' }); return rs.end(); }
    const o = objs.get(path); if (!o) { rs.writeHead(404, { 'content-type': 'application/xml' }); return rs.end('<Error><Code>NoSuchKey</Code></Error>'); }
    rs.writeHead(200, { 'content-length': o.body.length }); rs.end(o.body); });
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
  Object.assign(process.env, { S3_BUCKET: 'hidoc-test', S3_ENDPOINT: `http://127.0.0.1:${(srv.address() as AddressInfo).port}`, S3_FORCE_PATH_STYLE: '1', AWS_ACCESS_KEY_ID: 'x', AWS_SECRET_ACCESS_KEY: 'y' });
  const st = s3Provider(); const data = Buffer.from('%PDF-1.4 contenido');
  const key = await st.put(data, 'pdf'); assert.match(key, /^[0-9a-f-]{36}\.pdf$/);
  assert.deepEqual(await st.get(key), data);
  assert.equal([...objs.values()][0].sse, 'AES256'); assert.ok(auth.every((a) => a.startsWith('AWS4-HMAC-SHA256')));
  await assert.rejects(st.get('../../etc/passwd')); await assert.rejects(st.get('00000000-0000-0000-0000-000000000000.pdf'));
  srv.close();
});
