import type { WaitingSourceRow } from "@/lib/db";

// New sources from agents that wait (HOST-17), for the stories of Sources and Today.

export const hokusai: WaitingSourceRow = {
  feedId: "hokusai",
  versionId: "hokusai-v1",
  title: "Hokusai",
  author: "Claude",
  homepage: null,
  description:
    "The life and work of Katsushika Hokusai, from Edo to the Great Wave, in twelve short lessons.",
  license: null,
  credits: null,
  itemCount: 41,
  skippedCount: 0,
  policyCounts: { study: 12, memorize: 26, resurface: 2, reference: 1 },
  createdAt: new Date("2026-12-19T09:00:00Z"),
  putOff: false,
};

export const git: WaitingSourceRow = {
  ...hokusai,
  feedId: "git",
  versionId: "git-v1",
  title: "Git commands",
  description: "The 20 git commands used most, with what each one does, to memorize.",
  itemCount: 20,
  policyCounts: { memorize: 20 },
  createdAt: new Date("2026-12-19T10:00:00Z"),
};
