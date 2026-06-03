import mongoose, { Schema, type InferSchemaType } from 'mongoose';
import { env } from './env.js';

const assignmentSchema = new Schema({
  id: { type: String, required: true, unique: true, index: true },
  input: { type: Schema.Types.Mixed, required: true },
  status: { type: String, required: true },
  jobId: { type: String, required: true },
  createdAt: { type: String, required: true },
  updatedAt: { type: String, required: true }
}, { versionKey: false });

const resultSchema = new Schema({
  assignmentId: { type: String, required: true, unique: true, index: true },
  paper: { type: Schema.Types.Mixed, required: true },
  status: { type: String, required: true },
  error: { type: String },
  updatedAt: { type: String, required: true }
}, { versionKey: false });

export type AssignmentDocument = InferSchemaType<typeof assignmentSchema>;
export type ResultDocument = InferSchemaType<typeof resultSchema>;

const AssignmentModel = mongoose.models.Assignment ?? mongoose.model('Assignment', assignmentSchema);
const ResultModel = mongoose.models.Result ?? mongoose.model('Result', resultSchema);

let connectionPromise: Promise<typeof mongoose> | null = null;

export async function connectMongo(): Promise<void> {
  if (!env.mongoUrl || mongoose.connection.readyState === 1) {
    return;
  }

  connectionPromise ??= mongoose.connect(env.mongoUrl, { dbName: 'vedaai' });
  try {
    await connectionPromise;
  } catch (error) {
    connectionPromise = null;
    console.warn('MongoDB connection unavailable, falling back to memory store.', error);
  }
}

export function isMongoReady(): boolean {
  return mongoose.connection.readyState === 1;
}

export async function mirrorAssignment(document: AssignmentDocument): Promise<void> {
  if (!isMongoReady()) return;
  await AssignmentModel.findOneAndUpdate({ id: document.id }, document, { upsert: true, new: true });
}

export async function mirrorResult(document: ResultDocument): Promise<void> {
  if (!isMongoReady()) return;
  await ResultModel.findOneAndUpdate({ assignmentId: document.assignmentId }, document, { upsert: true, new: true });
}

export async function loadPersistedResult(assignmentId: string) {
  if (!isMongoReady()) return null;
  return ResultModel.findOne({ assignmentId }).lean();
}
