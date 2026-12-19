import { useState } from 'react';
import {
  ChartBar,
  ChartDonut,
  ChartLineUp,
  GlobeHemisphereWest,
  Pulse,
  Target,
} from '@phosphor-icons/react';
import { getSeverityColor, getTacticMeta } from '../lib/tactics.js';

export function CadenceAreaChart({ buckets }) {
  const [activeIdx, setActiveIdx] = useState(null);
  const list = buckets && buckets.length > 0 ? buckets : [];
  const maxCount = Math.max(...list.map((b) => b.count || 0), 1);
  const total24h = list.reduce((sum, b) => sum + (b.count || 0), 0);

  let peakIdx = 0;
  for (let i = 1; i < list.length; i += 1) {
    if ((list[i].count || 0) > (list[peakIdx]?.count || 0)) {
      peakIdx = i;
    }
  }

  const width = 640;
  const height = 190;
  const padLeft = 34;
  const padRight = 14;
  const padTop = 18;
  const padBottom = 26;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const stepX = list.length > 1 ? plotW / (list.length - 1) : plotW;

  const points = list.map((b, i) => {
    const x = Math.round((padLeft + i * stepX) * 10) / 10;
    const y = Math.round((padTop + plotH - ((b.count || 0) / maxCount) * plotH) * 10) / 10;
    return { x, y, count: b.count || 0, hour: b.hour };
  });

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
    .join(' ');
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x} ${padTop + plotH} L ${points[0].x} ${padTop + plotH} Z`
      : '';

  const inspected = activeIdx !== null && points[activeIdx] ? points[activeIdx] : null;
  const readout = inspected
    ? `${inspected.hour.slice(11, 16)} UTC — ${inspected.count} ${inspected.count === 1 ? 'cmd' : 'cmds'}`
    : `${total24h} cmds · peak ${list[peakIdx]?.count || 0}/hr`;

  const midVal = Math.round(maxCount / 2);

  return (
    <div className="v3-chart-block">
      <div className="v3-chart-head">
        <span className="label-small v3-label-icon">
          <ChartLineUp weight="duotone" size={15} className="v3-icon" aria-hidden="true" />
          <span>24h attack cadence</span>
        </span>
        <span className="v3-chart-readout">{readout}</span>
      </div>
      <svg
        className="v3-svg-block"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`24-hour command cadence chart showing ${total24h} commands`}
      >
        <rect x={padLeft} y={padTop} width={plotW} height={plotH} fill="#FFFBF0" />

        <line x1={padLeft} y1={padTop} x2={width - padRight} y2={padTop} stroke="#D6CEF0" strokeWidth="1" strokeDasharray="3 4" />
        <line x1={padLeft} y1={padTop + plotH / 2} x2={width - padRight} y2={padTop + plotH / 2} stroke="#D6CEF0" strokeWidth="1" strokeDasharray="3 4" />
        <line x1={padLeft} y1={padTop + plotH} x2={width - padRight} y2={padTop + plotH} stroke="#1A1635" strokeWidth="1.5" />

        <text x={padLeft - 6} y={padTop + 4} textAnchor="end" className="v3-svg-axis">{maxCount}</text>
        <text x={padLeft - 6} y={padTop + plotH / 2 + 4} textAnchor="end" className="v3-svg-axis">{midVal}</text>
        <text x={padLeft - 6} y={padTop + plotH + 4} textAnchor="end" className="v3-svg-axis">0</text>

        {areaPath ? <path d={areaPath} fill="#DFF0FF" /> : null}
        {linePath ? <path d={linePath} fill="none" stroke="#0068CC" strokeWidth="2.5" strokeLinejoin="round" /> : null}

        {inspected ? (
          <line
            x1={inspected.x}
            y1={padTop}
            x2={inspected.x}
            y2={padTop + plotH}
            stroke="#E01E5A"
            strokeWidth="1.5"
            strokeDasharray="3 3"
          />
        ) : null}

        {points.map((p, idx) => {
          const isPeak = idx === peakIdx && p.count > 0;
          const isActive = idx === activeIdx;
          const showDot = p.count > 0 || isActive;
          return (
            <g key={p.hour}>
              {showDot ? (
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={isActive ? 6 : isPeak ? 5 : 3.5}
                  fill={isActive ? '#E01E5A' : isPeak ? '#FFD166' : '#0068CC'}
                  stroke="#1A1635"
                  strokeWidth={isPeak || isActive ? 1.5 : 0}
                />
              ) : null}
              <rect
                x={Math.max(padLeft, p.x - stepX / 2)}
                y={0}
                width={Math.max(stepX, 16)}
                height={padTop + plotH}
                fill="transparent"
                className="v3-hit-target"
                tabIndex={0}
                role="button"
                aria-label={`${p.hour.slice(11, 16)} UTC: ${p.count} commands`}
                onMouseEnter={() => setActiveIdx(idx)}
                onMouseLeave={() => setActiveIdx(null)}
                onFocus={() => setActiveIdx(idx)}
                onBlur={() => setActiveIdx(null)}
                onClick={() => setActiveIdx(isActive ? null : idx)}
              />
            </g>
          );
        })}

        {[0, 6, 12, 18, 23].map((i) => {
          const pt = points[i];
          if (!pt) return null;
          const anchor = i === 0 ? 'start' : i === 23 ? 'end' : 'middle';
          return (
            <text key={i} x={pt.x} y={height - 6} textAnchor={anchor} className="v3-svg-axis">
              {i === 23 ? 'now' : pt.hour?.slice(11, 16)}
            </text>
          );
        })}
      </svg>
    </div>
  );
}

export function TacticProportionChart({ techniqueFrequency, selectedTactic, onSelectTactic }) {
  const groups = new Map();
  let total = 0;

  for (const item of techniqueFrequency || []) {
    if (!(item.count > 0)) continue;
    const meta = getTacticMeta(item.tactic);
    const prev = groups.get(meta.tactic) || { ...meta, count: 0 };
    prev.count += item.count;
    groups.set(meta.tactic, prev);
    total += item.count;
  }

  const sorted = Array.from(groups.values()).sort((a, b) => b.count - a.count).slice(0, 6);
  const maxBar = Math.max(...sorted.map((g) => g.count), 1);
  const width = 440;
  const rowH = 30;
  const labelW = 104;
  const countW = 68;
  const barMaxW = width - labelW - countW - 8;
  const height = Math.max(sorted.length * rowH + 6, 40);

  return (
    <div className="v3-chart-block">
      <div className="v3-chart-head">
        <span className="label-small v3-label-icon">
          <ChartBar weight="duotone" size={15} className="v3-icon" aria-hidden="true" />
          <span>Tactic breakdown</span>
        </span>
        <span className="v3-chart-readout">
          {selectedTactic ? `Filter: ${selectedTactic}` : `${total} classified events`}
        </span>
      </div>

      {total === 0 ? (
        <p className="empty-state">No classified events yet.</p>
      ) : (
        <svg
          className="v3-svg-bar"
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label="Breakdown of classified commands by MITRE ATT&CK tactic"
        >
          {sorted.map((item, idx) => {
            const y = idx * rowH + 4;
            const barW = Math.max(8, (item.count / maxBar) * barMaxW);
            const pct = total > 0 ? Math.round((item.count / total) * 100) : 0;
            const isSelected = selectedTactic === item.tactic;

            return (
              <g
                key={item.tactic}
                className="v3-hit-target"
                tabIndex={0}
                role="button"
                aria-pressed={isSelected}
                aria-label={`${item.tactic}: ${item.count} events (${pct}%)`}
                onClick={() => onSelectTactic?.(isSelected ? '' : item.tactic)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectTactic?.(isSelected ? '' : item.tactic);
                  }
                }}
              >
                <text
                  x="0"
                  y={y + 15}
                  className="v3-svg-label"
                  fill={isSelected ? '#E01E5A' : '#1A1635'}
                  fontWeight={isSelected ? '600' : '500'}
                >
                  {item.short}
                </text>
                <rect x={labelW} y={y + 3} width={barMaxW} height="16" fill="#F3EEFF" />
                <rect
                  x={labelW}
                  y={y + 3}
                  width={barW}
                  height="16"
                  fill={item.color}
                  stroke={isSelected ? '#1A1635' : 'none'}
                  strokeWidth={isSelected ? 1.5 : 0}
                />
                <text x={width} y={y + 15} textAnchor="end" className="v3-svg-mono" fill="#1A1635">
                  {item.count} ({pct}%)
                </text>
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}

export function SessionTimelineChart({ events, activeStepCount, onSelectStep }) {
  const [hoveredSeq, setHoveredSeq] = useState(null);
  const list = events || [];
  if (list.length === 0) return null;

  const width = 880;
  const height = 185;
  const padLeft = 28;
  const padRight = 56;
  const padTop = 18;
  const padBottom = 28;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const points = list.map((ev, idx) => {
    const sev = ev.type === 'disconnect' ? 1 : ev.classification?.severity || (ev.type === 'auth' ? 2 : 1);
    const x =
      list.length === 1
        ? padLeft + plotW / 2
        : padLeft + (idx / (list.length - 1)) * plotW;
    const y = padTop + plotH - ((sev - 1) / 4) * plotH;
    return {
      idx,
      seq: ev.seq,
      sev,
      x,
      y,
      ev,
      color: getSeverityColor(sev),
    };
  });

  const stepPath = points
    .map((p, i) => {
      if (i === 0) return `M ${p.x} ${p.y}`;
      return `H ${p.x} V ${p.y}`;
    })
    .join(' ');

  const inspected = hoveredSeq !== null
    ? points.find((p) => p.seq === hoveredSeq)
    : activeStepCount > 0
      ? points[Math.min(activeStepCount - 1, points.length - 1)]
      : null;

  const yHigh = padTop;
  const yMed = padTop + plotH * 0.5;
  const yLow = padTop + plotH;

  return (
    <div className="v3-timeline-wrap">
      <div className="v3-chart-head">
        <span className="label-small v3-label-icon">
          <Pulse weight="duotone" size={15} className="v3-icon" aria-hidden="true" />
          <span>Session progression (severity 1–5 by event)</span>
        </span>
        <span className="v3-chart-readout">
          {inspected
            ? `#${inspected.seq}: ${inspected.ev.command || inspected.ev.type} (sev ${inspected.sev})`
            : 'Click any node to jump replay'}
        </span>
      </div>

      <svg
        className="v3-svg-timeline"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`Session escalation timeline across ${list.length} events`}
      >
        {/* Colored severity zones */}
        <rect x={padLeft} y={yHigh} width={plotW} height={plotH * 0.375} fill="#FFE2EB" />
        <rect x={padLeft} y={yHigh + plotH * 0.375} width={plotW} height={plotH * 0.25} fill="#FFEED4" />
        <rect x={padLeft} y={yHigh + plotH * 0.625} width={plotW} height={plotH * 0.375} fill="#DDF7EE" />

        <line x1={padLeft} y1={yHigh} x2={padLeft + plotW} y2={yHigh} stroke="#E01E5A" strokeWidth="1" strokeDasharray="3 3" />
        <line x1={padLeft} y1={yMed} x2={padLeft + plotW} y2={yMed} stroke="#B85D00" strokeWidth="1" strokeDasharray="3 3" />
        <line x1={padLeft} y1={yLow} x2={padLeft + plotW} y2={yLow} stroke="#1A1635" strokeWidth="1.5" />

        <text x={padLeft - 6} y={yHigh + 4} textAnchor="end" className="v3-svg-axis">5</text>
        <text x={padLeft - 6} y={yMed + 4} textAnchor="end" className="v3-svg-axis">3</text>
        <text x={padLeft - 6} y={yLow + 4} textAnchor="end" className="v3-svg-axis">1</text>

        <text x={padLeft + plotW + 8} y={yHigh + 12} className="v3-svg-axis" fill="#E01E5A">HIGH</text>
        <text x={padLeft + plotW + 8} y={yMed + 4} className="v3-svg-axis" fill="#B85D00">MED</text>
        <text x={padLeft + plotW + 8} y={yLow - 4} className="v3-svg-axis" fill="#007A5B">LOW</text>

        <path d={stepPath} fill="none" stroke="#1A1635" strokeWidth="2.25" />

        {points.map((p) => {
          const isCurrent = activeStepCount > 0 && p.idx === activeStepCount - 1;
          const isHovered = hoveredSeq === p.seq;
          return (
            <circle
              key={p.seq}
              cx={p.x}
              cy={p.y}
              r={isCurrent || isHovered ? 8.5 : 5.5}
              fill={p.color}
              stroke="#FFFBF0"
              strokeWidth="2"
              className="v3-hit-target"
              tabIndex={0}
              role="button"
              aria-label={`Event ${p.seq}: ${p.ev.command || p.ev.type}, severity ${p.sev}`}
              onMouseEnter={() => setHoveredSeq(p.seq)}
              onMouseLeave={() => setHoveredSeq(null)}
              onFocus={() => setHoveredSeq(p.seq)}
              onBlur={() => setHoveredSeq(null)}
              onClick={() => onSelectStep?.(p.idx + 1)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectStep?.(p.idx + 1);
                }
              }}
            />
          );
        })}

        <text x={padLeft} y={height - 6} className="v3-svg-axis">
          seq 1
        </text>
        <text x={padLeft + plotW} y={height - 6} textAnchor="end" className="v3-svg-axis">
          seq {list[list.length - 1]?.seq}
        </text>
      </svg>
    </div>
  );
}

