import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { Scene, RenderData } from "../domain/storyboard";
import { infographicTiming, infographicState } from "../domain/infographics";
import { useDesign } from "./DesignContext";

type TimingProps = {
  audioSeconds: number;
  words?: RenderData["tracks"][number]["words"];
  timing?: "aligned" | "estimated";
};
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

export function Pipeline({
  scene,
  audioSeconds,
  words,
  timing,
}: TimingProps & { scene: Extract<Scene, { type: "text" }> }) {
  const frame = useCurrentFrame(),
    { fps } = useVideoConfig(),
    config = useDesign();
  const plan = infographicTiming(
    scene.points.length,
    scene.pointCues,
    audioSeconds,
    words,
    timing,
  );
  const state = infographicState(plan.steps, frame / fps);
  const enabled = config.motion.enabled;
  const spacing = 650 / scene.points.length;
  return (
    <div
      data-template="pipeline"
      style={{
        position: "relative",
        height: 740,
        flexShrink: 0,
        width: "100%",
      }}
    >
      <svg
        viewBox="0 0 900 740"
        width="100%"
        height="100%"
        style={{ position: "absolute", inset: 0 }}
        aria-hidden="true"
      >
        {scene.points.slice(1).map((_, i) => {
          const y = 70 + i * spacing;
          const p = enabled
            ? interpolate(
                frame / fps,
                [plan.steps[i].start, plan.steps[i + 1].start],
                [0, 1],
                clamp,
              )
            : 1;
          return (
            <g key={i}>
              <path
                d={`M60 ${y} V${y + spacing}`}
                stroke="var(--border)"
                strokeWidth="4"
                fill="none"
              />
              <path
                d={`M60 ${y} V${y + spacing}`}
                stroke="var(--accent)"
                strokeWidth="5"
                pathLength={1}
                strokeDasharray="1"
                strokeDashoffset={1 - p}
                fill="none"
              />
              {enabled && state.index === i && (
                <>
                  <circle
                    cx={60}
                    cy={y + spacing * p}
                    r="17"
                    fill="var(--accent)"
                    opacity=".2"
                  />
                  <circle
                    cx={60}
                    cy={y + spacing * p}
                    r="7"
                    fill="var(--accent)"
                  />
                </>
              )}
            </g>
          );
        })}
      </svg>
      {scene.points.map((point, i) => {
        const local = frame - plan.steps[i].start * fps;
        const enter = enabled
          ? spring({
              frame: Math.max(0, local),
              fps,
              config: { damping: 20, stiffness: 150 },
            })
          : 1;
        const current = state.index === i,
          reached = !enabled || state.index >= i;
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              top: 20 + i * spacing,
              left: "2%",
              right: 0,
              height: Math.min(135, spacing - 24),
              display: "flex",
              alignItems: "center",
              gap: 30,
            }}
          >
            <div
              style={{
                width: 84,
                height: 84,
                flexShrink: 0,
                borderRadius: 26,
                display: "grid",
                placeItems: "center",
                background: reached ? "var(--accent)" : "var(--surface)",
                border: "2px solid var(--border)",
                color: reached ? "var(--onAccent)" : "var(--muted)",
                fontSize: 32,
                fontWeight: 900,
                transform: `scale(${current && enabled ? 0.94 + 0.06 * enter : 1})`,
              }}
            >
              {i + 1}
            </div>
            <div
              style={{
                flex: 1,
                boxSizing: "border-box",
                padding: "16px 26px",
                borderRadius: 24,
                border: `2px solid ${current ? "var(--accent)" : "var(--border)"}`,
                background: current ? "var(--surfaceRaised)" : "var(--surface)",
                opacity: reached ? 1 : 0.35,
                transform: `translateX(${reached && enabled ? (1 - enter) * 22 : 0}px)`,
                fontSize: point.length > 65 ? 26 : 32,
                lineHeight: 1.3,
                fontWeight: current ? 800 : 600,
                overflowWrap: "anywhere",
              }}
            >
              {point}
            </div>
          </div>
        );
      })}
      <div
        style={{
          position: "absolute",
          bottom: 80,
          left: "16%",
          right: 0,
          display: "flex",
          gap: 10,
        }}
      >
        {scene.points.map((_, i) => (
          <div
            key={i}
            style={{
              flex: 1,
              height: 5,
              borderRadius: 5,
              background: "var(--border)",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                height: "100%",
                background: "var(--accent)",
                width: `${!enabled || i < state.index ? 100 : i === state.index ? state.progress * 100 : 0}%`,
              }}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

export function Spotlight({
  scene,
  audioSeconds,
  words,
  timing,
}: TimingProps & { scene: Extract<Scene, { type: "comparison" }> }) {
  const frame = useCurrentFrame(),
    { fps } = useVideoConfig(),
    config = useDesign();
  const plan = infographicTiming(
    scene.rows.length,
    scene.rowCues,
    audioSeconds,
    words,
    timing,
  );
  const state = infographicState(plan.steps, frame / fps);
  return (
    <div
      data-template="spotlight"
      style={{ display: "grid", gap: 18, width: "100%" }}
    >
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18 }}>
        {scene.columns.map((name, i) => (
          <div
            key={i}
            style={{
              padding: 26,
              borderRadius: 22,
              borderTop: `5px solid var(--${i ? "secondary" : "accent"})`,
              background: "var(--surfaceRaised)",
              fontSize: 36,
              fontWeight: 900,
              textAlign: "center",
              overflowWrap: "anywhere",
            }}
          >
            {name}
          </div>
        ))}
      </div>
      {scene.rows.map((row, i) => {
        const reached = !config.motion.enabled || state.index >= i,
          current = state.index === i;
        const reveal = config.motion.enabled
          ? interpolate(
              frame,
              [plan.steps[i].start * fps, plan.steps[i].start * fps + 10],
              [0, 1],
              clamp,
            )
          : 1;
        return (
          <div
            key={i}
            style={{
              padding: 20,
              border: `1px solid ${current ? "var(--secondary)" : "var(--border)"}`,
              borderRadius: 22,
              background: "var(--surface)",
              opacity: reached ? 0.5 + 0.5 * reveal : 0.3,
            }}
          >
            <div
              style={{
                fontSize: 22,
                color: "var(--muted)",
                marginBottom: 14,
                textAlign: "center",
              }}
            >
              {row.criterion}
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 24,
                fontSize: 30,
                lineHeight: 1.35,
              }}
            >
              {[row.left, row.right].map((value, j) => (
                <div
                  key={j}
                  style={{
                    padding: "8px 16px",
                    borderLeft: `3px solid var(--${j ? "secondary" : "accent"})`,
                    overflowWrap: "anywhere",
                    transform: `translateY(${(1 - reveal) * 8}px)`,
                  }}
                >
                  {value}
                </div>
              ))}
            </div>
          </div>
        );
      })}
      {scene.note && (
        <div
          style={{
            fontSize: 25,
            lineHeight: 1.35,
            color: "var(--muted)",
            overflowWrap: "anywhere",
          }}
        >
          {scene.note}
        </div>
      )}
    </div>
  );
}
