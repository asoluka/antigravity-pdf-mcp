import fs from "fs";
import path from "path";
import { extractTextFromPdf } from "./pdfLoader";

export async function loadDocument(filePath: string): Promise<{ text: string; pageNumber: number }[]> {
    const ext = path.extname(filePath).toLowerCase();

    if (!fs.existsSync(filePath)) {
        throw new Error(`File not found: ${filePath}`);
    }

    switch (ext) {
        case ".pdf":
            return await extractTextFromPdf(filePath);
        case ".txt":
        case ".md":
        case ".markdown":
            const text = fs.readFileSync(filePath, "utf-8");
            return [{ text, pageNumber: 1 }];
        default:
            throw new Error(`Unsupported file extension: ${ext}`);
    }
}
