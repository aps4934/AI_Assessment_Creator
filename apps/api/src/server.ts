import http from 'node:http';
import express from 'express';
import cors from 'cors';
import { env } from './env.js';
import { router } from './routes.js';
import { initSocket } from './socket.js';
import { initializeQueue } from './queue.js';
import { connectMongo } from './mongo.js';

const app = express();
app.use(cors({ origin: env.corsOrigin, credentials: true }));
app.use(express.json({ limit: '2mb' }));
app.use('/api', router);

const server = http.createServer(app);
initSocket(server);
initializeQueue();

await connectMongo();

server.listen(env.port, () => {
  console.log(`VedaAI API running on http://localhost:${env.port}`);
});
