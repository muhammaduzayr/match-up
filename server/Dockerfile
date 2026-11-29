# Screenshot server for Hugging Face Spaces (Docker) or any Docker host
FROM node:22-slim

# Spaces runs the container as user 1000, which is "node" in this image
WORKDIR /app
RUN chown node:node /app
USER node

COPY --chown=node:node package.json package-lock.json ./
RUN npm ci --omit=dev

COPY --chown=node:node . .

ENV PORT=7860
EXPOSE 7860
CMD ["node", "index.js"]
