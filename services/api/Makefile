build:
	go build -o bin/api ./cmd/server

run:
	set -a && [ -f ../../.env.local ] && . ../../.env.local; [ -f ../../.env ] && . ../../.env; set +a && go run ./cmd/server

test:
	go test ./...
