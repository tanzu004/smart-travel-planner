# Wayfare – AI Smart Travel Planner (Full Stack + AI)

Users sign up, enter a destination, number of days, budget and interests. Claude generates a day-by-day itinerary, which is saved to their account.

## Tech stack
- Frontend: HTML, CSS, vanilla JavaScript
- Backend: Node.js + Express (REST API)
- Database: SQLite (users, trips)
- Auth: JWT + bcrypt password hashing
- AI: Claude API via the official `@anthropic-ai/sdk`

## Setup
1. Install Node.js 18+.
2. `npm install`
3. Copy `.env.example` to `.env` and add your `ANTHROPIC_API_KEY` (from console.anthropic.com).
4. `npm start`, then open http://localhost:3000

## API
| Method | Route | Purpose |
|---|---|---|
| POST | /api/register | Create account |
| POST | /api/login | Log in, get JWT |
| POST | /api/plan | Generate and save an itinerary (auth) |
| GET | /api/trips | List saved trips (auth) |
| DELETE | /api/trips/:id | Delete a trip (auth) |

## Database
- `users(id, email, password_hash)`
- `trips(id, user_id, destination, days, budget, interests, plan_json, created_at)`

## Ideas to extend
Weather per day, map view, PDF export, share link, trip editing.
