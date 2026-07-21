import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const cachePath = resolve('build/curriculum-review-cache.json');
const cache = JSON.parse(readFileSync(cachePath, 'utf8'));

const overrides = {
  '11-2-2': {
    title: 'Defining Relative Clauses',
    vocabulary: [
      {
        word: 'relative clause',
        meaning: 'mệnh đề quan hệ',
        pronunciation: '/ˈrelətɪv klɔːz/',
        exampleSentence: 'A relative clause gives more information about a noun.',
      },
      {
        word: 'antecedent',
        meaning: 'danh từ đứng trước mà đại từ quan hệ thay thế',
        pronunciation: '/ˌæntɪˈsiːdənt/',
        exampleSentence: 'In this sentence, "the employee" is the antecedent of "who".',
      },
      {
        word: 'defining clause',
        meaning: 'mệnh đề quan hệ xác định',
        pronunciation: '/dɪˈfaɪnɪŋ klɔːz/',
        exampleSentence: 'A defining clause identifies exactly which person or thing we mean.',
      },
      {
        word: 'relative pronoun',
        meaning: 'đại từ quan hệ',
        pronunciation: '/ˈrelətɪv ˈprəʊnaʊn/',
        exampleSentence: 'Choose the correct relative pronoun to join the two ideas.',
      },
      {
        word: 'who',
        meaning: 'người mà, người đã',
        pronunciation: '/huː/',
        exampleSentence: 'The woman who leads the team is an experienced engineer.',
      },
      {
        word: 'which',
        meaning: 'vật mà, điều mà',
        pronunciation: '/wɪtʃ/',
        exampleSentence: 'The report which contains the results is on my desk.',
      },
      {
        word: 'that',
        meaning: 'mà, người mà',
        pronunciation: '/ðæt/',
        exampleSentence: 'The software that we use was updated yesterday.',
      },
      {
        word: 'whose',
        meaning: 'có ... của người đó',
        pronunciation: '/huːz/',
        exampleSentence: 'We interviewed the candidate whose experience matched the role.',
      },
    ],
  },
  '14-1-3': {
    title: 'Academic Integrity',
    vocabulary: [
      {
        word: 'plagiarism',
        meaning: 'đạo văn',
        pronunciation: '/ˈpleɪdʒərɪzəm/',
        exampleSentence: 'Universities use clear policies to prevent plagiarism.',
      },
      {
        word: 'citation',
        meaning: 'trích dẫn nguồn',
        pronunciation: '/saɪˈteɪʃən/',
        exampleSentence: 'Every quotation in the essay needs an accurate citation.',
      },
      {
        word: 'fabrication',
        meaning: 'hành vi bịa đặt dữ liệu',
        pronunciation: '/ˌfæbrɪˈkeɪʃən/',
        exampleSentence: 'Fabrication of research data is a serious ethical violation.',
      },
      {
        word: 'falsification',
        meaning: 'hành vi làm sai lệch dữ liệu',
        pronunciation: '/ˌfɔːlsɪfɪˈkeɪʃən/',
        exampleSentence: 'The investigation found no evidence of data falsification.',
      },
      {
        word: 'peer review',
        meaning: 'quy trình bình duyệt',
        pronunciation: '/ˌpɪə rɪˈvjuː/',
        exampleSentence: 'Peer review helps researchers identify weaknesses before publication.',
      },
      {
        word: 'academic misconduct',
        meaning: 'hành vi sai phạm học thuật',
        pronunciation: '/ˌækədemɪk mɪsˈkɒndʌkt/',
        exampleSentence: 'Cheating in an examination is a form of academic misconduct.',
      },
      {
        word: 'conflict of interest',
        meaning: 'xung đột lợi ích',
        pronunciation: '/ˌkɒnflɪkt əv ˈɪntrəst/',
        exampleSentence: 'Authors must disclose any conflict of interest to the journal.',
      },
      {
        word: 'intellectual property',
        meaning: 'sở hữu trí tuệ',
        pronunciation: '/ˌɪntəlektʃuəl ˈprɒpəti/',
        exampleSentence: 'Copyright law protects intellectual property created by researchers.',
      },
    ],
  },
  '14-2-0': {
    title: 'Structuring a Presentation',
    vocabulary: [
      {
        word: 'introduction',
        meaning: 'phần mở đầu',
        pronunciation: '/ˌɪntrəˈdʌkʃən/',
        exampleSentence: 'The introduction explains the purpose of the presentation.',
      },
      {
        word: 'thesis statement',
        meaning: 'câu nêu luận điểm chính',
        pronunciation: '/ˈθiːsɪs ˈsteɪtmənt/',
        exampleSentence: 'A concise thesis statement gives the audience a clear direction.',
      },
      {
        word: 'body',
        meaning: 'phần nội dung chính',
        pronunciation: '/ˈbɒdi/',
        exampleSentence: 'The body of the presentation develops three supporting arguments.',
      },
      {
        word: 'transition',
        meaning: 'câu chuyển ý',
        pronunciation: '/trænˈzɪʃən/',
        exampleSentence: 'Use a smooth transition before moving to the next section.',
      },
      {
        word: 'conclusion',
        meaning: 'phần kết luận',
        pronunciation: '/kənˈkluːʒən/',
        exampleSentence: 'The conclusion summarizes the findings and their significance.',
      },
      {
        word: 'call to action',
        meaning: 'lời kêu gọi hành động',
        pronunciation: '/ˌkɔːl tə ˈækʃən/',
        exampleSentence: 'The speaker ended with a call to action for local leaders.',
      },
      {
        word: 'visual aid',
        meaning: 'phương tiện hỗ trợ trực quan',
        pronunciation: '/ˌvɪʒuəl ˈeɪd/',
        exampleSentence: 'A simple chart can be an effective visual aid.',
      },
      {
        word: 'Q&A session',
        meaning: 'phần hỏi đáp',
        pronunciation: '/ˌkjuː ən ˈeɪ ˌseʃən/',
        exampleSentence: 'The Q&A session allowed the audience to clarify key points.',
      },
    ],
  },
  '15-0-2': {
    title: 'Interviews and Sources',
    vocabulary: [
      {
        word: 'interview',
        meaning: 'cuộc phỏng vấn',
        pronunciation: '/ˈɪntəvjuː/',
        exampleSentence: 'The journalist conducted a detailed interview with the scientist.',
      },
      {
        word: 'source',
        meaning: 'nguồn tin',
        pronunciation: '/sɔːs/',
        exampleSentence: 'The editor asked the reporter to confirm the source of the claim.',
      },
      {
        word: 'quotation',
        meaning: 'lời trích dẫn',
        pronunciation: '/kwəʊˈteɪʃən/',
        exampleSentence: 'The article includes a direct quotation from the witness.',
      },
      {
        word: 'exclusive',
        meaning: 'tin hoặc cuộc phỏng vấn độc quyền',
        pronunciation: '/ɪkˈskluːsɪv/',
        exampleSentence: 'The channel broadcast an exclusive interview with the minister.',
      },
      {
        word: 'off the record',
        meaning: 'không được trích dẫn hoặc công bố',
        pronunciation: '/ˌɒf ðə ˈrekɔːd/',
        exampleSentence: 'The official shared the information off the record.',
      },
      {
        word: 'background information',
        meaning: 'thông tin bối cảnh',
        pronunciation: '/ˌbækɡraʊnd ˌɪnfəˈmeɪʃən/',
        exampleSentence: 'Background information helps readers understand the dispute.',
      },
      {
        word: 'scoop',
        meaning: 'tin độc quyền được đưa trước',
        pronunciation: '/skuːp/',
        exampleSentence: 'The local reporter secured a scoop about the policy change.',
      },
      {
        word: 'verifiable',
        meaning: 'có thể kiểm chứng',
        pronunciation: '/ˈverɪfaɪəbl/',
        exampleSentence: 'A responsible report should rely on verifiable evidence.',
      },
    ],
  },
  '15-0-3': {
    title: 'Fact and Opinion',
    vocabulary: [
      {
        word: 'fact',
        meaning: 'sự thật có thể kiểm chứng',
        pronunciation: '/fækt/',
        exampleSentence: 'The date of the election is a fact that anyone can verify.',
      },
      {
        word: 'opinion',
        meaning: 'ý kiến hoặc quan điểm cá nhân',
        pronunciation: '/əˈpɪnjən/',
        exampleSentence: 'The final paragraph expresses the writer\'s opinion.',
      },
      {
        word: 'bias',
        meaning: 'sự thiên kiến',
        pronunciation: '/ˈbaɪəs/',
        exampleSentence: 'Editors should check whether personal bias affects a report.',
      },
      {
        word: 'objectivity',
        meaning: 'tính khách quan',
        pronunciation: '/ˌɒbdʒekˈtɪvəti/',
        exampleSentence: 'Objectivity requires journalists to consider evidence from all sides.',
      },
      {
        word: 'credibility',
        meaning: 'độ tin cậy',
        pronunciation: '/ˌkredəˈbɪləti/',
        exampleSentence: 'Publishing corrections can help a newspaper protect its credibility.',
      },
      {
        word: 'reliable source',
        meaning: 'nguồn tin đáng tin cậy',
        pronunciation: '/rɪˌlaɪəbl ˈsɔːs/',
        exampleSentence: 'A reliable source provides evidence that can be checked independently.',
      },
      {
        word: 'misinformation',
        meaning: 'thông tin sai lệch',
        pronunciation: '/ˌmɪsɪnfəˈmeɪʃən/',
        exampleSentence: 'Misinformation can spread quickly through social media.',
      },
      {
        word: 'investigative journalism',
        meaning: 'báo chí điều tra',
        pronunciation: '/ɪnˌvestɪɡətɪv ˈdʒɜːnəlɪzəm/',
        exampleSentence: 'Investigative journalism exposed the misuse of public funds.',
      },
    ],
  },
  '15-1-0': {
    title: 'Social Media',
    vocabulary: [
      {
        word: 'hashtag',
        meaning: 'thẻ chủ đề bắt đầu bằng dấu thăng',
        pronunciation: '/ˈhæʃtæɡ/',
        exampleSentence: 'The campaign created a memorable hashtag for its posts.',
      },
      {
        word: 'influencer',
        meaning: 'người có sức ảnh hưởng trên mạng xã hội',
        pronunciation: '/ˈɪnfluənsə/',
        exampleSentence: 'The influencer clearly identified the sponsored content.',
      },
      {
        word: 'algorithm',
        meaning: 'thuật toán',
        pronunciation: '/ˈælɡərɪðəm/',
        exampleSentence: 'The platform uses an algorithm to recommend new videos.',
      },
      {
        word: 'engagement',
        meaning: 'mức độ tương tác với nội dung',
        pronunciation: '/ɪnˈɡeɪdʒmənt/',
        exampleSentence: 'Questions at the end of a post can increase engagement.',
      },
      {
        word: 'viral',
        meaning: 'lan truyền rộng rãi trên mạng',
        pronunciation: '/ˈvaɪrəl/',
        exampleSentence: 'The short educational video went viral overnight.',
      },
      {
        word: 'content moderation',
        meaning: 'hoạt động kiểm duyệt nội dung',
        pronunciation: '/ˈkɒntent ˌmɒdəˈreɪʃən/',
        exampleSentence: 'Content moderation removes posts that violate community rules.',
      },
      {
        word: 'filter',
        meaning: 'bộ lọc hình ảnh hoặc nội dung',
        pronunciation: '/ˈfɪltə/',
        exampleSentence: 'She used a filter to adjust the colors in the photograph.',
      },
      {
        word: 'follower',
        meaning: 'người theo dõi một tài khoản',
        pronunciation: '/ˈfɒləʊə/',
        exampleSentence: 'Each follower receives an alert when the creator posts.',
      },
    ],
  },
  '15-1-2': {
    title: 'Public Debate',
    vocabulary: [
      {
        word: 'controversy',
        meaning: 'cuộc tranh cãi gây nhiều ý kiến trái chiều',
        pronunciation: '/ˈkɒntrəvɜːsi/',
        exampleSentence: 'The proposal caused controversy among local residents.',
      },
      {
        word: 'standpoint',
        meaning: 'lập trường hoặc quan điểm',
        pronunciation: '/ˈstændpɔɪnt/',
        exampleSentence: 'Each speaker explained the issue from a different standpoint.',
      },
      {
        word: 'censorship',
        meaning: 'sự kiểm duyệt thông tin',
        pronunciation: '/ˈsensəʃɪp/',
        exampleSentence: 'The panel discussed whether censorship can ever be justified.',
      },
      {
        word: 'bias',
        meaning: 'sự thiên kiến',
        pronunciation: '/ˈbaɪəs/',
        exampleSentence: 'A moderator should avoid showing bias toward either side.',
      },
      {
        word: 'persuasion',
        meaning: 'sự thuyết phục',
        pronunciation: '/pəˈsweɪʒən/',
        exampleSentence: 'Effective persuasion combines evidence with clear reasoning.',
      },
      {
        word: 'propaganda',
        meaning: 'thông tin tuyên truyền có chủ đích',
        pronunciation: '/ˌprɒpəˈɡændə/',
        exampleSentence: 'The documentary examines how propaganda shapes public opinion.',
      },
      {
        word: 'lobby',
        meaning: 'vận động người có quyền ra quyết định',
        pronunciation: '/ˈlɒbi/',
        exampleSentence: 'Community groups lobby lawmakers to improve public transport.',
      },
      {
        word: 'consensus',
        meaning: 'sự đồng thuận chung',
        pronunciation: '/kənˈsensəs/',
        exampleSentence: 'After a long discussion, the committee reached a consensus.',
      },
    ],
  },
  '15-1-3': {
    title: 'Digital Citizenship',
    vocabulary: [
      {
        word: 'cyberbullying',
        meaning: 'hành vi bắt nạt qua mạng',
        pronunciation: '/ˈsaɪbəbʊliɪŋ/',
        exampleSentence: 'Schools teach students how to report cyberbullying safely.',
      },
      {
        word: 'data privacy',
        meaning: 'quyền riêng tư dữ liệu',
        pronunciation: '/ˌdeɪtə ˈprɪvəsi/',
        exampleSentence: 'Strong passwords are one part of protecting data privacy.',
      },
      {
        word: 'digital footprint',
        meaning: 'dấu vết kỹ thuật số',
        pronunciation: '/ˌdɪdʒɪtl ˈfʊtprɪnt/',
        exampleSentence: 'Old public posts remain part of a person\'s digital footprint.',
      },
      {
        word: 'information overload',
        meaning: 'tình trạng quá tải thông tin',
        pronunciation: '/ˌɪnfəmeɪʃən ˈəʊvələʊd/',
        exampleSentence: 'Turning off unnecessary alerts can reduce information overload.',
      },
      {
        word: 'netiquette',
        meaning: 'phép lịch sự khi giao tiếp trên mạng',
        pronunciation: '/ˈnetɪket/',
        exampleSentence: 'Good netiquette includes respecting other people in online discussions.',
      },
      {
        word: 'online reputation',
        meaning: 'danh tiếng trên môi trường trực tuyến',
        pronunciation: '/ˌɒnlaɪn ˌrepjəˈteɪʃən/',
        exampleSentence: 'Professional behavior helps protect your online reputation.',
      },
      {
        word: 'media literacy',
        meaning: 'năng lực hiểu và đánh giá truyền thông',
        pronunciation: '/ˈmiːdiə ˌlɪtərəsi/',
        exampleSentence: 'Media literacy helps users recognize manipulated content.',
      },
      {
        word: 'virtual community',
        meaning: 'cộng đồng trực tuyến',
        pronunciation: '/ˌvɜːtʃuəl kəˈmjuːnəti/',
        exampleSentence: 'The virtual community connects learners from many countries.',
      },
    ],
  },
  '15-2-0': {
    title: 'Cultural Identity',
    vocabulary: [
      {
        word: 'heritage',
        meaning: 'di sản văn hóa',
        pronunciation: '/ˈherɪtɪdʒ/',
        exampleSentence: 'Traditional music is an important part of the region\'s heritage.',
      },
      {
        word: 'assimilation',
        meaning: 'quá trình hòa nhập vào một nền văn hóa khác',
        pronunciation: '/əˌsɪməˈleɪʃən/',
        exampleSentence: 'Assimilation may change how later generations use their heritage language.',
      },
      {
        word: 'diaspora',
        meaning: 'cộng đồng sống xa quê hương',
        pronunciation: '/daɪˈæspərə/',
        exampleSentence: 'The diaspora maintains strong connections through food and festivals.',
      },
      {
        word: 'cultural exchange',
        meaning: 'sự giao lưu văn hóa',
        pronunciation: '/ˌkʌltʃərəl ɪksˈtʃeɪndʒ/',
        exampleSentence: 'The student program encourages cultural exchange between the two cities.',
      },
      {
        word: 'multicultural',
        meaning: 'đa văn hóa',
        pronunciation: '/ˌmʌltiˈkʌltʃərəl/',
        exampleSentence: 'The neighborhood is known for its multicultural food market.',
      },
      {
        word: 'identity',
        meaning: 'bản sắc hoặc căn tính',
        pronunciation: '/aɪˈdentəti/',
        exampleSentence: 'Language can play a central role in cultural identity.',
      },
      {
        word: 'preservation',
        meaning: 'sự bảo tồn',
        pronunciation: '/ˌprezəˈveɪʃən/',
        exampleSentence: 'Local archives support the preservation of oral histories.',
      },
      {
        word: 'cultural appropriation',
        meaning: 'việc chiếm dụng yếu tố văn hóa thiếu tôn trọng',
        pronunciation: '/ˌkʌltʃərəl əˌprəʊpriˈeɪʃən/',
        exampleSentence: 'The discussion distinguished appreciation from cultural appropriation.',
      },
    ],
  },
  '15-2-1': {
    title: 'Stereotypes and Bias',
    vocabulary: [
      {
        word: 'stereotype',
        meaning: 'khuôn mẫu định kiến',
        pronunciation: '/ˈsteriətaɪp/',
        exampleSentence: 'The film challenges the stereotype that older people dislike technology.',
      },
      {
        word: 'bias',
        meaning: 'sự thiên kiến',
        pronunciation: '/ˈbaɪəs/',
        exampleSentence: 'Researchers reviewed the questions for possible cultural bias.',
      },
      {
        word: 'prejudice',
        meaning: 'định kiến tiêu cực',
        pronunciation: '/ˈpredʒədɪs/',
        exampleSentence: 'Education can help people question prejudice learned in childhood.',
      },
      {
        word: 'discrimination',
        meaning: 'sự phân biệt đối xử',
        pronunciation: '/dɪˌskrɪməˈneɪʃən/',
        exampleSentence: 'The law prohibits discrimination in recruitment.',
      },
      {
        word: 'cultural appropriation',
        meaning: 'việc chiếm dụng yếu tố văn hóa thiếu tôn trọng',
        pronunciation: '/ˌkʌltʃərəl əˌprəʊpriˈeɪʃən/',
        exampleSentence: 'Critics described the costume as cultural appropriation.',
      },
      {
        word: 'tokenism',
        meaning: 'sự đa dạng mang tính hình thức',
        pronunciation: '/ˈtəʊkənɪzəm/',
        exampleSentence: 'Real inclusion requires more than tokenism in leadership roles.',
      },
      {
        word: 'microaggression',
        meaning: 'lời nói hoặc hành vi xúc phạm tinh vi',
        pronunciation: '/ˌmaɪkrəʊəˈɡreʃən/',
        exampleSentence: 'The workshop explained how a repeated microaggression can cause harm.',
      },
      {
        word: 'unconscious bias',
        meaning: 'thiên kiến vô thức',
        pronunciation: '/ʌnˌkɒnʃəs ˈbaɪəs/',
        exampleSentence: 'Structured interviews can reduce unconscious bias in hiring.',
      },
    ],
  },
  '15-2-2': {
    title: 'Global Perspectives',
    vocabulary: [
      {
        word: 'cultural relativism',
        meaning: 'quan điểm đánh giá văn hóa trong bối cảnh riêng của nó',
        pronunciation: '/ˌkʌltʃərəl ˈrelətɪvɪzəm/',
        exampleSentence: 'Cultural relativism asks researchers to understand practices in context.',
      },
      {
        word: 'ethnocentrism',
        meaning: 'quan điểm coi văn hóa của mình là trung tâm hoặc ưu việt',
        pronunciation: '/ˌeθnəʊˈsentrɪzəm/',
        exampleSentence: 'Ethnocentrism can prevent meaningful cross-cultural dialogue.',
      },
      {
        word: 'globalization',
        meaning: 'quá trình toàn cầu hóa',
        pronunciation: '/ˌɡləʊbəlaɪˈzeɪʃən/',
        exampleSentence: 'Globalization has connected producers with customers across continents.',
      },
      {
        word: 'multiculturalism',
        meaning: 'chủ trương hoặc thực trạng đa văn hóa',
        pronunciation: '/ˌmʌltiˈkʌltʃərəlɪzəm/',
        exampleSentence: 'The policy supports multiculturalism through bilingual public services.',
      },
      {
        word: 'xenophobia',
        meaning: 'tâm lý bài ngoại',
        pronunciation: '/ˌzenəˈfəʊbiə/',
        exampleSentence: 'Community leaders spoke against xenophobia and social exclusion.',
      },
      {
        word: 'interdependence',
        meaning: 'sự phụ thuộc lẫn nhau',
        pronunciation: '/ˌɪntədɪˈpendəns/',
        exampleSentence: 'The supply crisis revealed the interdependence of national economies.',
      },
      {
        word: 'diaspora',
        meaning: 'cộng đồng sống xa quê hương',
        pronunciation: '/daɪˈæspərə/',
        exampleSentence: 'The diaspora contributes ideas and investment to its country of origin.',
      },
      {
        word: 'pluralism',
        meaning: 'tính đa nguyên',
        pronunciation: '/ˈplʊərəlɪzəm/',
        exampleSentence: 'Pluralism allows different beliefs to coexist in one society.',
      },
    ],
  },
  '15-2-3': {
    title: 'Respectful Disagreement',
    vocabulary: [
      {
        word: 'disagreement',
        meaning: 'sự bất đồng',
        pronunciation: '/ˌdɪsəˈɡriːmənt/',
        exampleSentence: 'A disagreement does not have to damage a professional relationship.',
      },
      {
        word: 'tolerance',
        meaning: 'sự khoan dung',
        pronunciation: '/ˈtɒlərəns/',
        exampleSentence: 'Tolerance allows people with different views to work together.',
      },
      {
        word: 'common ground',
        meaning: 'điểm chung',
        pronunciation: '/ˌkɒmən ˈɡraʊnd/',
        exampleSentence: 'Both speakers found common ground on the need for safer streets.',
      },
      {
        word: 'compromise',
        meaning: 'sự thỏa hiệp',
        pronunciation: '/ˈkɒmprəmaɪz/',
        exampleSentence: 'A fair compromise addressed the main concern of each side.',
      },
      {
        word: 'cultural sensitivity',
        meaning: 'sự nhạy cảm và tôn trọng khác biệt văn hóa',
        pronunciation: '/ˌkʌltʃərəl ˌsensəˈtɪvəti/',
        exampleSentence: 'Cultural sensitivity is essential when discussing religious customs.',
      },
      {
        word: 'diplomacy',
        meaning: 'sự khéo léo trong giao tiếp và thương lượng',
        pronunciation: '/dɪˈpləʊməsi/',
        exampleSentence: 'She used diplomacy to calm the tense discussion.',
      },
      {
        word: 'empathize',
        meaning: 'đồng cảm',
        pronunciation: '/ˈempəθaɪz/',
        exampleSentence: 'Try to empathize with people whose experiences differ from yours.',
      },
      {
        word: 'constructive criticism',
        meaning: 'lời góp ý mang tính xây dựng',
        pronunciation: '/kənˌstrʌktɪv ˈkrɪtɪsɪzəm/',
        exampleSentence: 'Constructive criticism focuses on improvement rather than blame.',
      },
    ],
  },
};

Object.assign(cache, overrides);
cache['0-1-3'].vocabulary[4].meaning = 'lịch trình; thời gian biểu';
cache['12-0-0'].vocabulary[1].meaning = 'lời chào đầu thư';
cache['12-0-0'].vocabulary[2].meaning = 'gửi bản sao email cho người khác';
cache['12-0-0'].vocabulary[4].meaning = 'lời chào cuối thư';
writeFileSync(cachePath, JSON.stringify(cache, null, 2), 'utf8');
console.log(`Applied ${Object.keys(overrides).length} manually reviewed lesson overrides and four text repairs.`);
