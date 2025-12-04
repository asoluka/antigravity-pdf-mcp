import Database from "better-sqlite3";
import path from "path";
import fs from "fs";
import os from "os";

// Use a path relative to the built script (dist/src/db.js -> ../../antigravity.db)
// This puts it in the project root.
const DB_PATH = path.resolve(__dirname, "../../antigravity.db");

// Debug logging to help diagnose startup issues
const DEBUG_LOG = path.join(os.tmpdir(), "antigravity_debug.log");

function log(msg: string) {
    try {
        fs.appendFileSync(DEBUG_LOG, `[${new Date().toISOString()}] ${msg}\n`);
    } catch (e) {
        // ignore
    }
}

let db: Database.Database;

export function initDb() {
    log(`Initializing DB at ${DB_PATH}`);
    if (!db) {
        try {
            db = new Database(DB_PATH);
            db.pragma("journal_mode = WAL");
            log("DB connection established");
        } catch (e: any) {
            log(`Failed to connect to DB: ${e.message}`);
            throw e;
        }
    }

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

function getDb() {
    if (!db) {
        log(`Lazy initializing DB at ${DB_PATH}`);
        try {
            db = new Database(DB_PATH);
            db.pragma("journal_mode = WAL");
            log("DB connection established (lazy)");
        } catch (e: any) {
            log(`Failed to connect to DB (lazy): ${e.message}`);
            throw e;
        }
    }
    return db;
}

export const dbOps = {
    addDocument: (doc: { id: string; path: string; filename: string }) => {
        const stmt = getDb().prepare(
            "INSERT INTO documents (id, path, filename, added_at) VALUES (?, ?, ?, ?)"
        );
        stmt.run(doc.id, doc.path, doc.filename, new Date().toISOString());
    },

    getDocumentByPath: (path: string) => {
        const stmt = getDb().prepare("SELECT * FROM documents WHERE path = ?");
        return stmt.get(path) as { id: string; path: string; filename: string; added_at: string } | undefined;
    },

    listDocuments: () => {
        const stmt = getDb().prepare("SELECT * FROM documents ORDER BY added_at DESC");
        return stmt.all() as { id: string; path: string; filename: string; added_at: string }[];
    },

    addChunk: (chunk: { id: string; document_id: string; text: string; page_number?: number; embedding?: number[]; tfidf?: any }) => {
        const stmt = getDb().prepare(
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
        const database = getDb();
        const insert = database.prepare(
            "INSERT INTO chunks (id, document_id, text, page_number, embedding, tfidf_vector) VALUES (?, ?, ?, ?, ?, ?)"
        );
        const insertMany = database.transaction((chunks) => {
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
        const stmt = getDb().prepare("SELECT * FROM chunks");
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
        getDb().exec("DELETE FROM chunks; DELETE FROM documents;");
    }
};
