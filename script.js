// MUTAHARIK AI AGENT 


const defaultProfile = {
  name: " أحمد الغامدي ",
  location: "ثول",
  region: "مكه",
  grade: 9,
  mathLevel: 67,
  streak: 7,
  points: 240,
  badge: "المتعلم الصبور",
  learningStyle: "بصري + خطوة بخطوة",
  weakPoints: ["المعادلات", "الكسور"],
  strongPoints: ["الهندسة"],
  sessionHistory: [],
  lastTopic: "المعادلات من الدرجة الأولى",
  errorPatterns: {},
  responseTimes: [],
  lastActive: new Date().toISOString()
};

let student = { ...defaultProfile };
try {
  const saved = localStorage.getItem('mutaharik_student');
  if (saved) student = { ...defaultProfile, ...JSON.parse(saved) };
} catch(e) {}

const agent = {
  difficulty: 2,
  consecutiveCorrect: 0,
  consecutiveWrong: 0,
  currentTopic: student.lastTopic || "المعادلات من الدرجة الأولى",
  currentSubject: 'math',
  isThinking: false,
  questionStartTime: null,
  lastQuestion: null,
  lastAnswer: null,
  waitingForAnswer: false,
  lastAnswerType: 'number' // 'number' or 'text'
};

const localContexts = {
  بيشة: {
    examples: {
      math: "مزرعة في بيشة فيها 5 أشجار نخيل، كل شجرة تعطي س كيلو تمر، المجموع 40 كيلو. كم تعطي كل شجرة؟",
      science: "لماذا تنمو النخيل بشكل أفضل في تربة بيشة؟"
    }
  },
  عسير: {
    examples: {
      math: "خلية النحل تنتج 3 كيلو عسل شهرياً، كم تنتج 8 خلايا في 6 أشهر؟",
      science: "كيف تؤثر الرطوبة العالية في عسير على نمو النباتات؟"
    }
  }
};

// بنوك أسئلة لكل مادة
const subjectQuestions = {
  math: {
    1: [['س+3=7','4'],['2س=10','5'],['س-1=8','9']],
    2: [['3س-5=16','7'],['2س+6=20','7'],['4س=28','7']],
    3: [['2س+3=س+10','7'],['3س-6=2س+1','7'],['5س-10=2س+8','6']]
  },
  science: {
    questions: [
      { q: 'ما اسم العملية التي تصنع فيها النباتات غذاءها باستخدام ضوء الشمس؟', a: 'البناء الضوئي', hint: 'تبدأ بـ "البناء"' },
      { q: 'كم عدد كواكب المجموعة الشمسية؟', a: '8', hint: 'رقم بين 7 و 9' },
      { q: 'ما المادة التي تعطي النباتات لونها الأخضر؟', a: 'الكلوروفيل', hint: 'مادة خضراء في الأوراق' },
      { q: 'ما حالة الماء عند درجة حرارة 0 درجة؟', a: 'جليد', hint: 'تجمّد الماء' }
    ]
  },
  arabic: {
    questions: [
      { q: 'ما جمع كلمة "كتاب"؟', a: 'كتب', hint: 'تصريف الجمع' },
      { q: 'ما نوع الكلمة الملونة: "الطالبُ مجتهدٌ" — الطالبُ؟', a: 'مبتدأ', hint: 'أركان الجملة الاسمية' },
      { q: 'ما علامة رفع الاسم المفرد؟', a: 'الضمة', hint: 'حركات الإعراب' },
      { q: 'ما مضاد كلمة "قريب"؟', a: 'بعيد', hint: 'الأضداد' }
    ]
  },
  geo: {
    questions: [
      { q: 'ما عاصمة المملكة العربية السعودية؟', a: 'الرياض', hint: 'مدينة في وسط المملكة' },
      { q: 'ما أطول نهر في العالم؟', a: 'النيل', hint: 'يمر بمصر' },
      { q: 'في أي منطقة تقع محافظة بيشة؟', a: 'عسير', hint: 'جنوب غرب المملكة' },
      { q: 'ما أعلى جبل في العالم؟', a: 'إيفرست', hint: 'في آسيا' }
    ]
  },
  english: {
    questions: [
      { q: 'What is the plural of "child"?', a: 'children', hint: 'Irregular plural' },
      { q: 'Fill in: She ___ to school every day. (go)', a: 'goes', hint: 'Third person singular' },
      { q: 'What is the opposite of "hot"?', a: 'cold', hint: 'Temperature' },
      { q: 'Translate: "كتاب" to English', a: 'book', hint: 'You read it' }
    ]
  }
};


