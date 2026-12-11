import { useState } from 'react';

const TACTICS = [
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

function normalizeTactic(rawTactic) {
  if (!rawTactic) return 'Execution';
  const lower = String(rawTactic).trim().toLowerCase();
  const exact = TACTICS.find((t) => t.toLowerCase() === lower);
  if (exact) return exact;
  const partial = TACTICS.find((t) => lower.includes(t.toLowerCase()));
  return partial || 'Execution';
}

function getHeatStep(count, maxCount) {
  if (!maxCount || maxCount <= 1) return 1;
  const ratio = count / maxCount;
  if (ratio <= 0.2) return 1;
  if (ratio <= 0.4) return 2;
  if (ratio <= 0.6) return 3;
  if (ratio <= 0.8) return 4;
  return 5;
}

export function TechniqueMatrix({ techniques }) {
  const [selectedTech, setSelectedTech] = useState(null);
  const observed = (techniques || []).filter((t) => t.count > 0);

  if (observed.length === 0) {
    return (
      <p className="empty-state">
        No ATT&amp;CK techniques observed yet. Connect with <code>ssh root@localhost -p 2222</code> and run commands to populate the matrix.
      </p>
    );
  }

  const maxCount = Math.max(...observed.map((t) => t.count), 1);

  const byTactic = new Map(TACTICS.map((t) => [t, []]));
  for (const item of observed) {
    const col = normalizeTactic(item.tactic);
    byTactic.get(col).push(item);
  }

  const maxRows = Math.max(...TACTICS.map((t) => byTactic.get(t).length), 1);

  return (
    <div className="matrix-section">
      <p className="matrix-scroll-hint">Scroll sideways to see more tactics.</p>
      <div className="matrix-scroll" role="region" aria-label="MITRE ATT&CK technique matrix" tabIndex={0}>
        <table className="matrix-table">
          <thead>
            <tr>
              {TACTICS.map((tactic) => (
                <th key={tactic} scope="col">
                  {tactic}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: maxRows }, (_, rowIdx) => (
              <tr key={rowIdx}>
                {TACTICS.map((tactic) => {
                  const cell = byTactic.get(tactic)[rowIdx];
                  if (!cell) {
                    return <td key={tactic} className="matrix-empty-cell" />;
                  }
                  const step = getHeatStep(cell.count, maxCount);
                  const isSelected = selectedTech?.techniqueId === cell.techniqueId;
                  return (
                    <td
                      key={tactic}
                      className={`matrix-cell heat-${step}${isSelected ? ' is-selected' : ''}`}
                      tabIndex={0}
                      role="button"
                      aria-pressed={isSelected}
                      onClick={() => setSelectedTech(isSelected ? null : cell)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedTech(isSelected ? null : cell);
                        }
                      }}
                    >
                      <div className="matrix-cell-id mono">{cell.techniqueId}</div>
                      <div className="matrix-cell-name">{cell.techniqueName}</div>
                      <div className="matrix-cell-count mono">{cell.count}</div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selectedTech ? (
        <p className="matrix-selection-bar">
          <span className="mono">{selectedTech.techniqueId}</span> — {selectedTech.techniqueName} ({normalizeTactic(selectedTech.tactic)}, {selectedTech.count} {selectedTech.count === 1 ? 'hit' : 'hits'})
        </p>
      ) : null}
    </div>
  );
}
