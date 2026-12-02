# DevTinder backend

An Express API for developer profiles, discovery, mutual matches, and real-time chat.

## Setup

Install dependencies with `npm install`, then run `npm run dev`.
Configure `.env.development` with `DB_CONNECTION_STRING`, `JWT_SECRET`, and `PORT`.
Set `FRONTEND_ORIGINS` to a comma-separated list of allowed frontend origins; it defaults to `http://localhost:5173`.
AWS SES credentials and region are required for email delivery. Use `npm test` to run tests.

## Code layout

- `routes`: HTTP endpoints and their authentication/validation middleware.
- `controllers`: request handling and responses.
- `models`: database schemas.
- `validators`: input and connection-access checks.
- `utils/socket.js`: authenticated real-time chat and presence.

## Storage and deployment

Chats store participants and settings. Messages are separate documents linked by `chatId`. This schema assumes a fresh database; it does not migrate older embedded messages.

Ensure MongoDB indexes are created in production. Reminders run daily at 08:00 in the server timezone; run the scheduler on one application instance.