// FIXED MATH SOLVER ENGINE


const MathSolver = {

  // تحويل الأرقام العربية/الفارسية للإنجليزية وتحويل متغيرات عربية لـ x
  normalizeInput(text) {
    const arabicNums = ['٠','١','٢','٣','٤','٥','٦','٧','٨','٩'];
    const persianNums = ['۰','۱','۲','۳','۴','۵','۶','۷','۸','۹'];
    let r = text;
    // ① أرقام أولاً قبل أي شيء
    arabicNums.forEach((c, i) => r = r.replace(new RegExp(c, 'g'), i));
    persianNums.forEach((c, i) => r = r.replace(new RegExp(c, 'g'), i));
    // ② بعدين نحول المتغيرات العربية
    r = r.replace(/[سصيy]/gi, 'x');
    r = r.replace(/\s+/g, '');
    return r;
  },

  // هل النص معادلة؟
  isEquation(text) {
    const n = this.normalizeInput(text);
    return n.includes('=') && /x/i.test(n);
  },

  // هل النص رقم فقط (إجابة محتملة)؟
  isJustNumber(text) {
    const n = this.normalizeInput(text.trim());
    return /^-?\d+(\.\d+)?$/.test(n);
  },

  // ====================================================
  // FIXED parseSide - الإصلاح الرئيسي هنا
  // تحليل طرف المعادلة: مثلاً "2x+4" → {xCoef: 2, constant: 4}
  // ====================================================
  parseSide(side) {
    // أضف علامة + في البداية لتسهيل التحليل
    let s = side.replace(/^([^+-])/, '+$1');

    let xCoef = 0;
    let constant = 0;

    // استخرج كل الحدود: +2x, -x, +4, -3, +2x^1, الخ
    const termRegex = /([+-])(\d*\.?\d*)(x)?/gi;
    let match;

    while ((match = termRegex.exec(s)) !== null) {
      const sign = match[1] === '-' ? -1 : 1;
      const numStr = match[2];
      const hasX = !!match[3];

      if (hasX) {
        // معامل x: إذا فارغ = 1
        const coef = numStr === '' ? 1 : parseFloat(numStr);
        xCoef += sign * coef;
      } else {
        // ثابت
        if (numStr !== '') {
          constant += sign * parseFloat(numStr);
        }
      }
    }

    return { xCoef, constant };
  },

  // حل معادلة خطية: ax + b = c أو أي شكل
  solveLinear(equation) {
    try {
      const eq = this.normalizeInput(equation).toLowerCase();
      const parts = eq.split('=');
      if (parts.length !== 2) return null;

      const [leftStr, rightStr] = parts;
      if (!leftStr || !rightStr) return null;

      const L = this.parseSide(leftStr);
      const R = this.parseSide(rightStr);

      // L.xCoef*x + L.constant = R.xCoef*x + R.constant
      // (L.xCoef - R.xCoef)*x = R.constant - L.constant
      const netX = L.xCoef - R.xCoef;
      const netC = R.constant - L.constant;

      if (Math.abs(netX) < 1e-10) {
        return Math.abs(netC) < 1e-10
          ? { solution: "أي قيمة", steps: ["✅ المعادلة محققة لأي قيمة لـ س"] }
          : { solution: "لا حل", steps: ["❌ المعادلة مستحيلة (تناقض)"] };
      }

      const x = netC / netX;
      const xDisplay = Number.isInteger(x) ? x : parseFloat(x.toFixed(4));

      // بناء خطوات واضحة
      const steps = this.buildSteps(leftStr, rightStr, L, R, netX, netC, xDisplay);

      return { solution: String(xDisplay), steps };
    } catch(e) {
      console.error('Solver error:', e);
      return null;
    }
  },

  // بناء خطوات الحل بشكل تعليمي
  buildSteps(leftStr, rightStr, L, R, netX, netC, x) {
    const steps = [];
    const leftDisplay = leftStr.replace(/x/g, 'س').replace(/\+/g, ' + ').replace(/-/g, ' - ');
    const rightDisplay = rightStr.replace(/x/g, 'س').replace(/\+/g, ' + ').replace(/-/g, ' - ');

    steps.push(`المعادلة: ${leftDisplay} = ${rightDisplay}`);

    // خطوة نقل حدود س
    if (R.xCoef !== 0) {
      steps.push(`نجمع حدود س: (${L.xCoef} - ${R.xCoef})س = ${R.constant} - ${L.constant}`);
    } else if (L.constant !== 0) {
      steps.push(`ننقل ${L.constant} للطرف الأيمن بإشارة معاكسة`);
    }

    steps.push(`${netX}س = ${netC}`);
    steps.push(`س = ${netC} ÷ ${netX} = ${x}`);

    return steps;
  },

  // مسائل كلامية بسيطة
  solveWordProblem(text) {
    // نورملايز الأرقام العربية للحصول على الأرقام الصحيحة
    const normalized = this.normalizeInput(text);
    const nums = normalized.match(/\d+(\.\d+)?/g)?.map(Number) || [];

    // نبحث في النص الأصلي AND المنورملز لاكتشاف الكلمات المفتاحية
    const combined = text + normalized;

    if (/نخيل|تمر|palm|date/i.test(combined) && nums.length >= 2) {
      // نخيل: المجموع ÷ العدد
      const total = Math.max(...nums);
      const count = Math.min(...nums);
      const result = total / count;
      return {
        solution: result,
        steps: [
          `عدد الأشجار = ${count}`,
          `المجموع = ${total} كيلو`,
          `إنتاج كل شجرة = ${total} ÷ ${count} = ${result} كيلو`
        ],
        context: "🌴 مثال من بيشة: إنتاج النخيل"
      };
    }
    if (/عسل|خلية|honey|bee/i.test(combined) && nums.length >= 3) {
      const result = nums[0] * nums[1] * nums[2];
      return {
        solution: result,
        steps: [
          `إنتاج الخلية الواحدة = ${nums[0]} كيلو/شهر`,
          `عدد الخلايا = ${nums[1]}`,
          `عدد الأشهر = ${nums[2]}`,
          `الإجمالي = ${nums[0]} × ${nums[1]} × ${nums[2]} = ${result} كيلو`
        ],
        context: "🍯 مثال من عسير: إنتاج العسل"
      };
    }
    return null;
  },

  // تحقق من إجابة المستخدم
  checkAnswer(userInput, correctAnswer) {
    const userNum = parseFloat(this.normalizeInput(userInput.trim()));
    const correctNum = parseFloat(correctAnswer);
    if (isNaN(userNum)) return false;
    return Math.abs(userNum - correctNum) < 0.01;
  }
};

