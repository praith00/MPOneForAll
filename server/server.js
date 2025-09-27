// server.js - main entry point
import express from 'express';
import dotenv from 'dotenv';
import cors from 'cors';
import nodeCron from 'node-cron';
import nodemailer from 'nodemailer';
import { initDb } from './db.js';
import authRoute from './routes/auth.js';
import contactsRoute from './routes/contacts.js';
import schedulesRoute from './routes/schedules.js';
import invitesRoute from './routes/invites.js';

dotenv.config();
const app = express();
app.use(express.json());
app.use(cors());

await initDb();

app.use('/auth', authRoute);
app.use('/contacts', contactsRoute);
app.use('/schedules', schedulesRoute);
app.use('/invites', invitesRoute);

// Setup mail transporter
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.GMAIL_USER,
    pass: process.env.GMAIL_PASS
  }
});

// Helper: check and send reminders for overdue contacts and upcoming birthdays or schedules
async function checkAndSendReminders() {
  const db = await initDb();
  const now = new Date();

  // 1) Overdue contacts based on priority
  const contacts = await db.all('SELECT c.*, u.email as owner_email FROM contacts c JOIN users u ON c.owner_id = u.id');
  for (let c of contacts) {
    if (!c.last_contacted) continue;
    const last = new Date(c.last_contacted);
    const diffDays = Math.floor((now - last) / (1000 * 60 * 60 * 24));
    const threshold = c.priority === 'high' ? 7 : c.priority === 'medium' ? 30 : 90;
    if (diffDays > threshold) {
      // send email to owner
      await transporter.sendMail({
        from: process.env.GMAIL_USER,
        to: c.owner_email,
        subject: `Reminder: you haven't contacted ${c.name}`,
        text: `${c.name} (${c.priority}) hasn't been contacted since ${c.last_contacted}. Consider following up.`
      });
    }
  }

  // 2) Upcoming birthdays (within 7 days)
  const rows = await db.all('SELECT c.*, u.email as owner_email FROM contacts c JOIN users u ON c.owner_id = u.id WHERE c.birthday IS NOT NULL');
  for (let r of rows) {
    const b = new Date(r.birthday);
    const thisYearBday = new Date(now.getFullYear(), b.getMonth(), b.getDate());
    const diff = Math.floor((thisYearBday - now) / (1000 * 60 * 60 * 24));
    if (diff >= 0 && diff <= 7) {
      await transporter.sendMail({
        from: process.env.GMAIL_USER,
        to: r.owner_email,
        subject: `Upcoming birthday: ${r.name}`,
        text: `${r.name} has a birthday on ${thisYearBday.toDateString()} (in ${diff} days).` 
      });
    }
  }

  // 3) Upcoming schedules in 24 hours
  const upcomingSchedules = await db.all(`SELECT s.*, c.name as contact_name, u.email as owner_email FROM schedules s
    JOIN contacts c ON s.contact_id = c.id
    JOIN users u ON s.owner_id = u.id
    WHERE s.is_done = 0 AND datetime(s.scheduled_at) > datetime('now') AND datetime(s.scheduled_at) <= datetime('now', '+24 hours')
  `);
  for (let s of upcomingSchedules) {
    await transporter.sendMail({
      from: process.env.GMAIL_USER,
      to: s.owner_email,
      subject: `Upcoming schedule: ${s.title}`,
      text: `You have a scheduled follow-up with ${s.contact_name} at ${s.scheduled_at}. Notes: ${s.notes}`
    });
  }
}

// Schedule the job to run every day at 09:00 (server time)
nodeCron.schedule('0 9 * * *', () => {
  console.log('Running daily reminder job');
  checkAndSendReminders().catch(console.error);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server listening on http://localhost:${PORT}`));
