// auth.js - basic email/password register + login
import express from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import dbPromise from '../db.js';

const router = express.Router();

// Register user
router.post('/register', async (req, res) => {
  const { email, password, name } = req.body;
  const db = await dbPromise;

  const password_hash = await bcrypt.hash(password, 10);
  try {
    const result = await db.run(
      'INSERT INTO users (email, password_hash, name) VALUES (?, ?, ?)',
      [email, password_hash, name]
    );
    const userId = result.lastID;
    res.json({ success: true, userId });
  } catch (err) {
    res.status(400).json({ success: false, error: 'Email already used' });
  }
});

// Login user
router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  const db = await dbPromise;
  const user = await db.get('SELECT * FROM users WHERE email = ?', [email]);
  if (!user) return res.status(401).json({ success: false, error: 'Invalid credentials' });

  const ok = await bcrypt.compare(password, user.password_hash);
  if (!ok) return res.status(401).json({ success: false, error: 'Invalid credentials' });

  const token = jwt.sign({ userId: user.id, email: user.email }, process.env.JWT_SECRET);
  res.json({ success: true, token, user: { id: user.id, email: user.email, name: user.name } });
});

export default router;