//====

function $(id) { return document.getElementById(id); }

function createMessage(type, content, box, solution, answerCheck) {
  const div = document.createElement('div');
  div.className = `msg msg-${type}`;
  const avatar = type === 'agent' ? '🌙' : '👦';

  let boxHtml = '';
  if (box) {
    const cls = box.type === 'highlight' ? 'highlight-box' : 'example-box';
    boxHtml = `<div class="${cls}"><div class="example-box-title">${box.title}</div>${box.content.replace(/\n/g, '<br>')}</div>`;
  }

  let solutionHtml = '';
  if (solution && solution.steps) {
    solutionHtml = `<div class="solution-steps"><strong>✅ الحل: س = ${solution.solution}</strong><br><br>${solution.steps.map(s => '  ' + s).join('<br>')}</div>`;
  }

  let checkHtml = '';
  if (answerCheck) {
    checkHtml = `<div class="answer-check ${answerCheck.correct ? '' : 'wrong'}">${answerCheck.correct ? '✅' : '❌'} ${answerCheck.message}</div>`;
  }

  div.innerHTML = `<div class="msg-avatar">${avatar}</div><div class="msg-bubble">${content}${boxHtml}${solutionHtml}${checkHtml}</div>`;
  return div;
}

function addAgentMessage(text, box, solution, answerCheck) {
  $('messages').appendChild(createMessage('agent', text, box, solution, answerCheck));
  $('messages').scrollTop = $('messages').scrollHeight;
  saveProgress();
}

function addUserMessage(text) {
  $('messages').appendChild(createMessage('user', text));
  $('messages').scrollTop = $('messages').scrollHeight;
}

