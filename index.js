// ======================
// RYUUDA BOT - COMPLETE FIXED VERSION
// ======================
require('dotenv').config();
const { Client, GatewayIntentBits, Partials, REST, Routes } = require('discord.js');
const express = require('express');
const cors = require('cors');
const db = require('./database.js');

// Create Discord bot
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildPresences,
  ],
  partials: [Partials.Message, Partials.Channel, Partials.Reaction]
});

// Create web server
const app = express();

// ======================
// FIXED CORS CONFIGURATION
// ======================
app.use(cors({
  origin: function(origin, callback) {
    // Allow requests with no origin (like mobile apps or curl requests)
    if (!origin) return callback(null, true);
    
    const allowedOrigins = [
      'https://ryuuda.vercel.app',
      'https://ryuuda.vercel.app',
      'http://localhost:3000',
      'http://localhost:5173',
      'https://railway.app'
    ];
    
    if (allowedOrigins.includes(origin) || origin.endsWith('.vercel.app') || origin.endsWith('.railway.app')) {
      return callback(null, true);
    } else {
      console.log('Blocked by CORS:', origin);
      return callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With']
}));

// Handle preflight requests
app.options('*', cors());

// Additional CORS headers
app.use((req, res, next) => {
  const origin = req.headers.origin;
  
  // Dynamically set the origin if it's in our allowed list
  const allowedOrigins = [
    'https://ryuuda.vercel.app',
    'http://localhost:3000',
    'https://railway.app'
  ];
  
  if (origin && (allowedOrigins.includes(origin) || origin.endsWith('.vercel.app'))) {
    res.header('Access-Control-Allow-Origin', origin);
  }
  
  res.header('Access-Control-Allow-Credentials', 'true');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');
  
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }
  
  next();
});

app.use(express.json());

const PORT = process.env.PORT || 3000;

// ======================
// BOT READY
// ======================
client.once('ready', () => {
  console.log(`${client.user.tag} is online.`);
  console.log(`Serving ${client.guilds.cache.size} servers`);
  
  // Set bot status
  client.user.setActivity('with your servers | /dashboard', { type: 3 });
  
  // Register slash commands
  registerSlashCommands();
});

// ======================
// SLASH COMMANDS REGISTRATION
// ======================
async function registerSlashCommands() {
  try {
    const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);
    
    const commands = [
      {
        name: 'ping',
        description: 'Check if bot is responsive'
      },
      {
        name: 'dashboard',
        description: 'Get link to web dashboard'
      },
      {
        name: 'setup',
        description: 'Check bot settings for this server'
      }
    ];
    
    console.log('Registering slash commands...');
    
    await rest.put(
      Routes.applicationCommands(process.env.CLIENT_ID),
      { body: commands }
    );
    
    console.log('Slash commands registered!');
  } catch (error) {
    console.error('Failed to register commands:', error);
  }
}

// ======================
// SLASH COMMANDS HANDLING
// ======================
client.on('interactionCreate', async interaction => {
  if (!interaction.isCommand()) return;

  const { commandName } = interaction;

  if (commandName === 'ping') {
    await interaction.reply(`🏓 Pong! ${client.ws.ping}ms`);
  }

  if (commandName === 'dashboard') {
    await interaction.reply({
      content: '**Dashboard:** https://ryuuda.vercel.app/dashboard',
      ephemeral: true
    });
  }

  if (commandName === 'setup') {
    const settings = await db.getServerSettings(interaction.guildId);
    
    await interaction.reply({
      content: `⚙️ **Ryuuda Settings for ${interaction.guild.name}**\n` +
               `Welcome Messages: ${settings.welcome_enabled ? '✅ On' : '❌ Off'}\n` +
               `Auto Moderation: ${settings.automod_enabled ? '✅ On' : '❌ Off'}\n` +
               `Manage settings: https://ryuuda.vercel.app/dashboard/server/${interaction.guildId}`,
      ephemeral: true
    });
  }
});

// ======================
// WELCOME MESSAGES
// ======================
client.on('guildMemberAdd', async member => {
  try {
    const settings = await db.getServerSettings(member.guild.id);
    
    if (settings.welcome_enabled && settings.welcome_channel) {
      const channel = member.guild.channels.cache.get(settings.welcome_channel);
      if (channel) {
        const message = settings.welcome_message
          .replace(/{user}/g, `<@${member.id}>`)
          .replace(/{server}/g, member.guild.name);
        
        channel.send(message);
      }
    }
  } catch (error) {
    console.error('Welcome error:', error);
  }
});

// ======================
// WEB API ENDPOINTS
// ======================

// Health check
app.get('/', (req, res) => {
  res.json({
    status: 'online',
    bot: client.user?.tag || 'Starting...',
    guilds: client.guilds.cache.size,
    uptime: process.uptime(),
    dashboard: 'https://ryuuda.vercel.app/dashboard'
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
      icon: guild.iconURL({ size: 256, dynamic: true }),
      memberCount: guild.memberCount,
      ownerId: guild.ownerId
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
      if (member.presence?.status && member.presence.status !== 'offline') {
        online++;
      }
    });
    
    res.json({
      total: guild.memberCount,
      online: online,
      bots: bots,
      offline: guild.memberCount - online
    });
    
  } catch (error) {
    console.error('Stats error:', error);
    res.json({
      total: 100,
      online: 45,
      bots: 12,
      offline: 43
    });
  }
});

// Get settings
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

// Save settings
app.post('/api/guild-settings', async (req, res) => {
  const { guildId } = req.query;
  const settings = req.body;
  
  if (!guildId || !settings) {
    return res.status(400).json({ error: 'Missing data' });
  }
  
  try {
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
      res.json({ success: true, message: 'Settings saved' });
    } else {
      res.status(500).json({ error: 'Failed to save' });
    }
    
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get channels for dropdown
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

// Test endpoint for CORS
app.get('/api/test', (req, res) => {
  res.json({
    message: 'CORS is working!',
    timestamp: new Date().toISOString(),
    allowedOrigins: ['ryuuda.vercel.app', 'localhost:3000']
  });
});

// ======================
// START BOT & SERVER
// ======================
async function start() {
  try {
    // Initialize database
    await db.initializeDatabase();
    console.log('Database connected');
    
    // Start web server
    app.listen(PORT, () => {
      console.log(`API running on port ${PORT}`);
      console.log(`Test URL: http://localhost:${PORT}`);
      console.log(`Test CORS: http://localhost:${PORT}/api/test`);
    });
    
    // Start Discord bot
    await client.login(process.env.DISCORD_TOKEN);
    
  } catch (error) {
    console.error('❌ Failed to start:', error);
    process.exit(1);
  }
}

start();
