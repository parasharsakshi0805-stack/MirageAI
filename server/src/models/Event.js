import mongoose from 'mongoose';

const classificationSchema = new mongoose.Schema(
  {
    techniqueId: { type: String, required: true },
    techniqueName: { type: String, required: true },
    tactic: { type: String, required: true },
    severity: { type: Number, min: 1, max: 5, required: true },
    rationale: { type: String, required: true },
    source: { type: String, enum: ['model', 'rules'], required: true },
  },
  { _id: false }
);

const iocSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['ipv4', 'url', 'domain'],
      required: true,
    },
    value: {
      type: String,
      required: true,
    },
  },
  { _id: false }
);

const credentialsSchema = new mongoose.Schema(
  {
    username: { type: String, default: '' },
    password: { type: String, default: '' },
  },
  { _id: false }
);

const eventSchema = new mongoose.Schema(
  {
    sessionId: {
      type: String,
      required: true,
    },
    seq: {
      type: Number,
      required: true,
    },
    ts: {
      type: Date,
      required: true,
      default: Date.now,
    },
    type: {
      type: String,
      enum: ['auth', 'command', 'disconnect'],
      required: true,
    },
    command: {
      type: String,
      default: '',
    },
    output: {
      type: String,
      default: '',
    },
    classification: {
      type: classificationSchema,
      default: undefined,
    },
    iocs: {
      type: [iocSchema],
      default: [],
    },
    credentials: {
      type: credentialsSchema,
      default: undefined,
    },
  },
  {
    versionKey: false,
  }
);

eventSchema.index({ sessionId: 1, seq: 1 }, { unique: true });

export const Event = mongoose.model('Event', eventSchema);