let typingEl = null;
function showTyping() {
  if (typingEl) return;
  const msgs = $('messages');
  typingEl = document.createElement('div');
  typingEl.className = 'msg msg-agent';
  typingEl.innerHTML = `<div class="msg-avatar">🌙</div><div class="typing-indicator"><div class="typing-dot"></div><div class="typing-dot"></div><div class="typing-dot"></div></div>`;
  msgs.appendChild(typingEl);
  msgs.scrollTop = msgs.scrollHeight;
}

function hideTyping() {
  if (typingEl) { typingEl.remove(); typingEl = null; }
}

function addAgentLog(decision) {
  const log = document.createElement('div');
  log.className = 'agent-log';
  log.textContent = `🔍 ${decision}`;
  $('messages').appendChild(log);
  $('messages').scrollTop = $('messages').scrollHeight;
}


// Agent Response Logic


function getSubjectQuestion() {
  const subj = agent.currentSubject;
  if (subj === 'math') {
    const banks = subjectQuestions.math;
    const pool = banks[agent.difficulty] || banks[2];
    const picked = pool[Math.floor(Math.random() * pool.length)];
    agent.lastQuestion = picked[0];
    agent.lastAnswer = picked[1];
    agent.waitingForAnswer = true;
    agent.lastAnswerType = 'number';
    return { q: picked[0], hint: 'اكتب قيمة س كرقم' };
  } else {
    const bank = subjectQuestions[subj];
    if (!bank || !bank.questions) return null;
    const picked = bank.questions[Math.floor(Math.random() * bank.questions.length)];
    agent.lastQuestion = picked.q;
    agent.lastAnswer = picked.a;
    agent.waitingForAnswer = true;
    agent.lastAnswerType = 'text';
    return { q: picked.q, hint: picked.hint };
  }
}

function checkTextAnswer(userInput, correct) {
  const u = userInput.trim().toLowerCase().replace(/\s+/g, '');
  const c = correct.trim().toLowerCase().replace(/\s+/g, '');
  return u === c || u.includes(c) || c.includes(u);
}

