import fs from "fs";
import pdf from "pdf-parse";
import { Chunk } from "./types";
import crypto from "crypto";


export async function extractTextFromPdf(path: string | Buffer): Promise<string> {
    let dataBuffer: Buffer;
    if (typeof path === "string") {
        dataBuffer = fs.readFileSync(path);
    } else {
        dataBuffer = path; // Buffer from upload
    }
    const data = await pdf(dataBuffer);
    return data.text || "";
}


export function chunkText(text: string, chunkSize = 1000, overlap = 200): Chunk[] {
    const chunks: Chunk[] = [];
    let i = 0;
    while (i < text.length) {
        const part = text.slice(i, i + chunkSize);
        const id = crypto.createHash("sha1").update(part + i.toString()).digest("hex");
        chunks.push({ id, text: part });
        i += chunkSize - overlap;
    }
    return chunks;
}