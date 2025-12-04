import { Chunk } from "./types";
import crypto from "crypto";

interface SplitterOptions {
    chunkSize: number;
    chunkOverlap: number;
}

export class RecursiveCharacterTextSplitter {
    private chunkSize: number;
    private chunkOverlap: number;
    private separators: string[] = ["\n\n", "\n", " ", ""];

    constructor(options: SplitterOptions) {
        this.chunkSize = options.chunkSize;
        this.chunkOverlap = options.chunkOverlap;
    }

    splitText(text: string): string[] {
        const finalChunks: string[] = [];
        let goodSplits: string[] = [text];

        for (const separator of this.separators) {
            const newSplits: string[] = [];
            for (const s of goodSplits) {
                if (s.length < this.chunkSize) {
                    newSplits.push(s);
                } else {
                    if (separator === "") {
                        // If we are at the empty separator (character level), just hard split
                        newSplits.push(...this.splitByCharacter(s));
                    } else {
                        // Split by separator
                        const splits = s.split(separator);
                        let currentChunk = "";
                        for (const split of splits) {
                            if (currentChunk.length + split.length + separator.length > this.chunkSize) {
                                if (currentChunk) {
                                    newSplits.push(currentChunk);
                                    // Start new chunk with overlap? 
                                    // Simple overlap logic: keep last part. 
                                    // For simplicity in this implementation, we won't do complex overlap reconstruction here
                                    // because we are splitting down. 
                                    // Instead, we will accumulate and push.
                                    // A proper recursive splitter merges back small chunks.
                                    currentChunk = split;
                                } else {
                                    newSplits.push(split); // Split is too big, will be handled by next separator
                                }
                            } else {
                                currentChunk = currentChunk ? currentChunk + separator + split : split;
                            }
                        }
                        if (currentChunk) newSplits.push(currentChunk);
                    }
                }
            }
            goodSplits = newSplits;
        }
        return goodSplits;
    }

    private splitByCharacter(text: string): string[] {
        const chunks: string[] = [];
        for (let i = 0; i < text.length; i += this.chunkSize - this.chunkOverlap) {
            chunks.push(text.slice(i, i + this.chunkSize));
        }
        return chunks;
    }

    createChunks(text: string, pageNumber?: number): Chunk[] {
        const textChunks = this.splitText(text);
        return textChunks.map((t, i) => ({
            id: i.toString(), // This ID will be overwritten or appended to later
            text: t,
            pageNumber: pageNumber
        }));
    }
}

export function recursiveChunkText(pages: { text: string; pageNumber: number }[], chunkSize: number, chunkOverlap: number): Chunk[] {
    const splitter = new RecursiveCharacterTextSplitter({ chunkSize, chunkOverlap });
    const allChunks: Chunk[] = [];

    for (const page of pages) {
        const pageChunks = splitter.createChunks(page.text, page.pageNumber);
        allChunks.push(...pageChunks);
    }

    return allChunks;
}
