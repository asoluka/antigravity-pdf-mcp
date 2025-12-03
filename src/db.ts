import Database from "better-sqlite3";
import path from "path";
import fs from "fs";

const DB_PATH = path.join(process.cwd(), "antigravity.db");

const db = new Database(DB_PATH);
db.pragma("journal_mode = WAL");

export function initDb() {
    db.exec(`
        CREATE TABLE IF NOT EXISTS documents (
            id TEXT PRIMARY KEY,
            path TEXT NOT NULL,
            filename TEXT NOT NULL,
            added_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS chunks (
            id TEXT PRIMARY KEY,
            document_id TEXT NOT NULL,
            text TEXT NOT NULL,
            page_number INTEGER, -- Added page_number column
            embedding TEXT, -- JSON string
            tfidf_vector TEXT, -- JSON string
            FOREIGN KEY(document_id) REFERENCES documents(id) ON DELETE CASCADE
        );
    `);

    // Migration: Add page_number column if it doesn't exist (for existing DBs)
    try {
        db.exec("ALTER TABLE chunks ADD COLUMN page_number INTEGER");
    } catch (e: any) {
        // Column likely already exists, ignore if the error is about column existence
        if (!e.message.includes("duplicate column name")) {
            throw e; // Re-throw other errors
        }
    }
}

export const dbOps = {
    addDocument: (doc: { id: string; path: string; filename: string }) => {
        const stmt = db.prepare(
            "INSERT INTO documents (id, path, filename, added_at) VALUES (?, ?, ?, ?)"
        );
        stmt.run(doc.id, doc.path, doc.filename, new Date().toISOString());
    },

    getDocumentByPath: (path: string) => {
        const stmt = db.prepare("SELECT * FROM documents WHERE path = ?");
        return stmt.get(path) as { id: string; path: string; filename: string; added_at: string } | undefined;
    },

    listDocuments: () => {
        const stmt = db.prepare("SELECT * FROM documents ORDER BY added_at DESC");
        return stmt.all() as { id: string; path: string; filename: string; added_at: string }[];
    },

    addChunk: (chunk: { id: string; document_id: string; text: string; page_number?: number; embedding?: number[]; tfidf?: any }) => {
        const stmt = db.prepare(
            "INSERT INTO chunks (id, document_id, text, page_number, embedding, tfidf_vector) VALUES (?, ?, ?, ?, ?, ?)"
        );
        stmt.run(
            chunk.id,
            chunk.document_id,
            chunk.text,
            chunk.page_number || null, // Handle optional page_number
            chunk.embedding ? JSON.stringify(chunk.embedding) : null,
            chunk.tfidf ? JSON.stringify(chunk.tfidf) : null
        );
    },

    addChunksBatch: (chunks: { id: string; document_id: string; text: string; page_number?: number; embedding?: number[]; tfidf?: any }[]) => {
        const insert = db.prepare(
            "INSERT INTO chunks (id, document_id, text, page_number, embedding, tfidf_vector) VALUES (?, ?, ?, ?, ?, ?)"
        );
        const insertMany = db.transaction((chunks) => {
            for (const chunk of chunks) insert.run(
                chunk.id,
                chunk.document_id,
                chunk.text,
                chunk.page_number || null, // Handle optional page_number
                chunk.embedding ? JSON.stringify(chunk.embedding) : null,
                chunk.tfidf ? JSON.stringify(chunk.tfidf) : null
            );
        });
        insertMany(chunks);
    },

    getAllChunks: () => {
        const stmt = db.prepare("SELECT * FROM chunks");
        const rows = stmt.all() as any[];
        return rows.map(row => ({
            id: row.id,
            document_id: row.document_id,
            text: row.text,
            pageNumber: row.page_number,
            embedding: row.embedding ? JSON.parse(row.embedding) : undefined,
            tfidf: row.tfidf_vector ? JSON.parse(row.tfidf_vector) : undefined
        }));
    },

    reset: () => {
        db.exec("DELETE FROM chunks; DELETE FROM documents;");
    }
};
