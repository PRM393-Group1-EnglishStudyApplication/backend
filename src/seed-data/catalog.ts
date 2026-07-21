import type { CourseCatalog } from './types.js';

export const curriculumCatalog: CourseCatalog[] = [
  {
    title: 'English Basics',
    description: 'Tiếng Anh nền tảng A1 cho giao tiếp thiết yếu trong đời sống hằng ngày.',
    targetLevel: 'beginner', xpReward: 10,
    units: [
      { title: 'Greetings & Identity', lessons: ['Greetings and Introductions', 'Names and Personal Details', 'Countries and Nationalities', 'Classroom Language'] },
      { title: 'Numbers & Time', lessons: ['Numbers and Ages', 'Days and Dates', 'Telling the Time', 'Simple Schedules'] },
      { title: 'Places & Directions', lessons: ['Places in Town', 'Position Words', 'Simple Directions', 'Public Places'] },
    ],
  },
  {
    title: 'Home, Family & Food',
    description: 'Từ vựng A1 về con người, nhà cửa, đồ ăn và những tình huống quen thuộc.',
    targetLevel: 'beginner', xpReward: 10,
    units: [
      { title: 'Family & People', lessons: ['Family Members', 'Describing People', 'Jobs Around Us', 'Friends and Neighbors'] },
      { title: 'Home & Objects', lessons: ['Rooms in a Home', 'Furniture and Appliances', 'Everyday Objects', 'Household Activities'] },
      { title: 'Meals & Cooking', lessons: ['Common Food', 'Drinks and Snacks', 'Meals of the Day', 'Simple Cooking Actions'] },
    ],
  },
  {
    title: 'Sound & Spelling',
    description: 'Luyện chữ cái, âm cơ bản, trọng âm và các mẫu chính tả thông dụng ở A1.',
    targetLevel: 'beginner', xpReward: 10,
    units: [
      { title: 'Alphabet & Sounds', lessons: ['The English Alphabet', 'Vowel Sounds', 'Common Consonants', 'Spelling Names'] },
      { title: 'Syllables & Stress', lessons: ['Counting Syllables', 'Word Stress', 'Short and Long Vowels', 'Similar Sounds'] },
      { title: 'Common Spelling Patterns', lessons: ['Silent Letters', 'Plural Endings', 'Past Endings', 'Common Word Families'] },
    ],
  },
  {
    title: 'Grammar Foundations',
    description: 'Ngữ pháp A1 được học qua câu ngắn và tình huống giao tiếp rõ ràng.',
    targetLevel: 'beginner', xpReward: 10,
    units: [
      { title: 'Be & Pronouns', lessons: ['Subject Pronouns', 'The Verb Be', 'Possessive Adjectives', 'This That These Those'] },
      { title: 'Present Simple', lessons: ['Daily Actions', 'Positive Statements', 'Questions and Short Answers', 'Adverbs of Frequency'] },
      { title: 'Articles & Plurals', lessons: ['A An and The', 'Singular and Plural Nouns', 'There Is and There Are', 'Some and Any'] },
    ],
  },
  {
    title: 'Daily Conversation',
    description: 'Hội thoại A2 cho thói quen, kế hoạch, lời mời, yêu cầu và xử lý vấn đề.',
    targetLevel: 'elementary', xpReward: 15,
    units: [
      { title: 'Daily Routines', lessons: ['Morning Routines', 'Work and Study Habits', 'Free Time Activities', 'Evening Routines'] },
      { title: 'Plans & Invitations', lessons: ['Making Plans', 'Inviting Someone', 'Accepting and Declining', 'Changing Arrangements'] },
      { title: 'Requests & Problems', lessons: ['Polite Requests', 'Asking for Help', 'Everyday Problems', 'Apologies and Solutions'] },
    ],
  },
  {
    title: 'Travel Essentials',
    description: 'Tiếng Anh A2 thực tế tại sân bay, phương tiện, khách sạn và điểm tham quan.',
    targetLevel: 'elementary', xpReward: 15,
    units: [
      { title: 'Airport & Transport', lessons: ['At the Airport', 'Tickets and Luggage', 'Trains and Buses', 'Taxis and Ride Services'] },
      { title: 'Hotels', lessons: ['Booking a Room', 'Checking In', 'Hotel Facilities', 'Checking Out'] },
      { title: 'Directions & Sightseeing', lessons: ['Asking for Directions', 'Reading a City Map', 'Tourist Attractions', 'Taking a Guided Tour'] },
    ],
  },
  {
    title: 'Shopping & Services',
    description: 'Giao tiếp A2 khi mua sắm, ăn uống, sử dụng dịch vụ và khiếu nại.',
    targetLevel: 'elementary', xpReward: 15,
    units: [
      { title: 'Prices & Clothing', lessons: ['Clothes and Accessories', 'Sizes and Colors', 'Prices and Discounts', 'Trying Things On'] },
      { title: 'Restaurants', lessons: ['Reading a Menu', 'Ordering Food', 'Special Requests', 'Paying the Bill'] },
      { title: 'Services & Complaints', lessons: ['At the Post Office', 'At the Bank', 'Returning a Product', 'Making a Complaint'] },
    ],
  },
  {
    title: 'Culture & Festivals',
    description: 'Khám phá văn hóa, lễ hội, phong tục và giải trí bằng tiếng Anh A2.',
    targetLevel: 'elementary', xpReward: 15,
    units: [
      { title: 'Celebrations', lessons: ['Birthdays', 'New Year Celebrations', 'Weddings', 'Public Holidays'] },
      { title: 'Customs', lessons: ['Greetings Around the World', 'Table Manners', 'Gift Giving', 'Visiting Someone'] },
      { title: 'Stories & Entertainment', lessons: ['Movies and Genres', 'Music and Concerts', 'Books and Stories', 'Local Festivals'] },
    ],
  },
  {
    title: 'TOEIC Foundation',
    description: 'Từ vựng và kỹ năng B1 cho các tình huống thường gặp trong bài thi TOEIC.',
    targetLevel: 'intermediate', xpReward: 20,
    units: [
      { title: 'Office Communication', lessons: ['Office Roles and Departments', 'Schedules and Appointments', 'Emails and Memos', 'Meetings and Agendas'] },
      { title: 'Business Travel', lessons: ['Flights and Reservations', 'Hotels and Conferences', 'Orders and Deliveries', 'Banking and Payments'] },
      { title: 'Notices & Reading', lessons: ['Notices and Announcements', 'Forms and Applications', 'Reading for Detail', 'Grammar in TOEIC Context'] },
    ],
  },
  {
    title: 'Workplace English',
    description: 'Tiếng Anh B1 cho công việc, giao tiếp nội bộ, dự án và khách hàng.',
    targetLevel: 'intermediate', xpReward: 20,
    units: [
      { title: 'Roles & Schedules', lessons: ['Teams and Responsibilities', 'Work Schedules', 'Priorities and Deadlines', 'Office Facilities'] },
      { title: 'Emails & Meetings', lessons: ['Professional Emails', 'Telephone Calls', 'Joining a Meeting', 'Giving an Update'] },
      { title: 'Projects & Customers', lessons: ['Project Planning', 'Tracking Progress', 'Customer Requests', 'Handling Feedback'] },
    ],
  },
  {
    title: 'Travel & Hospitality',
    description: 'Giao tiếp B1 chuyên sâu cho du lịch, khách sạn và xử lý sự cố hành trình.',
    targetLevel: 'intermediate', xpReward: 20,
    units: [
      { title: 'Trip Planning', lessons: ['Comparing Destinations', 'Building an Itinerary', 'Travel Insurance', 'Budgeting a Trip'] },
      { title: 'Hotels & Tours', lessons: ['Hotel Services', 'Tour Operations', 'Recommending Attractions', 'Hospitality Standards'] },
      { title: 'Travel Problems', lessons: ['Delayed Transport', 'Lost Property', 'Medical Help Abroad', 'Changing Reservations'] },
    ],
  },
  {
    title: 'Grammar in Context',
    description: 'Ngữ pháp B1 qua hội thoại, công việc, trải nghiệm và tình huống thực tế.',
    targetLevel: 'intermediate', xpReward: 20,
    units: [
      { title: 'Past & Present Perfect', lessons: ['Past Experiences', 'Recent Events', 'For and Since', 'Past Simple or Present Perfect'] },
      { title: 'Modals & Conditionals', lessons: ['Advice and Obligation', 'Possibility and Certainty', 'First Conditional', 'Second Conditional'] },
      { title: 'Passive & Relative Clauses', lessons: ['The Passive Voice', 'Processes and Products', 'Defining Relative Clauses', 'Adding Extra Information'] },
    ],
  },
  {
    title: 'Business English',
    description: 'Tiếng Anh B2 cho giao tiếp chuyên nghiệp, đàm phán và hoạch định chiến lược.',
    targetLevel: 'advanced', xpReward: 25,
    units: [
      { title: 'Formal Communication', lessons: ['Formal Emails', 'Reports and Proposals', 'Presentations', 'Executive Summaries'] },
      { title: 'Meetings & Negotiation', lessons: ['Facilitating Meetings', 'Building an Argument', 'Negotiating Terms', 'Resolving Disagreement'] },
      { title: 'Performance & Strategy', lessons: ['Financial Performance', 'Market Trends', 'Strategic Planning', 'Business Decisions'] },
    ],
  },
  {
    title: 'IELTS Communication',
    description: 'Phát triển vốn từ và diễn đạt B2 cho phần Speaking và Writing của IELTS.',
    targetLevel: 'advanced', xpReward: 25,
    units: [
      { title: 'Speaking Skills', lessons: ['Personal Topics', 'Describing Experiences', 'Developing Long Answers', 'Discussing Abstract Ideas'] },
      { title: 'Describing Information', lessons: ['Trends and Change', 'Comparing Data', 'Processes and Stages', 'Maps and Locations'] },
      { title: 'Academic Discussion', lessons: ['Stating an Opinion', 'Advantages and Disadvantages', 'Causes and Solutions', 'Evaluating Evidence'] },
    ],
  },
  {
    title: 'Academic English',
    description: 'Kỹ năng B2 cho bài giảng, nghiên cứu, bằng chứng và thuyết trình học thuật.',
    targetLevel: 'advanced', xpReward: 25,
    units: [
      { title: 'Lectures & Notes', lessons: ['Following a Lecture', 'Taking Effective Notes', 'Recognizing Signposts', 'Summarizing Ideas'] },
      { title: 'Research & Evidence', lessons: ['Research Questions', 'Sources and Citations', 'Interpreting Evidence', 'Academic Integrity'] },
      { title: 'Presentations & Critical Response', lessons: ['Structuring a Presentation', 'Explaining Complex Ideas', 'Responding to Questions', 'Critical Evaluation'] },
    ],
  },
  {
    title: 'Culture, News & Media',
    description: 'Tiếng Anh B2 để phân tích tin tức, truyền thông, xã hội và giao tiếp liên văn hóa.',
    targetLevel: 'advanced', xpReward: 25,
    units: [
      { title: 'News & Journalism', lessons: ['News Reports', 'Headlines and Framing', 'Interviews and Sources', 'Fact and Opinion'] },
      { title: 'Society & Media', lessons: ['Social Media', 'Advertising and Influence', 'Public Debate', 'Digital Citizenship'] },
      { title: 'Cross-cultural Debate', lessons: ['Cultural Identity', 'Stereotypes and Bias', 'Global Perspectives', 'Respectful Disagreement'] },
    ],
  },
];
