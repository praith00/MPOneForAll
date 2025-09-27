// invites router - used by server cron to send invite emails or reminders
import express from 'express';
import dbPromise from '../db.js';

const router = express.Router();

// This endpoint lists pending invites for debugging
router.get('/pending', async (req, res) => {
  const db = await dbPromise;
  const rows = await db.all('SELECT * FROM invites WHERE accepted = 0');
  res.json(rows);
});

export default router;
