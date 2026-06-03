"use client";

import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import clsx from 'clsx';
import type { AssignmentInput, DifficultyLevel, GeneratedPaper, QuestionType } from '@vedaai/shared';
import { assignmentInputSchema, difficultyLevels, questionTypes } from '@vedaai/shared';
import { submitAssessment, fetchResult, regenerateAssessment } from '../lib/api';
import { getSocket } from '../lib/socket';
import { useAssessmentStore } from '../store/use-assessment-store';

const SUBJECT_OPTIONS = [
  'Mathematics',
  'Science',
  'English',
  'History',
  'Geography',
  'Computer Science using Python',
  'Physics',
  'Chemistry',
  'Biology'
];

const GRADE_OPTIONS = [
  'Grade 1','Grade 2','Grade 3','Grade 4','Grade 5','Grade 6','Grade 7','Grade 8','Grade 9','Grade 10','Grade 11','Grade 12'
];

const GRADE_SENSITIVITY_OPTIONS: { value: 'off'|'basic'|'strict'; label: string }[] = [
  { value: 'off', label: 'Off (no grade adjustments)' },
  { value: 'basic', label: 'Basic (auto)' },
  { value: 'strict', label: 'Strict (grade-specific)' }
];

const difficultyTone: Record<DifficultyLevel, string> = {
  easy: 'var(--good)',
  medium: 'var(--warning)',
  hard: 'var(--danger)'
};

const questionTypeLabels: Record<QuestionType, string> = {
  mcq: 'MCQ',
  short: 'Short Answer',
  long: 'Long Answer',
  'case-study': 'Case Study',
  essay: 'Essay'
};

function Badge({ children, tone }: { children: ReactNode; tone: string }) {
  return <span className="badge" style={{ borderColor: tone, color: tone }}>{children}</span>;
}

function InputField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
    </label>
  );
}

function SectionDivider({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="section-divider">
      <div>
        <p className="eyebrow">{subtitle}</p>
        <h2>{title}</h2>
      </div>
      <div className="divider-line" />
    </div>
  );
}

