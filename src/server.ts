#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { loadDocument } from "./documentLoader";
import { recursiveChunkText } from "./textSplitter";
import {
    addChunks,
    clearStore,
    getStoreSize,
    computeTfIdfVectors,
    embedTextsOpenAI,
    searchByEmbedding,
    searchByTfIdf,
    hybridSearch
} from "./vectorStore";
import { dbOps, initDb } from "./db";
import path from "path";
import crypto from "crypto";

const server = new McpServer({
    name: "antigravity-pdf-mcp",
    version: "1.0.0"
});

const CHUNK_SIZE = 1000;
const CHUNK_OVERLAP = 200;
const TOP_K = 5;

// Helper to check if we are using embeddings
const usingEmbeddings = !!process.env.OPENAI_API_KEY;

// Shared ingestion logic
async function ingestDocument(filePath: string) {
    // Send progress: Started
    await server.sendLoggingMessage({
        level: "info",
        data: `Starting ingestion for ${path.basename(filePath)}...`
    });

    // Check if document already exists
    const existingDoc = dbOps.getDocumentByPath(filePath);
    if (existingDoc) {
        await server.sendLoggingMessage({
            level: "notice",
            data: `Document already exists: ${path.basename(filePath)}`
        });
        return {
            content: [
                {
                    type: "text" as const,
                    text: `Document already exists in library: ${path.basename(filePath)} (ID: ${existingDoc.id})`
                }
            ]
        };
    }

    await server.sendLoggingMessage({
        level: "info",
        data: `Loading and parsing document...`
    });
    const pages = await loadDocument(filePath);

    await server.sendLoggingMessage({
        level: "info",
        data: `Splitting text into chunks...`
    });
    const chunks = recursiveChunkText(pages, CHUNK_SIZE, CHUNK_OVERLAP);
    const documentId = crypto.randomUUID();

    // Save document metadata
    dbOps.addDocument({
        id: documentId,
        path: filePath,
        filename: path.basename(filePath)
    });

    if (usingEmbeddings) {
        await server.sendLoggingMessage({
            level: "info",
            data: `Generating embeddings for ${chunks.length} chunks...`
        });
        const apiKey = process.env.OPENAI_API_KEY!;
        const texts = chunks.map((c) => c.text);
        // Embed in batches if needed, but for now simple batch
        const embeddings = await embedTextsOpenAI(texts, apiKey);
        embeddings.forEach((e, i) => (chunks[i].embedding = e));
    } else {
        await server.sendLoggingMessage({
            level: "info",
            data: `Computing TF-IDF vectors...`
        });
        // compute tf-idf vectors (local to this doc for now)
        computeTfIdfVectors(chunks);
    }

    await server.sendLoggingMessage({
        level: "info",
        data: `Saving to database...`
    });
    // Add chunks to DB
    addChunks(chunks, documentId);

    await server.sendLoggingMessage({
        level: "notice",
        data: `Ingestion complete for ${path.basename(filePath)}`
    });

    return {
        content: [
            {
                type: "text" as const,
                text: `Successfully ingested document: ${path.basename(filePath)}. Total chunks: ${chunks.length}. Using embeddings: ${usingEmbeddings}`
            }
        ]
    };
}

server.tool(
    "ingest_pdf",
    "Ingest a PDF file into the knowledge base. (Deprecated: use ingest_document for all file types)",
    {
        path: z.string().describe("Absolute path to the PDF file to ingest")
    },
    async ({ path: filePath }) => {
        try {
            return await ingestDocument(filePath);
        } catch (error: any) {
            return {
                content: [{ type: "text" as const, text: `Error ingesting PDF: ${error.message}` }],
                isError: true
            };
        }
    }
);

server.tool(
    "ingest_document",
    "Ingest a document (PDF, TXT, MD) into the knowledge base.",
    {
        path: z.string().describe("Absolute path to the file to ingest")
    },
    async ({ path: filePath }) => {
        try {
            return await ingestDocument(filePath);
        } catch (error: any) {
            return {
                content: [{ type: "text" as const, text: `Error ingesting document: ${error.message}` }],
                isError: true
            };
        }
    }
);

server.tool(
    "list_documents",
    "List all documents currently in the knowledge base.",
    {},
    async () => {
        const docs = dbOps.listDocuments();
        if (docs.length === 0) {
            return {
                content: [{ type: "text" as const, text: "Library is empty." }]
            };
        }
        const list = docs.map(d => `- ${d.filename} (Added: ${d.added_at})`).join("\n");
        return {
            content: [{ type: "text" as const, text: `Current Documents:\n${list}` }]
        };
    }
);

server.tool(
    "reset_library",
    "Clear all documents and chunks from the knowledge base.",
    {},
    async () => {
        clearStore();
        return {
            content: [{ type: "text" as const, text: "Library reset successfully." }]
        };
    }
);

server.tool(
    "query_knowledge_base",
    "Query the ingested knowledge base for relevant information.",
    {
        query: z.string().describe("The query string to search for"),
        document_id: z.string().optional().describe("Optional: The ID of a specific document to search within")
    },
    async ({ query, document_id }) => {
        try {
            if (getStoreSize() === 0) {
                return {
                    content: [
                        {
                            type: "text" as const,
                            text: "Knowledge base is empty. Please ingest a PDF first."
                        }
                    ],
                    isError: true
                };
            }

            const filter = document_id ? { documentId: document_id } : undefined;
            let passages;

            if (usingEmbeddings) {
                const apiKey = process.env.OPENAI_API_KEY!;
                // Use hybrid search for better results
                const hits = await hybridSearch(query, TOP_K, filter, apiKey);
                passages = hits.map((h) => ({ id: h.c.id, text: h.c.text, score: h.score, page: h.c.pageNumber }));
            } else {
                const hits = searchByTfIdf(query, TOP_K, filter);
                passages = hits.map((h) => ({ id: h.c.id, text: h.c.text, score: h.score, page: h.c.pageNumber }));
            }

            const answer = passages.map((p) => {
                const citation = p.page ? ` [Page ${p.page}]` : "";
                return `[Score: ${p.score.toFixed(4)}]${citation} ${p.text.trim()}`;
            }).join('\n\n---\n\n');

            return {
                content: [
                    {
                        type: "text" as const,
                        text: answer || "No relevant matches found."
                    }
                ]
            };
        } catch (error: any) {
            return {
                content: [
                    {
                        type: "text" as const,
                        text: `Error querying knowledge base: ${error.message}`
                    }
                ],
                isError: true
            };
        }
    }
);

async function main() {
    try {
        // Initialize Database
        initDb();
        console.error("Database initialized successfully.");
    } catch (error: any) {
        console.error("Failed to initialize database:", error);
        console.error("Current working directory:", process.cwd());
        process.exit(1);
    }

    const transport = new StdioServerTransport();
    await server.connect(transport);
    console.error("Antigravity PDF MCP Server running on Stdio");
}

main().catch((error) => {
    console.error("Fatal error in main():", error);
    process.exit(1);
});