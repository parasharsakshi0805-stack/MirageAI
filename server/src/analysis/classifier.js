import Groq from 'groq-sdk';
import { z } from 'zod';
import { config } from '../config.js';
import { Event } from '../models/Event.js';
import { Session } from '../models/Session.js';
import { classifyByRules } from './attackTable.js';

const classificationSchema = z.object({
  techniqueId: z.string().regex(/^T\d{4}(?:\.\d{3})?$/),
  techniqueName: z.string().min(1).max(120),
  tactic: z.string().min(1).max(60),
  severity: z.coerce.number().int().min(1).max(5),
  rationale: z.string().min(1).max(300),
});

const CLASSIFY_SYSTEM_PROMPT = `You are a threat intelligence analyst mapping Linux shell commands from an SSH honeypot to MITRE ATT&CK Enterprise techniques.
Return strict JSON only with no markdown or extra text matching this exact shape:
{"techniqueId":"T1082","techniqueName":"System Information Discovery","tactic":"Discovery","severity":2,"rationale":"Short factual sentence."}
Severity scale: 1 (benign/noise), 2 (recon/discovery), 3 (permission/suspicious), 4 (tool transfer/credential access/defense evasion/persistence/priv-esc), 5 (active impact/destructive/exfiltration).`;

let groqClient = null;

function getClient() {
  if (!config.GROQ_API_KEY || !config.GROQ_CLASSIFY_MODEL) {
    return null;
  }
  if (!groqClient) {
    groqClient = new Groq({ apiKey: config.GROQ_API_KEY });
  }
  return groqClient;
}

function extractJsonObject(raw) {
  const trimmed = (raw || '').trim();
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('No JSON object in classifier output');
  }
  return JSON.parse(trimmed.slice(start, end + 1));
}

async function classifyWithModel({ command, output, isAuthFailure }) {
  const client = getClient();
  if (!client) return null;

  const userPrompt = isAuthFailure
    ? `Event: Failed SSH password authentication attempt.\nCommand context: ${command}`
    : `Command: ${command}\nOutput snippet: ${(output || '').slice(0, 200)}`;

  const completion = await client.chat.completions.create({
    model: config.GROQ_CLASSIFY_MODEL,
    temperature: 0.1,
    max_tokens: 200,
    messages: [
      { role: 'system', content: CLASSIFY_SYSTEM_PROMPT },
      { role: 'user', content: userPrompt },
    ],
  });

  const raw = completion?.choices?.[0]?.message?.content ?? '';
  const parsed = classificationSchema.parse(extractJsonObject(raw));
  return {
    ...parsed,
    source: 'model',
  };
}

export function createClassifier(emitter) {
  return async function classifyEvent({
    sessionId,
    eventId,
    command,
    output = '',
    isAuthFailure = false,
    baitAccessed = false,
  }) {
    let classification = null;

    try {
      classification = await classifyWithModel({ command, output, isAuthFailure });
    } catch (err) {
      console.error('Classifier model fallback:', err.message);
      classification = null;
    }

    if (!classification) {
      classification = classifyByRules({ command, isAuthFailure });
    }

    if (baitAccessed) {
      classification.severity = Math.max(classification.severity, 4);
      if (!classification.rationale.toLowerCase().includes('accessed a bait file')) {
        classification.rationale = `Accessed a bait file. ${classification.rationale}`.trim();
      }
    }

    const updatedEvent = await Event.findByIdAndUpdate(
      eventId,
      { $set: { classification } },
      { new: true }
    );

    await Session.updateOne(
      { sessionId },
      {
        $max: { maxSeverity: classification.severity },
        $addToSet: { techniques: classification.techniqueId },
      }
    );

    if (updatedEvent) {
      emitter?.emitEventClassified(updatedEvent.toObject());
    }

    return classification;
  };
}
