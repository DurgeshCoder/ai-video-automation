import redis from "../../samples/redis.json";
import http from "../../samples/http.json";
import { StoryboardSchema } from "../domain/storyboard";
import {
  GenerationError,
  type GenerationRequest,
  type StoryboardProvider,
  type ProviderResult,
} from "./contracts";
export class MockStoryboardProvider implements StoryboardProvider {
  readonly name = "mock" as const;
  async generate(request: GenerationRequest): Promise<ProviderResult> {
    const topic = request.topic.toLowerCase().trim();
    const fixture = [
      "redis caching",
      "redis cache",
      "how redis caching works",
    ].includes(topic)
      ? redis
      : ["http", "http basics", "how http works"].includes(topic)
        ? http
        : null;
    if (!fixture)
      throw new GenerationError(
        "unsupported_mock_topic",
        "Mock mode supports Redis caching and HTTP basics only. Use openai mode for other topics.",
      );
    const storyboard = StoryboardSchema.parse(structuredClone(fixture));
    const oldChannel = storyboard.channel;
    storyboard.topic = request.topic;
    storyboard.channel = request.channel;
    for (const scene of storyboard.scenes)
      scene.narration = scene.narration.replaceAll(oldChannel, request.channel);
    if (storyboard.scenes.length > request.maxScenes)
      storyboard.scenes = [
        storyboard.scenes[0],
        ...storyboard.scenes.slice(1, request.maxScenes - 1),
        storyboard.scenes.at(-1)!,
      ];
    return {
      model: "curated-fixtures-v1",
      draft: {
        storyboard,
        seo: {
          title: request.topic,
          description: `${request.topic} explained with examples and Hinglish narration.\nChannel: ${request.channel}\nReview this draft before publishing.`,
          tags:
            fixture === redis
              ? ["Redis", "Caching", "Cache Aside", "Hinglish", "Programming"]
              : ["HTTP", "Web Development", "Hinglish", "Programming"],
        },
        reviewNotes: [
          "Mock provider: curated fixture, not model-generated content.",
          "Review technical claims, spoken channel name and SEO before use.",
          ...(request.sourceNotes
            ? ["Mock mode does not incorporate source notes."]
            : []),
        ],
      },
    };
  }
}
