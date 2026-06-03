import { z } from 'zod';

export const difficultyLevels = ['easy', 'medium', 'hard'] as const;
export type DifficultyLevel = (typeof difficultyLevels)[number];

export const questionTypes = ['mcq', 'short', 'long', 'case-study', 'essay'] as const;
export type QuestionType = (typeof questionTypes)[number];

export const assignmentInputSchema = z.object({
  title: z.string().min(3),
  subject: z.string().min(2),
  grade: z.string().min(1),
  dueDate: z.string().min(1),
  questionTypes: z.array(z.enum(questionTypes)).min(1),
  numQuestions: z.number().int().positive(),
  marksPerQuestion: z.number().int().positive(),
  difficultySplit: z.object({
    easy: z.number().min(0),
    medium: z.number().min(0),
    hard: z.number().min(0)
  }),
  gradeSensitivity: z.enum(['off','basic','strict']).optional().default('basic'),
  additionalInstructions: z.string().optional().default(''),
  uploadedText: z.string().optional().default(''),
  uploadedFileName: z.string().optional().default('')
});

export type AssignmentInput = z.infer<typeof assignmentInputSchema>;

export const paperQuestionSchema = z.object({
  id: z.string(),
  displayNumber: z.number().int().positive(),
  text: z.string(),
  marks: z.number().int().positive(),
  difficulty: z.enum(difficultyLevels),
  type: z.enum(questionTypes)
  ,
  choices: z.array(z.string()).optional(),
  answerIndex: z.number().int().min(0).optional()
});

export const paperSectionSchema = z.object({
  id: z.string(),
  title: z.string(),
  instruction: z.string(),
  questions: z.array(paperQuestionSchema)
});

export const generatedPaperSchema = z.object({
  paperTitle: z.string(),
  subject: z.string(),
  grade: z.string(),
  totalMarks: z.number().int().positive(),
  duration: z.string(),
  instructions: z.array(z.string()),
  studentInfoFields: z.array(z.string()),
  sections: z.array(paperSectionSchema).min(1),
  metadata: z.object({
    assignmentId: z.string(),
    generatedAt: z.string(),
    source: z.string()
  })
});

export type GeneratedPaper = z.infer<typeof generatedPaperSchema>;

export type JobState = 'queued' | 'processing' | 'completed' | 'failed';

export interface AssignmentRecord {
  id: string;
  input: AssignmentInput;
  status: JobState;
  jobId: string;
  createdAt: string;
  updatedAt: string;
}

export interface ResultRecord {
  assignmentId: string;
  paper: GeneratedPaper;
  status: JobState;
  error?: string;
  updatedAt: string;
}

export interface GenerationProgressEvent {
  assignmentId: string;
  jobId: string;
  status: JobState;
  stage: string;
  progress: number;
  message: string;
}

export function buildStructuredPrompt(input: AssignmentInput): string {
  return [
    'You are an assessment generator.',
    'Return a strict JSON object only.',
    'Create actual question content; do not repeat template placeholders.',
    'Every question must be unique, context-aware, and aligned to the subject and grade.',
    `Subject: ${input.subject}`,
    `Title: ${input.title}`,
    `Grade: ${input.grade}`,
    `Question types: ${input.questionTypes.join(', ')}`,
    `Number of questions: ${input.numQuestions}`,
    `Marks per question: ${input.marksPerQuestion}`,
    `Difficulty split: easy ${input.difficultySplit.easy}%, medium ${input.difficultySplit.medium}%, hard ${input.difficultySplit.hard}%`,
    `Additional instructions: ${input.additionalInstructions || 'None'}`,
    `Uploaded file: ${input.uploadedFileName || 'None'}`,
    `Uploaded text context: ${input.uploadedText || 'None'}`,
    'Produce sections, questions, difficulty labels, and marks.'
  ].join('\n');
}

