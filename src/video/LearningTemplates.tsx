import React from "react";
import { useCurrentFrame, interpolate } from "remotion";
import { type Scene, type RenderData, quizState } from "../domain/storyboard";
import { featuresTiming } from "../domain/motion-timing";
import { useDesign, useMotionFrame } from "./DesignContext";
import { appear, clamp, GREEN } from "./Visuals";
const panel = {
  border: "1px solid var(--border)",
  borderRadius: 22,
  background: "var(--surface)",
};
export function Quiz({
  scene,
  audioSeconds,
  variant,
}: {
  scene: Extract<Scene, { type: "quiz" }>;
  audioSeconds: number;
  variant: "cards" | "compact";
}) {
  const frame = useCurrentFrame();
  const f = useMotionFrame();
  const config = useDesign();
  const state = quizState(scene, audioSeconds, frame);
  const revealed = state.phase === "answer";
  return (
    <div data-template="quiz" style={{ width: "100%" }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 20,
          marginBottom: 20,
        }}
      >
        <div style={{ fontSize: 20, letterSpacing: 2, color: GREEN }}>
          {revealed
            ? config.labels.quizAnswer
            : state.phase === "countdown"
              ? config.labels.quizThink
              : config.labels.quizReady}
        </div>
        <div
          style={{
            width: 70,
            height: 70,
            borderRadius: "50%",
            border: "3px solid var(--accent)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 32,
            fontWeight: 900,
            color: GREEN,
            position: "relative",
          }}
        >
          <svg
            viewBox="0 0 80 80"
            width="80"
            height="80"
            style={{
              position: "absolute",
              inset: -5,
              transform: "rotate(-90deg)",
            }}
            aria-hidden="true"
          >
            <circle
              cx="40"
              cy="40"
              r="37"
              fill="none"
              stroke="var(--border)"
              strokeWidth="4"
            />
            <circle
              cx="40"
              cy="40"
              r="37"
              fill="none"
              stroke="var(--accent)"
              strokeWidth="5"
              pathLength={1}
              strokeDasharray="1"
              strokeDashoffset={
                state.phase === "answer"
                  ? 1
                  : state.phase === "question"
                    ? 0
                    : config.motion.enabled
                      ? (frame - state.countdownStart) /
                        (state.revealStart - state.countdownStart)
                      : 1 - state.remaining / scene.countdownSeconds
              }
              strokeLinecap="round"
            />
          </svg>
          {revealed ? "✓" : state.phase === "countdown" ? state.remaining : "?"}
        </div>
      </div>
      <div
        style={{
          fontSize: 34,
          fontWeight: 800,
          lineHeight: 1.25,
          marginBottom: 24,
          overflowWrap: "anywhere",
        }}
      >
        {scene.question}
      </div>
      <div style={{ display: "grid", gap: 12 }}>
        {scene.options.map((option, i) => {
          const correct = revealed && i === scene.answerIndex;
          return (
            <div
              key={i}
              style={{
                ...panel,
                background: correct
                  ? "var(--accent)"
                  : variant === "cards"
                    ? "var(--surface)"
                    : "transparent",
                color: correct ? "var(--onAccent)" : "var(--text)",
                padding: "16px 22px",
                display: "flex",
                alignItems: "center",
                gap: 20,
                opacity:
                  revealed && !correct
                    ? 0.45
                    : interpolate(f, [i * 6, i * 6 + 12], [0, 1], clamp),
                transform: `translateX(${(1 - appear(f, i * 6)) * 35}px)`,
              }}
            >
              <span style={{ fontSize: 24, fontWeight: 900, width: 28 }}>
                {String.fromCharCode(65 + i)}
              </span>
              <span
                style={{
                  fontSize: 28,
                  lineHeight: 1.3,
                  overflowWrap: "anywhere",
                }}
              >
                {option}
              </span>
              {correct && <span style={{ marginLeft: "auto" }}>✓</span>}
            </div>
          );
        })}
      </div>
      <div
        style={{
          marginTop: 20,
          padding: 20,
          minHeight: 104,
          boxSizing: "border-box",
          ...panel,
          visibility: revealed ? "visible" : "hidden",
          fontSize: 27,
          lineHeight: 1.35,
          color: "var(--secondary)",
          overflowWrap: "anywhere",
        }}
      >
        {revealed ? scene.explanation : ""}
      </div>
    </div>
  );
}
export function Comparison({
  scene,
  variant,
}: {
  scene: Extract<Scene, { type: "comparison" }>;
  variant: "table" | "cards";
}) {
  const f = useMotionFrame();
  return (
    <div data-template="comparison">
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 16,
          marginBottom: 18,
        }}
      >
        {scene.columns.map((column, i) => (
          <div
            key={i}
            style={{
              padding: 24,
              borderRadius: 20,
              background: i === 0 ? "var(--accent)" : "var(--secondary)",
              color: "var(--onAccent)",
              fontSize: 34,
              fontWeight: 900,
              textAlign: "center",
              overflowWrap: "anywhere",
            }}
          >
            {column}
          </div>
        ))}
      </div>
      {scene.rows.map((row, i) => (
        <div
          key={i}
          style={{
            ...panel,
            background: variant === "cards" ? "var(--surface)" : "transparent",
            marginBottom: 14,
            padding: 22,
            opacity: interpolate(f, [i * 12, i * 12 + 15], [0, 1], clamp),
            transform: `translateY(${(1 - appear(f, i * 12)) * 30}px)`,
          }}
        >
          <div
            style={{
              fontSize: 21,
              color: "var(--muted)",
              letterSpacing: 1,
              marginBottom: 12,
            }}
          >
            {row.criterion}
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 24,
              fontSize: 28,
              lineHeight: 1.3,
            }}
          >
            <div style={{ overflowWrap: "anywhere" }}>{row.left}</div>
            <div
              style={{
                borderLeft: "1px solid var(--border)",
                paddingLeft: 24,
                overflowWrap: "anywhere",
              }}
            >
              {row.right}
            </div>
          </div>
        </div>
      ))}
      {scene.note && (
        <div
          style={{
            fontSize: 23,
            lineHeight: 1.35,
            color: "var(--muted)",
            marginTop: 20,
            overflowWrap: "anywhere",
          }}
        >
          {scene.note}
        </div>
      )}
    </div>
  );
}
export function Features({
  scene,
  variant,
  audioSeconds,
  words,
  timing,
}: {
  scene: Extract<Scene, { type: "features" }>;
  variant: "cards" | "list";
  audioSeconds?: number;
  words?: RenderData["tracks"][number]["words"];
  timing?: "estimated" | "aligned";
}) {
  const f = useMotionFrame();
  const time = useCurrentFrame();
  const cuePlan = scene.items.every((item) => item.cue)
    ? featuresTiming(scene, audioSeconds ?? 10, words, timing)
    : null;
  const activeStep =
    cuePlan?.source === "aligned"
      ? cuePlan.steps.findIndex(
          (s) => time / 30 >= s.start && time / 30 < s.end,
        )
      : -1;
  return (
    <div data-template="features" style={{ display: "grid", gap: 22 }}>
      {scene.items.map((item, i) => {
        const delayFrames =
          cuePlan?.source === "aligned"
            ? Math.max(0, Math.round(cuePlan.steps[i].start * 30) - 4)
            : i * 15;
        const highlighted = i === activeStep;
        return (
          <div
            key={i}
            style={{
              ...panel,
              background: highlighted
                ? "var(--surfaceRaised)"
                : variant === "cards"
                  ? "var(--surface)"
                  : "transparent",
              borderColor: highlighted ? "var(--accent)" : "var(--border)",
              padding: 28,
              display: "flex",
              gap: 24,
              alignItems: "flex-start",
              opacity: interpolate(
                f,
                [delayFrames, delayFrames + 15],
                [0, 1],
                clamp,
              ),
              transform: `translateY(${(1 - appear(f, delayFrames)) * 45}px)`,
            }}
          >
            <div
              style={{
                width: 64,
                height: 64,
                flexShrink: 0,
                borderRadius: 16,
                background: "var(--accent)",
                color: "var(--onAccent)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 32,
                fontWeight: 900,
              }}
            >
              {item.icon}
            </div>
            <div>
              <div
                style={{
                  fontSize: 34,
                  fontWeight: 800,
                  marginBottom: 12,
                  overflowWrap: "anywhere",
                }}
              >
                {item.feature}
              </div>
              <div
                style={{
                  fontSize: 28,
                  color: "var(--muted)",
                  lineHeight: 1.4,
                  overflowWrap: "anywhere",
                }}
              >
                {item.benefit}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
