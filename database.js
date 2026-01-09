// database.js
const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized: false
  }
});

// Create tables if they don't exist
async function initializeDatabase() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS server_settings (
        guild_id VARCHAR(255) PRIMARY KEY,
        welcome_enabled BOOLEAN DEFAULT true,
        welcome_channel VARCHAR(255),
        welcome_message TEXT DEFAULT 'Welcome {user} to {server}!',
        logging_enabled BOOLEAN DEFAULT false,
        logging_channel VARCHAR(255),
        automod_enabled BOOLEAN DEFAULT true,
        filter_links BOOLEAN DEFAULT false,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    
    console.log('✅ Database tables ready');
  } catch (error) {
    console.error('❌ Database error:', error);
  }
}

// Get settings for a server
async function getServerSettings(guildId) {
  try {
    const result = await pool.query(
      'SELECT * FROM server_settings WHERE guild_id = $1',
      [guildId]
    );
    
    if (result.rows.length > 0) {
      return result.rows[0];
    }
    
    // Return default settings if none exist
    return {
      guild_id: guildId,
      welcome_enabled: true,
      welcome_channel: null,
      welcome_message: 'Welcome {user} to {server}!',
      logging_enabled: false,
      logging_channel: null,
      automod_enabled: true,
      filter_links: false
    };
  } catch (error) {
    console.error('Error getting settings:', error);
    return null;
  }
}

// Save settings for a server
async function saveServerSettings(guildId, settings) {
  try {
    await pool.query(`
      INSERT INTO server_settings 
        (guild_id, welcome_enabled, welcome_channel, welcome_message, logging_enabled, logging_channel, automod_enabled, filter_links)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      ON CONFLICT (guild_id) 
      DO UPDATE SET 
        welcome_enabled = $2,
        welcome_channel = $3,
        welcome_message = $4,
        logging_enabled = $5,
        logging_channel = $6,
        automod_enabled = $7,
        filter_links = $8,
        updated_at = CURRENT_TIMESTAMP
    `, [
      guildId,
      settings.welcome_enabled,
      settings.welcome_channel,
      settings.welcome_message,
      settings.logging_enabled,
      settings.logging_channel,
      settings.automod_enabled,
      settings.filter_links
    ]);
    
    return true;
  } catch (error) {
    console.error('Error saving settings:', error);
    return false;
  }
}

module.exports = {
  pool,
  initializeDatabase,
  getServerSettings,
  saveServerSettings
};