import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { englishCurriculum } from '../src/seed-data/curriculum.generated.ts';

function slugify(value) {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

const entries = [];

englishCurriculum.forEach((course, courseIndex) => {
  if (course.targetLevel !== 'beginner' && course.targetLevel !== 'elementary') return;

  course.units.forEach((unit, unitIndex) => {
    const sheetName = `${course.targetLevel}-${slugify(course.title)}-${slugify(unit.title)}.png`;
    const sourceFile = `assets/curriculum/v2/source-sheets/${sheetName}`;
    if (!existsSync(resolve(sourceFile))) throw new Error(`Missing source sheet: ${sourceFile}`);

    unit.lessons.forEach((lesson, lessonIndex) => {
      lesson.vocabulary.slice(0, 2).forEach((vocabulary, vocabularyIndex) => {
        const key = [
          'curriculum/v2',
          course.targetLevel,
          slugify(course.title),
          slugify(lesson.title),
          `${slugify(vocabulary.word)}.webp`,
        ].join('/');

        entries.push({
          courseIndex,
          unitIndex,
          lessonIndex,
          vocabularyIndex,
          panelIndex: lessonIndex * 2 + vocabularyIndex,
          level: course.targetLevel,
          courseTitle: course.title,
          unitTitle: unit.title,
          lessonTitle: lesson.title,
          word: vocabulary.word,
          sourceFile,
          localFile: `assets/curriculum/v2/vocabulary/${key.replace('curriculum/v2/', '')}`,
          key,
        });
      });
    });
  });
});

if (entries.length !== 192) throw new Error(`Expected 192 image entries, got ${entries.length}`);
if (new Set(entries.map((entry) => entry.key)).size !== entries.length) throw new Error('Duplicate S3 image key detected.');
if (new Set(entries.map((entry) => entry.sourceFile)).size !== 24) throw new Error('Expected exactly 24 source sheets.');

const output = resolve('assets/curriculum/v2/image-manifest.json');
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, `${JSON.stringify(entries, null, 2)}\n`, 'utf8');
console.log(`Wrote ${entries.length} image entries to ${output}`);
