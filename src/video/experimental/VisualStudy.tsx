import React from "react";
import {
  AbsoluteFill,
  Sequence,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { VisualStudySchema, type VisualStudy } from "../../domain/visual-study";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const ink = "#f0f3ff",
  muted = "#9ca8c6",
  teal = "#64dfce";
function Icon({
  kind,
}: {
  kind: VisualStudy["scenes"][number]["nodes"][number]["symbol"];
}) {
  return (
    <g
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {kind === "message" ? (
        <path d="M-16-12H16V10H0L-10 18V10H-16Z" />
      ) : kind === "check" ? (
        <path d="M-14 0L-3 11L17-12" />
      ) : kind === "state" ? (
        <>
          <ellipse cy="-10" rx="17" ry="7" />
          <path d="M-17-10V12C-17 22 17 22 17 12V-10M-17 1C-17 11 17 11 17 1" />
        </>
      ) : kind === "tool" ? (
        <>
          <path d="M-10-15L-18 0L-10 15M10-15L18 0L10 15M4-17L-4 17" />
        </>
      ) : (
        <>
          <rect x="-14" y="-14" width="28" height="28" rx="7" />
          <path d="M-22-8H-14M-22 8H-14M14-8H22M14 8H22M-8-22V-14M8-22V-14M-8 14V22M8 14V22" />
        </>
      )}
    </g>
  );
}
function Scene({
  scene,
  accent,
  index,
}: {
  scene: VisualStudy["scenes"][number];
  accent: string;
  index: number;
}) {
  const frame = useCurrentFrame(),
    { fps, width, height } = useVideoConfig();
  const seconds = frame / fps,
    portrait = height > width;
  const enter = interpolate(frame, [0, 14], [0, 1], clamp);
  const exit = interpolate(
    frame,
    [scene.duration * fps - 10, scene.duration * fps - 1],
    [1, 0],
    clamp,
  );
  const active = scene.steps.find((s) => seconds >= s.start && seconds < s.end);
  const completed = scene.steps.filter((s) => seconds >= s.end);
  const status = active?.status ?? (completed.at(-1)?.status || scene.subtitle);
  const activeIds = new Set(active ? [active.from, active.to] : []);
  // Smoothly move a restrained camera between edge midpoints. Labels stay fixed.
  let focusX = 450,
    focusY = 400;
  for (const step of scene.steps) {
    const a = scene.nodes.find((n) => n.id === step.from)!;
    const b = scene.nodes.find((n) => n.id === step.to)!;
    const p = interpolate(
      seconds,
      [step.start, step.start + 0.45],
      [0, 1],
      clamp,
    );
    const eased = p * p * (3 - 2 * p);
    focusX += ((a.x + b.x) / 2 - focusX) * eased;
    focusY += ((a.y + b.y) / 2 - focusY) * eased;
  }
  const zoom = 1 + 0.035 * enter;
  const chart = (
    <svg
      viewBox="0 0 900 900"
      style={{ width: "100%", height: "100%", overflow: "visible" }}
    >
      <defs>
        <filter
          id={`glow-${index}`}
          x="-100%"
          y="-100%"
          width="300%"
          height="300%"
        >
          <feGaussianBlur stdDeviation="7" />
        </filter>
      </defs>
      <g
        transform={`translate(${450 - zoom * 450 + (450 - focusX) * 0.045} ${400 - zoom * 400 + (400 - focusY) * 0.045}) scale(${zoom})`}
      >
        {scene.steps.map((step, i) => {
          const a = scene.nodes.find((n) => n.id === step.from)!,
            b = scene.nodes.find((n) => n.id === step.to)!;
          const dx = b.x - a.x,
            dy = b.y - a.y,
            len = Math.hypot(dx, dy);
          const c = {
            x: (a.x + b.x) / 2 - (dy / len) * step.bend,
            y: (a.y + b.y) / 2 + (dx / len) * step.bend,
          };
          const anchor = (node: typeof a) => {
            const vx = c.x - node.x,
              vy = c.y - node.y;
            const k = Math.min(
              130 / Math.max(0.001, Math.abs(vx)),
              86 / Math.max(0.001, Math.abs(vy)),
            );
            return { x: node.x + vx * k, y: node.y + vy * k };
          };
          const start = anchor(a),
            end = anchor(b);
          const d = `M${start.x},${start.y} Q${c.x},${c.y} ${end.x},${end.y}`;
          const progress = interpolate(
              seconds,
              [step.start, step.end],
              [0, 1],
              clamp,
            ),
            current = active === step,
            done = seconds >= step.end;
          const t = progress,
            x = (1 - t) ** 2 * start.x + 2 * (1 - t) * t * c.x + t * t * end.x,
            y = (1 - t) ** 2 * start.y + 2 * (1 - t) * t * c.y + t * t * end.y;
          const labelX = 0.25 * start.x + 0.5 * c.x + 0.25 * end.x,
            labelY = 0.25 * start.y + 0.5 * c.y + 0.25 * end.y;
          return (
            <g
              key={i}
              opacity={interpolate(
                seconds,
                [Math.max(0, step.start - 0.3), step.start],
                [0, 1],
                clamp,
              )}
            >
              <path
                d={d}
                fill="none"
                stroke="#2c3650"
                strokeWidth="3"
                strokeDasharray="7 9"
              />
              <path
                d="M-15-7L0 0L-15 7"
                transform={`translate(${end.x} ${end.y}) rotate(${(Math.atan2(end.y - c.y, end.x - c.x) * 180) / Math.PI})`}
                fill="none"
                stroke={current ? teal : accent}
                strokeWidth="4"
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={current || done ? 1 : 0.25}
              />
              <path
                d={d}
                fill="none"
                stroke={current ? teal : accent}
                opacity={done ? 0.5 : 1}
                strokeWidth={current ? 5 : 3}
                pathLength={1}
                strokeDasharray="1"
                strokeDashoffset={1 - progress}
              />
              {(current ||
                (done &&
                  !(
                    active &&
                    [active.from, active.to].includes(step.from) &&
                    [active.from, active.to].includes(step.to)
                  ))) && (
                <g opacity={current ? 1 : 0.5}>
                  <rect
                    x={labelX - 88}
                    y={labelY - 20}
                    width="176"
                    height="40"
                    rx="20"
                    fill="#0d1528"
                    stroke={current ? teal : "#35405d"}
                  />
                  <text
                    x={labelX}
                    y={labelY + 7}
                    fill={current ? teal : muted}
                    textAnchor="middle"
                    fontSize="20"
                    fontWeight="600"
                  >
                    {step.label}
                  </text>
                </g>
              )}
              {current && (
                <>
                  {[0.04, 0.08, 0.12].map((lag, j) => {
                    const q = Math.max(0, t - lag);
                    return (
                      <circle
                        key={lag}
                        cx={
                          (1 - q) ** 2 * start.x +
                          2 * (1 - q) * q * c.x +
                          q * q * end.x
                        }
                        cy={
                          (1 - q) ** 2 * start.y +
                          2 * (1 - q) * q * c.y +
                          q * q * end.y
                        }
                        r={7 - j * 1.5}
                        fill={teal}
                        opacity={0.6 - j * 0.15}
                      />
                    );
                  })}
                  <circle
                    cx={x}
                    cy={y}
                    r="19"
                    fill={teal}
                    filter={`url(#glow-${index})`}
                  />
                  <circle cx={x} cy={y} r="8" fill="#fff" />
                </>
              )}
            </g>
          );
        })}
        {scene.nodes.map((node) => {
          const selected = activeIds.has(node.id),
            seen = completed.some((s) => s.to === node.id);
          const firstUse = scene.steps.find(
            (s) => s.from === node.id || s.to === node.id,
          )!.start;
          const revealFrame = Math.max(0, Math.round((firstUse - 0.4) * fps));
          const reveal = interpolate(
            frame,
            [revealFrame, revealFrame + 12],
            [0, 1],
            clamp,
          );
          const pop =
            0.88 +
            0.12 *
              spring({
                frame: Math.max(0, frame - revealFrame),
                fps,
                config: { damping: 17, stiffness: 170 },
              });
          const pulse = selected
            ? 0.5 + 0.5 * Math.sin((seconds - active!.start) * Math.PI * 2)
            : 0;
          return (
            <g
              key={node.id}
              opacity={reveal}
              transform={`translate(${node.x} ${node.y + (1 - reveal) * 22}) scale(${pop})`}
            >
              {selected && (
                <rect
                  x={-127 - pulse * 4}
                  y={-83 - pulse * 4}
                  width={254 + pulse * 8}
                  height={166 + pulse * 8}
                  rx="29"
                  fill="none"
                  stroke={teal}
                  strokeWidth="2"
                  opacity={0.15 + 0.22 * pulse}
                />
              )}
              <rect
                x="-121"
                y="-77"
                width="242"
                height="154"
                rx="24"
                fill={selected ? "#19263b" : "#111b2d"}
                stroke={selected ? teal : seen ? accent : "#35415b"}
                strokeWidth={selected ? 3 : 1.5}
              />
              <g
                transform="translate(0 -34)"
                style={{ color: selected ? teal : accent }}
              >
                <Icon kind={node.symbol} />
              </g>
              <text
                y="14"
                textAnchor="middle"
                fill={ink}
                fontSize="25"
                fontWeight="750"
              >
                {node.label}
              </text>
              <text y="44" textAnchor="middle" fill={muted} fontSize="17">
                {node.detail}
              </text>
              {seen && <circle cx="103" cy="-58" r="5" fill={teal} />}
            </g>
          );
        })}
      </g>
      <g transform="translate(35 826)">
        <rect width="830" height="64" rx="18" fill="#131f33" stroke="#34415d" />
        <circle cx="26" cy="32" r="5" fill={teal} />
        <text x="48" y="39" fill={ink} fontSize="21">
          {status}
        </text>
      </g>
    </svg>
  );
  return (
    <AbsoluteFill
      style={{
        opacity: enter * exit,
        transform: `translateY(${(1 - enter) * 25 - (1 - exit) * 14}px)`,
        padding: portrait ? "240px 72px 180px" : "190px 100px 130px",
        display: "flex",
        flexDirection: portrait ? "column" : "row",
        gap: portrait ? 20 : 70,
      }}
    >
      <div
        style={{
          width: portrait ? "100%" : 700,
          flexShrink: 0,
          alignSelf: portrait ? undefined : "center",
        }}
      >
        <div
          style={{
            fontSize: 22,
            letterSpacing: 4,
            fontWeight: 700,
            color: accent,
            marginBottom: 26,
          }}
        >
          {scene.eyebrow}
        </div>
        <div
          style={{
            fontSize: portrait ? 92 : 84,
            lineHeight: 1.04,
            fontWeight: 850,
            letterSpacing: -4,
            whiteSpace: "pre-line",
          }}
        >
          {scene.title}
        </div>
        <div
          style={{
            fontSize: portrait ? 32 : 30,
            lineHeight: 1.5,
            color: muted,
            marginTop: 26,
            maxWidth: 820,
          }}
        >
          {scene.subtitle}
        </div>
        {!portrait && (
          <div
            style={{
              marginTop: 48,
              fontSize: 24,
              lineHeight: 1.6,
              color: teal,
            }}
          >
            {scene.footer}
          </div>
        )}
      </div>
      <div
        style={{
          height: portrait ? 980 : 760,
          flex: portrait ? undefined : 1,
          alignSelf: "center",
          width: portrait ? "100%" : undefined,
        }}
      >
        {chart}
      </div>
      {portrait && (
        <div
          style={{
            fontSize: 25,
            lineHeight: 1.5,
            color: muted,
            textAlign: "center",
            padding: "0 35px",
          }}
        >
          {scene.footer}
        </div>
      )}
    </AbsoluteFill>
  );
}
export function VisualStudyVideo({ study }: { study: VisualStudy }) {
  const data = VisualStudySchema.parse(study),
    frame = useCurrentFrame(),
    { fps, durationInFrames } = useVideoConfig();
  let cursor = 0;
  return (
    <AbsoluteFill
      style={{
        background: "#080e1b",
        color: ink,
        fontFamily: "Arial, sans-serif",
      }}
    >
      <AbsoluteFill
        style={{
          backgroundImage:
            "radial-gradient(circle at 75% 30%, #20305c55, transparent 50%), radial-gradient(#33426055 1px, transparent 1px)",
          backgroundSize: "100% 100%, 38px 38px",
        }}
      />
      <div
        style={{
          position: "absolute",
          top: 68,
          left: 72,
          right: 72,
          display: "flex",
          justifyContent: "space-between",
          fontSize: 21,
          letterSpacing: 2,
          color: muted,
        }}
      >
        <span>{data.brand}</span>
        <span>VISUAL STUDY / {durationInFrames / fps}s</span>
      </div>
      {data.scenes.map((scene, index) => {
        const from = cursor;
        const duration = Math.round(scene.duration * fps);
        cursor += duration;
        return (
          <Sequence key={index} from={from} durationInFrames={duration}>
            <Scene scene={scene} accent={data.accent} index={index} />
          </Sequence>
        );
      })}
      <div
        style={{
          position: "absolute",
          bottom: 75,
          left: 72,
          right: 72,
          height: 3,
          background: "#2c3650",
        }}
      >
        <div
          style={{
            width: `${(frame / (durationInFrames - 1)) * 100}%`,
            height: "100%",
            background: data.accent,
          }}
        />
      </div>
    </AbsoluteFill>
  );
}
