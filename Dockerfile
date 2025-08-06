# Multi-stage build for optimal image size
FROM node:18-alpine AS builder

# Set working directory
WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm ci --only=production

# Production stage
FROM node:18-alpine AS production

# Install dumb-init for proper signal handling
RUN apk add --no-cache dumb-init

# Create app user for security
RUN addgroup -g 1001 -S nodejs && \
    adduser -S aiserver -u 1001

# Set working directory
WORKDIR /app

# Copy application files
COPY --from=builder /app/node_modules ./node_modules
COPY . .

# Remove development files
RUN rm -rf tests/ scripts/ .github/ docs/ examples/ *.md

# Create data directory for configurations
RUN mkdir -p /app/data && \
    chown -R aiserver:nodejs /app

# Switch to non-root user
USER aiserver

# Expose port
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD node -e "require('http').get('http://localhost:3000/api/status', (res) => { process.exit(res.statusCode === 200 ? 0 : 1) })"

# Use dumb-init to handle signals properly
ENTRYPOINT ["dumb-init", "--"]

# Start the application
CMD ["node", "server/index.js"]

# Labels for metadata
LABEL org.opencontainers.image.title="AI Lights Controller"
LABEL org.opencontainers.image.description="Intelligent lighting automation for Home Assistant"
LABEL org.opencontainers.image.source="https://github.com/daverigby/ai-lights-controller"
LABEL org.opencontainers.image.licenses="MIT"