function generateAdaptiveResponse(userInput) {
  const lower = userInput.toLowerCase();
  const subj = agent.currentSubject;

  // CASE 1: معادلة صريحة (رياضيات فقط)
  if (subj === 'math' && MathSolver.isEquation(userInput)) {
    const result = MathSolver.solveLinear(userInput);
    if (result) {
      agent.lastAnswer = result.solution;
      agent.lastQuestion = userInput;
      agent.waitingForAnswer = false;
      const practice = generatePractice();
      return {
        text: `حسناً، نحل المعادلة <strong>${userInput}</strong> معاً: 🧮`,
        solution: result,
        box: { type: 'highlight', title: '💡 دورك الآن', content: `جرب تحل: ${practice}` }
      };
    }
  }

  // CASE 2: تحقق من إجابة (رقم أو نص)
  if (agent.waitingForAnswer) {
    const isNum = MathSolver.isJustNumber(userInput);
    const isCorrect = agent.lastAnswerType === 'number'
      ? (isNum && MathSolver.checkAnswer(userInput, agent.lastAnswer))
      : checkTextAnswer(userInput, agent.lastAnswer);

    if (isNum || agent.lastAnswerType === 'text') {
      if (isCorrect) {
        agent.consecutiveCorrect++;
        agent.consecutiveWrong = 0;
        student.points += 10;
        $('pointsDisplay').textContent = student.points;
        agent.waitingForAnswer = false;
        adaptDifficulty();
        return {
          text: `🎉 <strong>أحسنت يا ريان!</strong> إجابة صحيحة! 🌟<br>هل تريد سؤالاً آخر؟`,
          answerCheck: { correct: true, message: `الإجابة الصحيحة: ${agent.lastAnswer} ✓` }
        };
      } else {
        agent.consecutiveWrong++;
        agent.consecutiveCorrect = 0;
        adaptDifficulty();
        return {
          text: `🤔 محاولة جيدة! الإجابة الصحيحة هي <strong>${agent.lastAnswer}</strong>.`,
          answerCheck: { correct: false, message: `جرب مرة أخرى أو اطلب سؤالاً جديداً` },
          box: { type: 'highlight', title: '💡 تلميح', content: `السؤال: ${agent.lastQuestion}` }
        };
      }
    }
  }

  // CASE 3: مسألة كلامية (رياضيات)
  if (subj === 'math') {
    const wordResult = MathSolver.solveWordProblem(userInput);
    if (wordResult) {
      agent.waitingForAnswer = false;
      return {
        text: `سؤال رائع من واقعنا! 🌟`,
        solution: { solution: wordResult.solution, steps: wordResult.steps },
        box: { type: 'example', title: wordResult.context, content: 'هذا النوع يساعدك في حياتك اليومية!' }
      };
    }
  }

  // CASE 4: اختبرني / سؤال
  if (lower.includes('اختبر') || lower.includes('سؤال') || lower.includes('test') || lower.includes('quiz')) {
    const qData = getSubjectQuestion();
    if (!qData) {
      return { text: `سأضيف أسئلة لهذا القسم قريباً! 🚧`, box: null };
    }
    const subjectEmojis = { math: '🔢', science: '🔭', arabic: '📖', geo: '🗺️', english: '🌐' };
    return {
      text: `${subjectEmojis[subj] || '📝'} سؤال جديد، أنا متحمس! 🔥`,
      box: { type: 'highlight', title: '📝 السؤال', content: `${qData.q}\n\n💡 تلميح: ${qData.hint}\n\nاكتب إجابتك 👇` }
    };
  }

  // CASE 5: شرح / خطوة (حسب المادة)
  if (lower.includes('شرح') || lower.includes('خطوة') || lower.includes('explain')) {
    if (subj === 'math') {
      const ex = MathSolver.solveLinear('2x+4=12');
      return {
        text: 'تمام! نحل <strong>2س + 4 = 12</strong> خطوة بخطوة:',
        solution: ex,
        box: { type: 'highlight', title: '📊 القاعدة الذهبية', content: 'انقل الثوابت للإشارة المعاكسة\nثم اقسم على معامل س' }
      };
    }
    const explanations = {
      science: { text: 'في العلوم نبدأ بالملاحظة ثم الفرضية ثم التجربة 🔬', box: { type: 'example', title: '🔭 المنهج العلمي', content: 'ملاحظة → فرضية → تجربة → نتائج → استنتاج' } },
      arabic: { text: 'الجملة الاسمية تبدأ باسم، والجملة الفعلية تبدأ بفعل 📖', box: { type: 'example', title: '📖 الجملة العربية', content: 'اسمية: "الطالبُ مجتهدٌ"\nفعلية: "درسَ الطالبُ"' } },
      geo: { text: 'الخريطة تحتاج مقياس رسم واتجاه ودليل 🗺️', box: { type: 'example', title: '🗺️ عناصر الخريطة', content: 'العنوان + المقياس + الاتجاه + الدليل' } },
      english: { text: 'Sentence = Subject + Verb + Object 🌐', box: { type: 'example', title: '🌐 Basic Sentence', content: 'Ahmad (subject) reads (verb) a book (object)' } }
    };
    const exp = explanations[subj];
    if (exp) return exp;
  }

  // CASE 6: مثال من حياتنا
  if (lower.includes('مثال') || lower.includes('حياتنا')) {
    const ctx = localContexts[student.location] || localContexts['بيشة'];
    const ex = subj === 'math' ? ctx.examples.math : ctx.examples.science;
    return {
      text: `مثال من ${student.location} في ${agent.currentTopic}: 🌟`,
      box: { type: 'example', title: `🌴 من ${student.location}`, content: ex }
    };
  }

  // CASE 7: تبسيط
  if (lower.includes('ما فهمت') || lower.includes('ابسّط') || lower.includes('مرة ثانية')) {
    agent.difficulty = Math.max(1, agent.difficulty - 1);
    updateAdaptBar();
    const simpleExplains = {
      math: { content: 'المعادلة = ميزان ⚖️\nكل ما نفعله بجانب، نفعله بالآخر\nمثال: س + 3 = 7 → س = 7 - 3 = 4' },
      science: { content: 'العلوم = ملاحظة الطبيعة من حولنا 🌿\nكل ظاهرة لها سبب يمكن اكتشافه' },
      arabic: { content: 'العربية لغتنا الأم 💚\nابدأ بحفظ الأنواع الأساسية: اسم، فعل، حرف' },
      geo: { content: 'الجغرافيا = دراسة الأرض ومناطقها 🌍\nنبدأ بمنطقتنا عسير ثم نتوسع' },
      english: { content: 'English = practice daily! 🌐\nStart with: Hello, My name is Ahmad, I am from Bisha' }
    };
    return {
      text: 'لا عليك، هذا طبيعي! 😊 إليك تبسيط:',
      box: { type: 'example', title: '⚖️ الفكرة الأساسية', content: (simpleExplains[subj] || simpleExplains.math).content }
    };
  }

  // CASE 8: رقم بدون سياق
  if (MathSolver.isJustNumber(userInput) && !agent.waitingForAnswer) {
    return {
      text: `هل تقصد إجابة سؤال؟ 🤔 اضغط "اختبرني" أولاً لأعطيك سؤالاً.`,
      box: { type: 'highlight', title: '💡 كيف تستخدم متحرك', content: 'اضغط "اختبرني الآن" → أجب على السؤال → أتحقق منك ✨' }
    };
  }

  // DEFAULT حسب المادة
  const defaults = {
    math: { text: 'اكتب معادلة وسأحلها، أو اضغط "اختبرني" 🧮', box: { type: 'highlight', title: '🔢 جرّب', content: 'مثال: 3س + 5 = 20' } },
    science: { text: 'اسألني أي سؤال علمي أو اضغط "اختبرني" 🔭', box: { type: 'highlight', title: '🔬 مثال', content: 'ما هو البناء الضوئي؟\nكم عدد كواكب المجموعة الشمسية؟' } },
    arabic: { text: 'اسألني عن قواعد اللغة العربية أو اضغط "اختبرني" 📖', box: { type: 'highlight', title: '📝 مثال', content: 'ما نوع الجملة: "الطالبُ مجتهدٌ"؟\nما مفرد "كتب"؟' } },
    geo: { text: 'اسألني عن الجغرافيا أو اضغط "اختبرني" 🗺️', box: { type: 'highlight', title: '🌍 مثال', content: 'ما عاصمة المملكة؟\nأين تقع منطقة عسير؟' } },
    english: { text: 'Ask me anything or press "اختبرني" 🌐', box: { type: 'highlight', title: '💬 Example', content: 'What is the plural of "child"?\nTranslate: كتاب' } }
  };
  return defaults[subj] || defaults.math;
}