function PaperCard({ paper }: { paper: GeneratedPaper }) {
  return (
    <article className="paper-shell" id="paper-shell">
      <div className="paper-header">
        <div>
          <p className="paper-kicker">VEDA AI ASSESSMENT PAPER</p>
          <h3>{paper.paperTitle}</h3>
          <p className="paper-meta">{paper.subject} · {paper.grade} · {paper.duration} · {paper.totalMarks} marks</p>
        </div>
        <div className="paper-stamp">
          <span>Structured Output</span>
          <strong>{paper.metadata.generatedAt.slice(0, 10)}</strong>
        </div>
      </div>

      <section className="student-info">
        {paper.studentInfoFields.map(field => (
          <div key={field} className="student-line">
            <span>{field}</span>
            <span className="underline" />
          </div>
        ))}
      </section>

      <section className="instructions">
        <h4>Instructions</h4>
        <ol>
          {paper.instructions.map(instruction => <li key={instruction}>{instruction}</li>)}
        </ol>
      </section>

      {paper.sections.map((section, sectionIndex) => (
        <section key={section.id} className="paper-section">
          <div className="paper-section-head">
            <div>
              <h4>{section.title}</h4>
              <p>{section.instruction}</p>
            </div>
            <span className="section-index">{String.fromCharCode(65 + sectionIndex)}</span>
          </div>

          <div className="question-list">
            {section.questions.map(question => (
              <div className="question-row" key={question.id}>
                <div className="question-number">{question.displayNumber}</div>
                <div className="question-body">
                  <p>{question.text}</p>
                  {question.choices && question.choices.length > 0 ? (
                    <ol type="A" className="mcq-choices">
                      {question.choices.map((choice, idx) => (
                        <li key={idx} className="mcq-choice">{choice}</li>
                      ))}
                    </ol>
                  ) : null}
                  <div className="question-tags">
                    <Badge tone={difficultyTone[question.difficulty]}>{question.difficulty}</Badge>
                    <Badge tone="var(--accent)">{questionTypeLabels[question.type]}</Badge>
                  </div>
                </div>
                <div className="marks-chip">{question.marks} marks</div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </article>
  );
}

export function AssessmentStudio() {
  const {
    form,
    assignmentId,
    jobId,
    status,
    stage,
    progress,
    message,
    error,
    paper,
    socketConnected,
    setField,
    toggleQuestionType,
    setAssignmentMeta,
    setProgressState,
    setPaper,
    setError,
    setSocketConnected,
    resetForm
  } = useAssessmentStore();
  const [submitted, setSubmitted] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<string[]>([]);

  useEffect(() => {
    if (!form.dueDate) {
      const nextWeek = new Date();
      nextWeek.setDate(nextWeek.getDate() + 7);
      setField('dueDate', nextWeek.toISOString().slice(0, 10));
    }
  }, [form.dueDate, setField]);

  useEffect(() => {
    const socket = getSocket();
    socket.on('connect', () => setSocketConnected(true));
    socket.on('disconnect', () => setSocketConnected(false));
    socket.on('assignment:progress', payload => {
      setProgressState(payload);
    });
    socket.on('assignment:completed', async ({ assignmentId: completedId }) => {
      if (!completedId) return;
      try {
        const response = await fetchResult(completedId);
        setPaper(response.data.paper);
      } catch {
        setError('Generation finished, but the result could not be fetched.');
      }
    });
    socket.on('assignment:failed', ({ message: failureMessage }) => {
      setError(failureMessage ?? 'Generation failed.');
    });

    return () => {
      socket.off('connect');
      socket.off('disconnect');
      socket.off('assignment:progress');
      socket.off('assignment:completed');
      socket.off('assignment:failed');
    };
  }, [setError, setPaper, setProgressState, setSocketConnected]);

  const canPrint = Boolean(paper);

  const previewMetrics = useMemo(() => [
    { label: 'Questions', value: form.numQuestions.toString() },
    { label: 'Marks each', value: form.marksPerQuestion.toString() },
    { label: 'Types', value: form.questionTypes.join(', ') || 'None' }
  ], [form.marksPerQuestion, form.numQuestions, form.questionTypes]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(false);
    setFieldErrors([]);

    const parsed = assignmentInputSchema.safeParse(form);
    if (!parsed.success) {
      setFieldErrors(parsed.error.issues.map(issue => issue.message));
      setError('Please fix the highlighted validation issues before generating.');
      return;
    }

    try {
      const response = await submitAssessment(parsed.data);
      setAssignmentMeta({ assignmentId: response.assignment.id, jobId: response.jobId });
      setSubmitted(true);
      const socket = getSocket();
      socket.emit('assignment:join', response.assignment.id);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Submission failed');
    }
  }

  async function handleFileUpload(file: File | null) {
    if (!file) return;
    if (file.type === 'text/plain' || file.name.endsWith('.txt')) {
      const text = await file.text();
      setField('uploadedText', text.slice(0, 12000));
      setField('uploadedFileName', file.name);
      return;
    }

    setField('uploadedFileName', file.name);
    setField('uploadedText', `Uploaded file: ${file.name}. PDF text extraction can be added for production parsing.`);
  }

  async function handleRegenerate() {
    if (!assignmentId) return;
    try {
      setProgressState({ status: 'processing', stage: 'regenerating', progress: 15, message: 'Regeneration queued.' });
      await regenerateAssessment(assignmentId);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Regeneration failed');
    }
  }

  function handleDownload() {
    window.print();
  }

  return (
    <main className="studio">
      <section className="hero-panel">
        <div className="hero-copy">
          <p className="eyebrow">Teacher assessment studio</p>
          <h1>Generate a structured assessment paper in one flow.</h1>
          <p className="hero-text">
            Create assignments, stream generation over WebSocket, and render the final paper in a clean exam format with sections, questions, difficulty, and marks.
          </p>
        </div>
        <div className="hero-stats">
          <div className="stat-card">
            <span>Socket</span>
            <strong>{socketConnected ? 'Live' : 'Connecting'}</strong>
          </div>
          <div className="stat-card">
            <span>Status</span>
            <strong>{status}</strong>
          </div>
          <div className="stat-card">
            <span>Queue stage</span>
            <strong>{stage}</strong>
          </div>
        </div>
      </section>

      <div className="workspace">
        <section className="form-panel">
          <SectionDivider title="Assignment creation" subtitle="Input" />
          <form className="assessment-form" onSubmit={handleSubmit}>
            <div className="form-grid">
              <InputField label="Assignment title">
                <input value={form.title} onChange={event => setField('title', event.target.value)} placeholder="Mid Term Assessment" />
              </InputField>
              <InputField label="Subject">
                <select value={form.subject} onChange={event => setField('subject', event.target.value)}>
                  <option value="">Select subject</option>
                  {SUBJECT_OPTIONS.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                </select>
              </InputField>
              <InputField label="Grade / class">
                <select value={form.grade} onChange={event => setField('grade', event.target.value)}>
                  <option value="">Select grade</option>
                  {GRADE_OPTIONS.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                </select>
              </InputField>
              <InputField label="Due date">
                <input type="date" value={form.dueDate} onChange={event => setField('dueDate', event.target.value)} />
              </InputField>
              <InputField label="Number of questions">
                <input type="number" min={1} value={form.numQuestions} onChange={event => setField('numQuestions', Number(event.target.value))} />
              </InputField>
              <InputField label="Marks per question">
                <input type="number" min={1} value={form.marksPerQuestion} onChange={event => setField('marksPerQuestion', Number(event.target.value))} />
              </InputField>
              <InputField label="Grade sensitivity">
                <select value={form.gradeSensitivity} onChange={event => setField('gradeSensitivity', event.target.value as any)}>
                  {GRADE_SENSITIVITY_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                </select>
              </InputField>
            </div>

            <div className="panel-block">
              <div className="block-head">
                <span>Question types</span>
                <small>Select at least one format</small>
              </div>
              <div className="type-grid">
                {questionTypes.map(type => (
                  <button
                    key={type}
                    type="button"
                    className={clsx('type-pill', form.questionTypes.includes(type) && 'active')}
                    onClick={() => toggleQuestionType(type)}
                  >
                    {questionTypeLabels[type]}
                  </button>
                ))}
              </div>
            </div>

            <div className="panel-block">
              <div className="block-head">
                <span>Difficulty distribution</span>
                <small>Percent values are interpreted by the generator</small>
              </div>
              <div className="split-grid">
                {difficultyLevels.map(level => (
                  <label className="split-field" key={level}>
                    <span>{level}</span>
                    <input
                      type="number"
                      min={0}
                      value={form.difficultySplit[level]}
                      onChange={event =>
                        setField('difficultySplit', {
                          ...form.difficultySplit,
                          [level]: Number(event.target.value)
                        })
                      }
                    />
                  </label>
                ))}
              </div>
            </div>

            <InputField label="Additional instructions">
              <textarea
                rows={5}
                value={form.additionalInstructions}
                onChange={event => setField('additionalInstructions', event.target.value)}
                placeholder="Include application questions, mark one optional bonus question, etc."
              />
            </InputField>

            <InputField label="Optional source text">
              <textarea
                rows={6}
                value={form.uploadedText}
                onChange={event => setField('uploadedText', event.target.value)}
                placeholder="Paste lesson notes or extracted file text here."
              />
            </InputField>

            <InputField label="Optional file upload">
              <input
                type="file"
                accept=".pdf,.txt,text/plain,application/pdf"
                onChange={event => handleFileUpload(event.target.files?.[0] ?? null)}
              />
              {form.uploadedFileName ? <small className="upload-note">Selected file: {form.uploadedFileName}</small> : null}
            </InputField>

            <div className="form-actions">
              <button type="submit" className="primary-button">Generate Question Paper</button>
              <button type="button" className="secondary-button" onClick={resetForm}>Reset</button>
              <button type="button" className="secondary-button" onClick={handleRegenerate} disabled={!assignmentId}>Regenerate</button>
            </div>

            <div className="inline-status">
              <span>{message}</span>
              <strong>{progress}%</strong>
            </div>

            {(fieldErrors.length > 0 || error) && (
              <div className="error-box">
                {fieldErrors.map(item => <p key={item}>{item}</p>)}
                {error ? <p>{error}</p> : null}
              </div>
            )}
          </form>
        </section>

        <section className="preview-panel">
          <SectionDivider title="Structured output" subtitle="Result" />
          <div className="preview-rail">
            {previewMetrics.map(metric => (
              <div key={metric.label} className="metric-card">
                <span>{metric.label}</span>
                <strong>{metric.value}</strong>
              </div>
            ))}
          </div>

          {paper ? <PaperCard paper={paper} /> : (
            <div className="placeholder-paper">
              <p className="eyebrow">Waiting for generation</p>
              <h3>Your exam paper will appear here in sectioned format.</h3>
              <p>
                Once the backend completes processing, the question paper is rendered as a proper assessment document with student lines, section titles, difficulty labels, and marks.
              </p>
            </div>
          )}

          <div className="action-bar">
            <button className="primary-button" type="button" onClick={handleDownload} disabled={!canPrint}>Download PDF</button>
            <button className="secondary-button" type="button" onClick={handleRegenerate} disabled={!assignmentId}>Regenerate</button>
          </div>

          {submitted && assignmentId ? <p className="submission-note">Submission active for job {jobId || assignmentId}.</p> : null}
        </section>
      </div>
    </main>
  );
}
