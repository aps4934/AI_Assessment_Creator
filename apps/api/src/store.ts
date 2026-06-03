import { randomUUID } from 'node:crypto';
import type { AssignmentInput, AssignmentRecord, GeneratedPaper, JobState, ResultRecord } from '@vedaai/shared';
import { buildGeneratedPaper } from '@vedaai/shared';
import { mirrorAssignment, mirrorResult } from './mongo.js';

const assignments = new Map<string, AssignmentRecord>();
const results = new Map<string, ResultRecord>();

export function createAssignment(input: AssignmentInput): AssignmentRecord {
  const now = new Date().toISOString();
  const id = randomUUID();
  const record: AssignmentRecord = {
    id,
    input,
    status: 'queued',
    jobId: '',
    createdAt: now,
    updatedAt: now
  };
  assignments.set(id, record);
  void mirrorAssignment(record);
  return record;
}

export function updateAssignment(id: string, patch: Partial<AssignmentRecord>): AssignmentRecord | null {
  const current = assignments.get(id);
  if (!current) return null;
  const next = {
    ...current,
    ...patch,
    updatedAt: new Date().toISOString()
  } satisfies AssignmentRecord;
  assignments.set(id, next);
  void mirrorAssignment(next);
  return next;
}

export function getAssignment(id: string): AssignmentRecord | null {
  return assignments.get(id) ?? null;
}

export function saveResult(assignmentId: string, paper: GeneratedPaper, status: JobState = 'completed', error?: string): ResultRecord {
  const record: ResultRecord = {
    assignmentId,
    paper,
    status,
    error,
    updatedAt: new Date().toISOString()
  };
  results.set(assignmentId, record);
  updateAssignment(assignmentId, { status });
  void mirrorResult(record);
  return record;
}

export function getResult(assignmentId: string): ResultRecord | null {
  return results.get(assignmentId) ?? null;
}

export function generatePaperForAssignment(assignmentId: string): ResultRecord | null {
  const assignment = getAssignment(assignmentId);
  if (!assignment) return null;
  const paper = buildGeneratedPaper(assignment.input, assignmentId);
  return saveResult(assignmentId, paper, 'completed');
}

export function listAssignments(): AssignmentRecord[] {
  return Array.from(assignments.values());
}
