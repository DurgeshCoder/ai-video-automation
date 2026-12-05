import test from "node:test";
import assert from "node:assert/strict";
import {
  alignedWords,
  boundAudioTail,
  ElevenLabsProvider,
} from "../src/providers/elevenlabs";
import { TrackSchema } from "../src/domain/storyboard";
test("character alignment forms words with real pauses", () => {
  assert.deepEqual(
    alignedWords({
      characters: ["H", "i", " ", "R"],
      character_start_times_seconds: [0, 0.1, 0.2, 1],
      character_end_times_seconds: [0.1, 0.2, 0.3, 1.2],
    }),
    [
      { text: "Hi", start: 0, end: 0.2 },
      { text: "R", start: 1, end: 1.2 },
    ],
  );
});
test("malformed and reversed character timestamps fail", () => {
  for (const raw of [
    {
      characters: ["a"],
      character_start_times_seconds: [],
      character_end_times_seconds: [1],
    },
    {
      characters: ["a"],
      character_start_times_seconds: [2],
      character_end_times_seconds: [1],
    },
  ])
    assert.throws(() => alignedWords(raw));
});
test("aligned tracks require bounded ordered words", () => {
  const t = {
    sceneId: "a",
    audio: "audio/a.wav",
    durationSeconds: 1,
    provider: "elevenlabs",
    timing: "aligned",
  };
  assert.equal(TrackSchema.safeParse(t).success, false);
  assert.equal(
    TrackSchema.safeParse({ ...t, words: [{ text: "Hi", start: 0, end: 2 }] })
      .success,
    false,
  );
  assert.equal(
    TrackSchema.safeParse({ ...t, words: [{ text: "Hi", start: 0, end: 0.8 }] })
      .success,
    true,
  );
});
test("speech auth failures are sanitized and not retried", async () => {
  const oldKey = process.env.ELEVENLABS_API_KEY,
    oldVoice = process.env.ELEVENLABS_VOICE_ID;
  process.env.ELEVENLABS_API_KEY = "test-secret";
  process.env.ELEVENLABS_VOICE_ID = "test-voice";
  let calls = 0;
  try {
    const provider = new ElevenLabsProvider(async () => {
      calls++;
      return new Response("test-secret", { status: 401 });
    });
    await assert.rejects(
      provider.generate("test-auth", "hello"),
      /^Error: ElevenLabs HTTP 401/,
    );
    assert.equal(calls, 1);
  } finally {
    if (oldKey === undefined) delete process.env.ELEVENLABS_API_KEY;
    else process.env.ELEVENLABS_API_KEY = oldKey;
    if (oldVoice === undefined) delete process.env.ELEVENLABS_VOICE_ID;
    else process.env.ELEVENLABS_VOICE_ID = oldVoice;
  }
});

test("only small final-word overruns are clipped to measured audio", () => {
  const words = [{ text: "साथ।", start: 18.8, end: 19.36 }];
  assert.equal(boundAudioTail(words, 19.28)[0].end, 19.28);
  assert.equal(words[0].end, 19.36);
  assert.throws(() => boundAudioTail(words, 19));
  assert.throws(() =>
    boundAudioTail([{ text: "bad", start: 20, end: 20.01 }], 19.99),
  );
  assert.throws(() =>
    boundAudioTail(
      [...words, { text: "later", start: 19.4, end: 19.5 }],
      19.28,
    ),
  );
});
test("per-job speech options override defaults without mutating environment", () => {
  const oldKey = process.env.ELEVENLABS_API_KEY,
    oldVoice = process.env.ELEVENLABS_VOICE_ID;
  process.env.ELEVENLABS_API_KEY = "test-secret";
  process.env.ELEVENLABS_VOICE_ID = "server-voice";
  try {
    const provider = new ElevenLabsProvider(fetch, {
      voiceId: "job-voice",
      modelId: "eleven_v4",
      stability: 0,
    });
    const identity = JSON.parse(provider.identity);
    assert.equal(identity.voice, "job-voice");
    assert.equal(identity.settings.stability, 0);
    assert.equal(process.env.ELEVENLABS_VOICE_ID, "server-voice");
  } finally {
    if (oldKey === undefined) delete process.env.ELEVENLABS_API_KEY;
    else process.env.ELEVENLABS_API_KEY = oldKey;
    if (oldVoice === undefined) delete process.env.ELEVENLABS_VOICE_ID;
    else process.env.ELEVENLABS_VOICE_ID = oldVoice;
  }
});
test("elevenlabs provider passes adjacent scene context when provided", async () => {
  const oldKey = process.env.ELEVENLABS_API_KEY,
    oldVoice = process.env.ELEVENLABS_VOICE_ID;
  process.env.ELEVENLABS_API_KEY = "test-secret";
  process.env.ELEVENLABS_VOICE_ID = "test-voice";
  let sentBody: any;
  try {
    const provider = new ElevenLabsProvider(async (_url, init) => {
      sentBody = JSON.parse(String(init?.body));
      return new Response("test-secret", { status: 401 });
    });
    await assert.rejects(
      provider.generate("test-ctx", "hello", {
        previousText: "Before scene",
        nextText: "After scene",
      }),
      /^Error: ElevenLabs HTTP 401/,
    );
    assert.equal(sentBody.previous_text, "Before scene");
    assert.equal(sentBody.next_text, "After scene");
  } finally {
    if (oldKey === undefined) delete process.env.ELEVENLABS_API_KEY;
    else process.env.ELEVENLABS_API_KEY = oldKey;
    if (oldVoice === undefined) delete process.env.ELEVENLABS_VOICE_ID;
    else process.env.ELEVENLABS_VOICE_ID = oldVoice;
  }
});
