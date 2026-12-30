import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import test from 'node:test';

const questions = JSON.parse(await readFile(
  new URL('../data/driving-license/ak/questions.json', import.meta.url),
  'utf8',
));
const categoryBQuestions = JSON.parse(await readFile(
  new URL('../data/driving-license/b/questions.json', import.meta.url),
  'utf8',
));
const quizRegistry = JSON.parse(await readFile(
  new URL('../data/quizzes.json', import.meta.url),
  'utf8',
));

test('all 500 questions have complete bilingual text and valid answer keys', () => {
  assert.equal(Object.keys(questions).length, 500);

  for (let number = 1; number <= 500; number++) {
    const question = questions[number];
    assert.ok(question, `question ${number} exists`);
    assert.ok(question.question_en?.trim(), `question ${number} has English text`);
    assert.ok(question.question_np?.trim(), `question ${number} has Nepali text`);
    assert.equal(question.options_en?.length, 4, `question ${number} has four English options`);
    assert.equal(question.options_np?.length, 4, `question ${number} has four Nepali options`);
    assert.ok(question.options_en.every(option => option.trim()), `question ${number} English options are complete`);
    assert.ok(question.options_np.every(option => option.trim()), `question ${number} Nepali options are complete`);
    assert.ok(Number.isInteger(question.answer) && question.answer >= 0 && question.answer < 4,
      `question ${number} has a valid answer index`);
  }
});

test('question 9 identifies night and low visibility as the correct answer', () => {
  const question = questions[9];
  assert.equal(question.options_en[question.answer], 'Night and low visibility');
});

test('known OCR errors in visible Nepali questions and options are corrected', () => {
  assert.equal(questions[4].question_np, 'धेरै उकालोमा मोटरसाइकल चलाउँदा कुन गियरमा चलाउनुपर्दछ?');
  assert.deepEqual(questions[4].options_np, ['एक गियरमा', 'दुई गियरमा', 'तीन गियरमा', 'चार गियरमा']);
  assert.equal(questions[137].question_np, '‘A’ वर्गको सवारी चालक अनुमतिपत्रले कुन कुन सवारी साधन चलाउन पाइन्छ?');
  assert.equal(questions[139].options_np[3], 'मोटरसाइकल र मोपेड');
  assert.deepEqual(questions[269].options_np, ['कालो', 'रातो', 'हलुका निलो', 'गाढा हरियो']);
  assert.equal(questions[282].question_np, 'तलका मध्ये कुन सवारीले धुवाँ फाल्दैन?');
  assert.equal(questions[285].options_np[2], 'इन्जिनको कुनै पुर्जा बिग्रनु');
  assert.equal(questions[289].question_np, 'दुई पाङ्ग्रे सवारीमा अगाडिको ब्रेक केले नियन्त्रण गरिन्छ?');
  assert.equal(questions[292].question_np, 'डाइनामोले कुन प्रकारको विद्युत् उत्पादन गर्छ?');
  assert.deepEqual(questions[292].options_np, ['ए.सी.', 'डी.सी.', 'क र ख दुवै ठीक', 'कुनै पनि होइन']);
  assert.equal(questions[295].question_np, 'इन्जिन स्टार्ट गर्दा एक्सिलेटरलाई धेरै पटक बटार्यो भने के हुन्छ?');
  assert.equal(questions[376].question_np, 'गाडी रोकिसकेपछि यात्रुले के गर्दा बढी दुर्घटना हुन्छ?');
  assert.equal(questions[376].options_np[0], 'हतारमा ओर्लँदा');
  assert.equal(questions[378].question_np, 'सवारीमा खतराको बत्ती बालेर गुडिरहेको भए तलका मध्ये के भएको हुन सक्छ?');
  assert.equal(questions[389].question_np, 'सडकमा मोटरसाइकल बाङ्गो टिङ्गो चलाउँदा के हुन्छ?');
  assert.equal(questions[425].options_np[1], 'रिफ्रेस सेन्टर');
  assert.equal(questions[495].options_np[1], 'सडक सफाइ');
});