function generatePractice() {
  const coef = Math.floor(Math.random() * 4) + 2;
  const answer = Math.floor(Math.random() * 8) + 1;
  const c = Math.floor(Math.random() * 5) + 1;
  const result = coef * answer + c;
  agent.lastAnswer = String(answer);
  agent.lastQuestion = `${coef}س + ${c} = ${result}`;
  agent.waitingForAnswer = true;
  return agent.lastQuestion;
}

function adaptDifficulty() {
  if (agent.consecutiveCorrect >= 3) {
    agent.difficulty = Math.min(3, agent.difficulty + 1);
    addAgentLog(`✅ ٣ إجابات صحيحة ← ↑ الصعوبة: ${['سهل','متوسط','صعب'][agent.difficulty-1]}`);
    agent.consecutiveCorrect = 0;
    updateAdaptBar();
  } else if (agent.consecutiveWrong >= 2) {
    agent.difficulty = Math.max(1, agent.difficulty - 1);
    addAgentLog(`❌ خطأ متكرر ← ↓ الصعوبة: ${['سهل','متوسط','صعب'][agent.difficulty-1]}`);
    agent.consecutiveWrong = 0;
    updateAdaptBar();
  }
}

function updateAdaptBar() {
  const dots = $('adaptLevel').querySelectorAll('.level-dot');
  dots.forEach((d, i) => d.classList.toggle('filled', i < agent.difficulty));
  const modes = ['بسيط جداً', 'سهل', 'متوسط', 'صعب', 'تحدٍّ'];
  $('adaptMode').textContent = (modes[agent.difficulty - 1] || 'متوسط') + ' + خطوة بخطوة';
}

function saveProgress() {
  try {
    student.lastActive = new Date().toISOString();
    localStorage.setItem('mutaharik_student', JSON.stringify(student));
  } catch(e) {}
}

