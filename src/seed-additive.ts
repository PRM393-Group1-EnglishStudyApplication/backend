// Seed THEM MOI, khong xoa du lieu hien co (khac voi seed.ts goc - script do goi resetCollections()
// xoa sach User/Progress/Hearts truoc khi tao lai). Dung khi da co du lieu that (vd user da dang nhap)
// va chi muon bo sung course/lesson/vocabulary/exercise de test tinh nang.
import { connectDB, disconnectDB } from './config/database.js';
import { logger } from './config/logger.js';
import { AchievementModel } from './modules/achievements/model.js';
import type { UserLevel } from './modules/auth/model.js';
import { CourseModel } from './modules/courses/model.js';
import { ExerciseModel, ExerciseOptionModel, type IExercise, type IExerciseOption } from './modules/exercises/model.js';
import { LessonModel } from './modules/lessons/model.js';
import { UnitModel } from './modules/units/model.js';
import { LessonVocabularyModel, VocabularyModel, type IVocabulary } from './modules/vocabulary/model.js';

interface LessonSeed {
  title: string;
  orderIndex: number;
  xpReward: number;
  vocabulary: IVocabulary[];
  exercises: Array<{
    payload: Omit<IExercise, 'lesson_id'>;
    options?: Omit<IExerciseOption, 'exercise_id'>[];
  }>;
}

interface CourseSeed {
  course: { title: string; description: string; language_id: number; target_level: UserLevel };
  unitTitle: string;
  lessons: LessonSeed[];
}

const courseSeeds: CourseSeed[] = [
  {
    course: {
      title: 'Tiếng Anh Cơ Bản',
      description: 'Khoá học tiếng Anh cho người mới bắt đầu',
      language_id: 1,
      target_level: 'beginner',
    },
    unitTitle: 'Unit 1: Từ vựng hàng ngày',
    lessons: [
      {
        title: 'Bài 1: Chào hỏi',
        orderIndex: 1,
        xpReward: 10,
        vocabulary: [
          { word: 'hello', meaning: 'xin chào', pronunciation: '/həˈloʊ/', example_sentence: 'Hello, how are you?' },
          { word: 'goodbye', meaning: 'tạm biệt', pronunciation: '/ɡʊdˈbaɪ/', example_sentence: 'Goodbye, see you tomorrow.' },
          { word: 'thank you', meaning: 'cảm ơn', pronunciation: '/θæŋk juː/', example_sentence: 'Thank you very much.' },
          { word: 'please', meaning: 'làm ơn', pronunciation: '/pliːz/', example_sentence: 'Please help me.' },
          { word: 'sorry', meaning: 'xin lỗi', pronunciation: '/ˈsɒri/', example_sentence: 'Sorry, I am late.' },
        ],
        exercises: [
          {
            payload: {
              question: "Từ nào có nghĩa là 'xin chào'?",
              exercise_type: 'multiple_choice',
              level: 'easy',
              correct_answer: 'hello',
              order_index: 1,
            },
            options: [
              { option_text: 'hello', is_correct: true, order_index: 1 },
              { option_text: 'goodbye', is_correct: false, order_index: 2 },
              { option_text: 'sorry', is_correct: false, order_index: 3 },
            ],
          },
          {
            payload: {
              question: 'Dịch sang tiếng Anh: cảm ơn',
              exercise_type: 'translate',
              level: 'easy',
              correct_answer: 'thank you',
              order_index: 2,
            },
          },
          {
            payload: {
              question: '___, how are you?',
              exercise_type: 'fill_blank',
              level: 'medium',
              correct_answer: 'Hello',
              order_index: 3,
            },
          },
        ],
      },
      {
        title: 'Bài 2: Động từ bất quy tắc',
        orderIndex: 2,
        xpReward: 10,
        vocabulary: [
          { word: 'go', meaning: 'đi', pronunciation: '/ɡoʊ/', example_sentence: 'I go to school every day.' },
          { word: 'went', meaning: 'đã đi (quá khứ của go)', pronunciation: '/wɛnt/', example_sentence: 'I went to school yesterday.' },
          { word: 'eat', meaning: 'ăn', pronunciation: '/iːt/', example_sentence: 'I eat breakfast at 7am.' },
          { word: 'ate', meaning: 'đã ăn (quá khứ của eat)', pronunciation: '/eɪt/', example_sentence: 'I ate breakfast this morning.' },
          { word: 'see', meaning: 'nhìn thấy', pronunciation: '/siː/', example_sentence: 'I can see the mountain.' },
        ],
        exercises: [
          {
            payload: {
              question: 'Yesterday I ___ to school.',
              exercise_type: 'multiple_choice',
              level: 'medium',
              correct_answer: 'went',
              order_index: 1,
            },
            options: [
              { option_text: 'went', is_correct: true, order_index: 1 },
              { option_text: 'goed', is_correct: false, order_index: 2 },
              { option_text: 'go', is_correct: false, order_index: 3 },
            ],
          },
          {
            payload: {
              question: 'Dịch sang tiếng Anh: tôi đã ăn sáng',
              exercise_type: 'translate',
              level: 'medium',
              correct_answer: 'I ate breakfast',
              order_index: 2,
            },
          },
          {
            payload: {
              question: 'I ___ to school every day.',
              exercise_type: 'fill_blank',
              level: 'easy',
              correct_answer: 'go',
              order_index: 3,
            },
          },
          {
            payload: {
              question: 'Nghe và gõ lại từ bạn nghe được.',
              exercise_type: 'listening',
              level: 'easy',
              correct_answer: 'hello',
              order_index: 4,
            },
          },
        ],
      },
    ],
  },
  {
    course: {
      title: 'Giao Tiếp Hàng Ngày',
      description: 'Luyện nói và nghe cho tình huống thường gặp',
      language_id: 1,
      target_level: 'elementary',
    },
    unitTitle: 'Unit 1: Ở nhà hàng',
    lessons: [
      {
        title: 'Bài 1: Gọi món',
        orderIndex: 1,
        xpReward: 10,
        vocabulary: [
          { word: 'menu', meaning: 'thực đơn', pronunciation: '/ˈmɛnjuː/', example_sentence: 'Can I see the menu, please?' },
          { word: 'order', meaning: 'gọi món / đặt hàng', pronunciation: '/ˈɔːrdər/', example_sentence: "I'd like to order a coffee." },
          { word: 'delicious', meaning: 'ngon', pronunciation: '/dɪˈlɪʃəs/', example_sentence: 'This soup is delicious.' },
          { word: 'bill', meaning: 'hoá đơn', pronunciation: '/bɪl/', example_sentence: 'Can we have the bill, please?' },
          { word: 'waiter', meaning: 'người phục vụ', pronunciation: '/ˈweɪtər/', example_sentence: 'The waiter brought our food.' },
        ],
        exercises: [
          {
            payload: {
              question: "Từ nào có nghĩa là 'thực đơn'?",
              exercise_type: 'multiple_choice',
              level: 'easy',
              correct_answer: 'menu',
              order_index: 1,
            },
            options: [
              { option_text: 'menu', is_correct: true, order_index: 1 },
              { option_text: 'bill', is_correct: false, order_index: 2 },
              { option_text: 'waiter', is_correct: false, order_index: 3 },
            ],
          },
          {
            payload: {
              question: 'Dịch sang tiếng Anh: món này ngon',
              exercise_type: 'translate',
              level: 'medium',
              correct_answer: 'this dish is delicious',
              order_index: 2,
            },
          },
        ],
      },
    ],
  },
];