function pickDifficulty(index: number, split: AssignmentInput['difficultySplit']): DifficultyLevel {
  const weights: DifficultyLevel[] = [];
  weights.push(...Array.from({ length: Math.max(1, Math.round(split.easy / 20)) }, () => 'easy'));
  weights.push(...Array.from({ length: Math.max(1, Math.round(split.medium / 20)) }, () => 'medium'));
  weights.push(...Array.from({ length: Math.max(1, Math.round(split.hard / 20)) }, () => 'hard'));
  return weights[index % weights.length] ?? 'medium';
}

function normalizeText(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function extractSubjectFocus(input: AssignmentInput): string[] {
  const seedText = [input.title, input.subject, input.additionalInstructions, input.uploadedText]
    .join(' ')
    .toLowerCase();
  const focusWords = ['python', 'programming', 'algorithm', 'variables', 'loops', 'functions', 'data', 'files', 'list', 'dictionary', 'conditional'];
  const matched = focusWords.filter(word => seedText.includes(word));

  if (matched.length > 0) {
    return Array.from(new Set(matched));
  }

  return input.subject
    .split(/[,/&-]|\busing\b/i)
    .map(part => normalizeText(part))
    .filter(Boolean)
    .slice(0, 4);
}

function buildQuestionText(params: {
  number: number;
  type: QuestionType;
  difficulty: DifficultyLevel;
  subject: string;
  focus: string[];
  title: string;
  instructions: string;
  uploadedText: string;
  grade?: string;
}): string {
  const { number, type, difficulty, subject, focus, title, instructions, uploadedText } = params;
  let focusLabel = focus[number % Math.max(1, focus.length)] ?? subject;
  const instructionHint = normalizeText(instructions).slice(0, 120);
  const uploadedHint = uploadedText ? ` Use the provided material when relevant.` : '';

  // if focusLabel is identical or too generic (e.g., subject name), pick a concrete topic
    if (!focusLabel || focusLabel.toLowerCase() === subject.toLowerCase() || focusLabel.length < 3) {
    const subjectKey = subject.toLowerCase();
    const TOPIC_BANK: Record<string, string[]> = {
      mathematics: ['fractions', 'decimals', 'percentages', 'ratio', 'algebra', 'variable', 'equation', 'geometry', 'area', 'perimeter', 'mean', 'median'],
      math: ['fractions', 'decimals', 'percentages', 'ratio', 'algebra', 'variable', 'equation', 'geometry', 'area', 'perimeter', 'mean', 'median'],
      'computer science': ['variable', 'loop', 'function', 'list', 'dictionary', 'algorithm', 'conditional'],
      python: ['variable', 'loop', 'function', 'list', 'dictionary', 'file', 'algorithm'],
      science: ['photosynthesis', 'evaporation', 'gravity', 'matter', 'cell', 'energy'],
      english: ['noun', 'verb', 'adjective', 'synonym', 'antonym', 'sentence'],
      history: ['empire', 'colony', 'revolution', 'industrialization']
    };

    const bankKey = Object.keys(TOPIC_BANK).find(k => subjectKey.includes(k)) || 'mathematics';
    const bank = TOPIC_BANK[bankKey] || TOPIC_BANK['mathematics'];
    focusLabel = bank[number % bank.length];
  }

  const typeTemplates: Record<QuestionType, Record<DifficultyLevel, string[]>> = {
    mcq: {
      easy: [
        `Which option best describes the concept of ${focusLabel} in ${subject}?`,
        `Select the correct answer about ${focusLabel} in ${subject}.`
      ],
      medium: [
        `Which statement about ${focusLabel} is most accurate when applying ${subject} ideas?`,
        `Choose the correct answer that reflects a practical understanding of ${focusLabel}.`
      ],
      hard: [
        `Which option best evaluates an edge case involving ${focusLabel} in ${subject}?`,
        `Identify the most appropriate answer for a scenario testing deep understanding of ${focusLabel}.`
      ]
    },
    short: {
      easy: [
        `Define ${focusLabel} and give one simple example from ${subject}.`,
        `State one use of ${focusLabel} in ${subject}.`
      ],
      medium: [
        `Explain how ${focusLabel} works in ${subject} and mention one practical use.`,
        `Differentiate ${focusLabel} from a closely related concept in ${subject}.`
      ],
      hard: [
        `Explain how ${focusLabel} supports problem solving in ${subject} with a suitable example.`,
        `Describe a situation where ${focusLabel} must be applied carefully in ${subject}.`
      ]
    },
    long: {
      easy: [
        `Describe ${focusLabel} in ${subject} with one worked example.`,
        `Write a short note on ${focusLabel} and its importance in ${subject}.`
      ],
      medium: [
        `Compare two ways of using ${focusLabel} in ${subject} and justify your answer.`,
        `Explain how ${focusLabel} can be combined with another concept in ${subject}.`
      ],
      hard: [
        `Design a complete solution using ${focusLabel} for a real-world problem in ${subject}.`,
        `Analyse a complex scenario and explain how ${focusLabel} would be applied effectively in ${subject}.`
      ]
    },
    'case-study': {
      easy: [
        `A teacher is introducing ${focusLabel} to a class. Answer the questions that follow using ${subject}.`,
        `Consider a simple classroom situation involving ${focusLabel} and answer the prompts that follow.`
      ],
      medium: [
        `A school wants to use ${focusLabel} in a small project. Analyse the situation and answer the questions that follow.`,
        `Read the scenario about ${focusLabel} and explain the best approach using ${subject} concepts.`
      ],
      hard: [
        `A project team is facing a realistic problem involving ${focusLabel}. Study the case and propose a solution.`,
        `Examine a multi-step scenario based on ${focusLabel} and justify your answers with clear reasoning.`
      ]
    },
    essay: {
      easy: [
        `Write a brief essay on ${focusLabel} in ${subject}.`,
        `Explain the role of ${focusLabel} in ${subject} in your own words.`
      ],
      medium: [
        `Discuss the importance of ${focusLabel} in ${subject} with examples.`,
        `Explain how ${focusLabel} can improve the quality of a solution in ${subject}.`
      ],
      hard: [
        `Evaluate the strengths and limitations of ${focusLabel} in ${subject}.`,
        `Critically assess how ${focusLabel} is used in advanced problem solving for ${subject}.`
      ]
    }
  };

  const templateGroup = typeTemplates[type][difficulty];
  const template = templateGroup[number % templateGroup.length];
  const extras = [instructionHint, uploadedHint].filter(Boolean).join(' ');

  // replace placeholder ${focusLabel} occurrences with a human-friendly topic label
  const humanTopic = focusLabel.replace(/_/g, ' ');

  // grade-aware adjustments
  function parseGradeNumber(g?: string): number | null {
    if (!g) return null;
    const m = g.match(/(\d{1,2})/);
    return m ? Number(m[1]) : null;
  }

  const gradeNum = parseGradeNumber(params.grade);
  const gradeCat = gradeNum == null ? 'middle' : gradeNum <= 5 ? 'lower' : gradeNum <= 8 ? 'middle' : 'upper';

  // simplify or complexify template wording based on grade category
  function adjustForGrade(text: string): string {
    if (gradeCat === 'lower') {
      return text
        .replace(/Explain/gi, 'State')
        .replace(/Describe/gi, 'State')
        .replace(/Analyse/gi, 'Explain')
        .replace(/Analyse/gi, 'Explain')
        .replace(/Compare/gi, 'Compare (simple)')
        .replace(/Design/gi, 'Describe');
    }
    if (gradeCat === 'upper') {
      return text
        .replace(/State one use of/gi, 'Explain in detail one application of')
        .replace(/Define/gi, 'Provide a formal definition and discuss')
        .replace(/Describe/gi, 'Analyse and discuss');
    }
    return text;
  }

  const filled = adjustForGrade(template).replace(/\$\{focusLabel\}/g, humanTopic).replace(/\$\{subject\}/g, subject);

  return `Q${number}. ${filled}${extras ? ` ${extras}` : ''}`;
}

function shuffle<T>(arr: T[]): { items: T[]; orderMap: number[] } {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return { items: a, orderMap: a.map((_, i) => i) };
}

function buildMCQ(params: {
  number: number;
  difficulty: DifficultyLevel;
  subject: string;
  grade?: string;
  gradeSensitivity?: 'off' | 'basic' | 'strict';
  focus: string[];
  title: string;
  instructions: string;
  uploadedText: string;
}): { text: string; choices: string[]; answerIndex: number } {
  const { number, difficulty, subject, focus, title, instructions, uploadedText, grade, gradeSensitivity } = params;
  const extras = [normalizeText(instructions).slice(0, 120), uploadedText ? 'Use the provided material when relevant.' : '']
    .filter(Boolean)
    .join(' ');

  const subjectKey = subject.toLowerCase();

  const TOPIC_BANK: Record<string, string[]> = {
    mathematics: ['fractions', 'decimals', 'percentages', 'ratio', 'algebra', 'variable', 'equation', 'geometry', 'area', 'perimeter', 'mean', 'median'],
    math: ['fractions', 'decimals', 'percentages', 'ratio', 'algebra', 'variable', 'equation', 'geometry', 'area', 'perimeter', 'mean', 'median'],
    'computer science': ['variable', 'loop', 'function', 'list', 'dictionary', 'algorithm', 'conditional'],
    python: ['variable', 'loop', 'function', 'list', 'dictionary', 'file', 'algorithm'],
    science: ['photosynthesis', 'evaporation', 'gravity', 'matter', 'cell', 'energy'],
    english: ['noun', 'verb', 'adjective', 'synonym', 'antonym', 'sentence'],
    history: ['empire', 'colony', 'revolution', 'industrialization']
  };

  const DEFINITIONS: Record<string, string> = {
    variable: 'A named storage that holds a value which can change during program execution.',
    loop: 'A control structure that repeats a set of instructions until a condition is met.',
    function: 'A reusable block of code that performs a specific task and can return a value.',
    list: 'An ordered collection of items that can be accessed by index.',
    dictionary: 'A collection of key-value pairs where each key maps to a value.',
    algorithm: 'A step-by-step procedure for solving a problem or performing a task.',
    conditional: 'A statement that executes code only when a specified condition is true.',
    fractions: 'A way to represent parts of a whole using a numerator and denominator.',
    decimals: 'A number system that uses a decimal point to separate whole numbers from fractional parts.',
    percentages: 'A way to express a number as a fraction of 100.',
    ratio: 'A comparison of two quantities showing their relative sizes.',
    algebra: 'A branch of mathematics that uses symbols to represent numbers and relationships.',
    equation: 'A mathematical statement showing that two expressions are equal.',
    geometry: 'The study of shapes, sizes, and the properties of space.',
    area: 'The measure of the surface enclosed within a shape.',
    perimeter: 'The total distance around the boundary of a shape.',
    mean: 'The average value obtained by summing values and dividing by the count.',
    median: 'The middle value in an ordered set of numbers.',
    photosynthesis: 'The process by which plants use light energy to make food from carbon dioxide and water.',
    evaporation: 'The process where liquid changes into vapor, usually due to heat.',
    gravity: 'A force that attracts objects toward one another, giving weight to physical objects.',
    cell: 'The basic structural and functional unit of all living organisms.'
  };

  const TOPIC_DOMAIN: Record<string, string> = {
    variable: 'cs',
    loop: 'cs',
    function: 'cs',
    list: 'cs',
    dictionary: 'cs',
    algorithm: 'cs',
    conditional: 'cs',
    file: 'cs',
    fractions: 'math',
    decimals: 'math',
    percentages: 'math',
    ratio: 'math',
    algebra: 'math',
    equation: 'math',
    geometry: 'math',
    area: 'math',
    perimeter: 'math',
    mean: 'math',
    median: 'math',
    photosynthesis: 'science',
    evaporation: 'science',
    gravity: 'science',
    cell: 'science'
  };

  // choose topic: prefer focus if it contains meaningful token, otherwise pick from bank
  let topic = focus[number % Math.max(1, focus.length)] ?? '';
  topic = topic.toLowerCase();
  if (!topic || topic === subject.toLowerCase() || topic.length < 3) {
    const bankKey = Object.keys(TOPIC_BANK).find(k => subjectKey.includes(k)) || 'mathematics';
    const bank = TOPIC_BANK[bankKey] || TOPIC_BANK['mathematics'];
    // grade-sensitivity can bias topic selection
    const gNum = grade ? (Number((grade.match(/(\d{1,2})/) || [null, ''])[1]) || 0) : 0;
    const gradeCat = gNum === 0 ? 'middle' : gNum <= 5 ? 'lower' : gNum <= 8 ? 'middle' : 'upper';
    let candidates = bank;
    if (gradeSensitivity === 'strict') {
      // pick simpler topics for lower, advanced for upper
      const lower = ['fractions', 'decimals', 'percentages', 'ratio'];
      const upper = ['algebra', 'equation', 'geometry', 'area'];
      candidates = gradeCat === 'lower' ? bank.filter(t => lower.includes(t)) : gradeCat === 'upper' ? bank.filter(t => upper.includes(t)) : bank;
      if (candidates.length === 0) candidates = bank;
    }
    // use difficulty to bias topic selection (easier topics earlier)
    const idx = difficulty === 'easy' ? Math.floor(Math.random() * Math.min(4, candidates.length)) : difficulty === 'medium' ? Math.floor(Math.random() * Math.min(6, candidates.length)) : Math.floor(Math.random() * candidates.length);
    topic = candidates[idx];
  }

  const humanTopic = topic.replace(/_/g, ' ');

  // build correct definition or concise correct option
  const correct = DEFINITIONS[topic] ?? `A correct statement about ${humanTopic}.`;

  // build distractors: pick other definitions or craft common-misconception style lines
  // prefer distractors from same subject bank
  const bankKey2 = Object.keys(TOPIC_BANK).find(k => subjectKey.includes(k)) || 'mathematics';
  const bank2 = TOPIC_BANK[bankKey2] || TOPIC_BANK['mathematics'];
  const domainForSubject = subjectKey.includes('math') ? 'math' : subjectKey.includes('computer') || subjectKey.includes('python') ? 'cs' : subjectKey.includes('science') ? 'science' : 'general';
  const otherBankTopics = bank2.filter(t => t !== topic && DEFINITIONS[t] && (TOPIC_DOMAIN[t] === domainForSubject || !TOPIC_DOMAIN[t]));
  const distractors: string[] = [];
  // distractor complexity depends on gradeSensitivity
  const strict = gradeSensitivity === 'strict';
  // for strict & upper grades pick semantically similar distractors; for lower pick simpler unrelated
  if (strict) {
    for (let i = 0; i < otherBankTopics.length && distractors.length < 2; i++) {
      const t = otherBankTopics[(i + number) % otherBankTopics.length];
      const def = DEFINITIONS[t];
      if (def && def !== correct && !distractors.includes(def)) distractors.push(def);
    }
  } else {
    for (let i = 0; i < otherBankTopics.length && distractors.length < 1; i++) {
      const t = otherBankTopics[(i + number) % otherBankTopics.length];
      const def = DEFINITIONS[t];
      if (def && def !== correct && !distractors.includes(def)) distractors.push(def);
    }
  }

  // if not enough, pull from global definitions but prefer same domain
  const otherTopics = Object.keys(DEFINITIONS).filter(t => t !== topic && (TOPIC_DOMAIN[t] === domainForSubject || TOPIC_DOMAIN[t] === 'general' || !TOPIC_DOMAIN[t]));
  for (let i = 0; i < otherTopics.length && distractors.length < 3; i++) {
    const t = otherTopics[(i + number) % otherTopics.length];
    const def = DEFINITIONS[t];
    if (def && def !== correct && !distractors.includes(def)) distractors.push(def);
  }

  // fill remaining distractors with plausible misconception templates
  while (distractors.length < 3) {
    distractors.push(`A common misconception about ${humanTopic}.`);
  }

  const choices = [correct, ...distractors.slice(0, 3)];
  const shuffled = shuffle(choices);
  const answerIndex = shuffled.items.indexOf(correct);

  const lead = difficulty === 'easy' ? 'Which option best defines' : difficulty === 'medium' ? 'Which statement best describes' : 'Which option most accurately evaluates';
  const gradeText = params.grade ? ` suitable for ${params.grade}` : '';
  const text = `Q${number}. ${lead} ${humanTopic} for ${subject}${gradeText}?${extras ? ` ${extras}` : ''}`;
  return { text, choices: shuffled.items, answerIndex };
}

function distributeQuestionCounts(total: number, sectionCount: number): number[] {
  const base = Math.floor(total / sectionCount);
  let remainder = total % sectionCount;
  return Array.from({ length: sectionCount }, () => {
    const value = base + (remainder > 0 ? 1 : 0);
    remainder -= 1;
    return Math.max(0, value);
  });
}

export function buildGeneratedPaper(input: AssignmentInput, assignmentId: string): GeneratedPaper {
  const sectionDefinitions = [
    { title: 'Section A', instruction: 'Attempt all questions.' },
    { title: 'Section B', instruction: 'Answer the following with clear working.' },
    { title: 'Section C', instruction: 'Choose any one or answer the case-based prompts.' }
  ];
  const counts = distributeQuestionCounts(input.numQuestions, sectionDefinitions.length);
  const subjectFocus = extractSubjectFocus(input);
  const totalQuestions = counts.reduce((sum, count) => sum + count, 0);

  const sections = sectionDefinitions.map((section, sectionIndex) => {
    const sectionQuestionCount = counts[sectionIndex];
    const questions = Array.from({ length: sectionQuestionCount }, (_, questionOffset) => {
      const questionNumber = counts.slice(0, sectionIndex).reduce((sum, count) => sum + count, 0) + questionOffset + 1;
      const type = input.questionTypes[(questionNumber - 1) % input.questionTypes.length];
      const difficulty = pickDifficulty(questionNumber - 1, input.difficultySplit);
      if (type === 'mcq') {
        const mcq = buildMCQ({
          number: questionNumber,
          difficulty,
          subject: input.subject,
          grade: input.grade,
          grade: input.grade,
          focus: subjectFocus,
          title: input.title,
          instructions: input.additionalInstructions,
          uploadedText: input.uploadedText
        });

        return {
          id: `${section.title.toLowerCase().replace(/\s+/g, '-')}-${questionNumber}`,
          displayNumber: questionNumber,
          text: mcq.text,
          choices: mcq.choices,
          answerIndex: mcq.answerIndex,
          marks: input.marksPerQuestion,
          difficulty,
          type
        };
      }

      const text = buildQuestionText({
        number: questionNumber,
        type,
        difficulty,
        subject: input.subject,
        grade: input.grade,
        focus: subjectFocus,
        title: input.title,
        instructions: input.additionalInstructions,
        uploadedText: input.uploadedText
      });

      return {
        id: `${section.title.toLowerCase().replace(/\s+/g, '-')}-${questionNumber}`,
        displayNumber: questionNumber,
        text,
        marks: input.marksPerQuestion,
        difficulty,
        type
      };
    });

    return {
      id: section.title.toLowerCase().replace(/\s+/g, '-'),
      title: section.title,
      instruction: section.instruction,
      questions
    };
  }).filter(section => section.questions.length > 0);

  const totalMarks = sections.reduce((sum, section) => sum + section.questions.reduce((sectionSum, question) => sectionSum + question.marks, 0), 0) || totalQuestions * input.marksPerQuestion;

  return {
    paperTitle: `${input.title || input.subject} Assessment Paper`,
    subject: input.subject,
    grade: input.grade,
    totalMarks,
    duration: `${Math.max(30, input.numQuestions * 5)} minutes`,
    instructions: [
      'Read all instructions carefully before starting.',
      'Write answers neatly and attempt the paper in the allotted time.',
      input.additionalInstructions || 'No extra instructions provided.'
    ],
    studentInfoFields: ['Name', 'Roll Number', 'Section'],
    sections,
    metadata: {
      assignmentId,
      generatedAt: new Date().toISOString(),
      source: 'local-structured-generator'
    }
  };
}
