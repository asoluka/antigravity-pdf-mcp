export type Chunk = {
    id: string;
    text: string;
    source?: string;
    document_id?: string;
    pageNumber?: number;
    embedding?: number[];
    tfidf?: Record<string, number>;
};