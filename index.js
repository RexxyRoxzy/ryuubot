// ======================
// RYUUDA BOT - MAIN FILE
// ======================
require('dotenv').config();
const { Client, GatewayIntentBits } = require('discord.js');
const express = require('express');
const cors = require('cors');
const db = require('./database.js');

// 1. CREATE DISCORD BOT
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
  ]
});

// 2. CREATE WEB SERVER
const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3000;

// ======================
// START EVERYTHING
// ======================
async function start() {
  try {
    // Initialize database
    await db.initializeDatabase();
    console.log('✅ Database connected');
    
    // Start web server
    app.listen(PORT, () => {
      console.log(`🌐 Web API running on port ${PORT}`);
    });
    
    // Start Discord bot
    await client.login(process.env.DISCORD_TOKEN);
    
  } catch (error) {
    console.error('❌ Failed to start:', error);
    process.exit(1);
  }
}

// ======================
// DISCORD BOT EVENTS
// ======================
client.once('clientReady', () => {
  console.log(`Bot logged in as ${client.user.tag}`);
  console.log(`Serving ${client.guilds.cache.size} servers`);
});

// Welcome messages (example bot feature)
client.on('guildMemberAdd', async (member) => {
  try {
    const settings = await db.getServerSettings(member.guild.id);
    
    if (settings.welcome_enabled && settings.welcome_channel) {
      const channel = member.guild.channels.cache.get(settings.welcome_channel);
      if (channel) {
        const message = settings.welcome_message
          .replace('{user}', member.user.username)
          .replace('{server}', member.guild.name);
        
        channel.send(message);
      }
    }
  } catch (error) {
    console.error('Welcome message error:', error);
  }
});

// ======================
// WEB API ENDPOINTS
// ======================

// Homepage
app.get('/', (req, res) => {
  res.json({
    status: 'online',
    bot: client.user?.tag || 'Starting...',
    guilds: client.guilds.cache.size,
    uptime: process.uptime()
  });
});

// Get server info
app.get('/api/guild-info', async (req, res) => {
  const { guildId } = req.query;
  
  if (!guildId) {
    return res.status(400).json({ error: 'Need guildId' });
  }
  
  try {
    const guild = client.guilds.cache.get(guildId);
    
    if (!guild) {
      return res.status(404).json({ error: 'Bot not in this server' });
    }
    
    res.json({
      id: guild.id,
      name: guild.name,
      icon: guild.iconURL({ size: 256 }),
      memberCount: guild.memberCount,
      ownerId: guild.ownerId,
      features: guild.features
    });
    
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get member stats
app.get('/api/guild-stats', async (req, res) => {
  const { guildId } = req.query;
  
  try {
    const guild = client.guilds.cache.get(guildId);
    
    if (!guild) {
      return res.json({ total: 0, online: 0, bots: 0 });
    }
    
    await guild.members.fetch();
    
    let online = 0;
    let bots = 0;
    
    guild.members.cache.forEach(member => {
      if (member.user.bot) bots++;
      if (member.presence?.status !== 'offline') online++;
    });
    
    res.json({
      total: guild.memberCount,
      online: online,
      bots: bots,
      offline: guild.memberCount - online
    });
    
  } catch (error) {
    res.json({
      total: 100,
      online: 45,
      bots: 12,
      offline: 43
    });
  }
});

// GET server settings
app.get('/api/guild-settings', async (req, res) => {
  const { guildId } = req.query;
  
  if (!guildId) {
    return res.status(400).json({ error: 'Need guildId' });
  }
  
  try {
    const settings = await db.getServerSettings(guildId);
    
    res.json({
      welcome: {
        enabled: settings.welcome_enabled,
        channel: settings.welcome_channel,
        message: settings.welcome_message
      },
      logging: {
        enabled: settings.logging_enabled,
        channel: settings.logging_channel
      },
      moderation: {
        autoMod: settings.automod_enabled,
        filterLinks: settings.filter_links
      }
    });
    
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST save server settings
app.post('/api/guild-settings', async (req, res) => {
  const { guildId } = req.query;
  const settings = req.body;
  
  if (!guildId || !settings) {
    return res.status(400).json({ error: 'Missing data' });
  }
  
  try {
    // Convert frontend format to database format
    const dbSettings = {
      welcome_enabled: settings.welcome?.enabled ?? true,
      welcome_channel: settings.welcome?.channel || null,
      welcome_message: settings.welcome?.message || 'Welcome {user} to {server}!',
      logging_enabled: settings.logging?.enabled ?? false,
      logging_channel: settings.logging?.channel || null,
      automod_enabled: settings.moderation?.autoMod ?? true,
      filter_links: settings.moderation?.filterLinks ?? false
    };
    
    const success = await db.saveServerSettings(guildId, dbSettings);
    
    if (success) {
      res.json({ success: true, message: 'Settings saved to database' });
    } else {
      res.status(500).json({ error: 'Failed to save' });
    }
    
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get all channels in a server (for dropdowns)
app.get('/api/guild-channels', async (req, res) => {
  const { guildId } = req.query;
  
  try {
    const guild = client.guilds.cache.get(guildId);
    
    if (!guild) {
      return res.json([]);
    }
    
    await guild.channels.fetch();
    
    const channels = guild.channels.cache
      .filter(ch => ch.isTextBased())
      .map(ch => ({
        id: ch.id,
        name: ch.name,
        type: ch.type
      }));
    
    res.json(channels);
    
  } catch (error) {
    res.json([]);
  }
});

// Start the bot
start();
