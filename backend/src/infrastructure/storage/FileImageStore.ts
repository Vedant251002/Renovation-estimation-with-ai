// Writes base64 images to disk and returns file paths (Phase 4).
// Keeps MongoDB documents small (avoids 16 MB doc limit).
import { writeFile, mkdir } from "node:fs/promises";
import { join, extname } from "node:path";
import { randomUUID } from "node:crypto";

export class FileImageStore {
  constructor(private readonly uploadsDir: string) {}

  async save(base64: string, mimeType: string): Promise<string> {
    await mkdir(this.uploadsDir, { recursive: true });
    const ext = mimeType.includes("png") ? ".png" : ".jpg";
    const filename = `${randomUUID()}${ext}`;
    const filepath = join(this.uploadsDir, filename);
    await writeFile(filepath, Buffer.from(base64, "base64"));
    return filepath;
  }

  /** Returns the path relative to uploadsDir for storage in documents. */
  relativePath(absolutePath: string): string {
    return absolutePath.replace(this.uploadsDir, "").replace(/^[\\/]/, "");
  }
}
