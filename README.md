# Antigravity PDF MCP Server

A Model Context Protocol (MCP) server that enables PDF ingestion and querying capabilities for AI agents and IDEs. This server allows you to load PDF documents into a vector store (using TF-IDF or OpenAI embeddings) and query them for relevant information.

## Features

- **PDF Ingestion**: Extract text from PDFs and chunk it for retrieval.
- **Vector Search**: Supports both local TF-IDF (default) and OpenAI Embeddings (optional).
- **MCP Protocol**: Fully compliant with the Model Context Protocol over Stdio.

## Prerequisites

- Node.js (v18 or higher)
- npm

## Installation

1.  Clone the repository:
    ```bash
    git clone <repository-url>
    cd antigravity-pdf-mcp
    ```

2.  Install dependencies:
    ```bash
    npm install
    ```

3.  Build the project:
    ```bash
    npm run build
    ```

## Configuration

To use OpenAI embeddings instead of the default TF-IDF, create a `.env` file in the root directory:

```env
OPENAI_API_KEY=sk-your-api-key-here
```

## Usage with IDEs

This server uses the **Stdio** transport, making it compatible with any MCP-compliant client or IDE.

### Antigravity IDE

To add this server to Antigravity:

1.  Open **Settings** > **MCP Servers**.
2.  Click **Add Server**.
3.  Configure the server with the following details:
    - **Name**: `antigravity-pdf` (or any name you prefer)
    - **Command**: `node`
    - **Arguments**:
        ```text
        /absolute/path/to/antigravity-pdf-mcp/dist/server.js
        ```
    - **Environment Variables** (Optional):
        - `OPENAI_API_KEY`: Your OpenAI API key (if using embeddings).

### VSCode / Claude Desktop

To use this server with Claude Desktop or VSCode extensions that support MCP:

1.  Locate your MCP configuration file (e.g., `claude_desktop_config.json` for Claude Desktop).
2.  Add the server to the `mcpServers` object:

    ```json
    {
      "mcpServers": {
        "antigravity-pdf": {
          "command": "node",
          "args": [
            "/absolute/path/to/antigravity-pdf-mcp/dist/server.js"
          ],
          "env": {
            "OPENAI_API_KEY": "your-api-key-if-needed"
          }
        }
      }
    }
    ```

3.  Restart the application to load the new server.

## Contributing

We welcome contributions! Please follow these steps to contribute:

1.  **Fork the repository**.
2.  **Create a feature branch**:
    ```bash
    git checkout -b feature/my-new-feature
    ```
3.  **Make your changes**. Ensure you follow the existing code style.
4.  **Build and Test**:
    - Run `npm run build` to ensure TypeScript compiles without errors.
    - Use the provided verification script `npx ts-node verify_server.ts` to test basic functionality.
5.  **Commit your changes**:
    ```bash
    git commit -m "Add some feature"
    ```
6.  **Push to the branch**:
    ```bash
    git push origin feature/my-new-feature
    ```
7.  **Open a Pull Request**.

### Development

- **Run in development mode**:
    ```bash
    npm run dev
    ```
    *Note: Since this is a Stdio server, `npm run dev` might not be interactive in the way a web server is. It's best to use the verification script or an MCP inspector.*

- **Project Structure**:
    - `src/server.ts`: Main entry point and MCP tool definitions.
    - `src/vectorStore.ts`: Logic for storing and retrieving text chunks.
    - `src/pdfLoader.ts`: PDF extraction and chunking utilities.
    - `src/types.ts`: TypeScript type definitions.

## License

[MIT](LICENSE)
