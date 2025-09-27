// db.js - initializes and exports a sqlite db promise
import sqlite3 from 'sqlite3';
import { open } from 'sqlite';

const dbPromise = open({
  filename: './database.sqlite',
  driver: sqlite3.Database
});

export async function initDb() {
  const db = await dbPromise;

  // Users table for authentication
  await db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE,
      password_hash TEXT,
      name TEXT
    )
  `);

  // Contacts table - owner_id is the user who created it
  await db.exec(`
    CREATE TABLE IF NOT EXISTS contacts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_id INTEGER,
      name TEXT,
      priority TEXT,
      last_contacted DATE,
      birthday DATE,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(owner_id) REFERENCES users(id)
    )
  `);

  // Shared contacts: a mapping that allows collaboration
  await db.exec(`
    CREATE TABLE IF NOT EXISTS shared_contacts (
      contact_id INTEGER,
      user_id INTEGER,
      role TEXT DEFAULT 'viewer',
      PRIMARY KEY(contact_id, user_id),
      FOREIGN KEY(contact_id) REFERENCES contacts(id),
      FOREIGN KEY(user_id) REFERENCES users(id)
    )
  `);

  // Schedules: explicit scheduled follow-ups for contacts
  await db.exec(`
    CREATE TABLE IF NOT EXISTS schedules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      contact_id INTEGER,
      owner_id INTEGER,
      scheduled_at DATETIME,
      title TEXT,
      notes TEXT,
      is_done INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(contact_id) REFERENCES contacts(id),
      FOREIGN KEY(owner_id) REFERENCES users(id)
    )
  `);

  // Invites table: invite tokens for collaboration
  await db.exec(`
    CREATE TABLE IF NOT EXISTS invites (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      contact_id INTEGER,
      inviter_id INTEGER,
      invitee_email TEXT,
      token TEXT,
      accepted INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  return db;
}

export default dbPromise;
