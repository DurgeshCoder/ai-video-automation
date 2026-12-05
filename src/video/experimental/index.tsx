import React from "react";
import { registerRoot, Composition } from "remotion";
import study from "../../../samples/langchain-visual-study.json";
import { VisualStudySchema } from "../../domain/visual-study";
import { VisualStudyVideo } from "./VisualStudy";
const parsed = VisualStudySchema.parse(study);
const Root = () => (
  <>
    {(["Short", "Landscape"] as const).map((format) => (
      <Composition
        key={format}
        id={`Study${format}`}
        component={VisualStudyVideo}
        defaultProps={{ study: parsed }}
        width={format === "Short" ? 1080 : 1920}
        height={format === "Short" ? 1920 : 1080}
        fps={30}
        durationInFrames={600}
        calculateMetadata={({ props }) => ({
          durationInFrames: Math.round(
            VisualStudySchema.parse(props.study).scenes.reduce(
              (sum, scene) => sum + scene.duration,
              0,
            ) * 30,
          ),
        })}
      />
    ))}
  </>
);
registerRoot(Root);
