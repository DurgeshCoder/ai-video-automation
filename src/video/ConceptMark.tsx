import React from "react";
import { useMotionFrame } from "./DesignContext";

export function ConceptMark({
  symbol,
}: {
  symbol: "document" | "network" | "tokens";
}) {
  const frame = useMotionFrame();
  const nodes = [
    { x: 45, y: 90 },
    { x: 45, y: 210 },
    { x: 150, y: 55 },
    { x: 150, y: 150 },
    { x: 150, y: 245 },
    { x: 255, y: 90 },
    { x: 255, y: 210 },
  ];
  return (
    <svg width="320" height="320" viewBox="0 0 300 300" aria-label={symbol}>
      {symbol === "document" ? (
        <>
          <path
            d="M65 25H190L240 75V275H65Z"
            fill="var(--surfaceRaised)"
            stroke="var(--secondary)"
            strokeWidth="4"
          />
          <path
            d="M190 25V75H240"
            fill="none"
            stroke="var(--secondary)"
            strokeWidth="4"
          />
          {[105, 140, 175, 210].map((y, i) => (
            <g key={y}>
              <rect
                x="87"
                y={y - 6}
                width={i === 3 ? 85 : 128}
                height="12"
                rx="6"
                fill="var(--border)"
              />
              <rect
                x="87"
                y={y - 6}
                width={
                  (i === 3 ? 85 : 128) *
                  Math.min(1, Math.max(0, (frame - i * 9) / 20))
                }
                height="12"
                rx="6"
                fill="var(--accent)"
              />
            </g>
          ))}
          <circle
            cx="225"
            cy="225"
            r="44"
            fill="var(--background)"
            stroke="var(--accent)"
            strokeWidth="4"
          />
          <path
            d="M255 255L280 280"
            stroke="var(--accent)"
            strokeWidth="7"
            fill="none"
            strokeLinecap="round"
          />
        </>
      ) : symbol === "network" ? (
        <>
          {[
            [0, 2],
            [0, 3],
            [1, 3],
            [1, 4],
            [2, 5],
            [3, 5],
            [3, 6],
            [4, 6],
          ].map(([a, b], i) => {
            const p = ((frame + i * 7) % 65) / 65;
            return (
              <g key={i}>
                <line
                  x1={nodes[a].x}
                  y1={nodes[a].y}
                  x2={nodes[b].x}
                  y2={nodes[b].y}
                  stroke="var(--border)"
                  strokeWidth="3"
                />
                <circle
                  cx={nodes[a].x + (nodes[b].x - nodes[a].x) * p}
                  cy={nodes[a].y + (nodes[b].y - nodes[a].y) * p}
                  r="5"
                  fill="var(--accent)"
                />
              </g>
            );
          })}
          {nodes.map((n, i) => (
            <g key={i}>
              <circle
                cx={n.x}
                cy={n.y}
                r="23"
                fill="var(--surfaceRaised)"
                stroke="var(--secondary)"
                strokeWidth="3"
              />
              <circle cx={n.x} cy={n.y} r="8" fill="var(--accent)" />
            </g>
          ))}
        </>
      ) : (
        <>
          {[0, 1, 2, 3, 4, 5].map((i) => {
            const reveal = Math.min(1, Math.max(0, (frame - i * 7) / 15));
            return (
              <g
                key={i}
                opacity={reveal}
                transform={`translate(${25 + (i % 3) * 88} ${60 + Math.floor(i / 3) * 120 + (1 - reveal) * 18})`}
              >
                <rect
                  width="70"
                  height="76"
                  rx="16"
                  fill="var(--surfaceRaised)"
                  stroke={i % 2 ? "var(--secondary)" : "var(--accent)"}
                  strokeWidth="3"
                />
                <path
                  d="M17 27H53M17 41H40M17 55H48"
                  fill="none"
                  stroke="var(--text)"
                  strokeWidth="4"
                  strokeLinecap="round"
                />
              </g>
            );
          })}
          <path
            d="M40 157H260"
            stroke="var(--border)"
            strokeWidth="3"
            strokeDasharray="7 6"
          />
        </>
      )}
    </svg>
  );
}
