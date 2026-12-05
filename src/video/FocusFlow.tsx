import React from "react";
import { interpolate, spring, useCurrentFrame } from "remotion";
import type { Scene, RenderData } from "../domain/storyboard";
import { diagramTiming } from "../domain/motion-timing";
import { useDesign } from "./DesignContext";
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
export function FocusFlow({
  scene,
  variant,
  audioSeconds,
  words,
  timing,
}: {
  scene: Extract<Scene, { type: "diagram" }>;
  variant: "row" | "triangle";
  audioSeconds: number;
  words?: RenderData["tracks"][number]["words"];
  timing?: "aligned" | "estimated";
}) {
  const frame = useCurrentFrame(),
    time = frame / 30,
    config = useDesign(),
    motion = config.motion.enabled;
  const plan = diagramTiming(scene, audioSeconds, words, timing);
  const active = plan.steps.findIndex((s) => time >= s.start && time < s.end);
  const shown =
    active >= 0 ? active : time >= audioSeconds ? scene.edges.length - 1 : -1;
  const positions =
    variant === "row"
      ? scene.nodes.map((_, i) => ({
          x: 160 + (i * 580) / (scene.nodes.length - 1),
          y: 145,
        }))
      : scene.nodes.length === 2
        ? [
            { x: 200, y: 220 },
            { x: 700, y: 220 },
          ]
        : [
            { x: 450, y: 100 },
            { x: 180, y: 395 },
            { x: 720, y: 395 },
          ];
  let focusX = 450,
    focusY = 270;
  plan.steps.forEach((step, i) => {
    const edge = scene.edges[i],
      a = positions[scene.nodes.findIndex((n) => n.id === edge.from)],
      b = positions[scene.nodes.findIndex((n) => n.id === edge.to)];
    const p = interpolate(time, [step.start, step.start + 0.4], [0, 1], clamp),
      ease = p * p * (3 - 2 * p);
    focusX += ((a.x + b.x) / 2 - focusX) * ease;
    focusY += ((a.y + b.y) / 2 - focusY) * ease;
  });
  const zoom = motion ? 1.025 : 1;
  const title = shown < 0 ? scene.packetLabel : scene.edges[shown].label;
  // Wrap labels inside a fixed status panel instead of shrinking long text.
  const lines: string[] = [];
  for (const word of title
    .split(/\s+/)
    .flatMap((word) => word.match(/.{1,40}/gu) ?? [])) {
    if (!lines.length || (lines.at(-1)! + " " + word).length > 43)
      lines.push(word);
    else lines[lines.length - 1] += " " + word;
  }
  return (
    <svg
      viewBox="0 0 900 760"
      width="100%"
      height="100%"
      aria-label={scene.title}
    >
      <g
        transform={`translate(${450 - 450 * zoom + (motion ? (450 - focusX) * 0.04 : 0)} ${270 - 270 * zoom + (motion ? (270 - focusY) * 0.04 : 0)}) scale(${zoom})`}
      >
        {scene.edges.map((edge, i) => {
          const a = positions[scene.nodes.findIndex((n) => n.id === edge.from)],
            b = positions[scene.nodes.findIndex((n) => n.id === edge.to)];
          const dx = b.x - a.x,
            dy = b.y - a.y,
            length = Math.hypot(dx, dy);
          const reverse = scene.edges.some(
            (other, j) =>
              j < i && other.from === edge.to && other.to === edge.from,
          );
          const control =
            variant === "row"
              ? { x: (a.x + b.x) / 2, y: 350 + i * 45 }
              : {
                  x: (a.x + b.x) / 2 - (dy / length) * (reverse ? 145 : 0),
                  y: (a.y + b.y) / 2 + (dx / length) * (reverse ? 145 : 0),
                };
          const anchor = (p: typeof a) => {
            const vx = control.x - p.x,
              vy = control.y - p.y,
              k = Math.min(
                137 / Math.max(0.001, Math.abs(vx)),
                83 / Math.max(0.001, Math.abs(vy)),
              );
            return { x: p.x + vx * k, y: p.y + vy * k };
          };
          const start = anchor(a),
            end = anchor(b),
            step = plan.steps[i];
          const progress = motion
            ? interpolate(time, [step.start, step.end], [0, 1], clamp)
            : 1;
          const point = (t: number) => ({
            x:
              (1 - t) ** 2 * start.x +
              2 * (1 - t) * t * control.x +
              t * t * end.x,
            y:
              (1 - t) ** 2 * start.y +
              2 * (1 - t) * t * control.y +
              t * t * end.y,
          });
          const packet = point(progress),
            current = i === active,
            done = time >= step.end;
          const d = `M${start.x} ${start.y}Q${control.x} ${control.y} ${end.x} ${end.y}`;
          return (
            <g
              key={i}
              opacity={
                motion
                  ? interpolate(
                      time,
                      [
                        Math.max(0, step.start - 0.3),
                        Math.max(0.01, step.start),
                      ],
                      [0, 1],
                      clamp,
                    )
                  : 1
              }
            >
              <path
                d={d}
                fill="none"
                stroke="var(--border)"
                strokeWidth="3"
                strokeDasharray="6 9"
              />
              <path
                d={d}
                fill="none"
                stroke={current ? "var(--accent)" : "var(--secondary)"}
                strokeWidth={current ? 5 : 3}
                opacity={done ? 0.6 : 1}
                pathLength={1}
                strokeDasharray="1"
                strokeDashoffset={1 - progress}
              />
              <path
                d="M-14-7L0 0L-14 7"
                transform={`translate(${end.x} ${end.y}) rotate(${(Math.atan2(end.y - control.y, end.x - control.x) * 180) / Math.PI})`}
                fill="none"
                stroke={current ? "var(--accent)" : "var(--secondary)"}
                strokeWidth="4"
                strokeLinecap="round"
              />
              {motion && current && (
                <>
                  {[0.04, 0.08, 0.12].map((lag, j) => {
                    const p = point(Math.max(0, progress - lag));
                    return (
                      <circle
                        key={lag}
                        cx={p.x}
                        cy={p.y}
                        r={7 - j}
                        fill="var(--accent)"
                        opacity={0.65 - j * 0.17}
                      />
                    );
                  })}
                  <circle
                    cx={packet.x}
                    cy={packet.y}
                    r="21"
                    fill="var(--accent)"
                    opacity=".15"
                  />
                  <circle
                    cx={packet.x}
                    cy={packet.y}
                    r="9"
                    fill="var(--accent)"
                  />
                </>
              )}
            </g>
          );
        })}
        {scene.nodes.map((node, i) => {
          const first = scene.edges.findIndex(
              (e) => e.from === node.id || e.to === node.id,
            ),
            start =
              first < 0 ? 0 : Math.max(0, plan.steps[first].start - 0.4) * 30;
          const reveal = motion
            ? interpolate(frame, [start, start + 10], [0, 1], clamp)
            : 1;
          const scale = motion
            ? 0.9 +
              0.1 *
                spring({
                  frame: Math.max(0, frame - start),
                  fps: 30,
                  config: { damping: 18, stiffness: 160 },
                })
            : 1;
          const selected =
            shown >= 0 &&
            (scene.edges[shown].from === node.id ||
              scene.edges[shown].to === node.id);
          const pulse =
            selected && motion && active >= 0
              ? 0.5 +
                0.5 * Math.sin((time - plan.steps[active].start) * Math.PI * 2)
              : 0;
          const p = positions[i];
          return (
            <g
              key={node.id}
              opacity={reveal}
              transform={`translate(${p.x} ${p.y + (1 - reveal) * 20}) scale(${scale})`}
            >
              {motion && selected && (
                <rect
                  x={-136 - pulse * 3}
                  y={-81 - pulse * 3}
                  width={272 + pulse * 6}
                  height={162 + pulse * 6}
                  rx="28"
                  fill="none"
                  stroke="var(--accent)"
                  opacity={0.15 + 0.2 * pulse}
                />
              )}
              <rect
                x="-130"
                y="-75"
                width="260"
                height="150"
                rx="23"
                fill={selected ? "var(--surfaceRaised)" : "var(--surface)"}
                stroke={selected ? "var(--accent)" : "var(--border)"}
                strokeWidth={selected ? 3 : 1.5}
              />
              <text
                textAnchor="middle"
                y="-27"
                fill="var(--secondary)"
                fontSize="30"
                fontWeight="800"
              >
                {node.icon}
              </text>
              <text
                textAnchor="middle"
                y="15"
                fill="var(--text)"
                fontSize="23"
                fontWeight="800"
              >
                {node.label}
              </text>
              <text
                textAnchor="middle"
                y="45"
                fill="var(--muted)"
                fontSize="17"
              >
                {node.subtitle}
              </text>
            </g>
          );
        })}
      </g>
      <rect
        x="30"
        y="585"
        width="840"
        height="155"
        rx="22"
        fill="var(--surface)"
        stroke="var(--border)"
      />
      <text
        x="65"
        y="620"
        fill="var(--secondary)"
        fontSize="18"
        fontWeight="700"
        letterSpacing="2"
      >
        {config.labels.step} {Math.max(0, shown + 1)} / {scene.edges.length}
      </text>
      {lines.slice(0, 3).map((line, i) => (
        <text
          key={i}
          x="65"
          y={657 + i * 28}
          fill="var(--text)"
          fontSize="26"
          fontWeight="700"
        >
          {line}
        </text>
      ))}
      <rect
        x="65"
        y="725"
        width={
          motion ? Math.max(0, Math.min(1, time / audioSeconds)) * 770 : 770
        }
        height="3"
        fill="var(--accent)"
      />
    </svg>
  );
}
