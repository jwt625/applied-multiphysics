#!/bin/sh
# Start the queue in the tmux session "literature"; stop it with: tmux kill-session -t literature
cd "$(dirname "$0")/../.." || exit 1
mkdir -p logs
log="logs/literature-fetch-$(date -u +%Y%m%dT%H%M%SZ).log"
tmux new-session -d -s literature "nice -n 10 uv run tools/literature/fetch.py >> $log 2>&1" && echo "$log"
