import { connectDB, disconnectDB } from '../src/config/database.ts';
import { AchievementModel, UserAchievementModel } from '../src/modules/achievements/model.ts';
import { UserModel } from '../src/modules/auth/model.ts';
import { CourseModel } from '../src/modules/courses/model.ts';
import { ExerciseModel, ExerciseOptionModel } from '../src/modules/exercises/model.ts';
import { UserFavoriteVocabularyModel } from '../src/modules/favorites/model.ts';
import { HeartModel } from '../src/modules/hearts/model.ts';
import { LeaderboardModel } from '../src/modules/leaderboard/model.ts';
import { LessonModel } from '../src/modules/lessons/model.ts';
import { ProcessedSubmissionModel } from '../src/modules/lessons/processed-submission.model.ts';
import { MatchResultModel } from '../src/modules/multiplayer/model.ts';
import { PracticeAttemptModel } from '../src/modules/practice/model.ts';
import { UserExerciseAnswerModel, UserProgressModel } from '../src/modules/progress/model.ts';
import { UnitModel } from '../src/modules/units/model.ts';
import { LessonVocabularyModel, VocabularyModel } from '../src/modules/vocabulary/model.ts';

function assertEqual(actual, expected, label) {
  if (actual !== expected) throw new Error(`${label}: expected ${expected}, got ${actual}`);
}

await connectDB();

try {
  const counts = {
    courses: await CourseModel.countDocuments(),
    units: await UnitModel.countDocuments(),
    lessons: await LessonModel.countDocuments(),
    vocabulary: await VocabularyModel.countDocuments(),
    lessonVocabulary: await LessonVocabularyModel.countDocuments(),
    exercises: await ExerciseModel.countDocuments(),
    options: await ExerciseOptionModel.countDocuments(),
    achievements: await AchievementModel.countDocuments(),
    users: await UserModel.countDocuments(),
  };

  for (const [key, expected] of Object.entries({
    courses: 16,
    units: 48,
    lessons: 192,
    vocabulary: 1536,
    lessonVocabulary: 1536,
    exercises: 2880,
    options: 6144,
    achievements: 7,
    users: 5,
  })) assertEqual(counts[key], expected, key);

  const resetModels = [
    ProcessedSubmissionModel,
    UserExerciseAnswerModel,
    UserProgressModel,
    PracticeAttemptModel,
    UserFavoriteVocabularyModel,
    UserAchievementModel,
    LeaderboardModel,
    MatchResultModel,
    HeartModel,
  ];
  for (const model of resetModels) assertEqual(await model.countDocuments(), 0, model.collection.collectionName);

  assertEqual(await UserModel.countDocuments({ $or: [{ total_xp: { $ne: 0 } }, { streak_count: { $ne: 0 } }] }), 0, 'users with non-zero XP/streak');
  assertEqual(await VocabularyModel.countDocuments({ image_url: { $type: 'string', $ne: '' } }), 192, 'vocabulary images');
  assertEqual(
    await VocabularyModel.countDocuments({
      $or: [
        { word: /word_|placeholder|lorem/i },
        { meaning: /sample meaning|placeholder|lorem/i },
        { example_sentence: /sample sentence|placeholder|lorem/i },
      ],
    }),
    0,
    'placeholder vocabulary'
  );

  const businessCourse = await CourseModel.findOne({ title: 'Business English' }).lean();
  if (!businessCourse) throw new Error('Business English course is missing.');
  const firstUnit = await UnitModel.findOne({ course_id: businessCourse._id }).sort({ order_index: 1 }).lean();
  if (firstUnit?.title !== 'Formal Communication') throw new Error(`Unexpected first Business English unit: ${firstUnit?.title}`);
  const firstLesson = await LessonModel.findOne({ unit_id: firstUnit._id }).sort({ order_index: 1 }).lean();
  if (firstLesson?.title !== 'Formal Emails') throw new Error(`Unexpected first Business English lesson: ${firstLesson?.title}`);

  const levelCounts = await CourseModel.aggregate([{ $group: { _id: '$target_level', count: { $sum: 1 } } }]);
  for (const level of ['beginner', 'elementary', 'intermediate', 'advanced']) {
    assertEqual(levelCounts.find((item) => item._id === level)?.count ?? 0, 4, `${level} courses`);
  }

  console.log(JSON.stringify({ ...counts, images: 192, resetLearningCollections: resetModels.length }));
  console.log('Verified Business English > Formal Communication > Formal Emails.');
} finally {
  await disconnectDB();
}
