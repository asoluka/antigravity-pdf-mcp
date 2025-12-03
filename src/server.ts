import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { extractTextFromPdf, chunkText } from "./pdfLoader";
import {
    store,
    addChunks,
    clearStore,
    getStoreSize,
    computeTfIdfVectors,
    embedTextsOpenAI,
    searchByEmbedding,
    searchByTfIdf
} from "./vectorStore";

const server = new McpServer({
    name: "antigravity-pdf-mcp",
    version: "1.0.0"
});

const CHUNK_SIZE = 1000;
const CHUNK_OVERLAP = 200;
const TOP_K = 5;

// Helper to check if we are using embeddings
const usingEmbeddings = !!process.env.OPENAI_API_KEY;

server.tool(
    "ingest_pdf",
    "Ingest a PDF file into the knowledge base. This clears the previous knowledge base.",
    {
        path: z.string().describe("Absolute path to the PDF file to ingest")
    },
    async ({ path }) => {
        try {
            const text = await extractTextFromPdf(path);
            const chunks = chunkText(text, CHUNK_SIZE, CHUNK_OVERLAP);

            // reset store
            clearStore();
            addChunks(chunks);

            if (usingEmbeddings) {
                const apiKey = process.env.OPENAI_API_KEY!;
                const texts = chunks.map((c) => c.text);
                // Embed in batches if needed, but for now simple batch
                const embeddings = await embedTextsOpenAI(texts, apiKey);
                embeddings.forEach((e, i) => (store[i].embedding = e));
            } else {
                // compute tf-idf vectors
                computeTfIdfVectors(store);
            }

            return {
                content: [
                    {
                        type: "text",
                        text: `Successfully ingested PDF. Total chunks: ${chunks.length}. Using embeddings: ${usingEmbeddings}`
                    }
                ]
            };
        } catch (error: any) {
            return {
                content: [
                    {
                        type: "text",
                        text: `Error ingesting PDF: ${error.message}`
                    }
                ],
                isError: true
            };
        }
    }
);

server.tool(
    "query_knowledge_base",
    "Query the ingested knowledge base for relevant information.",
    {
        query: z.string().describe("The query string to search for")
    },
    async ({ query }) => {
        try {
            if (getStoreSize() === 0) {
                return {
                    content: [
                        {
                            type: "text",
                            text: "Knowledge base is empty. Please ingest a PDF first."
                        }
                    ],
                    isError: true
                };
            }

            let passages;
            if (usingEmbeddings) {
                const apiKey = process.env.OPENAI_API_KEY!;
                const embed = (await embedTextsOpenAI([query], apiKey))[0];
                const hits = searchByEmbedding(embed, TOP_K);
                passages = hits.map((h) => ({ id: h.c.id, text: h.c.text, score: h.score }));
            } else {
                const hits = searchByTfIdf(query, TOP_K);
                passages = hits.map((h) => ({ id: h.c.id, text: h.c.text, score: h.score }));
            }

            const answer = passages.map((p) => `[Score: ${p.score.toFixed(2)}] ${p.text.trim()}`).join('\n\n---\n\n');

            return {
                content: [
                    {
                        type: "text",
                        text: answer || "No relevant matches found."
                    }
                ]
            };
        } catch (error: any) {
            return {
                content: [
                    {
                        type: "text",
                        text: `Error querying knowledge base: ${error.message}`
                    }
                ],
                isError: true
            };
        }
    }
);

async function main() {
    const transport = new StdioServerTransport();
    await server.connect(transport);
    console.error("Antigravity PDF MCP Server running on Stdio");
}

main().catch((error) => {
    console.error("Fatal error in main():", error);
    process.exit(1);
});