import Groq from 'groq-sdk';
import { z } from 'zod';
import { config } from '../config.js';
import { Session } from '../models/Session.js';
import { Event } from '../models/Event.js';

const profileSchema = z.object({
  level: z.enum(['automated bot', 'opportunistic', 'hands-on']),
  intent: z.string().min(1).max(200),
  narrative: z.string().min(1).max(900),
  actions: z.array(z.string().min(1).max(240)).length(3),
});

const PROFILER_SYSTEM_PROMPT = `You are a senior threat intelligence analyst summarizing an SSH honeypot session.
Return strict JSON only with no markdown or code fences:
{
  "level": "automated bot" | "opportunistic" | "hands-on",
  "intent": "Short phrase describing primary attacker objective",
  "narrative": "At most 90 words, past tense, factual summary of observed commands and behaviour.",
  "actions": ["Short defensive recommendation 1", "Short defensive recommendation 2", "Short defensive recommendation 3"]
}`;

let groqClient = null;

function getClient() {
  if (!config.GROQ_API_KEY || !config.GROQ_SIM_MODEL) {
    return null;
  }
  if (!groqClient) {
    groqClient = new Groq({ apiKey: config.GROQ_API_KEY });
  }
  return groqClient;
}

function clampWords(text, maxWords = 90) {
  const words = text.trim().split(/\s+/);
  if (words.length <= maxWords) return text.trim();
  return `${words.slice(0, maxWords).join(' ').replace(/[.,;:\s]+$/, '')}.`;
}

function extractJsonObject(raw) {
  const trimmed = (raw || '').trim();
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('No JSON object in profiler output');
  }
  return JSON.parse(trimmed.slice(start, end + 1));
}

function buildFallbackProfile(session, events) {
  const cmdEvents = events.filter((e) => e.type === 'command');
  const count = cmdEvents.length;
  const maxSev = session.maxSeverity || 1;
  const techniques = Array.from(new Set(session.techniques || []));
  const iocs = cmdEvents.flatMap((e) => e.iocs || []).map((i) => i.value);
  const uniqueIocs = Array.from(new Set(iocs));

  let level = 'opportunistic';
  if (count <= 4 && maxSev <= 2) {
    level = 'automated bot';
  } else if (count >= 7 || maxSev >= 4) {
    level = 'hands-on';
  }

  let intent = 'System discovery and reconnaissance';
  if (techniques.includes('T1105') || uniqueIocs.length > 0) {
    intent = 'Payload staging and host enumeration';
  } else if (techniques.includes('T1003.008')) {
    intent = 'Credential harvesting and host reconnaissance';
  }

  const parts = [
    `A session from ${session.srcIp} authenticated as ${session.username || 'unknown'} and executed ${count} command${count === 1 ? '' : 's'}.`,
  ];
  if (techniques.length > 0) {
    parts.push(`Observed ATT&CK techniques included ${techniques.slice(0, 5).join(', ')}.`);
  }
  if (uniqueIocs.length > 0) {
    parts.push(`Commands referenced external indicators including ${uniqueIocs.slice(0, 3).join(', ')}.`);
  }

  const narrative = clampWords(parts.join(' '), 90);

  const actions = [
    `Block or rate-limit source IP ${session.srcIp} at the perimeter firewall.`,
    'Disable SSH password authentication and enforce key-based access only.',
    uniqueIocs.length > 0
      ? `Add ${uniqueIocs[0]} to outbound firewall and proxy blocklists.`
      : 'Audit local user accounts, authorized_keys, and cron jobs for unauthorized persistence.',
  ];

  return { level, intent, narrative, actions };
}

export function createProfiler(emitter) {
  return async function profileSession(sessionId) {
    const session = await Session.findOne({ sessionId }).lean();
    if (!session) return null;

    const events = await Event.find({ sessionId }).sort({ seq: 1 }).lean();
    const cmdEvents = events.filter((e) => e.type === 'command');

    let profile = null;
    const client = getClient();

    if (client && cmdEvents.length > 0) {
      const commandSummary = cmdEvents
        .map((e) => {
          const tech = e.classification
            ? `${e.classification.techniqueId} (${e.classification.techniqueName}, sev ${e.classification.severity})`
            : 'unclassified';
          return `#${e.seq}: ${e.command} -> ${tech}`;
        })
        .join('\n');

      const userPrompt = [
        `Source IP: ${session.srcIp}`,
        `Username: ${session.username || 'unknown'}`,
        `Command count: ${cmdEvents.length}`,
        `Max severity: ${session.maxSeverity}`,
        'Commands and classifications:',
        commandSummary,
      ].join('\n');

      try {
        const completion = await client.chat.completions.create({
          model: config.GROQ_SIM_MODEL,
          temperature: 0.2,
          max_tokens: 350,
          messages: [
            { role: 'system', content: PROFILER_SYSTEM_PROMPT },
            { role: 'user', content: userPrompt },
          ],
        });

        const raw = completion?.choices?.[0]?.message?.content ?? '';
        const parsed = profileSchema.parse(extractJsonObject(raw));
        profile = {
          ...parsed,
          narrative: clampWords(parsed.narrative, 90),
        };
      } catch (err) {
        console.error('Profiler model fallback:', err.message);
        profile = null;
      }
    }

    if (!profile) {
      profile = buildFallbackProfile(session, events);
    }

    const updated = await Session.findOneAndUpdate(
      { sessionId },
      { $set: { profile } },
      { new: true }
    );

    if (updated) {
      emitter?.emitSessionProfile(updated.toObject());
      return updated.toObject();
    }
    return null;
  };
}
