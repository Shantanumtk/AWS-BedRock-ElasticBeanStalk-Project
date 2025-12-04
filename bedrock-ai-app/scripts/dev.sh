#!/bin/bash
set -e

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

echo -e "${GREEN}Starting local development...${NC}"

cd "$(dirname "$0")/../backend"
[ ! -d "venv" ] && python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt --quiet
uvicorn application:app --reload --host 0.0.0.0 --port 8000 &
BACKEND_PID=$!

cd "$(dirname "$0")/../frontend"
[ ! -d "node_modules" ] && npm install
npm run dev &
FRONTEND_PID=$!

cleanup() { kill $BACKEND_PID $FRONTEND_PID 2>/dev/null; exit 0; }
trap cleanup SIGINT SIGTERM

echo -e "\n${GREEN}Ready!${NC}\nBackend: http://localhost:8000\nFrontend: http://localhost:3000\nPress Ctrl+C to stop"
wait
