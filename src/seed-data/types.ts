import type { ExerciseLevel, ExerciseType } from '../modules/exercises/model.js';
import type { UserLevel } from '../modules/auth/model.js';

export interface VocabularySeed {
  word: string;
  meaning: string;
  pronunciation: string;
  exampleSentence: string;
  imageUrl?: string;
}

export interface LessonSeed {
  title: string;
  vocabulary: VocabularySeed[];
}

export interface UnitSeed {
  title: string;
  lessons: LessonSeed[];
}

export interface CourseSeed {
  title: string;
  description: string;
  languageId: number;
  targetLevel: UserLevel;
  xpReward: number;
  units: UnitSeed[];
}

export interface ExerciseOptionSeed {
  optionText: string;
  isCorrect: boolean;
  orderIndex: number;
}

export interface ExerciseSeed {
  question: string;
  exerciseType: Exclude<ExerciseType, 'listening'>;
  level: ExerciseLevel;
  correctAnswer: string;
  orderIndex: number;
  options: ExerciseOptionSeed[];
}

export interface CourseCatalog {
  title: string;
  description: string;
  targetLevel: UserLevel;
  xpReward: number;
  units: Array<{ title: string; lessons: string[] }>;
}
