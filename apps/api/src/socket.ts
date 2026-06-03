import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import type { GenerationProgressEvent } from '@vedaai/shared';
import { env } from './env.js';

let io: Server | null = null;

export function initSocket(server: HttpServer): Server {
  io = new Server(server, {
    cors: {
      origin: env.corsOrigin,
      credentials: true
    }
  });

  io.on('connection', socket => {
    socket.on('assignment:join', (assignmentId: string) => {
      if (assignmentId) {
        socket.join(assignmentId);
      }
    });
  });

  return io;
}

export function emitProgress(event: GenerationProgressEvent): void {
  io?.to(event.assignmentId).emit('assignment:progress', event);
  io?.to(event.assignmentId).emit(`assignment:${event.status}`, event);
}

export function emitCompleted(assignmentId: string): void {
  io?.to(assignmentId).emit('assignment:completed', { assignmentId });
}

export function emitFailed(assignmentId: string, message: string): void {
  io?.to(assignmentId).emit('assignment:failed', { assignmentId, message });
}
