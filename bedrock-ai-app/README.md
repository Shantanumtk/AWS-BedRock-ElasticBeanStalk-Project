# Bedrock AI Studio

A Generative AI web application powered by AWS Bedrock.

## Quick Start
```bash
# Backend
cd backend
python3 -m venv venv && source venv/bin/activate
pip install -r requirements.txt
uvicorn application:app --reload --port 8000

# Frontend (new terminal)
cd frontend
npm install
npm run dev
```

Open http://localhost:3000

## Deploy to AWS
```bash
./scripts/deploy-backend.sh
```

## Features

- Multiple AI models (Claude, Titan, Llama)
- Streaming responses
- Conversation history
- Customizable parameters
