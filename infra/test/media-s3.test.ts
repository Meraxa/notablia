import type { S3Client } from "@aws-sdk/client-s3";
import { describe, expect, it } from "vitest";
import { s3Media } from "../functions/sources/media-s3.ts";

const A = "aa".repeat(32);
const B = "bb".repeat(32);

/** An S3 client that records each command's input and answers with `answer`. */
function fakeS3(answer: unknown = {}) {
  const inputs: unknown[] = [];
  const s3 = {
    send: async ({ input }: { input: unknown }) => {
      inputs.push(input);
      return answer;
    },
  } as unknown as S3Client;
  return { s3, inputs };
}

describe("the media bucket", () => {
  it("keeps a file under its hash, which S3 checks, with its type", async () => {
    const { s3, inputs } = fakeS3();
    const bytes = new Uint8Array([1, 2]);
    await s3Media(s3, "media").put({ sha256: A, type: "audio/mpeg", bytes });
    await s3Media(s3, "preview", "pr-1.example/").put({ sha256: A, type: "audio/mpeg", bytes });
    expect(inputs).toEqual([
      {
        Bucket: "media",
        Key: `media/${A}`,
        Body: bytes,
        ContentType: "audio/mpeg",
        ChecksumSHA256: Buffer.alloc(32, 0xaa).toString("base64"),
      },
      expect.objectContaining({ Bucket: "preview", Key: `pr-1.example/media/${A}` }),
    ]);
  });

  it("reads a file, and fails when there is none", async () => {
    const bytes = new Uint8Array([1, 2]);
    const { s3, inputs } = fakeS3({ Body: { transformToByteArray: async () => bytes } });
    expect(await s3Media(s3, "media", "x/").get(A)).toBe(bytes);
    expect(inputs).toEqual([{ Bucket: "media", Key: `x/media/${A}` }]);
    await expect(s3Media(fakeS3().s3, "media").get(A)).rejects.toThrow("no content");
  });

  it("deletes files together, and fails when S3 kept one", async () => {
    const { s3, inputs } = fakeS3();
    await s3Media(s3, "media", "x/").delete([A, B]);
    expect(inputs).toEqual([
      {
        Bucket: "media",
        Delete: { Objects: [{ Key: `x/media/${A}` }, { Key: `x/media/${B}` }], Quiet: true },
      },
    ]);
    const refusing = fakeS3({ Errors: [{ Key: `media/${A}`, Message: "Access Denied" }] });
    await expect(s3Media(refusing.s3, "media").delete([A])).rejects.toThrow("Access Denied");
  });
});
