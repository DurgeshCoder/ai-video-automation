import React from "react";
import { Pipeline, Spotlight } from "./Infographics";
import type { Scene, RenderData } from "../domain/storyboard";
import { FocusFlow } from "./FocusFlow";
import type { VideoConfig } from "../domain/config";
import { Hero, Flow, CodePanel, Points } from "./Visuals";
import { FittedContent } from "./FittedContent";
import { Quiz, Comparison, Features } from "./LearningTemplates";
// Typed registries: JSON selects an implemented renderer, never executable code.
const heroRegistry = { orbit: Hero, minimal: Hero };
const diagramRegistry = { triangle: Flow, row: Flow };
const codeRegistry = { editor: CodePanel, minimal: CodePanel };
const textRegistry = { cards: Points, list: Points };
const quizRegistry = { cards: Quiz, compact: Quiz };
const comparisonRegistry = { table: Comparison, cards: Comparison };
const featuresRegistry = { cards: Features, list: Features };
export function SceneVisual({
  scene,
  duration,
  config,
  audioSeconds,
  words,
  timing,
}: {
  scene: Scene;
  duration: number;
  config: VideoConfig;
  audioSeconds: number;
  words?: RenderData["tracks"][number]["words"];
  timing?: "estimated" | "aligned";
}) {
  switch (scene.type) {
    case "title":
    case "outro": {
      const variant = scene.variant ?? config.templates.hero;
      const Component = heroRegistry[variant];
      return <Component scene={scene} variant={variant} />;
    }
    case "diagram": {
      const variant = scene.variant ?? config.templates.diagram;
      if (config.motion.diagramStyle === "focus")
        return (
          <FocusFlow
            scene={scene}
            variant={variant}
            audioSeconds={audioSeconds}
            words={words}
            timing={timing}
          />
        );
      const Component = diagramRegistry[variant];
      return <Component scene={scene} duration={duration} variant={variant} />;
    }
    case "code": {
      const variant = scene.variant ?? config.templates.code;
      const Component = codeRegistry[variant];
      return (
        <Component
          scene={scene}
          duration={duration}
          variant={variant}
          audioSeconds={audioSeconds}
          words={words}
          timing={timing}
        />
      );
    }
    case "quiz": {
      const variant = scene.variant ?? config.templates.quiz;
      const Component = quizRegistry[variant];
      return (
        <FittedContent>
          <Component
            scene={scene}
            audioSeconds={audioSeconds}
            variant={variant}
          />
        </FittedContent>
      );
    }
    case "comparison": {
      const variant = scene.variant ?? config.templates.comparison;
      if (variant === "spotlight")
        return (
          <FittedContent>
            <Spotlight
              scene={scene}
              audioSeconds={audioSeconds}
              words={words}
              timing={timing}
            />
          </FittedContent>
        );
      const Component = comparisonRegistry[variant];
      return (
        <FittedContent>
          <Component scene={scene} variant={variant} />
        </FittedContent>
      );
    }
    case "features": {
      const variant = scene.variant ?? config.templates.features;
      const Component = featuresRegistry[variant];
      return (
        <FittedContent>
          <Component
            scene={scene}
            variant={variant}
            audioSeconds={audioSeconds}
            words={words}
            timing={timing}
          />
        </FittedContent>
      );
    }
    case "text": {
      const variant = scene.variant ?? config.templates.text;
      if (variant === "pipeline")
        return scene.timer ? (
          <Points
            scene={scene}
            duration={duration}
            variant="cards"
            audioSeconds={audioSeconds}
            words={words}
            timing={timing}
          />
        ) : (
          <Pipeline
            scene={scene}
            audioSeconds={audioSeconds}
            words={words}
            timing={timing}
          />
        );
      const Component = textRegistry[variant];
      return (
        <Component
          scene={scene}
          duration={duration}
          variant={variant}
          audioSeconds={audioSeconds}
          words={words}
          timing={timing}
        />
      );
    }
  }
}
