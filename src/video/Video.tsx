import React from "react";
import {
  AbsoluteFill,
  Sequence,
  Html5Audio,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
  interpolate,
  Img,
} from "remotion";
import {
  RenderDataSchema,
  timeline,
  type RenderData,
  type Scene,
} from "../domain/storyboard";
import { GREEN, CYAN, appear, clamp } from "./Visuals";
import {
  DesignContext,
  useDesign,
  useMotionFrame,
  themeVariables,
} from "./DesignContext";
import { captionDisplayWords } from "../domain/captions";
import { SceneVisual } from "./registry";
function SceneView({
  scene,
  duration,
  audioSeconds,
  alignedWords,
  timing,
  index,
  count,
}: {
  scene: Scene;
  duration: number;
  audioSeconds: number;
  alignedWords?: RenderData["tracks"][number]["words"];
  timing: "estimated" | "aligned";
  index: number;
  count: number;
}) {
  const time = useCurrentFrame();
  const f = useMotionFrame();
  const config = useDesign();
  const { width, height } = useVideoConfig();
  const portrait = height > width;
  const entry = appear(f);
  const transition = config.motion.enabled ? config.motion.transition : "none";
  const exit =
    transition === "none"
      ? 0
      : interpolate(time, [duration - 10, duration], [0, 1], clamp);
  const words = captionDisplayWords(
    scene.narration,
    scene.captionWords,
    alignedWords,
  );
  const wordIndex = alignedWords
    ? alignedWords.findIndex((w) => time / 30 >= w.start && time / 30 < w.end)
    : Math.min(
        words.length - 1,
        Math.floor((time / (audioSeconds * 30)) * words.length),
      );
  const groupSize = config.captions.wordsPerGroup;
  const visibleIndex = alignedWords
    ? Math.max(
        0,
        alignedWords.reduce(
          (last, w, i) => (w.start <= time / 30 ? i : last),
          -1,
        ),
      )
    : wordIndex;
  const group = Math.floor(visibleIndex / groupSize) * groupSize;
  const visual = (
    <SceneVisual
      scene={scene}
      duration={duration}
      config={config}
      audioSeconds={audioSeconds}
      words={alignedWords}
      timing={timing}
    />
  );
  return (
    <AbsoluteFill
      style={{
        opacity:
          (transition === "none"
            ? 1
            : interpolate(time, [0, 8], [0, 1], clamp)) *
          (1 - exit),
        transform:
          transition === "slide"
            ? `translateX(${(1 - entry) * 55 - exit * 45}px)`
            : undefined,
      }}
    >
      <div
        style={{
          position: "absolute",
          left: portrait ? 70 : 100,
          top: portrait ? 210 : 235,
          width: portrait ? 940 : 660,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 18,
            marginBottom: 30,
          }}
        >
          {config.layout.showSceneNumber && (
            <span
              style={{
                background: GREEN,
                color: "var(--onAccent)",
                padding: "9px 15px",
                borderRadius: 10,
                fontSize: 23,
                fontWeight: 900,
              }}
            >
              {String(index + 1).padStart(2, "0")}
            </span>
          )}
          {config.layout.showSectionLabel && (
            <span style={{ fontSize: 23, color: CYAN, letterSpacing: 4 }}>
              {scene.sectionLabel ?? config.brand.sectionLabel}
            </span>
          )}
        </div>
        <h1
          style={{
            fontSize: (portrait ? 88 : 84) * config.layout.titleScale,
            letterSpacing: -4,
            lineHeight: 1.04,
            margin: 0,
            whiteSpace: "pre-line",
          }}
        >
          {scene.title.split(/\s+/).map((word, i) => (
            <span
              key={i}
              style={{
                display: "inline-block",
                marginRight: 18,
                transform: `translateY(${(1 - appear(f, i * 3)) * 35}px)`,
                opacity: interpolate(f, [i * 3, i * 3 + 12], [0, 1], clamp),
                color: scene.highlightWords.some((term) =>
                  word.toLowerCase().includes(term.toLowerCase()),
                )
                  ? GREEN
                  : "var(--text)",
              }}
            >
              {word}
            </span>
          ))}
        </h1>
        {(scene.type === "title" || scene.type === "outro") && (
          <p
            style={{
              fontSize: portrait ? 34 : 32,
              lineHeight: 1.4,
              color: "var(--muted)",
              marginTop: 30,
            }}
          >
            {scene.subtitle}
          </p>
        )}
        {!portrait && config.layout.showTitleUnderline && (
          <div
            style={{
              width: 120,
              height: 5,
              background: GREEN,
              marginTop: 45,
              transformOrigin: "left",
              transform: `scaleX(${entry})`,
            }}
          />
        )}
      </div>
      <div
        style={{
          position: "absolute",
          left: portrait ? 70 : 890,
          top: portrait
            ? scene.type === "title" || scene.type === "outro"
              ? 620
              : 610
            : 180,
          width: portrait ? 940 : 900,
          height: portrait ? 820 : 750,
          transform: `scale(${config.layout.contentScale * (0.96 + 0.04 * appear(f, 10))})`,
          opacity: interpolate(
            f,
            scene.type === "diagram" ? [0, 6] : [8, 22],
            [0, 1],
            clamp,
          ),
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
        }}
      >
        {visual}
      </div>
      <div
        style={{
          position: "absolute",
          bottom: portrait ? 190 : 95,
          left: 60,
          right: 60,
          textAlign: "center",
        }}
      >
        {config.captions.enabled && time < audioSeconds * 30 && (
          <div
            style={{
              display: "inline-block",
              padding: "18px 28px",
              background:
                config.captions.style === "boxed"
                  ? "var(--background)"
                  : "transparent",
              border:
                config.captions.style === "boxed"
                  ? "1px solid var(--border)"
                  : "none",
              borderRadius: 24,
              boxShadow:
                config.captions.style === "boxed"
                  ? "0 12px 35px #0005"
                  : "none",
              fontSize: config.captions.fontSize,
              fontWeight: 800,
            }}
          >
            {words.slice(group, group + groupSize).map((word, i) => (
              <span
                key={`${group}-${i}`}
                style={{
                  display: "inline-block",
                  margin: "0 7px",
                  color:
                    config.captions.highlightActiveWord &&
                    group + i === wordIndex
                      ? GREEN
                      : "var(--text)",
                  transform: `scale(${config.motion.enabled && config.captions.highlightActiveWord && group + i === wordIndex ? 1.08 : 1})`,
                }}
              >
                {word}
              </span>
            ))}
          </div>
        )}
      </div>
      {config.layout.showBottomProgress && (
        <div
          style={{
            position: "absolute",
            bottom: portrait ? 85 : 40,
            left: portrait ? 70 : 100,
            right: portrait ? 70 : 100,
            display: "flex",
            gap: 10,
          }}
        >
          {Array.from({ length: count }, (_, i) => (
            <div
              key={i}
              style={{
                height: 4,
                flex: 1,
                borderRadius: 10,
                background: i <= index ? GREEN : "var(--border)",
              }}
            />
          ))}
        </div>
      )}
    </AbsoluteFill>
  );
}
function VideoBody({ data }: { data: RenderData }) {
  const config = useDesign();
  const f = useMotionFrame();
  return (
    <AbsoluteFill
      style={{
        ...themeVariables(config),
        background: "var(--background)",
        color: "var(--text)",
        fontFamily: `"${config.brand.fontFamily}", "Noto Sans", "Noto Sans Devanagari", sans-serif`,
        overflow: "hidden",
      }}
    >
      {config.layout.background !== "solid" && (
        <AbsoluteFill
          style={{
            background: `radial-gradient(ellipse at ${65 + Math.sin(f / 120) * 20}% 35%,var(--glow) 0%,transparent 60%)`,
          }}
        />
      )}
      {config.layout.background === "dots" && (
        <AbsoluteFill
          style={{
            backgroundImage:
              "radial-gradient(var(--border) 1.5px,transparent 1.5px)",
            backgroundSize: "38px 38px",
            transform: `translateY(${f % 38}px)`,
            opacity: 0.22,
          }}
        />
      )}
      <div
        style={{
          position: "absolute",
          top: 65,
          left: 70,
          right: 70,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <div
          style={{
            fontSize: 23,
            fontWeight: 800,
            display: "flex",
            gap: 15,
            alignItems: "center",
          }}
        >
          {config.layout.showLogo &&
            (config.brand.logo ? (
              <Img
                src={staticFile(config.brand.logo)}
                style={{ width: 56, height: 56, objectFit: "contain" }}
              />
            ) : (
              <span
                style={{
                  background: GREEN,
                  color: "var(--onAccent)",
                  borderRadius: 12,
                  padding: 12,
                }}
              >
                {config.brand.logoText}
              </span>
            ))}
          {config.layout.showChannelName &&
            (config.brand.channelName ?? data.storyboard.channel)}
        </div>
        {config.layout.showHeaderLabel && (
          <span
            style={{ fontSize: 18, color: "var(--muted)", letterSpacing: 3 }}
          >
            {config.brand.headerLabel}
          </span>
        )}
      </div>
      {timeline(data).map((s, i) => (
        <Sequence
          key={s.scene.id}
          from={s.from}
          durationInFrames={s.durationInFrames}
        >
          <SceneView
            scene={s.scene}
            duration={s.durationInFrames}
            audioSeconds={s.track.durationSeconds}
            alignedWords={s.track.words}
            timing={s.track.timing}
            index={i}
            count={data.storyboard.scenes.length}
          />
          <Html5Audio src={staticFile(s.track.audio)} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
}
export function Video(raw: RenderData) {
  const data = RenderDataSchema.parse(raw);
  return (
    <DesignContext.Provider value={data.config}>
      <VideoBody data={data} />
    </DesignContext.Provider>
  );
}
