import { Router } from 'express';
import { assignmentInputSchema } from '@vedaai/shared';
import { createAssignment, getAssignment, getResult, listAssignments, updateAssignment } from './store.js';
import { enqueueGeneration } from './queue.js';

export const router = Router();

router.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'vedaai-api' });
});

router.get('/assignments', (_req, res) => {
  res.json({ data: listAssignments() });
});

router.post('/assignments', async (req, res) => {
  const parsed = assignmentInputSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Validation failed', issues: parsed.error.flatten() });
  }

  const assignment = createAssignment(parsed.data);
  const jobId = await enqueueGeneration(assignment.id);
  const next = updateAssignment(assignment.id, { jobId, status: 'processing' });

  res.status(201).json({
    assignment: next,
    jobId
  });
});

router.get('/assignments/:id', (req, res) => {
  const assignment = getAssignment(req.params.id);
  if (!assignment) {
    return res.status(404).json({ error: 'Assignment not found' });
  }
  res.json({ data: assignment });
});

router.get('/assignments/:id/result', (req, res) => {
  const result = getResult(req.params.id);
  if (!result) {
    return res.status(404).json({ error: 'Result not available' });
  }
  res.json({ data: result });
});

router.post('/assignments/:id/regenerate', async (req, res) => {
  const assignment = getAssignment(req.params.id);
  if (!assignment) {
    return res.status(404).json({ error: 'Assignment not found' });
  }

  const jobId = await enqueueGeneration(assignment.id);
  const next = updateAssignment(assignment.id, { jobId, status: 'processing' });
  res.json({ assignment: next, jobId });
});