async function seedCourse(seed: CourseSeed): Promise<void> {
  const course = await CourseModel.create(seed.course);
  const unit = await UnitModel.create({ course_id: course._id, title: seed.unitTitle, order_index: 1 });

  for (const lessonSeed of seed.lessons) {
    const lesson = await LessonModel.create({
      unit_id: unit._id,
      title: lessonSeed.title,
      order_index: lessonSeed.orderIndex,
      xp_reward: lessonSeed.xpReward,
    });

    const vocabularyItems = await VocabularyModel.insertMany(lessonSeed.vocabulary);
    await LessonVocabularyModel.insertMany(
      vocabularyItems.map((vocabulary) => ({ lesson_id: lesson._id, vocabulary_id: vocabulary._id }))
    );

    for (const exerciseSeed of lessonSeed.exercises) {
      const exercise = await ExerciseModel.create({ ...exerciseSeed.payload, lesson_id: lesson._id });
      if (exerciseSeed.options?.length) {
        await ExerciseOptionModel.insertMany(
          exerciseSeed.options.map((option) => ({ ...option, exercise_id: exercise._id }))
        );
      }
    }

    logger.info(`  + Lesson "${lesson.title}" (${vocabularyItems.length} tu vung, ${lessonSeed.exercises.length} exercise)`);
  }

  logger.info(`Course "${course.title}" da them xong.`);
}

const achievementSeeds = [
  { name: 'First Lesson', description: 'Complete your first lesson', required_xp: 10 },
  { name: '100 XP', description: 'Earn 100 total XP', required_xp: 100 },
  { name: '500 XP', description: 'Earn 500 total XP', required_xp: 500 },
];

async function seedAchievementsIfMissing(): Promise<void> {
  for (const achievement of achievementSeeds) {
    const exists = await AchievementModel.exists({ name: achievement.name });
    if (!exists) {
      await AchievementModel.create(achievement);
      logger.info(`  + Achievement "${achievement.name}" da them.`);
    }
  }
}

async function main(): Promise<void> {
  await connectDB();
  logger.info('Bat dau seed THEM MOI (khong xoa du lieu hien co)...');

  for (const seed of courseSeeds) {
    await seedCourse(seed);
  }

  await seedAchievementsIfMissing();

  logger.info('Seed additive completed.');
  await disconnectDB();
}

main().catch(async (error) => {
  logger.error(error);
  await disconnectDB();
  process.exit(1);
});
