import { create } from 'zustand';
import type { AssignmentInput, GeneratedPaper, JobState } from '@vedaai/shared';

const defaultForm: AssignmentInput = {
  title: 'Mid Term Assessment',
  subject: 'Mathematics',
  grade: 'Grade 8',
  dueDate: '',
  questionTypes: ['short', 'long'],
  numQuestions: 6,
  marksPerQuestion: 5,
  difficultySplit: {
    easy: 40,
    medium: 40,
    hard: 20
  },
  gradeSensitivity: 'basic',
  additionalInstructions: 'Focus on conceptual clarity and include one application-based question.',
  uploadedText: ''
  ,
  uploadedFileName: ''
};

type AssessmentState = {
  form: AssignmentInput;
  assignmentId: string;
  jobId: string;
  status: JobState | 'idle';
  stage: string;
  progress: number;
  message: string;
  error: string;
  paper: GeneratedPaper | null;
  socketConnected: boolean;
  setField: <K extends keyof AssignmentInput>(field: K, value: AssignmentInput[K]) => void;
  toggleQuestionType: (type: AssignmentInput['questionTypes'][number]) => void;
  resetForm: () => void;
  setAssignmentMeta: (payload: { assignmentId: string; jobId: string }) => void;
  setProgressState: (payload: { status: JobState | 'idle'; stage: string; progress: number; message: string }) => void;
  setPaper: (paper: GeneratedPaper | null) => void;
  setError: (message: string) => void;
  setSocketConnected: (value: boolean) => void;
};

export const useAssessmentStore = create<AssessmentState>(set => ({
  form: defaultForm,
  assignmentId: '',
  jobId: '',
  status: 'idle',
  stage: 'idle',
  progress: 0,
  message: 'Draft your assessment and launch generation.',
  error: '',
  paper: null,
  socketConnected: false,
  setField: (field, value) =>
    set(state => ({
      form: {
        ...state.form,
        [field]: value
      }
    })),
  toggleQuestionType: type =>
    set(state => {
      const exists = state.form.questionTypes.includes(type);
      return {
        form: {
          ...state.form,
          questionTypes: exists
            ? state.form.questionTypes.filter(questionType => questionType !== type)
            : [...state.form.questionTypes, type]
        }
      };
    }),
  resetForm: () => set({ form: defaultForm, status: 'idle', stage: 'idle', progress: 0, message: 'Draft your assessment and launch generation.', error: '', paper: null, assignmentId: '', jobId: '' }),
  setAssignmentMeta: payload => set({ assignmentId: payload.assignmentId, jobId: payload.jobId, status: 'processing', stage: 'queued', progress: 10, message: 'Assignment submitted to the generation queue.', error: '' }),
  setProgressState: payload => set({ status: payload.status, stage: payload.stage, progress: payload.progress, message: payload.message, error: payload.status === 'failed' ? payload.message : '' }),
  setPaper: paper => set({ paper, status: paper ? 'completed' : 'idle' }),
  setError: message => set({ error: message, status: 'failed', message }),
  setSocketConnected: value => set({ socketConnected: value })
}));
