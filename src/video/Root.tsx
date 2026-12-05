import React from "react";
import { Composition } from "remotion";
import { Video } from "./Video";
import config from "../../config/video.json";
import { VideoConfigSchema } from "../domain/config";
import sample from "../../samples/redis.json";
import {
  StoryboardSchema,
  RenderDataSchema,
  dimensions,
  totalFrames,
  type RenderData,
} from "../domain/storyboard";
const storyboard = StoryboardSchema.parse(sample);
const defaults: RenderData = {
  storyboard,
  config: VideoConfigSchema.parse(config),
  tracks: storyboard.scenes.map((s) => ({
    sceneId: s.id,
    audio: `audio/${s.id}.wav`,
    durationSeconds: 10,
    provider: "local-mock",
    timing: "estimated",
  })),
};
export const Root = () => (
  <>
    {Object.entries(dimensions).map(([format, size]) => (
      <Composition
        key={format}
        id={format === "short" ? "VideoShort" : "VideoLandscape"}
        component={Video}
        defaultProps={defaults}
        fps={30}
        {...size}
        durationInFrames={totalFrames(defaults)}
        calculateMetadata={({ props }) => {
          const parsed = RenderDataSchema.parse(props);
          return { durationInFrames: totalFrames(parsed), props: parsed };
        }}
      />
    ))}
  </>
);