function loadProfile() {
  $('levelDisplay').textContent = student.mathLevel + '%';
  $('streakDisplay').textContent = student.streak;
  $('pointsDisplay').textContent = student.points;
  $('badgeDisplay').textContent = student.badge;
  $('progressBar').style.width = student.mathLevel + '%';

  setTimeout(() => {
    addAgentMessage(
      `<strong>أهلاً يا ${student.name.split(' ')[0]}!</strong> 👋<br><br>
      أنا <strong>متحرك</strong>، مساعدك الذكي في التعلم 🎉<br><br>
      🧮 <strong>أستطيع حل المعادلات!</strong> جرّب: <code>2س + 4 = 12</code><br><br>
      أو اضغط أحد الأزرار أدناه للبدء 👇`,
      { type: 'example', title: '💡 جرّب الآن', content: 'اكتب معادلة وسأحلها خطوة بخطوة ✨' }
    );
  }, 300);
}

// UI Controls
function autoResize(el) {
  el.style.height = 'auto';
  el.style.height = Math.min(el.scrollHeight, 100) + 'px';
}

function handleKey(e) {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
}

function sendQuick(text) {
  $('userInput').value = text;
  sendMessage();
}

function selectSubject(el, subject) {
  document.querySelectorAll('.subject-pill').forEach(p => p.classList.remove('active'));
  el.classList.add('active');
  const labels = { math: 'الرياضيات', science: 'العلوم', arabic: 'اللغة العربية', geo: 'الجغرافيا', english: 'الإنجليزية' };
  const emojis = { math: '🔢', science: '🔭', arabic: '📖', geo: '🗺️', english: '🌐' };
  agent.currentSubject = subject;
  agent.currentTopic = labels[subject];
  agent.waitingForAnswer = false;
  student.lastTopic = agent.currentTopic;

  addAgentLog(`📚 تغيير الموضوع ← ${labels[subject]}`);

  // رسالة ترحيب مخصصة لكل مادة
  const welcomes = {
    math: 'اكتب معادلة وسأحلها، أو اضغط "اختبرني الآن" 🧮',
    science: 'اسألني أي سؤال علمي أو اضغط "اختبرني الآن" 🔬',
    arabic: 'اسألني عن قواعد اللغة أو اضغط "اختبرني الآن" 📖',
    geo: 'اسألني عن الجغرافيا أو اضغط "اختبرني الآن" 🗺️',
    english: 'Ask me anything or press "اختبرني الآن" 🌐'
  };

  addAgentMessage(
    `${emojis[subject]} انتقلنا إلى <strong>${labels[subject]}</strong>!<br><br>${welcomes[subject]}`,
    { type: 'highlight', title: '💡 جاهز للتعلم', content: 'اضغط "اختبرني الآن" لأبدأ معك فوراً 🚀' }
  );
  saveProgress();
}

function sendMessage() {
  const input = $('userInput');
  const text = input.value.trim();
  if (!text || agent.isThinking) return;

  addUserMessage(text);
  input.value = '';
  input.style.height = 'auto';
  agent.isThinking = true;
  showTyping();

  setTimeout(() => {
    hideTyping();
    const response = generateAdaptiveResponse(text);
    const detected = MathSolver.isEquation(text) ? 'معادلة' :
                     MathSolver.isJustNumber(text) ? 'رقم/إجابة' :
                     MathSolver.solveWordProblem(text) ? 'مسألة كلامية' : 'سؤال عام';
    addAgentLog(`${detected} | مادة: ${agent.currentSubject} | انتظار إجابة: ${agent.waitingForAnswer}`);
    addAgentMessage(response.text, response.box, response.solution, response.answerCheck);
    agent.isThinking = false;
    saveProgress();
  }, 800 + Math.random() * 400);
}

function generateStars() {
  const starsEl = $('stars');
  for (let i = 0; i < 60; i++) {
    const s = document.createElement('div');
    s.className = 'star';
    s.style.left = Math.random() * 100 + '%';
    s.style.top = Math.random() * 100 + '%';
    s.style.animationDelay = Math.random() * 4 + 's';
    s.style.animationDuration = (2 + Math.random() * 3) + 's';
    s.style.opacity = Math.random() * 0.7 + 0.1;
    starsEl.appendChild(s);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  generateStars();
  loadProfile();
  updateAdaptBar();
  window.addEventListener('beforeunload', saveProgress);
});
