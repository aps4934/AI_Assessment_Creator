import { Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';
import type { AssignmentInput } from '@vedaai/shared';
import { buildStructuredPrompt, buildGeneratedPaper } from '@vedaai/shared';
import { env } from './env.js';
import { getAssignment, saveResult, updateAssignment } from './store.js';
import { emitCompleted, emitFailed, emitProgress } from './socket.js';

type GenerationJob = {
  assignmentId: string;
};

const queueName = 'paper-generation';
let queue: Queue<GenerationJob> | null = null;
let worker: Worker<GenerationJob> | null = null;
let connection: IORedis | null = null;

function localRun(assignmentId: string): void {
  const assignment = getAssignment(assignmentId);
  if (!assignment) return;
  emitProgress({
    assignmentId,
    jobId: assignment.jobId,
    status: 'processing',
    stage: 'prompt',
    progress: 35,
    message: buildStructuredPrompt(assignment.input)
  });
  const paper = buildGeneratedPaper(assignment.input, assignmentId);
  saveResult(assignmentId, paper, 'completed');
  emitProgress({
    assignmentId,
    jobId: assignment.jobId,
    status: 'completed',
    stage: 'completed',
    progress: 100,
    message: 'Question paper generated successfully.'
  });
  emitCompleted(assignmentId);
}

export function initializeQueue(): void {
  if (!env.redisUrl) {
    return;
  }

  connection = new IORedis(env.redisUrl, {
    maxRetriesPerRequest: null
  });

  queue = new Queue<GenerationJob>(queueName, { connection });

  worker = new Worker<GenerationJob>(
    queueName,
    async job => {
      const assignment = getAssignment(job.data.assignmentId);
      if (!assignment) {
        throw new Error('Assignment not found');
      }

      emitProgress({
        assignmentId: assignment.id,
        jobId: assignment.jobId,
        status: 'processing',
        stage: 'prompt',
        progress: 30,
        message: 'Structured prompt created.'
      });

      const paper = buildGeneratedPaper(assignment.input, assignment.id);
      saveResult(assignment.id, paper, 'completed');

      emitProgress({
        assignmentId: assignment.id,
        jobId: assignment.jobId,
        status: 'completed',
        stage: 'completed',
        progress: 100,
        message: 'Paper stored and ready.'
      });
      emitCompleted(assignment.id);
      return paper;
    },
    { connection }
  );
}

export async function enqueueGeneration(assignmentId: string): Promise<string> {
  const assignment = getAssignment(assignmentId);
  if (!assignment) {
    throw new Error('Assignment not found');
  }

  if (!queue) {
    updateAssignment(assignmentId, { status: 'processing', jobId: `local-${assignmentId}` });
    emitProgress({
      assignmentId,
      jobId: `local-${assignmentId}`,
      status: 'processing',
      stage: 'queued',
      progress: 10,
      message: 'Queued locally for generation.'
    });
    setTimeout(() => {
      try {
        localRun(assignmentId);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Generation failed';
        saveResult(assignmentId, buildGeneratedPaper(assignment.input, assignmentId), 'failed', message);
        emitFailed(assignmentId, message);
      }
    }, 900);
    return `local-${assignmentId}`;
  }

  const job = await queue.add(queueName, { assignmentId }, { removeOnComplete: true, removeOnFail: false });
  updateAssignment(assignmentId, { status: 'processing', jobId: job.id ?? '' });
  emitProgress({
    assignmentId,
    jobId: job.id ?? '',
    status: 'queued',
    stage: 'queued',
    progress: 10,
    message: 'Added to the generation queue.'
  });
  return job.id ?? '';
}

export async function closeQueue(): Promise<void> {
  await worker?.close();
  await queue?.close();
  await connection?.quit();
  worker = null;
  queue = null;
  connection = null;
}
