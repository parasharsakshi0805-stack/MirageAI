export const TACTIC_ORDER = [
  'Initial Access',
  'Execution',
  'Persistence',
  'Privilege Escalation',
  'Defense Evasion',
  'Credential Access',
  'Discovery',
  'Lateral Movement',
  'Collection',
  'Command and Control',
  'Exfiltration',
  'Impact',
];

const TACTIC_META = {
  'Initial Access': { color: '#7C2AE8', tint: '#EFE4FF', family: 'plum', short: 'Init' },
  Execution: { color: '#007A5B', tint: '#DDF7EE', family: 'moss', short: 'Exec' },
  Persistence: { color: '#E01E5A', tint: '#FFE2EB', family: 'signal', short: 'Persist' },
  'Privilege Escalation': { color: '#B85D00', tint: '#FFEED4', family: 'ochre', short: 'PrivEsc' },
  'Defense Evasion': { color: '#B85D00', tint: '#FFEED4', family: 'ochre', short: 'DefEv' },
  'Credential Access': { color: '#7C2AE8', tint: '#EFE4FF', family: 'plum', short: 'Creds' },
  Discovery: { color: '#0068CC', tint: '#DFF0FF', family: 'slate', short: 'Disc' },
  'Lateral Movement': { color: '#B85D00', tint: '#FFEED4', family: 'ochre', short: 'LatMov' },
  Collection: { color: '#007A5B', tint: '#DDF7EE', family: 'moss', short: 'Collect' },
  'Command and Control': { color: '#E01E5A', tint: '#FFE2EB', family: 'signal', short: 'C2' },
  Exfiltration: { color: '#7C2AE8', tint: '#EFE4FF', family: 'plum', short: 'Exfil' },
  Impact: { color: '#E01E5A', tint: '#FFE2EB', family: 'signal', short: 'Impact' },
};

export function normalizeTacticName(rawTactic) {
  if (!rawTactic) return 'Execution';
  const lower = String(rawTactic).trim().toLowerCase();
  const exact = TACTIC_ORDER.find((t) => t.toLowerCase() === lower);
  if (exact) return exact;
  const partial = TACTIC_ORDER.find((t) => lower.includes(t.toLowerCase()));
  return partial || 'Execution';
}

export function getTacticMeta(rawTactic) {
  const canonical = normalizeTacticName(rawTactic);
  return {
    tactic: canonical,
    ...(TACTIC_META[canonical] || TACTIC_META.Execution),
  };
}

export function getSeverityColor(severity) {
  const n = Number(severity) || 1;
  if (n >= 4) return '#E01E5A';
  if (n === 3) return '#B85D00';
  return '#007A5B';
}
