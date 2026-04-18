# Codebase Knowledge AI (ckai)

Local, free, AI-powered codebase Q&A tool. Everything runs on your machine via Ollama.

## Prerequisites
1. Install [Ollama](https://ollama.com).
2. `ollama pull llama3`
3. `ollama pull nomic-embed-text`
4. Start Ollama: `ollama serve` (runs on http://127.0.0.1:11434)

## Features
- **Project Indexing**: Analyzes your source code using Babel AST and AI summaries.
- **Natural Language Q&A**: Ask questions about your code using local LLMs.
- **Code Graph**: Visualizes call graphs and identifies references.
- **Semantic Search**: Find code entities using vector embeddings.
- **REST API**: Serve your codebase knowledge via a Fastify API.
- **Cinematic Dashboard**: Premium Vite/React dashboard for visual oversight.

## Installation
```bash
npm install
npm link
```

## CLI Usage
```bash
# Initialize project
ckai init

# Index current codebase
ckai index

# Watch for changes and re-index
ckai index --watch

# Ask a question
ckai ask "How is the retrieval logic implemented?"

# Search for entities
ckai search --name "retrieve"

# Trace call graph
ckai trace --from "main"
```

## Configuration
Create a `ckai.config.json` in your project root. See `ckai.config.example.json` for all options.
