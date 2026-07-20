import 'dotenv/config';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { curriculumCatalog } from '../src/seed-data/catalog.ts';

const baseUrl = (process.env.KIMI_BASE_URL || 'https://api.moonshot.ai/v1').trim();
const model = (process.env.KIMI_MODEL || 'moonshot-v1-8k').split('#')[0].trim();
const apiKey = process.env.KIMI_API_KEY;
if (!apiKey) throw new Error('KIMI_API_KEY is required to generate curriculum data.');

const cachePath = resolve('build/curriculum-generation-cache.json');
mkdirSync(dirname(cachePath), { recursive: true });
const cache = existsSync(cachePath) ? JSON.parse(readFileSync(cachePath, 'utf8')) : {};
const sleep = (ms) => new Promise((resolvePromise) => setTimeout(resolvePromise, ms));

function parseJson(content) {
  const cleaned = content
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/\s*```$/, '')
    .replace(/("pronunciation"\s*:\s*)\/([^"\r\n]+)\//g, '$1"/$2/"');
  return JSON.parse(cleaned);
}

function validLesson(value, expectedTitle) {
  if (value?.title !== expectedTitle || !Array.isArray(value.vocabulary) || value.vocabulary.length !== 8) return false;
  const words = new Set();
  return value.vocabulary.every((item) => {
    const word = typeof item.word === 'string' ? item.word.trim().toLowerCase() : '';
    const valid =
      typeof item.word === 'string' && item.word.trim() &&
      typeof item.meaning === 'string' && item.meaning.trim() &&
      typeof item.pronunciation === 'string' && item.pronunciation.startsWith('/') && item.pronunciation.endsWith('/') &&
      typeof item.exampleSentence === 'string' && item.exampleSentence.trim() &&
      !words.has(word);
    words.add(word);
    return valid;
  });
}

async function generateLesson(task, attempt = 1) {
  if (validLesson(cache[task.key], task.lessonTitle)) return cache[task.key];

  const prompt = `Create vocabulary data for one English lesson for Vietnamese learners.
Level: ${task.course.targetLevel}. Course: ${task.course.title}. Unit: ${task.unit.title}. Lesson title: ${task.lessonTitle}.
Return one JSON object only: {"title":"${task.lessonTitle}","vocabulary":[{"word":"...","meaning":"...","pronunciation":"/.../","exampleSentence":"..."}]}.
Requirements: exactly 8 useful and topic-specific English words or short phrases; concise Vietnamese meanings; accurate IPA wrapped in slashes; and one natural English example for every item. Prefer examples containing the exact target; grammatical base forms may be illustrated with their natural inflected forms. For grammar and pronunciation lessons, prefer usable example words or phrases over symbols or suffix notation. Target fields must contain only the word or phrase, with no labels or parenthetical explanations. Keep examples appropriate for ${task.course.targetLevel}. Distinguish related meanings in Vietnamese when natural, and never repeat an English target. No placeholders, generic labels, proper names as targets, markdown, comments, or extra keys.`;

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: 'You are a meticulous English curriculum editor. Output strictly valid JSON. Meanings must be Vietnamese.' },
        { role: 'user', content: prompt },
      ],
      temperature: 0.3,
      max_tokens: 1800,
    }),
  });
  if (!response.ok) {
    if (attempt < 5) { await sleep(attempt * 1500); return generateLesson(task, attempt + 1); }
    throw new Error(`Kimi HTTP ${response.status}: ${await response.text()}`);
  }

  const body = await response.json();
  try {
    const parsed = parseJson(body.choices?.[0]?.message?.content || '');
    if (!validLesson(parsed, task.lessonTitle)) throw new Error('Invalid lesson shape');
    cache[task.key] = parsed;
    writeFileSync(cachePath, JSON.stringify(cache, null, 2), 'utf8');
    return parsed;
  } catch (error) {
    if (attempt < 5) { await sleep(attempt * 1000); return generateLesson(task, attempt + 1); }
    throw new Error(`Cannot parse ${task.key}: ${error.message}`);
  }
}

async function runPool(tasks, concurrency) {
  const results = new Array(tasks.length);
  let next = 0;
  async function worker() {
    while (next < tasks.length) {
      const index = next++;
      results[index] = await generateLesson(tasks[index]);
      process.stdout.write(`Generated lesson ${index + 1}/${tasks.length}\n`);
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker));
  return results;
}

const tasks = curriculumCatalog.flatMap((course, courseIndex) =>
  course.units.flatMap((unit, unitIndex) =>
    unit.lessons.map((lessonTitle, lessonIndex) => ({
      key: `${courseIndex}-${unitIndex}-${lessonIndex}`,
      course,
      unit,
      lessonTitle,
    }))
  )
);
const generatedLessons = await runPool(tasks, 6);
let lessonIndex = 0;
const curriculum = curriculumCatalog.map((course) => ({
  title: course.title,
  description: course.description,
  languageId: 1,
  targetLevel: course.targetLevel,
  xpReward: course.xpReward,
  units: course.units.map((unit) => ({
    title: unit.title,
    lessons: unit.lessons.map(() => generatedLessons[lessonIndex++]),
  })),
}));

const output = resolve('src/seed-data/curriculum.generated.ts');
writeFileSync(output, `import type { CourseSeed } from './types.js';\n\nexport const englishCurriculum: CourseSeed[] = ${JSON.stringify(curriculum, null, 2)};\n`, 'utf8');
console.log(`Wrote ${output}`);
