export type Chunk = {
    id: string;
    text: string;
    source?: string;
    embedding?: number[]; // present when using embeddings
    tfidf?: number[]; // present when using local TF-IDF
};