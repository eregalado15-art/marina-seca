// Almacenamiento de archivos (documentación de embarcaciones, clientes y autorizados).
//
//   STORAGE=disk (por defecto): guarda en UPLOAD_DIR (data/uploads). En producción, UPLOAD_DIR
//                               debe estar en un disco persistente.
//   STORAGE=s3: cualquier almacenamiento compatible con S3 (AWS S3, Cloudflare R2, Backblaze B2, MinIO…)
//               S3_BUCKET, S3_REGION (o "auto"), S3_ENDPOINT (opcional), S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY
import fs from 'node:fs';
import path from 'node:path';

const MODE = (process.env.STORAGE || 'disk').toLowerCase();

function diskStorage() {
  const dir = path.resolve(process.env.UPLOAD_DIR || 'data/uploads');
  fs.mkdirSync(dir, { recursive: true });
  const full = (key) => {
    const p = path.resolve(dir, key);
    if (!p.startsWith(dir + path.sep)) throw new Error('Ruta no válida');
    return p;
  };
  return {
    mode: 'disk',
    async put(key, buffer) { fs.mkdirSync(path.dirname(full(key)), { recursive: true }); await fs.promises.writeFile(full(key), buffer); },
    async get(key) { return fs.promises.readFile(full(key)); },
    async del(key) { await fs.promises.rm(full(key), { force: true }); },
  };
}

async function s3Storage() {
  const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } = await import('@aws-sdk/client-s3');
  const Bucket = process.env.S3_BUCKET;
  if (!Bucket) throw new Error('STORAGE=s3 requiere S3_BUCKET');
  const client = new S3Client({
    region: process.env.S3_REGION || 'auto',
    endpoint: process.env.S3_ENDPOINT || undefined,
    forcePathStyle: !!process.env.S3_ENDPOINT,
    credentials: process.env.S3_ACCESS_KEY_ID ? { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY } : undefined,
  });
  return {
    mode: 's3',
    async put(key, buffer, mime) { await client.send(new PutObjectCommand({ Bucket, Key: key, Body: buffer, ContentType: mime })); },
    async get(key) { const r = await client.send(new GetObjectCommand({ Bucket, Key: key })); return Buffer.from(await r.Body.transformToByteArray()); },
    async del(key) { await client.send(new DeleteObjectCommand({ Bucket, Key: key })); },
  };
}

export const storage = MODE === 's3' ? await s3Storage() : diskStorage();
