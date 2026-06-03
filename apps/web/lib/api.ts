import type { AssignmentInput, GeneratedPaper, ResultRecord } from '@vedaai/shared';

const baseUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${baseUrl}${path}`, {
    headers: {
      'Content-Type': 'application/json'
    },
    ...init
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new Error(payload?.error ?? 'Request failed');
  }

  return response.json() as Promise<T>;
}

export async function submitAssessment(input: AssignmentInput): Promise<{ assignment: { id: string }; jobId: string }> {
  return request('/api/assignments', {
    method: 'POST',
    body: JSON.stringify(input)
  });
}

export async function fetchResult(assignmentId: string): Promise<{ data: ResultRecord }> {
  return request(`/api/assignments/${assignmentId}/result`);
}

export async function regenerateAssessment(assignmentId: string): Promise<{ assignment: { id: string }; jobId: string }> {
  return request(`/api/assignments/${assignmentId}/regenerate`, { method: 'POST' });
}
