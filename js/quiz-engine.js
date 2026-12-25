export class QuizEngine {
  constructor(questions, config, { random = Math.random, now = Date.now } = {}) {
    if (!questions || typeof questions !== 'object' || Array.isArray(questions)) {
      throw new TypeError('Question data must be an object keyed by question number.');
    }
    if (!Array.isArray(config.sections) || config.sections.length === 0) {
      throw new TypeError('Quiz configuration must include sections.');
    }

    this.config = config;
    this.sections = config.sections;
    this.random = random;
    this.now = now;
    this.timeLimitMinutes = config.timeLimitMinutes ?? null;
    if (this.timeLimitMinutes !== null && (!Number.isFinite(this.timeLimitMinutes) || this.timeLimitMinutes <= 0)) {
      throw new RangeError('Quiz time limit must be a positive number of minutes or null.');
    }
    this.passPercent = config.passPercent ?? 60;
    if (!Number.isFinite(this.passPercent) || this.passPercent < 0 || this.passPercent > 100) {
      throw new RangeError('Passing percentage must be between 0 and 100.');
    }

    this.questionPool = this.buildPool(questions);
    this.selectedQuestions = this.selectQuestions();
    this.totalQuestions = this.selectedQuestions.length;

    this.currentIndex = 0;
    this.answers = new Array(this.totalQuestions).fill(null);
    this.startTime = this.now();
    this.endTime = null;
    this.submitted = false;

    this.onUpdate = null;
    this.onComplete = null;
  }

  buildPool(questions) {
    const pool = Object.fromEntries(this.sections.map(section => [section.id, []]));
    for (const [questionNumber, rawQuestion] of Object.entries(questions)) {
      const number = Number(questionNumber);
      if (!Number.isInteger(number) || number < 1) {
        throw new TypeError(`Invalid question number: ${questionNumber}`);
      }

      const matchingSections = this.sections.filter(section => {
        if (rawQuestion.sectionId) return rawQuestion.sectionId === section.id;
        const [start, end] = section.questionRange || [];
        return Number.isInteger(start) && Number.isInteger(end) && number >= start && number <= end;
      });
      if (matchingSections.length !== 1) {
        throw new Error(`Question ${questionNumber} must belong to exactly one configured section.`);
      }

      const question = this.normalizeQuestion(number, rawQuestion);
      pool[matchingSections[0].id].push(question);
    }

    for (const section of this.sections) {
      pool[section.id].sort((a, b) => a.number - b.number);
    }
    return pool;
  }

  normalizeQuestion(number, rawQuestion) {
    const question = {
      en: rawQuestion.question_en || '',
      np: rawQuestion.question_np || '',
    };
    const image = rawQuestion.image
      ? {
        src: rawQuestion.image.src,
        alt: {
          en: rawQuestion.image.alt?.en || '',
          np: rawQuestion.image.alt?.np || '',
        },
        width: rawQuestion.image.width,
        height: rawQuestion.image.height,
      }
      : null;
    const englishOptions = rawQuestion.options_en || [];
    const nepaliOptions = rawQuestion.options_np || [];
    const optionCount = Math.max(englishOptions.length, nepaliOptions.length);
    const options = Array.from({ length: optionCount }, (_, index) => ({
      en: englishOptions[index] || '',
      np: nepaliOptions[index] || '',
    }));
    const answer = Number(rawQuestion.answer);

    if ((!question.en && !question.np) || optionCount < 2) {
      throw new Error(`Question ${number} is missing question text or answer options.`);
    }
    if (!Number.isInteger(answer) || answer < 0 || answer >= optionCount) {
      throw new Error(`Question ${number} has an invalid answer index.`);
    }
    if (image && (!image.src || !image.alt.en || !image.alt.np
        || !Number.isInteger(image.width) || !Number.isInteger(image.height))) {
      throw new Error(`Question ${number} has invalid image metadata.`);
    }

    return { number, question, options, answer, image };
  }

  selectQuestions() {
    const selected = [];
    for (const section of this.sections) {
      const available = this.questionPool[section.id];
      const count = section.examCount;
      if (!Number.isInteger(count) || count < 0) {
        throw new RangeError(`Section ${section.id} has an invalid exam question count.`);
      }
      if (available.length < count) {
        throw new Error(`Section ${section.id} needs ${count} questions but only has ${available.length}.`);
      }
      selected.push(...this.shuffle(available).slice(0, count));
    }
    return this.shuffle(selected);
  }

  shuffle(items) {
    const shuffled = [...items];
    for (let index = shuffled.length - 1; index > 0; index--) {
      const target = Math.floor(this.random() * (index + 1));
      [shuffled[index], shuffled[target]] = [shuffled[target], shuffled[index]];
    }
    return shuffled;
  }

  goTo(index) {
    if (!Number.isInteger(index) || index < 0 || index >= this.totalQuestions || index === this.currentIndex) return;
    this.currentIndex = index;
    this.notifyUpdate();
  }

  // What is needed to continue this attempt after a page reload.
  snapshot() {
    return {
      numbers: this.selectedQuestions.map(question => question.number),
      answers: [...this.answers],
      currentIndex: this.currentIndex,
      startTime: this.startTime,
    };
  }

  // Returns null when the saved attempt no longer fits the quiz or its time is over.
  static restore(questions, config, saved, options) {
    const engine = new QuizEngine(questions, config, options);
    const byNumber = new Map(Object.values(engine.questionPool).flat().map(question => [question.number, question]));
    const { numbers, answers, currentIndex, startTime } = saved ?? {};
    if (!Array.isArray(numbers) || !Array.isArray(answers) || !Number.isFinite(startTime)
        || numbers.length !== engine.totalQuestions || answers.length !== numbers.length
        || new Set(numbers).size !== numbers.length || !numbers.every(number => byNumber.has(number))) return null;
    const selected = numbers.map(number => byNumber.get(number));
    if (!answers.every((answer, i) => answer === null
        || (Number.isInteger(answer) && answer >= 0 && answer < selected[i].options.length))) return null;
    engine.selectedQuestions = selected;
    engine.answers = [...answers];
    engine.currentIndex = Number.isInteger(currentIndex) && currentIndex >= 0 && currentIndex < numbers.length ? currentIndex : 0;
    engine.startTime = startTime;
    return engine.getTimeLeft() === 0 ? null : engine;
  }

  getCurrent() {
    if (this.currentIndex >= this.totalQuestions) return null;
    const q = this.selectedQuestions[this.currentIndex];
    return {
      index: this.currentIndex,
      number: q.number,
      question: q.question,
      options: q.options,
      answer: q.answer,
      image: q.image,
      userAnswer: this.answers[this.currentIndex],
      isLast: this.currentIndex === this.totalQuestions - 1,
    };
  }

  answer(optionIdx) {
    if (this.submitted) return;
    if (!Number.isInteger(optionIdx) || optionIdx < 0 || optionIdx >= this.getCurrent().options.length) {
      throw new RangeError('Answer must identify an available option.');
    }
    this.answers[this.currentIndex] = optionIdx;
    this.notifyUpdate();
  }

  next() {
    if (this.currentIndex < this.totalQuestions - 1) {
      this.currentIndex++;
      this.notifyUpdate();
    }
  }

  prev() {
    if (this.currentIndex > 0) {
      this.currentIndex--;
      this.notifyUpdate();
    }
  }

  getTimeLeft() {
    if (this.timeLimitMinutes === null) return null;
    if (this.submitted) return 0;
    const elapsed = Math.floor((this.now() - this.startTime) / 1000);
    const remaining = this.timeLimitMinutes * 60 - elapsed;
    return Math.max(0, remaining);
  }

  submit() {
    if (this.submitted) return;
    this.submitted = true;
    this.endTime = this.now();
    if (this.onComplete) this.onComplete();
  }

  getResults() {
    let correct = 0, incorrect = 0, unanswered = 0;
    const details = [];

    this.selectedQuestions.forEach((q, i) => {
      const userAns = this.answers[i];
      const isCorrect = userAns === q.answer;
      if (userAns === null) unanswered++;
      else if (isCorrect) correct++;
      else incorrect++;
      details.push({
        question: { number: q.number, question: q.question, options: q.options, answer: q.answer, image: q.image },
        userAnswer: userAns,
        correct: isCorrect,
      });
    });

    const score = this.totalQuestions === 0 ? 0 : Math.round((correct / this.totalQuestions) * 100);
    return {
      score,
      passed: score >= this.passPercent,
      correct,
      incorrect,
      unanswered,
      total: this.totalQuestions,
      details,
    };
  }

  notifyUpdate() {
    if (this.onUpdate) this.onUpdate();
  }

  get answeredCount() {
    return this.answers.filter(a => a !== null).length;
  }
}