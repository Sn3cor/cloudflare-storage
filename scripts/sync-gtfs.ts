import { Buffer } from "node:buffer"
import { HeadObjectCommand, NotFound, PutObjectCommand, S3Client } from "@aws-sdk/client-s3"

interface ObjectMetadata {
    exists: boolean,
    metadata?: Record<string, string>
}

async function checkIfObjectExists(bucket: string, key: string): Promise<ObjectMetadata> {
    try {
        const head = await s3.send(new HeadObjectCommand({
            Bucket: bucket,
            Key: key
        }));
        return { exists: true, metadata: head.Metadata }
    } catch (error) {
        if (error instanceof NotFound) {
            return { exists: false }
        }

        throw error;
    }
}

const s3 = new S3Client({
    region: "auto",
    endpoint: `https://${process.env.CLOUDFLARE_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID!,
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
    },
});
const FEED_URL = "https://gtfs.ztp.krakow.pl/GTFS_KRK.zip";

// Check whether an object is saved with given key and save its etag
const result = await checkIfObjectExists("schedule-storage", "krakow/gtfs");
const savedEtag = result.exists ? result.metadata?.["source-etag"] : null;

// Fetch current gtfs and check if it changed using etag
const response = await fetch(FEED_URL, {
    headers: savedEtag ? { "If-None-Match": savedEtag } : {}
});

// 304 is Not Modified so the feed hasn't changed
if (response.status === 304) {
    console.log("Feed unchanged, nothing to do");
    process.exit(0);
}

if (!response.ok) throw new Error(`Feed error: ${response.status}`);

const contentType = response.headers.get("content-type");
if (!contentType?.includes("zip")) throw new Error(`Unexpected content type: ${contentType}`);

const zip = Buffer.from(await response.arrayBuffer());
const etag = response.headers.get("etag");
console.log(zip.length, etag);

await s3.send(new PutObjectCommand({
    Bucket: "schedule-storage",
    Key: "krakow/gtfs",
    Body: zip,
    ContentType: contentType,
    Metadata: etag ? { "source-etag": etag } : {},
}));
console.log("Feed updated")