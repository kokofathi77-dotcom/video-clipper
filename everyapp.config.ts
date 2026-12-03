import { defineEveryApp } from "@every-app/sdk";

export default defineEveryApp({
  id: "video-clipper",
  name: "Video Clipper",
  description:
    "Turn long videos into scored, captioned vertical clips and track what your posts earn.",
  icon: "/icon.svg",
  access: "everyone",
  resources: {
    d1: ["DB"],
    // Source videos, extracted audio, transcripts and rendered clips.
    r2: ["files"],
  },
  providers: [
    {
      id: "openai",
      why: "Transcribes each video's audio and picks and scores its best moments.",
      docs: "https://platform.openai.com/api-keys",
    },
  ],
  ai: { models: ["whisper-1", "gpt-4o-mini"] },
  features: {
    "moment-finding": {
      name: "Clip finding",
      why: "Transcribes uploaded videos and finds and scores clips in them.",
      providers: ["openai"],
    },
  },
});
