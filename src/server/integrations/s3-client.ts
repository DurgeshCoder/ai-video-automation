import {
  S3Client,
  HeadBucketCommand,
  CreateBucketCommand,
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { createReadStream, createWriteStream } from "node:fs";
import { stat, mkdir } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import path from "node:path";
export class ObjectClient {
  private client = new S3Client({
    endpoint: `${process.env.MINIO_SSL === "true" ? "https" : "http"}://${process.env.MINIO_ENDPOINT || "minio"}:${process.env.MINIO_PORT || 9000}`,
    region: "us-east-1",
    forcePathStyle: true,
    maxAttempts: 3,
    credentials: {
      accessKeyId: process.env.MINIO_ACCESS_KEY || "",
      secretAccessKey: process.env.MINIO_SECRET_KEY || "",
    },
    requestHandler: { connectionTimeout: 5000, requestTimeout: 30000 },
  });
  async bucketExists(Bucket: string) {
    try {
      await this.client.send(new HeadBucketCommand({ Bucket }));
      return true;
    } catch (e) {
      if ((e as any).$metadata?.httpStatusCode === 404) return false;
      throw e;
    }
  }
  async makeBucket(Bucket: string, _region: string) {
    await this.client.send(new CreateBucketCommand({ Bucket }));
  }
  async fPutObject(
    Bucket: string,
    Key: string,
    file: string,
    meta: Record<string, string>,
  ) {
    const size = (await stat(file)).size;
    await this.client.send(
      new PutObjectCommand({
        Bucket,
        Key,
        Body: createReadStream(file),
        ContentLength: size,
        ContentType: meta["Content-Type"],
      }),
    );
  }
  async putObject(
    Bucket: string,
    Key: string,
    Body: Buffer,
    _size: number,
    meta: Record<string, string>,
  ) {
    await this.client.send(
      new PutObjectCommand({
        Bucket,
        Key,
        Body,
        ContentType: meta["Content-Type"],
      }),
    );
  }
  async statObject(Bucket: string, Key: string) {
    try {
      const r = await this.client.send(new HeadObjectCommand({ Bucket, Key }));
      return {
        size: r.ContentLength ?? 0,
        metaData: {
          "content-type": r.ContentType ?? "application/octet-stream",
        },
      };
    } catch (e) {
      if ((e as any).$metadata?.httpStatusCode === 404)
        throw Object.assign(new Error("NotFound"), { code: "NotFound" });
      throw e;
    }
  }
  async getPartialObject(
    Bucket: string,
    Key: string,
    start: number,
    size: number,
  ) {
    const r = await this.client.send(
      new GetObjectCommand({
        Bucket,
        Key,
        Range: `bytes=${start}-${start + size - 1}`,
      }),
    );
    return r.Body as Readable;
  }
  async fGetObject(Bucket: string, Key: string, file: string) {
    const r = await this.client.send(new GetObjectCommand({ Bucket, Key }));
    await mkdir(path.dirname(file), { recursive: true });
    await pipeline(r.Body as Readable, createWriteStream(file));
  }
  async *listObjectsV2(Bucket: string, Prefix: string, _recursive: boolean) {
    let ContinuationToken: string | undefined;
    do {
      const r = await this.client.send(
        new ListObjectsV2Command({ Bucket, Prefix, ContinuationToken }),
      );
      for (const item of r.Contents ?? []) yield { name: item.Key };
      ContinuationToken = r.IsTruncated ? r.NextContinuationToken : undefined;
    } while (ContinuationToken);
  }
  async removeObject(Bucket: string, Key: string) {
    await this.client.send(new DeleteObjectCommand({ Bucket, Key }));
  }
}
