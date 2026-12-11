import mongoose from 'mongoose';

const profileSchema = new mongoose.Schema(
  {
    level: {
      type: String,
      enum: ['automated bot', 'opportunistic', 'hands-on'],
      required: true,
    },
    intent: {
      type: String,
      required: true,
    },
    narrative: {
      type: String,
      required: true,
    },
    actions: {
      type: [String],
      required: true,
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length === 3,
        message: 'Profile actions must contain exactly 3 items',
      },
    },
  },
  { _id: false }
);

const sessionSchema = new mongoose.Schema(
  {
    sessionId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    srcIp: {
      type: String,
      required: true,
      index: true,
    },
    srcPort: {
      type: Number,
      required: true,
    },
    clientVersion: {
      type: String,
      default: '',
    },
    username: {
      type: String,
      default: '',
    },
    startedAt: {
      type: Date,
      required: true,
      default: Date.now,
      index: true,
    },
    endedAt: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: ['active', 'ended'],
      default: 'active',
      index: true,
    },
    commandCount: {
      type: Number,
      default: 0,
    },
    maxSeverity: {
      type: Number,
      min: 1,
      max: 5,
      default: 1,
    },
    techniques: {
      type: [String],
      default: [],
    },
    fsState: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    profile: {
      type: profileSchema,
      default: undefined,
    },
  },
  {
    versionKey: false,
  }
);

export const Session = mongoose.model('Session', sessionSchema);