export function DominantTechniquesChart({ techniques, selectedTechId, onSelectTech }) {
  const top = (techniques || []).filter((t) => t.count > 0).slice(0, 8);
  if (top.length === 0) return null;

  const maxCount = Math.max(...top.map((t) => t.count), 1);
  const rowH = 34;
  const labelW = 92;
  const countW = 42;
  const width = 560;
  const plotW = width - labelW - countW - 14;
  const height = top.length * rowH + 10;

  return (
    <div className="v3-chart-block">
      <div className="v3-chart-head">
        <span className="label-small v3-label-icon">
          <Target weight="duotone" size={15} className="v3-icon" aria-hidden="true" />
          <span>Dominant techniques (top {top.length})</span>
        </span>
        <span className="v3-chart-readout">Lollipop hit count</span>
      </div>

      <svg
        className="v3-svg-lollipop"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="Top MITRE ATT&CK techniques by hit count"
      >
        {top.map((item, idx) => {
          const y = idx * rowH + 20;
          const meta = getTacticMeta(item.tactic);
          const xEnd = labelW + (item.count / maxCount) * plotW;
          const isSelected = selectedTechId === item.techniqueId;

          return (
            <g
              key={item.techniqueId}
              className="v3-hit-target"
              tabIndex={0}
              role="button"
              aria-label={`${item.techniqueId} ${item.techniqueName}: ${item.count} hits`}
              onClick={() => onSelectTech?.(isSelected ? null : item)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectTech?.(isSelected ? null : item);
                }
              }}
            >
              <rect x={labelW} y={y - 7} width={plotW} height="14" fill="#F3EEFF" />
              <text
                x="0"
                y={y + 4}
                className="v3-svg-mono"
                fill={isSelected ? '#E01E5A' : '#1A1635'}
                fontWeight={isSelected ? '600' : '500'}
              >
                {item.techniqueId}
              </text>
              <line
                x1={labelW}
                y1={y}
                x2={xEnd}
                y2={y}
                stroke={meta.color}
                strokeWidth={isSelected ? 4.5 : 3.5}
              />
              <circle
                cx={xEnd}
                cy={y}
                r={isSelected ? 8.5 : 6.5}
                fill={meta.color}
                stroke="#FFFBF0"
                strokeWidth="2"
              />
              <text x={width} y={y + 4} textAnchor="end" className="v3-svg-mono" fill="#1A1635">
                {item.count}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function OriginAndIocCharts({ sessions, indicators, activeType, onSelectType }) {
  const ipMap = new Map();
  for (const s of sessions || []) {
    const ip = s.srcIp || 'unknown';
    const prev = ipMap.get(ip) || { ip, count: 0, maxSeverity: 1 };
    prev.count += 1;
    prev.maxSeverity = Math.max(prev.maxSeverity, s.maxSeverity || 1);
    ipMap.set(ip, prev);
  }
  const topIps = Array.from(ipMap.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);
  const maxIpCount = Math.max(...topIps.map((i) => i.count), 1);

  const counts = { ipv4: 0, url: 0, domain: 0 };
  for (const ind of indicators || []) {
    if (ind.type === 'ipv4') counts.ipv4 += 1;
    else if (ind.type === 'url') counts.url += 1;
    else if (ind.type === 'domain') counts.domain += 1;
  }
  const totalInd = counts.ipv4 + counts.url + counts.domain;

  const segments = [
    { key: 'ipv4', label: 'IPv4', count: counts.ipv4, color: '#0068CC' },
    { key: 'url', label: 'URL', count: counts.url, color: '#E01E5A' },
    { key: 'domain', label: 'Domain', count: counts.domain, color: '#7C2AE8' },
  ];

  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  let arcOffset = 0;

  return (
    <div className="v3-ind-analytics">
      <div className="v3-chart-block">
        <div className="v3-chart-head">
          <span className="label-small v3-label-icon">
            <GlobeHemisphereWest weight="duotone" size={15} className="v3-icon" aria-hidden="true" />
            <span>Source origins (sessions)</span>
          </span>
          <span className="v3-chart-readout">{ipMap.size} distinct IPs</span>
        </div>

        {topIps.length === 0 ? (
          <p className="empty-state">No source IPs recorded yet.</p>
        ) : (
          <svg
            className="v3-svg-origins"
            viewBox={`0 0 440 ${topIps.length * 34 + 8}`}
            role="img"
            aria-label="Top source IP addresses by session count"
          >
            {topIps.map((item, idx) => {
              const y = idx * 34 + 4;
              const barW = Math.max(10, (item.count / maxIpCount) * 235);
              const color = getSeverityColor(item.maxSeverity);
              return (
                <g key={item.ip}>
                  <text x="0" y={y + 17} className="v3-svg-mono" fill="#1A1635">
                    {item.ip}
                  </text>
                  <rect x="148" y={y + 4} width="235" height="18" fill="#F3EEFF" />
                  <rect x="148" y={y + 4} width={barW} height="18" fill={color} />
                  <text x="434" y={y + 17} textAnchor="end" className="v3-svg-mono" fill="#1A1635">
                    {item.count}
                  </text>
                </g>
              );
            })}
          </svg>
        )}
      </div>

      <div className="v3-chart-block">
        <div className="v3-chart-head">
          <span className="label-small v3-label-icon">
            <ChartDonut weight="duotone" size={15} className="v3-icon" aria-hidden="true" />
            <span>Indicator composition</span>
          </span>
          <span className="v3-chart-readout">{totalInd} unique</span>
        </div>

        <div className="v3-ring-row">
          <svg
            width="136"
            height="136"
            viewBox="0 0 136 136"
            role="img"
            aria-label={`Indicator types: ${counts.ipv4} IPv4, ${counts.url} URLs, ${counts.domain} domains`}
          >
            <circle cx="68" cy="68" r={radius} fill="none" stroke="#F3EEFF" strokeWidth="18" />
            {totalInd > 0
              ? segments.map((seg) => {
                  const len = (seg.count / totalInd) * circumference;
                  const dashOffset = -arcOffset;
                  arcOffset += len;
                  if (len <= 0) return null;
                  return (
                    <circle
                      key={seg.key}
                      cx="68"
                      cy="68"
                      r={radius}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth="18"
                      strokeDasharray={`${len} ${circumference - len}`}
                      strokeDashoffset={dashOffset}
                      transform="rotate(-90 68 68)"
                    />
                  );
                })
              : null}
            <text x="68" y="75" textAnchor="middle" className="v3-ring-total">
              {totalInd}
            </text>
          </svg>

          <div className="v3-ring-legend">
            {segments.map((seg) => {
              const isSelected = activeType === seg.key;
              return (
                <button
                  key={seg.key}
                  type="button"
                  className={`v3-legend-chip${isSelected ? ' is-active' : ''}`}
                  aria-pressed={isSelected}
                  onClick={() => onSelectType?.(isSelected ? '' : seg.key)}
                >
                  <span
                    className="v3-swatch-sq"
                    style={{ backgroundColor: seg.color }}
                    aria-hidden="true"
                  />
                  <span>{seg.label}</span>
                  <span className="mono">{seg.count}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
