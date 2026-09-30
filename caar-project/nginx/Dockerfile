# Builds the React app and serves it from nginx next to the Django API.
# The build context is the caar-project/ directory (see docker-compose.prod.yml),
# because the frontend sources live one level up from here.

FROM node:22-alpine AS frontend
WORKDIR /app

# Dependencies first so a source-only change doesn't reinstall node_modules.
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci

COPY frontend/ ./

# Vite inlines VITE_* variables at build time, so they have to be present here
# rather than in .env -- Vite never reads .env files of its own at runtime.
# Leave the client ID blank to hide the "Sign in with Google" button.
ARG VITE_API_BASE_URL=/api
ARG VITE_GOOGLE_CLIENT_ID=
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
ENV VITE_GOOGLE_CLIENT_ID=${VITE_GOOGLE_CLIENT_ID}

RUN npm run build


FROM nginx:1.27-alpine

# The image ships a default server on :80; our config replaces it.
RUN rm -f /etc/nginx/conf.d/default.conf

COPY nginx/conf.d/ /etc/nginx/conf.d/
COPY --from=frontend /app/dist /usr/share/nginx/html

EXPOSE 80
