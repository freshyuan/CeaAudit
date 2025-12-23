#!/bin/bash
set -e
set -o pipefail


# Configuration
VERSION="v3.0.0"
PLATFORM="linux/amd64"
OUTPUT_DIR="deepaudit_package_${VERSION}"
IMAGES_DIR="${OUTPUT_DIR}/images"

echo "📦 Starting packaging process for DeepAudit ${VERSION} (${PLATFORM})..."

# 1. Prepare Directory Structure
echo "file system setup..."
rm -rf ${OUTPUT_DIR}
mkdir -p ${IMAGES_DIR}

# 2. Build Custom Images (Cross-Platform)
echo "🏗️ Building custom images for ${PLATFORM}..."

# Backend
echo " - Building Backend..."
docker buildx build --platform ${PLATFORM} -t deepaudit/backend:latest ./backend --load

# Frontend (Hybrid Build Strategy)
echo " - Building Frontend (Step 1: Native Build)..."
# 1. Build assets natively (ARM64) to avoid QEMU/esbuild errors
docker build -t deepaudit/frontend-builder ./frontend --target builder

# 2. Extract assets
echo " - Extracting Frontend assets..."
id=$(docker create deepaudit/frontend-builder)
rm -rf ./frontend/dist_temp
docker cp $id:/app/dist ./frontend/dist_temp
docker rm -v $id

# 3. Build final x86 image
echo " - Building Frontend (Step 2: Cross-Platform Packaging)..."
cat <<EOF > ./frontend/Dockerfile.offline
FROM nginx:alpine
COPY dist_temp /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
EOF

docker buildx build --platform ${PLATFORM} -t deepaudit/frontend:latest -f ./frontend/Dockerfile.offline ./frontend --load
rm ./frontend/Dockerfile.offline
rm -rf ./frontend/dist_temp

# Sandbox
echo " - Building Sandbox..."
docker buildx build --platform ${PLATFORM} -t deepaudit/sandbox:latest ./docker/sandbox --load

# 3. Pull External Images
echo "⬇️ Pulling external dependency images..."
# docker pull --platform ${PLATFORM} postgres:15-alpine
# docker pull --platform ${PLATFORM} redis:7-alpine
# Workaround for cross-platform save issue: use buildx to load specific arch layers
echo "FROM postgres:15-alpine" | docker buildx build --platform ${PLATFORM} -t postgres:15-alpine --load -
echo "FROM redis:7-alpine" | docker buildx build --platform ${PLATFORM} -t redis:7-alpine --load -
# docker pull --platform ${PLATFORM} gitlab/gitlab-ce:latest # Optional: Uncomment to include GitLab

# 4. Save Images
echo "💾 Saving images to tarballs (this may take a while)..."
docker save deepaudit/backend:latest | gzip > ${IMAGES_DIR}/backend.tar.gz
docker save deepaudit/frontend:latest | gzip > ${IMAGES_DIR}/frontend.tar.gz
docker save deepaudit/sandbox:latest | gzip > ${IMAGES_DIR}/sandbox.tar.gz
docker save postgres:15-alpine | gzip > ${IMAGES_DIR}/postgres.tar.gz
docker save redis:7-alpine | gzip > ${IMAGES_DIR}/redis.tar.gz

# 5. Copy Configuration & Scripts
echo "📄 Copying configurations..."
cp docker-compose.prod.yml ${OUTPUT_DIR}/docker-compose.yml
cp scripts/install.sh ${OUTPUT_DIR}/install.sh
cp backend/env.example ${OUTPUT_DIR}/.env.example
chmod +x ${OUTPUT_DIR}/install.sh

# 6. Create Final Archives (Split for size limits < 1GB)
echo "📦 Creating split archives..."

# Core Package (Everything except Sandbox image)
CORE_PKG="${OUTPUT_DIR}_core.tar.gz"
echo " - Creating Core Package: ${CORE_PKG}..."
tar -czf ${CORE_PKG} --exclude="${OUTPUT_DIR}/images/sandbox.tar.gz*" ${OUTPUT_DIR}

# Handle Sandbox Image Splitting
SANDBOX_IMG="${OUTPUT_DIR}/images/sandbox.tar.gz"
if [ -f "$SANDBOX_IMG" ]; then
    echo "⚖️  Checking Sandbox image size..."
    # Split into 900MB chunks
    split -b 900M "${SANDBOX_IMG}" "${SANDBOX_IMG}.part"
    rm "${SANDBOX_IMG}" # Remove original large file to save space
    
    # Package each part separately
    PART_NUM=1
    for PART in ${OUTPUT_DIR}/images/sandbox.tar.gz.part*; do
        PART_NAME=$(basename "$PART")
        PKG_NAME="${OUTPUT_DIR}_sandbox_part${PART_NUM}.tar.gz"
        echo " - Creating Sandbox Part ${PART_NUM}: ${PKG_NAME}..."
        # tar the individual part file, maintaining the directory structure relative to OUTPUT_DIR
        # We need to be careful with paths. 
        # Strategy: tar -czf pkg.tar.gz -C . deepaudit_package/images/partfile
        tar -czf "${PKG_NAME}" "${PART}"
        ((PART_NUM++))
    done
else
    echo "⚠️  Sandbox image not found, skipping split."
fi

echo "✅ Packages created successfully:"
echo "   1. ${CORE_PKG} (Core System)"
echo "   2. ${OUTPUT_DIR}_sandbox_part*.tar.gz (Sandbox Parts)"
echo "👉 Transfer ALL files to target. Restore them, then install."
