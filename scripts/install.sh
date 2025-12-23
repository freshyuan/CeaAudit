#!/bin/bash
set -e

echo "🚀 Starting DeepAudit Installation..."

# 1. Check Requirements
if ! command -v docker &> /dev/null; then
    echo "❌ Error: Docker is not installed. Please install Docker first."
    exit 1
fi

# 2. Load Images
echo "📂 Loading Docker images..."
if [ -d "images" ]; then
    # Recombine split sandbox images if they exist
    if ls images/sandbox.tar.gz.part* 1> /dev/null 2>&1; then
        echo " 🧩 Merging split sandbox image parts..."
        cat images/sandbox.tar.gz.part* > images/sandbox.tar.gz
        rm images/sandbox.tar.gz.part*
        echo " ✅ Sandbox image merged."
    fi

    for img in images/*.tar.gz; do
        echo " - Loading $img..."
        docker load -i "$img"
    done
else
    echo "❌ Error: 'images' directory not found."
    exit 1
fi

# 3. Configure Environment
if [ ! -f ".env" ]; then
    echo "⚙️ Creating default configuration..."
    cp .env.example .env
    # Generate random secret key
    SECRET=$(openssl rand -hex 32)
    sed -i "s/SECRET_KEY=.*/SECRET_KEY=${SECRET}/" .env
    echo "✅ .env created. Please edit it if you need specific configurations."
fi

# 3. Fix Docker Socket Permissions (Common issue on some distros/Podman)
if [ -e /var/run/docker.sock ]; then
    echo "🔧 Setting permissions for /var/run/docker.sock..."
    chmod 666 /var/run/docker.sock || echo "⚠️ Failed to chmod docker.sock, please check permissions manually."
elif [ -e /run/podman/podman.sock ]; then
     echo "🔧 Setting permissions for /run/podman/podman.sock..."
    chmod 666 /run/podman/podman.sock || echo "⚠️ Failed to chmod podman.sock, please check permissions manually."
fi

# 4. Detect Compose Command
echo "🕵️ Detecting Compose command..."
COMPOSE_CMD=""

if docker compose version >/dev/null 2>&1; then
    COMPOSE_CMD="docker compose"
elif command -v docker-compose >/dev/null 2>&1; then
    COMPOSE_CMD="docker-compose"
elif command -v podman-compose >/dev/null 2>&1; then
    COMPOSE_CMD="podman-compose"
else
    echo "❌ Error: No compatible Compose command found."
    echo "   Please install 'docker compose' (plugin), 'docker-compose' (standalone), or 'podman-compose'."
    exit 1
fi
echo "✅ Using: $COMPOSE_CMD"

# 5. Start Services
echo "🔥 Starting services..."
$COMPOSE_CMD up -d

# 6. Wait for Healthchecks
echo "hz Checking service health..."
sleep 10
if $COMPOSE_CMD ps | grep -q "Up"; then
    echo "✅ DeepAudit installed and started successfully!"
    echo "👉 Backend: http://localhost:8000"
    echo "👉 Frontend: http://localhost:80"
else
    echo "⚠️ Services started but might verify logs: $COMPOSE_CMD logs -f"
fi
