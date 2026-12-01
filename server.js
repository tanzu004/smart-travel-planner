require('dotenv').config();
const express = require('express');
const path = require('path');
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const Anthropic = require('@anthropic-ai/sdk');

const app = express();
const db = new Database('travel.db');
const client = new Anthropic(); // reads ANTHROPIC_API_KEY from .env
const MODEL = process.env.CLAUDE_MODEL || 'claude-sonnet-5-5';
const SECRET = process.env.JWT_SECRET || 'dev-secret';

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ---------- Database ----------
db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS trips (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  destination TEXT NOT NULL,
  days INTEGER NOT NULL,
  budget TEXT NOT NULL,
  interests TEXT,
  plan_json TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id)
);`);

// ---------- Auth ----------
function auth(req, res, next) {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  try {
    req.user = jwt.verify(token, SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Please log in again.' });
  }
}

app.post('/api/register', (req, res) => {
  const { email, password } = req.body;
  if (!email || !password || password.length < 6)
    return res.status(400).json({ error: 'Enter an email and a password of 6+ characters.' });
  try {
    const hash = bcrypt.hashSync(password, 10);
    const info = db.prepare('INSERT INTO users (email, password_hash) VALUES (?, ?)').run(email.toLowerCase(), hash);
    res.json({ token: jwt.sign({ id: info.lastInsertRowid, email }, SECRET, { expiresIn: '7d' }) });
  } catch {
    res.status(409).json({ error: 'That email is already registered.' });
  }
});

app.post('/api/login', (req, res) => {
  const { email, password } = req.body;
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get((email || '').toLowerCase());
  if (!user || !bcrypt.compareSync(password || '', user.password_hash))
    return res.status(401).json({ error: 'Wrong email or password.' });
  res.json({ token: jwt.sign({ id: user.id, email: user.email }, SECRET, { expiresIn: '7d' }) });
});

// ---------- AI itinerary ----------
app.post('/api/plan', auth, async (req, res) => {
  const { destination, days, budget, interests } = req.body;
  if (!destination || !days || !budget)
    return res.status(400).json({ error: 'Destination, days and budget are required.' });
  if (days < 1 || days > 14)
    return res.status(400).json({ error: 'Choose between 1 and 14 days.' });

  const prompt = `Create a ${days}-day travel itinerary for ${destination}.
Total budget: ${budget}. Interests: ${interests || 'general sightseeing'}.
Reply with ONLY valid JSON (no markdown) in this shape:
{"summary":"2 sentence overview",
 "estimated_total":"e.g. INR 25,000",
 "days":[{"day":1,"title":"short theme",
   "activities":[{"time":"Morning","name":"place or activity","details":"one sentence","cost":"approx cost"}]}],
 "tips":["3 short practical tips"]}`;

  try {
    const msg = await client.messages.create({
      model: MODEL,
      max_tokens: 4000,
      messages: [{ role: 'user', content: prompt }],
    });
    const text = msg.content.filter(b => b.type === 'text').map(b => b.text).join('');
    const plan = JSON.parse(text.replace(/```json|```/g, '').trim());
    const info = db.prepare(
      'INSERT INTO trips (user_id, destination, days, budget, interests, plan_json) VALUES (?,?,?,?,?,?)'
    ).run(req.user.id, destination, days, budget, interests || '', JSON.stringify(plan));
    res.json({ id: info.lastInsertRowid, destination, days, budget, plan });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ error: 'Could not generate the plan. Check your API key and try again.' });
  }
});

// ---------- Saved trips ----------
app.get('/api/trips', auth, (req, res) => {
  const rows = db.prepare('SELECT * FROM trips WHERE user_id = ? ORDER BY id DESC').all(req.user.id);
  res.json(rows.map(r => ({ id: r.id, destination: r.destination, days: r.days, budget: r.budget, plan: JSON.parse(r.plan_json) })));
});

app.delete('/api/trips/:id', auth, (req, res) => {
  db.prepare('DELETE FROM trips WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  res.json({ ok: true });
});

app.listen(process.env.PORT || 3000, () => console.log('Running on http://localhost:' + (process.env.PORT || 3000)));
