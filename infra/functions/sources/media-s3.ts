// The media files in a bucket (docs/architecture/media.md, "Storage").
import {
  DeleteObjectsCommand,
  GetObjectCommand,
  PutObjectCommand,
  type S3Client,
} from "@aws-sdk/client-s3";
import type { MediaFiles } from "@notablia/sources";

/** The files under `<prefix>media/<sha256>` of a bucket. */
export function s3Media(s3: S3Client, bucket: string, prefix = ""): MediaFiles {
  const key = (sha256: string) => `${prefix}media/${sha256}`;
  return {
    async put({ sha256, type, bytes }) {
      await s3.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key(sha256),
          Body: bytes,
          ContentType: type,
          // S3 checks what arrived against the hash that names the file.
          ChecksumSHA256: Buffer.from(sha256, "hex").toString("base64"),
        }),
      );
    },
    async get(sha256) {
      const { Body: body } = await s3.send(
        new GetObjectCommand({ Bucket: bucket, Key: key(sha256) }),
      );
      if (!body) throw new Error(`${key(sha256)} has no content`);
      return body.transformToByteArray();
    },
    async delete(hashes) {
      const { Errors: errors = [] } = await s3.send(
        new DeleteObjectsCommand({
          Bucket: bucket,
          Delete: { Objects: hashes.map((sha256) => ({ Key: key(sha256) })), Quiet: true },
        }),
      );
      const [first] = errors;
      if (first) throw new Error(`${errors.length} files weren't deleted: ${first.Message}`);
    },
  };
}
