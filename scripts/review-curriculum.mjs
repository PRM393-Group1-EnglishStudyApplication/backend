import 'dotenv/config';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { englishCurriculum } from '../src/seed-data/curriculum.generated.ts';

const baseUrl = (process.env.KIMI_BASE_URL || 'https://api.moonshot.ai/v1').trim();
const model = 'kimi-k3';
const apiKey = process.env.KIMI_API_KEY;
if (!apiKey) throw new Error('KIMI_API_KEY is required to review curriculum data.');

const cachePath = resolve('build/curriculum-review-cache.json');
mkdirSync(dirname(cachePath), { recursive: true });
const cache = existsSync(cachePath) ? JSON.parse(readFileSync(cachePath, 'utf8')) : {};
const sleep = (ms) => new Promise((resolvePromise) => setTimeout(resolvePromise, ms));
const cjkOrReplacement = /[\uFFFD\u3400-\u9FFF\uF900-\uFAFF]/;
const vietnameseCharacters = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i;

function parseJson(content) {
  return JSON.parse(content.trim().replace(/^```json\s*/i, '').replace(/\s*```$/, ''));
}

function validLesson(value, title) {
  if (value?.title !== title || !Array.isArray(value.vocabulary) || value.vocabulary.length !== 8) return false;
  const words = new Set();
  return value.vocabulary.every((item) => {
    const word = typeof item.word === 'string' ? item.word.trim().toLowerCase() : '';
    const fields = [item.word, item.meaning, item.pronunciation, item.exampleSentence];
    const valid = fields.every((field) => typeof field === 'string' && field.trim() && !cjkOrReplacement.test(field)) &&
      item.pronunciation.startsWith('/') && item.pronunciation.endsWith('/') &&
      !vietnameseCharacters.test(item.exampleSentence) && !words.has(word);
    words.add(word);
    return valid;
  });
}

async function review(task, attempt = 1) {
  if (validLesson(cache[task.key], task.lesson.title)) return cache[task.key];
  const prompt = `Audit and correct this English curriculum lesson for Vietnamese learners at ${task.level} level.
Course: ${task.courseTitle}. Unit: ${task.unitTitle}.
Return JSON only with the same shape and exactly 8 vocabulary items.
You may replace weak or unsuitable target terms. Correct every Vietnamese meaning, IPA transcription, and English example.
Meanings must be natural Vietnamese only: never use Chinese characters, English definitions, mojibake, or literal nonsense. Keep meanings concise but distinguish senses when needed.
Examples must be natural, grammatical, and demonstrate the intended sense. Targets must be useful, level-appropriate, unique within the lesson, and tightly related to the lesson title.
No placeholders, comments, markdown, extra keys, or proper names as target vocabulary.
Lesson JSON: ${JSON.stringify(task.lesson)}`;
  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: 'You are a senior bilingual Vietnamese-English curriculum editor. Be exact and conservative. Output valid JSON only.' },
        { role: 'user', content: prompt },
      ],
      temperature: 1,
      max_tokens: 6000,
    }),
  });
  if (!response.ok) {
    if (attempt < 8) { await sleep(attempt * 1500); return review(task, attempt + 1); }
    throw new Error(`Kimi HTTP ${response.status}: ${await response.text()}`);
  }
  const body = await response.json();
  try {
    const parsed = parseJson(body.choices?.[0]?.message?.content || '');
    parsed.title = task.lesson.title;
    if (!validLesson(parsed, task.lesson.title)) throw new Error('Invalid reviewed lesson');
    cache[task.key] = parsed;
    writeFileSync(cachePath, JSON.stringify(cache, null, 2), 'utf8');
    return parsed;
  } catch (error) {
    if (attempt < 8) { await sleep(attempt * 1000); return review(task, attempt + 1); }
    writeFileSync(resolve(`build/review-failure-${task.key.replaceAll('-', '_')}.txt`), body.choices?.[0]?.message?.content || '', 'utf8');
    throw new Error(`Cannot review ${task.key}: ${error.message}`);
  }
}

async function runPool(tasks, concurrency) {
  const results = new Array(tasks.length);
  let next = 0;
  async function worker() {
    while (next < tasks.length) {
      const index = next++;
      results[index] = await review(tasks[index]);
      process.stdout.write(`Reviewed lesson ${index + 1}/${tasks.length}\n`);
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker));
  return results;
}

const tasks = englishCurriculum.flatMap((course, courseIndex) =>
  course.units.flatMap((unit, unitIndex) =>
    unit.lessons.map((lesson, lessonIndex) => ({
      key: `${courseIndex}-${unitIndex}-${lessonIndex}`,
      level: course.targetLevel,
      courseTitle: course.title,
      unitTitle: unit.title,
      lesson,
    }))
  )
);
const reviewed = await runPool(tasks, 10);
let lessonIndex = 0;
const curriculum = englishCurriculum.map((course) => ({
  ...course,
  units: course.units.map((unit) => ({
    ...unit,
    lessons: unit.lessons.map(() => reviewed[lessonIndex++]),
  })),
}));
const output = resolve('src/seed-data/curriculum.generated.ts');
writeFileSync(output, `import type { CourseSeed } from './types.js';\n\nexport const englishCurriculum: CourseSeed[] = ${JSON.stringify(curriculum, null, 2)};\n`, 'utf8');
console.log(`Wrote reviewed curriculum to ${output}`);
