const RULES = [
  {
    pattern: /\/etc\/(?:passwd|shadow)\b/i,
    techniqueId: 'T1003.008',
    techniqueName: '/etc/passwd and /etc/shadow',
    tactic: 'Credential Access',
    severity: 4,
    rationale: 'Attempted to read system account or password files.',
  },
  {
    pattern: /\.bash_history\b/i,
    techniqueId: 'T1552.003',
    techniqueName: 'Unsecured Credentials: Bash History',
    tactic: 'Credential Access',
    severity: 4,
    rationale: 'Inspected shell command history for credentials or prior commands.',
  },
  {
    pattern: /\/home\/deploy\/notes\.txt|\/opt\/backups\b/i,
    techniqueId: 'T1005',
    techniqueName: 'Data from Local System',
    tactic: 'Collection',
    severity: 4,
    rationale: 'Accessed local operations notes or backup archives.',
  },
  {
    pattern: /\b(history\s+-c|unset\s+HISTFILE|rm\s+[^\n]*\.bash_history)\b/i,
    techniqueId: 'T1070.003',
    techniqueName: 'Clear Command History',
    tactic: 'Defense Evasion',
    severity: 4,
    rationale: 'Attempted to clear or disable shell command history.',
  },
  {
    pattern: /\b(wget|curl|scp)\b/i,
    techniqueId: 'T1105',
    techniqueName: 'Ingress Tool Transfer',
    tactic: 'Command and Control',
    severity: 4,
    rationale: 'Attempted to fetch or transfer external tooling onto the host.',
  },
  {
    pattern: /\b(useradd|adduser)\b/i,
    techniqueId: 'T1136.001',
    techniqueName: 'Create Account: Local Account',
    tactic: 'Persistence',
    severity: 4,
    rationale: 'Attempted to create a local system account.',
  },
  {
    pattern: /\bcrontab\b/i,
    techniqueId: 'T1053.003',
    techniqueName: 'Cron',
    tactic: 'Persistence',
    severity: 4,
    rationale: 'Inspected or modified scheduled cron jobs.',
  },
  {
    pattern: /\b(sudo|su)\b/i,
    techniqueId: 'T1548.003',
    techniqueName: 'Sudo and Sudo Caching',
    tactic: 'Privilege Escalation',
    severity: 4,
    rationale: 'Attempted privilege escalation or user switching via sudo/su.',
  },
  {
    pattern: /\b(chmod|chown)\b/i,
    techniqueId: 'T1222.002',
    techniqueName: 'Linux and Mac File and Directory Permissions Modification',
    tactic: 'Defense Evasion',
    severity: 3,
    rationale: 'Modified file permissions or ownership.',
  },
  {
    pattern: /\b(uname|lscpu)\b|\/etc\/os-release\b/i,
    techniqueId: 'T1082',
    techniqueName: 'System Information Discovery',
    tactic: 'Discovery',
    severity: 2,
    rationale: 'Enumerated operating system or hardware information.',
  },
  {
    pattern: /\b(whoami|id|w|who)\b/i,
    techniqueId: 'T1033',
    techniqueName: 'System Owner/User Discovery',
    tactic: 'Discovery',
    severity: 2,
    rationale: 'Enumerated current user identity or logged-in users.',
  },
  {
    pattern: /\b(ps|top)\b/i,
    techniqueId: 'T1057',
    techniqueName: 'Process Discovery',
    tactic: 'Discovery',
    severity: 2,
    rationale: 'Listed running processes on the system.',
  },
  {
    pattern: /\b(netstat|ss|ifconfig)\b|\bip\s+(?:a|addr|route)\b/i,
    techniqueId: 'T1016',
    techniqueName: 'System Network Configuration Discovery',
    tactic: 'Discovery',
    severity: 2,
    rationale: 'Inspected network interfaces, routes, or listening sockets.',
  },
  {
    pattern: /\b(ls|find|tree)\b/i,
    techniqueId: 'T1083',
    techniqueName: 'File and Directory Discovery',
    tactic: 'Discovery',
    severity: 2,
    rationale: 'Enumerated files or directories on the host.',
  },
];

export function classifyByRules({ command = '', isAuthFailure = false }) {
  if (isAuthFailure) {
    return {
      techniqueId: 'T1110',
      techniqueName: 'Brute Force',
      tactic: 'Credential Access',
      severity: 3,
      rationale: 'Failed SSH password authentication attempt.',
      source: 'rules',
    };
  }

  for (const rule of RULES) {
    if (rule.pattern.test(command)) {
      return {
        techniqueId: rule.techniqueId,
        techniqueName: rule.techniqueName,
        tactic: rule.tactic,
        severity: rule.severity,
        rationale: rule.rationale,
        source: 'rules',
      };
    }
  }

  return {
    techniqueId: 'T1059.004',
    techniqueName: 'Unix Shell',
    tactic: 'Execution',
    severity: 1,
    rationale: 'Executed a Unix shell command.',
    source: 'rules',
  };
}
