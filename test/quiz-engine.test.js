import assert from 'node:assert/strict';
import test from 'node:test';
import { QuizEngine } from '../js/quiz-engine.js';

const questions = {
  1: { question_en: 'Question one', question_np: '', options_en: ['A', 'B', 'C', 'D'], options_np: [], answer: 0 },
  2: { question_en: 'Question two', question_np: '', options_en: ['A', 'B', 'C', 'D'], options_np: [], answer: 1 },
  3: { question_en: 'Question three', question_np: '', options_en: ['A', 'B', 'C', 'D'], options_np: [], answer: 2 },
  4: { question_en: 'Question four', question_np: '', options_en: ['A', 'B', 'C', 'D'], options_np: [], answer: 3 },
  5: { question_en: 'Question five', question_np: '', options_en: ['A', 'B', 'C', 'D'], options_np: [], answer: 0 },
};

const config = {
  sections: [
    { id: 'first', questionRange: [1, 3], examCount: 2 },
    { id: 'second', questionRange: [4, 5], examCount: 1 },
  ],
  passPercent: 50,
  timeLimitMinutes: null,
};

test('selects configured counts from each section without duplicates', () => {
  const quiz = new QuizEngine(questions, config, { random: () => 0 });
  assert.equal(quiz.totalQuestions, 3);
  assert.equal(new Set(quiz.selectedQuestions.map(question => question.number)).size, 3);
  assert.equal(quiz.selectedQuestions.filter(question => question.number <= 3).length, 2);
  assert.equal(quiz.selectedQuestions.filter(question => question.number >= 4).length, 1);
});

test('accepts a single-language question set and no timer', () => {
  const quiz = new QuizEngine(questions, config, { random: () => 0.99 });
  assert.equal(quiz.getTimeLeft(), null);
  assert.equal(quiz.getCurrent().question.en, 'Question one');
  assert.equal(quiz.getCurrent().question.np, '');
});

test('allows changing answers until submission and reports the final selections', () => {
  const quiz = new QuizEngine(questions, config, { random: () => 0 });
  const firstQuestion = quiz.getCurrent();
  const firstWrongAnswer = (firstQuestion.answer + 1) % 4;
  quiz.answer(firstWrongAnswer);
  assert.equal(quiz.getCurrent().userAnswer, firstWrongAnswer);
  quiz.answer(firstQuestion.answer);
  assert.equal(quiz.getCurrent().userAnswer, firstQuestion.answer);

  quiz.next();
  const secondQuestion = quiz.getCurrent();
  quiz.answer((secondQuestion.answer + 1) % 4);
  quiz.next();
  quiz.prev();
  quiz.answer(secondQuestion.answer);
  quiz.next();
  quiz.submit();
  quiz.answer((quiz.getCurrent().answer + 1) % 4);

  const result = quiz.getResults();
  assert.equal(result.correct, 2);
  assert.equal(result.incorrect, 0);
  assert.equal(result.unanswered, 1);
  assert.equal(result.details[0].userAnswer, firstQuestion.answer);
  assert.equal(result.details[1].userAnswer, secondQuestion.answer);
  assert.equal(result.details[1].correct, true);
  assert.equal(result.details[2].userAnswer, null);
  assert.equal(result.passed, true);
});

test('supports an optional countdown and reports invalid answer indexes', () => {
  let now = 0;
  const timedQuiz = new QuizEngine(questions, { ...config, timeLimitMinutes: 1 }, {
    random: () => 0,
    now: () => now,
  });
  assert.equal(timedQuiz.getTimeLeft(), 60);
  now = 31_000;
  assert.equal(timedQuiz.getTimeLeft(), 29);
  assert.throws(() => timedQuiz.answer(4), RangeError);
});

test('preserves image metadata for the question and its result review', () => {
  const image = {
    src: 'data/driving-license/ak/images/q1.png',
    alt: {
      en: 'A blue square sign with a white letter P',
      np: 'सेतो P भएको निलो वर्गाकार चिन्ह',
    },
    width: 120,
    height: 120,
  };
  const quiz = new QuizEngine({
    1: { ...questions[1], image },
  }, {
    sections: [{ id: 'only', questionRange: [1, 1], examCount: 1 }],
  });

  assert.deepEqual(quiz.getCurrent().image, image);
  quiz.submit();
  assert.deepEqual(quiz.getResults().details[0].question.image, image);
});

test('rejects overlapping or insufficient configured sections', () => {
  assert.throws(() => new QuizEngine(questions, {
    sections: [
      { id: 'first', questionRange: [1, 4], examCount: 1 },
      { id: 'second', questionRange: [4, 5], examCount: 1 },
    ],
  }), /exactly one configured section/);

  assert.throws(() => new QuizEngine({
    1: questions[1],
    2: questions[2],
    3: questions[3],
  }, {
    sections: [{ id: 'first', questionRange: [1, 3], examCount: 4 }],
  }), /only has 3/);
});

test('restores a saved attempt and rejects one that is out of date or out of time', () => {
  let now = 0;
  const options = { random: () => 0, now: () => now };
  const timed = { ...config, timeLimitMinutes: 1 };
  const first = new QuizEngine(questions, timed, options);
  first.goTo(2);
  first.answer(1);
  const saved = JSON.parse(JSON.stringify(first.snapshot()));

  now = 20_000;
  const restored = QuizEngine.restore(questions, timed, saved, { now: () => now });
  assert.deepEqual(restored.snapshot(), saved);
  assert.equal(restored.getTimeLeft(), 40);

  assert.equal(QuizEngine.restore(questions, timed, { ...saved, numbers: [1, 2, 99] }, options), null);
  assert.equal(QuizEngine.restore(questions, timed, null, options), null);
  now = 61_000;
  assert.equal(QuizEngine.restore(questions, timed, saved, { now: () => now }), null);
});