test('source-reviewed question text, options, and answer keys stay corrected', () => {
  assert.equal(questions[107].question_np, 'तपाईं आफ्नो मोटरसाइकल कसरी स्टार्ट गर्नुहुन्छ?');
  assert.equal(questions[119].options_np[1], 'सवारी चालक अनुमतिपत्र लिएको व्यक्ति');
  assert.equal(questions[120].options_np[0], 'क्लच');
  assert.equal(questions[122].options_np[0], 'ब्लुबुक');
  assert.equal(questions[123].question_np, 'ओभरटेक गर्न नहुने स्थान कुन हो?');
  assert.equal(questions[134].question_np, 'मोटरसाइकलको अधिकतम प्रतिघण्टा गति कति हो?');
  assert.deepEqual(questions[141].options_np, ['३ पटक', '४ पटक', '५ पटक', '१ पटक']);
  assert.match(questions[149].options_np[2], /नचलाउने$/);
  assert.equal(questions[197].question_np, 'सार्वजनिक यातायात आचार संहिता, २०६७ पालना गर्ने दायित्व कसको हो?');
  assert.equal(questions[207].question_np.includes('अन्मति'), false);
  assert.equal(questions[216].options_np[1], '३० अङ्क');
  assert.deepEqual(questions[235].options_np.slice(0, 3), [
    '५०० कि.मि. - १००० कि.मि./ १ महिना',
    '१००० कि.मि. - ४००० कि.मि./ २ महिना - ४ महिना',
    '५००० कि.मि. - १०००० कि.मि./ १ वर्ष',
  ]);
  assert.equal(questions[250].question_np, 'वर्कशपको कार्य तलकामध्ये कुन हो?');
  assert.equal(questions[251].question_np, 'डिपस्टिकको काम के हो?');
  assert.equal(questions[254].question_np, 'साधारणतया मोटरसाइकलको ह्यान्डब्रेक कुन चक्कामा लाग्दछ?');
  assert.equal(questions[286].answer, 2);
  assert.equal(questions[286].options_en[questions[286].answer], 'To control the speed and torque of the motor');
  assert.equal(questions[310].answer, 1);
  assert.equal(questions[310].options_en[questions[310].answer], 'To provide protection from excess current');
  assert.equal(questions[317].question_np, 'वातावरणमैत्री सवारी साधन कुन हो?');
  assert.equal(questions[337].options_np[3], 'ख र ग दुवै');
  assert.equal(questions[347].question_np, 'सडकलाई सुरक्षित बनाई दुर्घटना न्यूनीकरण गर्न जिम्मेवारी कसको हो?');
  assert.equal(questions[408].question_en, 'On which part of the road are lane-separating markings drawn?');
  assert.equal(questions[408].question_np, 'लेन छुट्याउने संकेत सडकको कुन भागमा कोरिएको हुन्छ?');
  assert.equal(questions[415].answer, 0);
  assert.equal(questions[384].question_np, 'बाक्लो बस्ती भएको इलाकामा प्रतिघण्टा कति कि.मि. भन्दा बढी गतिमा सवारी चलाउनु हुँदैन?');
  assert.equal(questions[432].options_np[1], 'विश्राम स्थल');
  assert.equal(questions[416].question_np, 'यस्तो ट्राफिक चिन्हले के जनाउँछ?');
  assert.equal(questions[416].options_np[1], 'आयताकार');
  assert.equal(questions[417].options_np[1], 'दुईतर्फी बाटो');
  assert.equal(questions[419].question_np, 'यस्तो ट्राफिक चिन्हले के जनाउँछ?');
  assert.equal(questions[450].options_np[0], 'कुनैतिर जानु');
  assert.equal(questions[471].options_np[1], 'खतरनाक उठेको बाटो');
  assert.equal(questions[476].options_np[1], 'टि-जक्सन');
});

