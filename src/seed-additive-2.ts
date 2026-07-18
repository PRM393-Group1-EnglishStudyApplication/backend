// Seed THEM MOI lan 2 - bo du lieu lon hon (3 course x 2 unit x 2 lesson), khong xoa gi ca.
// File rieng voi seed-additive.ts de tranh chay lai gay trung course/lesson da tao truoc do.
import { connectDB, disconnectDB } from './config/database.js';
import { logger } from './config/logger.js';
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

interface UnitSeed {
  title: string;
  orderIndex: number;
  lessons: LessonSeed[];
}

interface CourseSeed {
  course: { title: string; description: string; language_id: number; target_level: UserLevel };
  units: UnitSeed[];
}

const courseSeeds: CourseSeed[] = [
  // ===== Course 1: Gia dinh & Ban be =====
  {
    course: {
      title: 'Gia Đình & Bạn Bè',
      description: 'Từ vựng và cấu trúc câu về gia đình, bạn bè, cảm xúc',
      language_id: 1,
      target_level: 'beginner',
    },
    units: [
      {
        title: 'Unit 1: Thành viên gia đình',
        orderIndex: 1,
        lessons: [
          {
            title: 'Bài 1: Gia đình cơ bản',
            orderIndex: 1,
            xpReward: 10,
            vocabulary: [
              { word: 'mother', meaning: 'mẹ', pronunciation: '/ˈmʌðər/', example_sentence: 'My mother cooks dinner every night.' },
              { word: 'father', meaning: 'bố', pronunciation: '/ˈfɑːðər/', example_sentence: 'My father works in a bank.' },
              { word: 'sister', meaning: 'chị/em gái', pronunciation: '/ˈsɪstər/', example_sentence: 'I have one older sister.' },
              { word: 'brother', meaning: 'anh/em trai', pronunciation: '/ˈbrʌðər/', example_sentence: 'My brother plays football.' },
              { word: 'parents', meaning: 'bố mẹ', pronunciation: '/ˈperənts/', example_sentence: 'My parents live in Hanoi.' },
              { word: 'children', meaning: 'các con', pronunciation: '/ˈtʃɪldrən/', example_sentence: 'They have three children.' },
            ],
            exercises: [
              {
                payload: { question: "Từ nào có nghĩa là 'mẹ'?", exercise_type: 'multiple_choice', level: 'easy', correct_answer: 'mother', order_index: 1 },
                options: [
                  { option_text: 'mother', is_correct: true, order_index: 1 },
                  { option_text: 'father', is_correct: false, order_index: 2 },
                  { option_text: 'sister', is_correct: false, order_index: 3 },
                ],
              },
              { payload: { question: 'Dịch sang tiếng Anh: anh trai tôi', exercise_type: 'translate', level: 'easy', correct_answer: 'my brother', order_index: 2 } },
              { payload: { question: 'My ___ cooks dinner every night.', exercise_type: 'fill_blank', level: 'easy', correct_answer: 'mother', order_index: 3 } },
              { payload: { question: 'Nghe và gõ lại từ bạn nghe được.', exercise_type: 'listening', level: 'easy', correct_answer: 'parents', order_index: 4 } },
            ],
          },
          {
            title: 'Bài 2: Gia đình mở rộng',
            orderIndex: 2,
            xpReward: 10,
            vocabulary: [
              { word: 'grandmother', meaning: 'bà', pronunciation: '/ˈɡrænmʌðər/', example_sentence: 'My grandmother tells great stories.' },
              { word: 'grandfather', meaning: 'ông', pronunciation: '/ˈɡrænfɑːðər/', example_sentence: 'My grandfather is 80 years old.' },
              { word: 'uncle', meaning: 'chú/bác/cậu', pronunciation: '/ˈʌŋkl/', example_sentence: 'My uncle lives in Da Nang.' },
              { word: 'aunt', meaning: 'cô/dì/thím', pronunciation: '/ænt/', example_sentence: 'My aunt is a teacher.' },
              { word: 'cousin', meaning: 'anh/chị/em họ', pronunciation: '/ˈkʌzn/', example_sentence: 'I play with my cousin every weekend.' },
              { word: 'family', meaning: 'gia đình', pronunciation: '/ˈfæməli/', example_sentence: 'Family is the most important thing.' },
            ],
            exercises: [
              {
                payload: { question: "Từ nào có nghĩa là 'ông'?", exercise_type: 'multiple_choice', level: 'easy', correct_answer: 'grandfather', order_index: 1 },
                options: [
                  { option_text: 'grandfather', is_correct: true, order_index: 1 },
                  { option_text: 'grandmother', is_correct: false, order_index: 2 },
                  { option_text: 'uncle', is_correct: false, order_index: 3 },
                ],
              },
              { payload: { question: 'Dịch sang tiếng Anh: gia đình tôi', exercise_type: 'translate', level: 'easy', correct_answer: 'my family', order_index: 2 } },
              { payload: { question: 'My ___ is a teacher.', exercise_type: 'fill_blank', level: 'medium', correct_answer: 'aunt', order_index: 3 } },
              { payload: { question: 'Nghe và gõ lại từ bạn nghe được.', exercise_type: 'listening', level: 'medium', correct_answer: 'cousin', order_index: 4 } },
            ],
          },
        ],
      },
      {
        title: 'Unit 2: Bạn bè & Cảm xúc',
        orderIndex: 2,
        lessons: [
          {
            title: 'Bài 1: Bạn bè',
            orderIndex: 1,
            xpReward: 10,
            vocabulary: [
              { word: 'friend', meaning: 'bạn', pronunciation: '/frend/', example_sentence: 'She is my best friend.' },
              { word: 'best friend', meaning: 'bạn thân nhất', pronunciation: '/best frend/', example_sentence: 'My best friend helps me a lot.' },
              { word: 'neighbor', meaning: 'hàng xóm', pronunciation: '/ˈneɪbər/', example_sentence: 'My neighbor is very friendly.' },
              { word: 'classmate', meaning: 'bạn cùng lớp', pronunciation: '/ˈklæsmeɪt/', example_sentence: 'My classmate sits next to me.' },
              { word: 'teammate', meaning: 'đồng đội', pronunciation: '/ˈtiːmeɪt/', example_sentence: 'My teammate scored a goal.' },
              { word: 'stranger', meaning: 'người lạ', pronunciation: '/ˈstreɪndʒər/', example_sentence: "Don't talk to strangers." },
            ],
            exercises: [
              {
                payload: { question: "Từ nào có nghĩa là 'hàng xóm'?", exercise_type: 'multiple_choice', level: 'easy', correct_answer: 'neighbor', order_index: 1 },
                options: [
                  { option_text: 'neighbor', is_correct: true, order_index: 1 },
                  { option_text: 'stranger', is_correct: false, order_index: 2 },
                  { option_text: 'classmate', is_correct: false, order_index: 3 },
                ],
              },
              { payload: { question: 'Dịch sang tiếng Anh: bạn thân nhất của tôi', exercise_type: 'translate', level: 'easy', correct_answer: 'my best friend', order_index: 2 } },
              { payload: { question: 'My ___ sits next to me.', exercise_type: 'fill_blank', level: 'easy', correct_answer: 'classmate', order_index: 3 } },
              { payload: { question: 'Nghe và gõ lại từ bạn nghe được.', exercise_type: 'listening', level: 'medium', correct_answer: 'teammate', order_index: 4 } },
            ],
          },
          {
            title: 'Bài 2: Cảm xúc',
            orderIndex: 2,
            xpReward: 10,
            vocabulary: [
              { word: 'happy', meaning: 'vui vẻ', pronunciation: '/ˈhæpi/', example_sentence: 'I am happy today.' },
              { word: 'sad', meaning: 'buồn', pronunciation: '/sæd/', example_sentence: 'She feels sad about the news.' },
              { word: 'angry', meaning: 'tức giận', pronunciation: '/ˈæŋɡri/', example_sentence: 'He is angry with his brother.' },
              { word: 'tired', meaning: 'mệt mỏi', pronunciation: '/ˈtaɪərd/', example_sentence: 'I am tired after work.' },
              { word: 'excited', meaning: 'hào hứng', pronunciation: '/ɪkˈsaɪtɪd/', example_sentence: 'We are excited about the trip.' },
              { word: 'nervous', meaning: 'lo lắng/hồi hộp', pronunciation: '/ˈnɜːrvəs/', example_sentence: 'I feel nervous before the exam.' },
            ],
            exercises: [
              {
                payload: { question: "Từ nào có nghĩa là 'tức giận'?", exercise_type: 'multiple_choice', level: 'easy', correct_answer: 'angry', order_index: 1 },
                options: [
                  { option_text: 'angry', is_correct: true, order_index: 1 },
                  { option_text: 'happy', is_correct: false, order_index: 2 },
                  { option_text: 'tired', is_correct: false, order_index: 3 },
                ],
              },
              { payload: { question: 'Dịch sang tiếng Anh: tôi cảm thấy lo lắng', exercise_type: 'translate', level: 'medium', correct_answer: 'I feel nervous', order_index: 2 } },
              { payload: { question: 'We are ___ about the trip.', exercise_type: 'fill_blank', level: 'medium', correct_answer: 'excited', order_index: 3 } },
              { payload: { question: 'Nghe và gõ lại từ bạn nghe được.', exercise_type: 'listening', level: 'easy', correct_answer: 'happy', order_index: 4 } },
            ],
          },
        ],
      },
    ],
  },

  // ===== Course 2: Thi Trong Tieng Anh =====
  {
    course: {
      title: 'Thì Trong Tiếng Anh',
      description: 'Luyện tập các thì cơ bản: hiện tại đơn, hiện tại tiếp diễn, quá khứ đơn',
      language_id: 1,
      target_level: 'elementary',
    },
    units: [
      {
        title: 'Unit 1: Thì hiện tại',
        orderIndex: 1,
        lessons: [
          {
            title: 'Bài 1: Hiện tại đơn',
            orderIndex: 1,
            xpReward: 10,
            vocabulary: [
              { word: 'work', meaning: 'làm việc', pronunciation: '/wɜːrk/', example_sentence: 'I work every weekday.' },
              { word: 'works', meaning: 'làm việc (ngôi 3 số ít)', pronunciation: '/wɜːrks/', example_sentence: 'She works at a hospital.' },
              { word: 'study', meaning: 'học', pronunciation: '/ˈstʌdi/', example_sentence: 'They study English together.' },
              { word: 'studies', meaning: 'học (ngôi 3 số ít)', pronunciation: '/ˈstʌdiz/', example_sentence: 'He studies every evening.' },
              { word: 'live', meaning: 'sống', pronunciation: '/lɪv/', example_sentence: 'We live in Ho Chi Minh City.' },
              { word: 'lives', meaning: 'sống (ngôi 3 số ít)', pronunciation: '/lɪvz/', example_sentence: 'My sister lives in Da Nang.' },
            ],
            exercises: [
              {
                payload: { question: 'She ___ at a hospital. (work)', exercise_type: 'multiple_choice', level: 'medium', correct_answer: 'works', order_index: 1 },
                options: [
                  { option_text: 'works', is_correct: true, order_index: 1 },
                  { option_text: 'work', is_correct: false, order_index: 2 },
                  { option_text: 'working', is_correct: false, order_index: 3 },
                ],
              },
              { payload: { question: 'Dịch sang tiếng Anh: anh ấy học mỗi tối', exercise_type: 'translate', level: 'medium', correct_answer: 'he studies every evening', order_index: 2 } },
              { payload: { question: 'My sister ___ in Da Nang. (live)', exercise_type: 'fill_blank', level: 'medium', correct_answer: 'lives', order_index: 3 } },
              { payload: { question: 'Nghe và gõ lại từ bạn nghe được.', exercise_type: 'listening', level: 'easy', correct_answer: 'study', order_index: 4 } },
            ],
          },
          {
            title: 'Bài 2: Hiện tại tiếp diễn',
            orderIndex: 2,
            xpReward: 10,
            vocabulary: [
              { word: 'working', meaning: 'đang làm việc', pronunciation: '/ˈwɜːrkɪŋ/', example_sentence: 'She is working right now.' },
              { word: 'studying', meaning: 'đang học', pronunciation: '/ˈstʌdiɪŋ/', example_sentence: 'He is studying for the test.' },
              { word: 'living', meaning: 'đang sống', pronunciation: '/ˈlɪvɪŋ/', example_sentence: 'They are living in a new house.' },
              { word: 'playing', meaning: 'đang chơi', pronunciation: '/ˈpleɪɪŋ/', example_sentence: 'The kids are playing outside.' },
              { word: 'reading', meaning: 'đang đọc', pronunciation: '/ˈriːdɪŋ/', example_sentence: 'I am reading a book.' },
              { word: 'writing', meaning: 'đang viết', pronunciation: '/ˈraɪtɪŋ/', example_sentence: 'She is writing an email.' },
            ],
            exercises: [
              {
                payload: { question: 'He is ___ for the test. (study)', exercise_type: 'multiple_choice', level: 'medium', correct_answer: 'studying', order_index: 1 },
                options: [
                  { option_text: 'studying', is_correct: true, order_index: 1 },
                  { option_text: 'studies', is_correct: false, order_index: 2 },
                  { option_text: 'study', is_correct: false, order_index: 3 },
                ],
              },
              { payload: { question: 'Dịch sang tiếng Anh: tôi đang đọc một cuốn sách', exercise_type: 'translate', level: 'medium', correct_answer: 'I am reading a book', order_index: 2 } },
              { payload: { question: 'The kids are ___ outside. (play)', exercise_type: 'fill_blank', level: 'medium', correct_answer: 'playing', order_index: 3 } },
              { payload: { question: 'Nghe và gõ lại từ bạn nghe được.', exercise_type: 'listening', level: 'easy', correct_answer: 'writing', order_index: 4 } },
            ],
          },
        ],
      },
      {
        title: 'Unit 2: Thì quá khứ',
        orderIndex: 2,
        lessons: [
          {
            title: 'Bài 1: Động từ có quy tắc',
            orderIndex: 1,
            xpReward: 10,
            vocabulary: [
              { word: 'played', meaning: 'đã chơi', pronunciation: '/pleɪd/', example_sentence: 'We played football yesterday.' },
              { word: 'worked', meaning: 'đã làm việc', pronunciation: '/wɜːrkt/', example_sentence: 'I worked late last night.' },
              { word: 'studied', meaning: 'đã học', pronunciation: '/ˈstʌdid/', example_sentence: 'She studied hard for the exam.' },
              { word: 'walked', meaning: 'đã đi bộ', pronunciation: '/wɔːkt/', example_sentence: 'They walked to school.' },
              { word: 'talked', meaning: 'đã nói chuyện', pronunciation: '/tɔːkt/', example_sentence: 'We talked for an hour.' },
              { word: 'watched', meaning: 'đã xem', pronunciation: '/wɒtʃt/', example_sentence: 'I watched a movie last night.' },
            ],
            exercises: [
              {
                payload: { question: 'We ___ football yesterday. (play)', exercise_type: 'multiple_choice', level: 'medium', correct_answer: 'played', order_index: 1 },
                options: [
                  { option_text: 'played', is_correct: true, order_index: 1 },
                  { option_text: 'plays', is_correct: false, order_index: 2 },
                  { option_text: 'playing', is_correct: false, order_index: 3 },
                ],
              },
              { payload: { question: 'Dịch sang tiếng Anh: tôi đã xem một bộ phim tối qua', exercise_type: 'translate', level: 'medium', correct_answer: 'I watched a movie last night', order_index: 2 } },
              { payload: { question: 'They ___ to school. (walk)', exercise_type: 'fill_blank', level: 'medium', correct_answer: 'walked', order_index: 3 } },
              { payload: { question: 'Nghe và gõ lại từ bạn nghe được.', exercise_type: 'listening', level: 'medium', correct_answer: 'studied', order_index: 4 } },
            ],
          },
          {
            title: 'Bài 2: Động từ bất quy tắc',
            orderIndex: 2,
            xpReward: 10,
            vocabulary: [
              { word: 'came', meaning: 'đã đến (come)', pronunciation: '/keɪm/', example_sentence: 'She came to my house yesterday.' },
              { word: 'saw', meaning: 'đã nhìn thấy (see)', pronunciation: '/sɔː/', example_sentence: 'I saw a movie star at the airport.' },
              { word: 'took', meaning: 'đã lấy/mất (take)', pronunciation: '/tʊk/', example_sentence: 'He took my pen by mistake.' },
              { word: 'made', meaning: 'đã làm (make)', pronunciation: '/meɪd/', example_sentence: 'She made a delicious cake.' },
              { word: 'had', meaning: 'đã có (have)', pronunciation: '/hæd/', example_sentence: 'We had a great time at the party.' },
              { word: 'gave', meaning: 'đã cho/đưa (give)', pronunciation: '/ɡeɪv/', example_sentence: 'He gave me a birthday gift.' },
            ],
            exercises: [
              {
                payload: { question: 'She ___ a delicious cake. (make)', exercise_type: 'multiple_choice', level: 'medium', correct_answer: 'made', order_index: 1 },
                options: [
                  { option_text: 'made', is_correct: true, order_index: 1 },
                  { option_text: 'maked', is_correct: false, order_index: 2 },
                  { option_text: 'make', is_correct: false, order_index: 3 },
                ],
              },
              { payload: { question: 'Dịch sang tiếng Anh: anh ấy đã cho tôi một món quà', exercise_type: 'translate', level: 'hard', correct_answer: 'he gave me a gift', order_index: 2 } },
              { payload: { question: 'We ___ a great time at the party. (have)', exercise_type: 'fill_blank', level: 'medium', correct_answer: 'had', order_index: 3 } },
              { payload: { question: 'Nghe và gõ lại từ bạn nghe được.', exercise_type: 'listening', level: 'medium', correct_answer: 'saw', order_index: 4 } },
            ],
          },
        ],
      },
    ],
  },

  // ===== Course 3: Du Lich & Giao Thong =====
  {
    course: {
      title: 'Du Lịch & Giao Thông',
      description: 'Từ vựng tình huống sân bay, khách sạn và di chuyển trong thành phố',
      language_id: 1,
      target_level: 'intermediate',
    },
    units: [
      {
        title: 'Unit 1: Ở sân bay',
        orderIndex: 1,
        lessons: [
          {
            title: 'Bài 1: Làm thủ tục',
            orderIndex: 1,
            xpReward: 10,
            vocabulary: [
              { word: 'passport', meaning: 'hộ chiếu', pronunciation: '/ˈpæspɔːrt/', example_sentence: 'Please show your passport.' },
              { word: 'ticket', meaning: 'vé', pronunciation: '/ˈtɪkɪt/', example_sentence: 'I lost my ticket.' },
              { word: 'luggage', meaning: 'hành lý', pronunciation: '/ˈlʌɡɪdʒ/', example_sentence: 'My luggage is very heavy.' },
              { word: 'boarding pass', meaning: 'thẻ lên máy bay', pronunciation: '/ˈbɔːrdɪŋ pæs/', example_sentence: 'Keep your boarding pass ready.' },
              { word: 'gate', meaning: 'cổng ra máy bay', pronunciation: '/ɡeɪt/', example_sentence: 'Our flight leaves from gate 12.' },
              { word: 'flight', meaning: 'chuyến bay', pronunciation: '/flaɪt/', example_sentence: 'The flight was delayed.' },
            ],
            exercises: [
              {
                payload: { question: "Từ nào có nghĩa là 'hành lý'?", exercise_type: 'multiple_choice', level: 'medium', correct_answer: 'luggage', order_index: 1 },
                options: [
                  { option_text: 'luggage', is_correct: true, order_index: 1 },
                  { option_text: 'passport', is_correct: false, order_index: 2 },
                  { option_text: 'gate', is_correct: false, order_index: 3 },
                ],
              },
              { payload: { question: 'Dịch sang tiếng Anh: chuyến bay bị hoãn', exercise_type: 'translate', level: 'medium', correct_answer: 'the flight was delayed', order_index: 2 } },
              { payload: { question: 'Our flight leaves from ___ 12.', exercise_type: 'fill_blank', level: 'easy', correct_answer: 'gate', order_index: 3 } },
              { payload: { question: 'Nghe và gõ lại từ bạn nghe được.', exercise_type: 'listening', level: 'medium', correct_answer: 'passport', order_index: 4 } },
            ],
          },
          {
            title: 'Bài 2: Trên máy bay',
            orderIndex: 2,
            xpReward: 10,
            vocabulary: [
              { word: 'seat', meaning: 'chỗ ngồi', pronunciation: '/siːt/', example_sentence: 'This is my seat.' },
              { word: 'window seat', meaning: 'ghế cạnh cửa sổ', pronunciation: '/ˈwɪndoʊ siːt/', example_sentence: 'I always book a window seat.' },
              { word: 'aisle', meaning: 'lối đi', pronunciation: '/aɪl/', example_sentence: 'He prefers an aisle seat.' },
              { word: 'seatbelt', meaning: 'dây an toàn', pronunciation: '/ˈsiːtbelt/', example_sentence: 'Please fasten your seatbelt.' },
              { word: 'flight attendant', meaning: 'tiếp viên hàng không', pronunciation: '/flaɪt əˈtendənt/', example_sentence: 'The flight attendant served drinks.' },
              { word: 'landing', meaning: 'hạ cánh', pronunciation: '/ˈlændɪŋ/', example_sentence: 'The landing was very smooth.' },
            ],
            exercises: [
              {
                payload: { question: "Từ nào có nghĩa là 'dây an toàn'?", exercise_type: 'multiple_choice', level: 'medium', correct_answer: 'seatbelt', order_index: 1 },
                options: [
                  { option_text: 'seatbelt', is_correct: true, order_index: 1 },
                  { option_text: 'aisle', is_correct: false, order_index: 2 },
                  { option_text: 'landing', is_correct: false, order_index: 3 },
                ],
              },
              { payload: { question: 'Dịch sang tiếng Anh: làm ơn thắt dây an toàn', exercise_type: 'translate', level: 'medium', correct_answer: 'please fasten your seatbelt', order_index: 2 } },
              { payload: { question: 'He prefers an ___ seat.', exercise_type: 'fill_blank', level: 'medium', correct_answer: 'aisle', order_index: 3 } },
              { payload: { question: 'Nghe và gõ lại từ bạn nghe được.', exercise_type: 'listening', level: 'medium', correct_answer: 'landing', order_index: 4 } },
            ],
          },
        ],
      },
      {
        title: 'Unit 2: Phương tiện di chuyển',
        orderIndex: 2,
        lessons: [
          {
            title: 'Bài 1: Giao thông đô thị',
            orderIndex: 1,
            xpReward: 10,
            vocabulary: [
              { word: 'bus', meaning: 'xe buýt', pronunciation: '/bʌs/', example_sentence: 'I take the bus to work.' },
              { word: 'subway', meaning: 'tàu điện ngầm', pronunciation: '/ˈsʌbweɪ/', example_sentence: 'The subway is fast and cheap.' },
              { word: 'taxi', meaning: 'xe taxi', pronunciation: '/ˈtæksi/', example_sentence: 'We took a taxi to the hotel.' },
              { word: 'traffic', meaning: 'giao thông/kẹt xe', pronunciation: '/ˈtræfɪk/', example_sentence: 'The traffic was terrible today.' },
              { word: 'station', meaning: 'nhà ga/trạm', pronunciation: '/ˈsteɪʃn/', example_sentence: 'The station is near my house.' },
              { word: 'ticket machine', meaning: 'máy bán vé', pronunciation: '/ˈtɪkɪt məˌʃiːn/', example_sentence: 'Buy your ticket at the ticket machine.' },
            ],
            exercises: [
              {
                payload: { question: "Từ nào có nghĩa là 'tàu điện ngầm'?", exercise_type: 'multiple_choice', level: 'medium', correct_answer: 'subway', order_index: 1 },
                options: [
                  { option_text: 'subway', is_correct: true, order_index: 1 },
                  { option_text: 'bus', is_correct: false, order_index: 2 },
                  { option_text: 'taxi', is_correct: false, order_index: 3 },
                ],
              },
              { payload: { question: 'Dịch sang tiếng Anh: giao thông hôm nay rất tệ', exercise_type: 'translate', level: 'medium', correct_answer: 'the traffic was terrible today', order_index: 2 } },
              { payload: { question: 'The ___ is near my house.', exercise_type: 'fill_blank', level: 'easy', correct_answer: 'station', order_index: 3 } },
              { payload: { question: 'Nghe và gõ lại từ bạn nghe được.', exercise_type: 'listening', level: 'easy', correct_answer: 'taxi', order_index: 4 } },
            ],
          },
          {
            title: 'Bài 2: Chỉ đường',
            orderIndex: 2,
            xpReward: 10,
            vocabulary: [
              { word: 'turn left', meaning: 'rẽ trái', pronunciation: '/tɜːrn left/', example_sentence: 'Turn left at the corner.' },
              { word: 'turn right', meaning: 'rẽ phải', pronunciation: '/tɜːrn raɪt/', example_sentence: 'Turn right at the traffic light.' },
              { word: 'straight ahead', meaning: 'đi thẳng', pronunciation: '/streɪt əˈhed/', example_sentence: 'Go straight ahead for 200 meters.' },
              { word: 'crosswalk', meaning: 'vạch qua đường', pronunciation: '/ˈkrɔːswɔːk/', example_sentence: 'Use the crosswalk to cross safely.' },
              { word: 'traffic light', meaning: 'đèn giao thông', pronunciation: '/ˈtræfɪk laɪt/', example_sentence: 'Stop at the red traffic light.' },
              { word: 'intersection', meaning: 'ngã tư', pronunciation: '/ˌɪntərˈsekʃn/', example_sentence: 'The bank is at the intersection.' },
            ],
            exercises: [
              {
                payload: { question: "Từ nào có nghĩa là 'ngã tư'?", exercise_type: 'multiple_choice', level: 'medium', correct_answer: 'intersection', order_index: 1 },
                options: [
                  { option_text: 'intersection', is_correct: true, order_index: 1 },
                  { option_text: 'crosswalk', is_correct: false, order_index: 2 },
                  { option_text: 'traffic light', is_correct: false, order_index: 3 },
                ],
              },
              { payload: { question: 'Dịch sang tiếng Anh: rẽ trái ở góc đường', exercise_type: 'translate', level: 'medium', correct_answer: 'turn left at the corner', order_index: 2 } },
              { payload: { question: 'Go ___ for 200 meters.', exercise_type: 'fill_blank', level: 'medium', correct_answer: 'straight ahead', order_index: 3 } },
              { payload: { question: 'Nghe và gõ lại từ bạn nghe được.', exercise_type: 'listening', level: 'medium', correct_answer: 'crosswalk', order_index: 4 } },
            ],
          },
        ],
      },
    ],
  },
];

async function seedCourse(seed: CourseSeed): Promise<void> {
  const course = await CourseModel.create(seed.course);

  for (const unitSeed of seed.units) {
    const unit = await UnitModel.create({ course_id: course._id, title: unitSeed.title, order_index: unitSeed.orderIndex });

    for (const lessonSeed of unitSeed.lessons) {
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
  }

  logger.info(`Course "${course.title}" da them xong.`);
}

async function main(): Promise<void> {
  await connectDB();
  logger.info('Bat dau seed THEM MOI lan 2 (khong xoa du lieu hien co)...');

  for (const seed of courseSeeds) {
    await seedCourse(seed);
  }

  logger.info('Seed additive-2 completed.');
  await disconnectDB();
}

main().catch(async (error) => {
  logger.error(error);
  await disconnectDB();
  process.exit(1);
});
