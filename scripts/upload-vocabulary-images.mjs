import 'dotenv/config';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { englishCurriculum } from '../src/seed-data/curriculum.generated.ts';

const region = process.env.AWS_REGION || 'ap-southeast-1';
const accessKeyId = process.env.AWS_ACCESS_KEY_ID;
const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY;
const bucket = process.env.AWS_S3_BUCKET;
const publicBaseUrl = process.env.AWS_S3_PUBLIC_BASE_URL?.replace(/\/$/, '');

if (!accessKeyId || !secretAccessKey || !bucket) {
  throw new Error('AWS_REGION, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, and AWS_S3_BUCKET are required.');
}

const manifestPath = resolve('assets/curriculum/v2/image-manifest.json');
const entries = JSON.parse(readFileSync(manifestPath, 'utf8'));
if (!Array.isArray(entries) || entries.length !== 192) throw new Error('Image manifest must contain exactly 192 entries.');

const client = new S3Client({ region, credentials: { accessKeyId, secretAccessKey } });
const publicUrl = (key) => publicBaseUrl
  ? `${publicBaseUrl}/${key}`
  : `https://${bucket}.s3.${region}.amazonaws.com/${key}`;

async function runPool(items, concurrency, worker) {
  let nextIndex = 0;
  async function run() {
    while (nextIndex < items.length) {
      const item = items[nextIndex++];
      await worker(item);
    }
  }
  await Promise.all(Array.from({ length: concurrency }, run));
}

await runPool(entries, 10, async (entry) => {
  const body = readFileSync(resolve(entry.localFile));
  if (body.length < 12 || body.subarray(0, 4).toString('ascii') !== 'RIFF' || body.subarray(8, 12).toString('ascii') !== 'WEBP') {
    throw new Error(`Invalid local WebP file: ${entry.localFile}`);
  }
  await client.send(new PutObjectCommand({
    Bucket: bucket,
    Key: entry.key,
    Body: body,
    ContentType: 'image/webp',
    CacheControl: 'public, max-age=31536000, immutable',
  }));
});

await runPool(entries, 12, async (entry) => {
  const head = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: entry.key }));
  if (head.ContentType !== 'image/webp' || !head.ContentLength) {
    throw new Error(`S3 metadata verification failed for ${entry.key}`);
  }
  const response = await fetch(publicUrl(entry.key), { method: 'HEAD' });
  if (!response.ok || response.headers.get('content-type')?.split(';')[0] !== 'image/webp') {
    throw new Error(`Public image verification failed (${response.status}) for ${entry.key}`);
  }
  entry.url = publicUrl(entry.key);
});

for (const entry of entries) {
  const vocabulary = englishCurriculum[entry.courseIndex]
    ?.units[entry.unitIndex]
    ?.lessons[entry.lessonIndex]
    ?.vocabulary[entry.vocabularyIndex];
  if (!vocabulary || vocabulary.word !== entry.word) {
    throw new Error(`Curriculum image mapping changed for ${entry.lessonTitle} / ${entry.word}`);
  }
  vocabulary.imageUrl = entry.url;
}

const imageCount = englishCurriculum.flatMap((course) =>
  course.units.flatMap((unit) => unit.lessons.flatMap((lesson) => lesson.vocabulary))
).filter((item) => item.imageUrl).length;
if (imageCount !== 192) throw new Error(`Expected 192 curriculum image URLs, got ${imageCount}`);

writeFileSync(
  resolve('src/seed-data/curriculum.generated.ts'),
  `import type { CourseSeed } from './types.js';\n\nexport const englishCurriculum: CourseSeed[] = ${JSON.stringify(englishCurriculum, null, 2)};\n`,
  'utf8'
);
writeFileSync(manifestPath, `${JSON.stringify(entries, null, 2)}\n`, 'utf8');
console.log('Uploaded and publicly verified 192 vocabulary images; curriculum URLs updated.');