test('illustrated questions have accessible local image assets with dimensions', async () => {
  const imageQuestions = Object.entries(questions)
    .filter(([, question]) => question.image);
  assert.equal(imageQuestions.length, 85);

  for (let number = 416; number <= 500; number++) {
    const image = questions[number]?.image;
    assert.ok(image, `question ${number} has a diagram`);
    assert.ok(image.src.startsWith('data/'), `question ${number} uses a local asset`);
    assert.ok(image.alt.en.trim(), `question ${number} has English alt text`);
    assert.ok(image.alt.np.trim(), `question ${number} has Nepali alt text`);
    assert.ok(Number.isInteger(image.width) && image.width > 0, `question ${number} has image width`);
    assert.ok(Number.isInteger(image.height) && image.height > 0, `question ${number} has image height`);
    await access(new URL(`../${image.src}`, import.meta.url));
  }
});

test('Category B source corrections preserve question order, translations, and answer keys', () => {
  assert.equal(Object.keys(categoryBQuestions).length, 500);
  assert.equal(categoryBQuestions[76].question_en, 'Why should gears be changed?');
  assert.deepEqual(categoryBQuestions[76].options_en, [
    'To increase speed',
    'To reduce speed',
    'To blow horn',
    'Both (a) and (b)',
  ]);
  assert.equal(categoryBQuestions[76].answer, 3);

  assert.equal(
    categoryBQuestions[409].question_en,
    'How many types of international traffic signs are there?',
  );
  assert.equal(
    categoryBQuestions[410].question_en,
    'On which part of the road are lane-separating markings drawn?',
  );
  assert.equal(
    categoryBQuestions[410].question_np,
    'लेन छुट्याउने संकेत सडकको कुन भागमा कोरिएको हुन्छ?',
  );
  assert.equal(categoryBQuestions[410].options_en[categoryBQuestions[410].answer], 'In the middle of the road');
  assert.equal(categoryBQuestions[410].options_np[categoryBQuestions[410].answer], 'सडकको बीचमा');

  assert.deepEqual(categoryBQuestions[273].options_en, [
    'Hand brake',
    'Foot brake',
    'Both (A) and (B)',
    'None of the above',
  ]);
  assert.equal(categoryBQuestions[273].options_np[categoryBQuestions[273].answer], 'क र ख दुवै');
  assert.equal(categoryBQuestions[137].question_np, 'बाक्लो बस्ती भएको इलाकामा सवारीको उच्चतम गति कति तोकिएको छ?');
  assert.equal(categoryBQuestions[169].options_en[categoryBQuestions[169].answer], '4 years');
  assert.equal(categoryBQuestions[169].options_np[categoryBQuestions[169].answer], '४ वर्ष');
  assert.equal(categoryBQuestions[379].options_en[categoryBQuestions[379].answer], 'No');
  assert.equal(categoryBQuestions[379].options_np[categoryBQuestions[379].answer], 'हुँदैन');
  assert.equal(categoryBQuestions[416].question_np, 'यस्तो ट्राफिक चिन्हले के जनाउँछ?');
  assert.ok(categoryBQuestions[416].image.src.endsWith('/q416.png'));
});

test('Category B pools match the source section ranges and exam weighting', () => {
  const categoryB = quizRegistry.quizzes[0].subcategories.find(quiz => quiz.id === 'b');
  assert.ok(categoryB);
  assert.deepEqual(categoryB.sections.map(section => section.questionRange), [
    [1, 130],
    [131, 220],
    [221, 300],
    [301, 330],
    [331, 390],
    [391, 500],
  ]);
  assert.deepEqual(categoryB.sections.map(section => section.pool), [130, 90, 80, 30, 60, 110]);
  assert.equal(categoryB.sections.reduce((sum, section) => sum + section.examCount, 0), 25);
});
