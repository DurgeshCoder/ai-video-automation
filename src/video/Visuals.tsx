import React from "react";
import { ConceptMark } from "./ConceptMark";
import {
  interpolate,
  spring,
  useCurrentFrame,
  Img,
  staticFile,
} from "remotion";
import { useDesign, useMotionFrame } from "./DesignContext";
import type { Scene, RenderData } from "../domain/storyboard";
import { activeCodeLine, textPointsTiming } from "../domain/motion-timing";
import { tokenizeCodeLine } from "./syntax";
export const GREEN = "var(--accent)",
  CYAN = "var(--secondary)";
export const clamp = {
  extrapolateLeft: "clamp",
  extrapolateRight: "clamp",
} as const;
export function appear(f: number, delay = 0) {
  return spring({
    frame: Math.max(0, f - delay),
    fps: 30,
    config: { damping: 17, stiffness: 105 },
  });
}
export function StackMark({ size = 180 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 200 200">
      <defs>
        <linearGradient id="redis-stack" x2="1" y2="1">
          <stop stopColor="var(--accent)" />
          <stop offset="1" stopColor="var(--secondary)" />
        </linearGradient>
      </defs>
      {[115, 85, 55].map((y) => (
        <g key={y}>
          <path
            d={`M20 ${y} L100 ${y - 32} L180 ${y} V${y + 18} L100 ${y + 50} L20 ${y + 18}Z`}
            fill="var(--surfaceRaised)"
            stroke="var(--background)"
            strokeWidth="3"
          />
          <path
            d={`M20 ${y} L100 ${y - 32} L180 ${y} L100 ${y + 32} Z`}
            fill="url(#redis-stack)"
          />
        </g>
      ))}
      <path
        d="M85 42 L123 54 L103 62 L124 70 L83 78 L100 65 L73 57Z"
        fill="var(--onAccent)"
      />
    </svg>
  );
}
export function Hero({
  scene,
  variant,
}: {
  scene: Extract<Scene, { type: "title" | "outro" }>;
  variant: "orbit" | "minimal";
}) {
  const f = useMotionFrame();
  const hero = scene.hero;
  if (!hero) return null;
  return (
    <div
      style={{
        height: "100%",
        position: "relative",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {variant === "orbit" &&
        [0, 1, 2].map((i) => (
          <div
            key={i}
            style={{
              position: "absolute",
              width: 380 + i * 150,
              height: 380 + i * 150,
              border: `1px solid ${i === 0 ? "color-mix(in srgb, var(--accent) 25%, transparent)" : "color-mix(in srgb, var(--text) 5%, transparent)"}`,
              borderRadius: "50%",
              transform: `scale(${appear(f, i * 6)}) rotate(${f * (i % 2 ? -0.12 : 0.12)}deg)`,
            }}
          >
            <div
              style={{
                position: "absolute",
                left: "50%",
                top: -6,
                width: 12,
                height: 12,
                background: i === 1 ? CYAN : GREEN,
                borderRadius: 20,
                boxShadow: `0 0 25px ${GREEN}`,
              }}
            />
          </div>
        ))}
      <div
        style={{
          transform: `translateY(${Math.sin(f / 24) * 12}px) scale(${appear(f, 6)})`,
          textAlign: "center",
        }}
      >
        {hero.symbol === "image" ? (
          <Img
            src={staticFile(hero.image!)}
            style={{ width: 290, height: 290, objectFit: "contain" }}
          />
        ) : hero.symbol === "document" ||
          hero.symbol === "network" ||
          hero.symbol === "tokens" ? (
          <ConceptMark symbol={hero.symbol} />
        ) : hero.symbol === "code" ? (
          <div style={{ fontSize: 180, color: GREEN }}>{"</>"}</div>
        ) : (
          <StackMark size={290} />
        )}
        <div style={{ fontSize: 58, fontWeight: 900, letterSpacing: 5 }}>
          {hero.title}
        </div>
        <div
          style={{
            fontSize: 21,
            color: GREEN,
            letterSpacing: 4,
            marginTop: 16,
          }}
        >
          {hero.subtitle}
        </div>
      </div>
      {hero.cards.map((label, i) => (
        <div
          key={label}
          style={{
            position: "absolute",
            ...(i === 0
              ? { left: 16, top: 44 }
              : i === 1
                ? { right: 16, top: 150 }
                : { left: 28, bottom: 36 }),
            maxWidth: 320,
            padding: "16px 22px",
            background: "var(--surface)",
            border: "1px solid var(--border)",
            borderRadius: 16,
            fontFamily: "'DejaVu Sans Mono', monospace",
            fontSize: 23,
            color: i === 1 ? CYAN : GREEN,
            transform: `translateY(${(1 - appear(f, 20 + i * 12)) * 70 + Math.sin(f / 22 + i) * 8}px)`,
            opacity: clamp01((f - 20 - i * 12) / 15),
          }}
        >
          {label}
        </div>
      ))}
    </div>
  );
}
const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
export function Flow({
  scene,
  duration,
  variant,
}: {
  scene: Extract<Scene, { type: "diagram" }>;
  duration: number;
  variant: "triangle" | "row";
}) {
  const f = useMotionFrame();
  const time = useCurrentFrame();
  const config = useDesign();
  const span = (duration - 25) / scene.edges.length;
  const step = Math.min(
    scene.edges.length - 1,
    Math.floor(Math.max(0, time - 15) / span),
  );
  const local = Math.max(0, time - 15 - step * span);
  const travel = config.motion.enabled
    ? interpolate(local, [8, span * 0.72], [0, 1], clamp)
    : 1;
  const e = scene.edges[step];
  const positions =
    variant === "row"
      ? scene.nodes.map((_, i) => ({
          x: 165 + i * (570 / (scene.nodes.length - 1)),
          y: 210,
        }))
      : [
          { x: 450, y: 100 },
          { x: 205, y: 460 },
          { x: 695, y: 460 },
        ];
  const a = positions[scene.nodes.findIndex((n) => n.id === e.from)];
  const b = positions[scene.nodes.findIndex((n) => n.id === e.to)];
  const routeY = 350 + step * 45;
  const phase = travel * 3;
  const packet =
    variant === "row"
      ? {
          x:
            phase < 1 ? a.x : phase < 2 ? a.x + (b.x - a.x) * (phase - 1) : b.x,
          y:
            phase < 1
              ? 288 + (routeY - 288) * phase
              : phase < 2
                ? routeY
                : routeY + (288 - routeY) * (phase - 2),
        }
      : { x: a.x + (b.x - a.x) * travel, y: a.y + (b.y - a.y) * travel };
  return (
    <div style={{ height: "100%" }}>
      <svg viewBox="0 0 900 760" width="100%" height="100%">
        {scene.edges.map((ed, i) => {
          const p = positions[scene.nodes.findIndex((n) => n.id === ed.from)],
            q = positions[scene.nodes.findIndex((n) => n.id === ed.to)];
          return (
            <path
              key={i}
              d={
                variant === "row"
                  ? `M ${p.x} 288 V ${350 + i * 45} H ${q.x} V 288`
                  : `M ${p.x} ${p.y} L ${q.x} ${q.y}`
              }
              fill="none"
              stroke={i === step ? GREEN : "var(--border)"}
              strokeWidth={i === step ? 5 : 2}
              strokeDasharray="8 12"
              strokeDashoffset={-f * 1.8}
            />
          );
        })}
        <circle cx={packet.x} cy={packet.y} r="25" fill={GREEN} opacity=".13" />
        <circle cx={packet.x} cy={packet.y} r="10" fill={GREEN} />
        {scene.nodes.map((n, i) => {
          const p = positions[i];
          const active = n.id === e.to;
          const scale = appear(f, i * 8);
          return (
            <g
              key={n.id}
              transform={`translate(${p.x},${p.y}) scale(${scale})`}
            >
              <rect
                x={variant === "row" ? -130 : -155}
                y="-78"
                width={variant === "row" ? 260 : 310}
                height="156"
                rx="25"
                fill={active ? "var(--surfaceRaised)" : "var(--surface)"}
                stroke={active ? GREEN : "var(--border)"}
                strokeWidth={active ? 3 : 1}
              />
              <text
                y="-17"
                textAnchor="middle"
                fill={active ? GREEN : CYAN}
                fontSize="35"
                fontWeight="800"
              >
                {n.icon}
              </text>
              <text
                y="25"
                textAnchor="middle"
                fill="var(--text)"
                fontSize="24"
                fontWeight="800"
              >
                {n.label}
              </text>
              <text
                y="55"
                textAnchor="middle"
                fill="var(--muted)"
                fontSize="17"
              >
                {n.subtitle}
              </text>
            </g>
          );
        })}
        <g
          transform={`translate(450 ${variant === "row" ? 530 : 290}) scale(${0.94 + 0.06 * Math.sin(f / 15)})`}
        >
          <rect
            x="-125"
            y="-27"
            width="250"
            height="54"
            rx="27"
            fill="var(--background)"
            stroke="var(--border)"
          />
          <text
            textAnchor="middle"
            y="8"
            fill={CYAN}
            fontFamily="monospace"
            fontSize="23"
          >
            {scene.packetLabel}
          </text>
        </g>
        <rect
          x="35"
          y="600"
          width="830"
          height="115"
          rx="25"
          fill="var(--accent)"
        />
        <text
          x="75"
          y="643"
          fill="var(--onAccent)"
          fontSize="18"
          fontWeight="800"
          letterSpacing="3"
        >
          {config.labels.step} {step + 1} / {scene.edges.length}
        </text>
        <text
          x="75"
          y="683"
          fill="var(--onAccent)"
          fontSize="30"
          fontWeight="800"
        >
          {e.label}
        </text>
      </svg>
    </div>
  );
}
export function CodePanel({
  scene,
  duration,
  variant,
  audioSeconds,
  words,
  timing,
}: {
  scene: Extract<Scene, { type: "code" }>;
  duration: number;
  variant: "editor" | "minimal";
  audioSeconds?: number;
  words?: RenderData["tracks"][number]["words"];
  timing?: "estimated" | "aligned";
}) {
  const f = useMotionFrame();
  const time = useCurrentFrame();
  const config = useDesign();
  const lines = scene.code.split("\n");
  const active = activeCodeLine(
    scene,
    lines.length,
    time / 30,
    audioSeconds ?? duration / 30,
    words,
    timing,
  );
  return (
    <div
      style={{
        border: "1px solid var(--border)",
        borderRadius: 28,
        background: "var(--surface)",
        overflow: "hidden",
        boxShadow: "0 35px 100px #0008",
        transform: `perspective(1400px) rotateY(${interpolate(f, [0, 30], [-8, 0], clamp)}deg)`,
      }}
    >
      <div
        style={{
          padding: "22px 30px",
          background: "var(--surfaceRaised)",
          display: "flex",
          gap: 12,
          alignItems: "center",
        }}
      >
        {variant === "editor" &&
          ["var(--secondary)", "var(--number)", GREEN].map((c) => (
            <span
              key={c}
              style={{ width: 14, height: 14, borderRadius: 20, background: c }}
            />
          ))}
        <span style={{ fontSize: 20, color: "var(--muted)", marginLeft: 15 }}>
          {scene.filename}
        </span>
      </div>
      <pre
        style={{
          fontFamily: "'DejaVu Sans Mono', monospace",
          fontSize: 25,
          lineHeight: 2.05,
          margin: 0,
          padding: "30px 20px",
        }}
      >
        {lines.map((line, i) => (
          <div
            key={i}
            style={{
              background:
                i === active
                  ? "color-mix(in srgb, var(--accent) 10%, transparent)"
                  : "transparent",
              borderLeft: `3px solid ${i === active ? GREEN : "transparent"}`,
              opacity: interpolate(f, [i * 4, i * 4 + 12], [0, 1], clamp),
              transform: `translateX(${(1 - appear(f, i * 4)) * 25}px)`,
            }}
          >
            <span
              style={{
                display: "inline-block",
                width: 45,
                textAlign: "center",
                color: i === active ? GREEN : "var(--muted)",
              }}
            >
              {i + 1}
            </span>
            {tokenizeCodeLine(line).map((token, j) => (
              <span
                key={j}
                style={{
                  color:
                    token.kind === "string"
                      ? GREEN
                      : token.kind === "keyword"
                        ? "var(--keyword)"
                        : token.kind === "number"
                          ? "var(--number)"
                          : token.kind === "comment"
                            ? "var(--muted)"
                            : "var(--text)",
                  fontStyle: token.kind === "comment" ? "italic" : "normal",
                }}
              >
                {token.text}
              </span>
            ))}
          </div>
        ))}
      </pre>
      <div
        style={{
          padding: "18px 28px",
          fontSize: 22,
          color: GREEN,
          borderTop: "1px solid var(--border)",
        }}
      >
        ▶ {scene.note}
      </div>
    </div>
  );
}
export function Points({
  scene,
  duration,
  variant,
  audioSeconds,
  words,
  timing,
}: {
  scene: Extract<Scene, { type: "text" }>;
  duration: number;
  variant: "cards" | "list";
  audioSeconds?: number;
  words?: RenderData["tracks"][number]["words"];
  timing?: "estimated" | "aligned";
}) {
  const f = useMotionFrame();
  const time = useCurrentFrame();
  const config = useDesign();
  const p = Math.min(1, time / duration);
  const cuePlan =
    scene.pointCues?.length === scene.points.length
      ? textPointsTiming(scene, audioSeconds ?? duration / 30, words, timing)
      : null;
  const activeStep =
    cuePlan?.source === "aligned"
      ? cuePlan.steps.findIndex(
          (s) => time / 30 >= s.start && time / 30 < s.end,
        )
      : -1;
  return (
    <div>
      {scene.timer && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 40,
            marginBottom: 36,
          }}
        >
          <svg width="180" height="180" viewBox="0 0 180 180">
            <circle
              cx="90"
              cy="90"
              r="74"
              stroke="var(--border)"
              strokeWidth="12"
              fill="none"
            />
            <circle
              cx="90"
              cy="90"
              r="74"
              stroke={GREEN}
              strokeWidth="12"
              fill="none"
              strokeDasharray={465}
              strokeDashoffset={465 * p}
              transform="rotate(-90 90 90)"
              strokeLinecap="round"
            />
            <text
              x="90"
              y="99"
              fill="var(--text)"
              textAnchor="middle"
              fontSize="42"
              fontWeight="800"
            >
              {Math.ceil(scene.timer.seconds * (1 - p))}
              {scene.timer.unit}
            </text>
          </svg>
          <div>
            <div style={{ fontSize: 38, fontWeight: 800 }}>
              {scene.timer.label}
            </div>
            <div style={{ fontSize: 22, color: "var(--muted)", marginTop: 12 }}>
              {scene.timer.note}
            </div>
          </div>
        </div>
      )}
      {scene.points.map((point, i) => {
        const delayFrames =
          cuePlan?.source === "aligned"
            ? Math.max(0, Math.round(cuePlan.steps[i].start * 30) - 4)
            : 15 + i * 18;
        const highlighted = i === activeStep;
        return (
          <div
            key={point}
            style={{
              padding: 26,
              marginBottom: 18,
              borderRadius: 22,
              background: highlighted
                ? "var(--surfaceRaised)"
                : variant === "cards"
                  ? "var(--surface)"
                  : "transparent",
              border:
                variant === "cards" || highlighted
                  ? `1px solid ${highlighted ? "var(--accent)" : "var(--border)"}`
                  : "none",
              borderBottom: "1px solid var(--border)",
              display: "flex",
              alignItems: "center",
              gap: 24,
              transform: `translateX(${(1 - appear(f, delayFrames)) * 100}px)`,
              opacity: clamp01((f - delayFrames) / 15),
            }}
          >
            <div style={{ color: GREEN, fontSize: 40, fontWeight: 900 }}>
              0{i + 1}
            </div>
            <div style={{ fontSize: 30, lineHeight: 1.4 }}>{point}</div>
          </div>
        );
      })}
    </div>
  );
}
