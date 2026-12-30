const express = require('express');
const Database = require('better-sqlite3');
const crypto = require('crypto');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
app.use(express.json({ limit: '1mb' }));

// ---------------- Database ----------------
const db = new Database(path.join(__dirname, 'vloxora.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL,
  username_lower TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  email TEXT,
  vloxbux INTEGER NOT NULL DEFAULT 1000,
  total_earned INTEGER NOT NULL DEFAULT 0,
  bio TEXT DEFAULT '',
  avatar TEXT NOT NULL,
  is_admin INTEGER NOT NULL DEFAULT 0,
  is_bot INTEGER NOT NULL DEFAULT 0,
  is_banned INTEGER NOT NULL DEFAULT 0,
  ban_reason TEXT,
  games_played INTEGER NOT NULL DEFAULT 0,
  trades_completed INTEGER NOT NULL DEFAULT 0,
  messages_sent INTEGER NOT NULL DEFAULT 0,
  username_purchases INTEGER NOT NULL DEFAULT 0,
  username_changed_at INTEGER,
  last_bonus_at INTEGER,
  created_at INTEGER NOT NULL,
  last_login INTEGER
);
CREATE TABLE IF NOT EXISTS reserved_usernames (
  username_lower TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS friends (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  friend_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at INTEGER NOT NULL,
  UNIQUE(user_id, friend_id)
);
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS groups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  description TEXT DEFAULT '',
  color TEXT DEFAULT '#0d69ac',
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS group_members (
  group_id INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member',
  joined_at INTEGER NOT NULL,
  PRIMARY KEY(group_id, user_id)
);
CREATE TABLE IF NOT EXISTS group_posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  group_id INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS games (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  genre TEXT DEFAULT 'Adventure',
  creator_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  template TEXT NOT NULL DEFAULT 'obby',
  config TEXT DEFAULT '{}',
  color TEXT DEFAULT '#0d69ac',
  emoji TEXT DEFAULT '🎮',
  entry_fee INTEGER NOT NULL DEFAULT 0,
  visits INTEGER NOT NULL DEFAULT 0,
  likes INTEGER NOT NULL DEFAULT 0,
  dislikes INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS game_likes (
  game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  value INTEGER NOT NULL,
  PRIMARY KEY(game_id, user_id)
);
CREATE TABLE IF NOT EXISTS servers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  host_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  players TEXT NOT NULL DEFAULT '[]',
  max_players INTEGER NOT NULL DEFAULT 8,
  status TEXT NOT NULL DEFAULT 'open',
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS game_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  server_id INTEGER,
  score INTEGER NOT NULL DEFAULT 0,
  vloxbux_earned INTEGER NOT NULL DEFAULT 0,
  won INTEGER NOT NULL DEFAULT 0,
  completed INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS catalog_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  price INTEGER NOT NULL,
  color TEXT DEFAULT '#888888',
  emoji TEXT DEFAULT '✨',
  description TEXT DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS inventory (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id INTEGER NOT NULL REFERENCES catalog_items(id) ON DELETE CASCADE,
  equipped INTEGER NOT NULL DEFAULT 0,
  acquired_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS trades (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sender_items TEXT NOT NULL DEFAULT '[]',
  sender_vloxbux INTEGER NOT NULL DEFAULT 0,
  recipient_items TEXT NOT NULL DEFAULT '[]',
  recipient_vloxbux INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS badges (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  emoji TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS user_badges (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  badge_id INTEGER NOT NULL REFERENCES badges(id) ON DELETE CASCADE,
  awarded_at INTEGER NOT NULL,
  PRIMARY KEY(user_id, badge_id)
);
CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT DEFAULT '',
  link TEXT DEFAULT '',
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reporter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL,
  target_id INTEGER NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS username_listings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  seller_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  username TEXT NOT NULL,
  username_lower TEXT NOT NULL UNIQUE,
  price INTEGER NOT NULL,
  new_username TEXT NOT NULL,
  new_username_lower TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  buyer_id INTEGER,
  created_at INTEGER NOT NULL,
  sold_at INTEGER
);
CREATE TABLE IF NOT EXISTS transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL,
  reason TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
`);

// ---------------- Helpers ----------------
const now = () => Date.now();
const USERNAME_RE = /^[a-zA-Z0-9_]{3,20}$/;
const AVATAR_COLORS = ['#f5cd30','#0d69ac','#a4bd47','#c4281c','#6b327c','#e8e8e8','#1b1b1b','#f8a13a','#00a2ff','#ff66cc','#7c5cbf','#00b06f'];
const FACES = ['classic','smile','cool','robot','cat','wink','surprised','sleepy'];

function defaultAvatar() {
  return { head:'#f5cd30', torso:'#0d69ac', leftArm:'#f5cd30', rightArm:'#f5cd30', leftLeg:'#a4bd47', rightLeg:'#a4bd47', face:'classic', hat:null };
}
function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(pw, salt, 64).toString('hex');
  return salt + ':' + hash;
}
function verifyPassword(pw, stored) {
  try {
    const [salt, hash] = stored.split(':');
    const h = crypto.scryptSync(pw, salt, 64).toString('hex');
    return crypto.timingSafeEqual(Buffer.from(h), Buffer.from(hash));
  } catch { return false; }
}
function sanitizeUser(u) {
  if (!u) return null;
  let avatar; try { avatar = JSON.parse(u.avatar); } catch { avatar = defaultAvatar(); }
  return {
    id: u.id, username: u.username, vloxbux: u.vloxbux, total_earned: u.total_earned,
    bio: u.bio || '', avatar, is_admin: !!u.is_admin, is_bot: !!u.is_bot,
    is_banned: !!u.is_banned, games_played: u.games_played,
    trades_completed: u.trades_completed, messages_sent: u.messages_sent,
    username_purchases: u.username_purchases, created_at: u.created_at,
    last_login: u.last_login, last_bonus_at: u.last_bonus_at
  };
}
function notify(userId, type, title, body, link) {
  db.prepare('INSERT INTO notifications (user_id, type, title, body, link, created_at) VALUES (?,?,?,?,?,?)')
    .run(userId, type, title, body || '', link || '', now());
}
function addVloxbux(userId, amount, reason) {
  db.prepare('UPDATE users SET vloxbux = vloxbux + ?, total_earned = total_earned + ? WHERE id = ?')
    .run(amount, amount > 0 ? amount : 0, userId);
  db.prepare('INSERT INTO transactions (user_id, amount, reason, created_at) VALUES (?,?,?,?)')
    .run(userId, amount, reason, now());
}
function usernameAvailable(lower) {
  if (db.prepare('SELECT id FROM users WHERE username_lower = ?').get(lower)) return false;
  const r = db.prepare('SELECT expires_at FROM reserved_usernames WHERE username_lower = ?').get(lower);
  if (r) {
    if (r.expires_at > now()) return false;
    db.prepare('DELETE FROM reserved_usernames WHERE username_lower = ?').run(lower);
  }
  return true;
}
function reserveUsername(lower, days) {
  db.prepare('INSERT OR REPLACE INTO reserved_usernames (username_lower, expires_at) VALUES (?,?)')
    .run(lower, now() + days * 24 * 60 * 60 * 1000);
}
const BADGE_DEFS = [
  ['first_game','First Steps','Play your first game','🎮'],
  ['games_10','Getting Warm','Play 10 games','🔥'],
  ['games_50','Vlox Veteran','Play 50 games','🏆'],
  ['friends_3','Social Star','Make 3 friends','👥'],
  ['friends_10','Community Builder','Make 10 friends','🌐'],
  ['collector','Collector','Own 5 catalog items','🎒'],
  ['rich','High Roller','Hold 5,000 Vloxbux','💰'],
  ['earned_10000','Vlox Tycoon','Earn 10,000 Vloxbux total','🏦'],
  ['creator','Creator','Create a game','🛠️'],
  ['trader','Trader','Complete a trade','🔄'],
  ['groupie','Groupie','Join a group','🏳️'],
  ['market','Name Game','Buy a username from the marketplace','🏷️'],
];
function checkBadges(userId) {
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!u) return;
  const friendCount = db.prepare("SELECT COUNT(*) c FROM friends WHERE (user_id = ? OR friend_id = ?) AND status='accepted'").get(userId, userId).c;
  const itemCount = db.prepare('SELECT COUNT(*) c FROM inventory WHERE user_id = ?').get(userId).c;
  const gamesCreated = db.prepare('SELECT COUNT(*) c FROM games WHERE creator_id = ?').get(userId).c;
  const groupsJoined = db.prepare('SELECT COUNT(*) c FROM group_members WHERE user_id = ?').get(userId).c;
  const conds = {
    first_game: u.games_played >= 1, games_10: u.games_played >= 10, games_50: u.games_played >= 50,
    friends_3: friendCount >= 3, friends_10: friendCount >= 10, collector: itemCount >= 5,
    rich: u.vloxbux >= 5000, earned_10000: u.total_earned >= 10000, creator: gamesCreated >= 1,
    trader: u.trades_completed >= 1, groupie: groupsJoined >= 1, market: u.username_purchases >= 1,
  };
  for (const [key] of BADGE_DEFS) {
    if (!conds[key]) continue;
    const b = db.prepare('SELECT id, name FROM badges WHERE key = ?').get(key);
    if (!b) continue;
    const has = db.prepare('SELECT 1 FROM user_badges WHERE user_id = ? AND badge_id = ?').get(userId, b.id);
    if (!has) {
      db.prepare('INSERT INTO user_badges (user_id, badge_id, awarded_at) VALUES (?,?,?)').run(userId, b.id, now());
      notify(userId, 'badge', 'Badge earned: ' + b.name, 'You earned the "' + b.name + '" badge!', '/profile');
    }
  }
}
function auth(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Not logged in' });
  const s = db.prepare('SELECT * FROM sessions WHERE token = ?').get(token);
  if (!s) return res.status(401).json({ error: 'Session expired' });
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(s.user_id);
  if (!u) return res.status(401).json({ error: 'User not found' });
  if (u.is_banned) return res.status(403).json({ error: 'Your account is banned. Reason: ' + (u.ban_reason || 'Violation of community standards') });
  req.user = u; req.token = token;
  next();
}
function adminOnly(req, res, next) {
  if (!req.user.is_admin) return res.status(403).json({ error: 'Admin access required' });
  next();
}
function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions (token, user_id, created_at) VALUES (?,?,?)').run(token, userId, now());
  db.prepare('UPDATE users SET last_login = ? WHERE id = ?').run(now(), userId);
  return token;
}

// ---------------- Seed ----------------
function seed() {
  const badgeStmt = db.prepare('INSERT OR IGNORE INTO badges (key, name, description, emoji) VALUES (?,?,?,?)');
  for (const b of BADGE_DEFS) badgeStmt.run(...b);

  const mkUser = (username, password, opts = {}) => {
    const ex = db.prepare('SELECT id FROM users WHERE username_lower = ?').get(username.toLowerCase());
    if (ex) return ex.id;
    const av = Object.assign(defaultAvatar(), opts.avatar || {});
    const info = db.prepare(`INSERT INTO users (username, username_lower, password_hash, vloxbux, bio, avatar, is_admin, is_bot, created_at)
      VALUES (?,?,?,?,?,?,?,?,?)`).run(username, username.toLowerCase(), hashPassword(password), opts.vloxbux ?? 1000,
      opts.bio || '', JSON.stringify(av), opts.is_admin ? 1 : 0, opts.is_bot ? 1 : 0, now() - (opts.ageDays || 0) * 86400000);
    return info.lastInsertRowid;
  };

  const adminId = mkUser('VloxoraAdmin', 'admin123', { is_admin: true, vloxbux: 100000, bio: 'Official Vloxora administrator. Welcome to the universe!', avatar: { torso:'#1b1b1b', leftLeg:'#1b1b1b', rightLeg:'#1b1b1b', face:'cool' } });
  const bots = {};
  bots.builder = mkUser('VloxBuilder', 'botpass123', { is_bot: true, vloxbux: 2500, bio: 'I build cool stuff!', avatar: { torso:'#c4281c', face:'smile' }, ageDays: 400 });
  bots.queen = mkUser('NoobQueen', 'botpass123', { is_bot: true, vloxbux: 1800, bio: 'Obby champion 👑', avatar: { torso:'#ff66cc', leftLeg:'#6b327c', rightLeg:'#6b327c', face:'wink' }, ageDays: 300 });
  bots.brick = mkUser('BrickMaster', 'botpass123', { is_bot: true, vloxbux: 3200, bio: 'Master of bricks and builds.', avatar: { torso:'#6b327c', leftArm:'#1b1b1b', rightArm:'#1b1b1b', face:'robot' }, ageDays: 500 });
  bots.pirate = mkUser('PixelPirate', 'botpass123', { is_bot: true, vloxbux: 900, bio: 'Arr, matey! 🏴‍☠️', avatar: { torso:'#00b06f', face:'cool' }, ageDays: 200 });
  bots.obby = mkUser('ObbyKing', 'botpass123', { is_bot: true, vloxbux: 4100, bio: 'Never met an obby I couldn\'t beat.', avatar: { torso:'#f8a13a', face:'surprised' }, ageDays: 350 });
  bots.coin = mkUser('CoinCollector', 'botpass123', { is_bot: true, vloxbux: 1500, bio: 'Gotta collect \'em all!', avatar: { torso:'#00a2ff', face:'cat' }, ageDays: 150 });
  bots.vet = mkUser('VloxVeteran', 'botpass123', { is_bot: true, vloxbux: 8000, bio: 'Been here since the early days.', avatar: { torso:'#1b1b1b', leftLeg:'#e8e8e8', rightLeg:'#e8e8e8', face:'sleepy' }, ageDays: 900 });
  bots.bee = mkUser('BuilderBee', 'botpass123', { is_bot: true, vloxbux: 700, bio: 'Buzzing with ideas 🐝', avatar: { torso:'#f5cd30', leftLeg:'#1b1b1b', rightLeg:'#1b1b1b', face:'smile' }, ageDays: 60 });

  // Catalog
  const items = [
    ['Classic Cap','hat',150,'#c4281c','🧢','A timeless cap.'],
    ['Vlox Crown','hat',2500,'#f5cd30','👑','For royalty only.'],
    ['Top Hat','hat',800,'#1b1b1b','🎩','Very distinguished.'],
    ['Halo','hat',5000,'#ffe066','😇','A glowing halo.'],
    ['Cool Shades','face',300,'#1b1b1b','😎','Too cool for school.'],
    ['Happy Face','face',100,'#f5cd30','😊','Pure joy.'],
    ['Robot Face','face',450,'#00a2ff','🤖','Beep boop.'],
    ['Cat Face','face',600,'#ff66cc','🐱','Meow.'],
    ['Red Hoodie','shirt',250,'#c4281c','👕','Cozy and red.'],
    ['Blue Jacket','shirt',400,'#0d69ac','🧥','Classic blue jacket.'],
    ['Golden Armor','shirt',3000,'#f5cd30','🛡️','Shiny and strong.'],
    ['Ninja Outfit','shirt',1200,'#1b1b1b','🥷','Silent and deadly.'],
    ['Jeans','pants',200,'#2b4c9b','👖','Everyday jeans.'],
    ['Gold Pants','pants',2000,'#f5cd30','👑','Solid gold.'],
    ['Vlox Sword','gear',1500,'#e8e8e8','⚔️','A mighty blade.'],
    ['Magic Wand','gear',1800,'#7c5cbf','🪄','Cast spells!'],
    ['Rocket Pack','gear',3500,'#ff66cc','🚀','To the moon!'],
    ['Golden Bloxy','gear',10000,'#f5cd30','🥤','The rarest drink in the universe.'],
  ];
  const itemStmt = db.prepare('INSERT OR IGNORE INTO catalog_items (id, name, type, price, color, emoji, description, created_at) VALUES (?,?,?,?,?,?,?,?)');
  items.forEach((it, i) => itemStmt.run(i + 1, ...it, now()));

  // Games
  const mkGame = (title, desc, genre, creator, template, color, emoji, fee, visits, likes) => {
    const ex = db.prepare('SELECT id FROM games WHERE title = ?').get(title);
    if (ex) return ex.id;
    const info = db.prepare(`INSERT INTO games (title, description, genre, creator_id, template, config, color, emoji, entry_fee, visits, likes, created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`).run(title, desc, genre, creator, template, JSON.stringify({}), color, emoji, fee, visits, likes, now() - 86400000 * 30);
    return info.lastInsertRowid;
  };
  mkGame('Skyblock Obby','Jump across floating islands in the sky! Reach the end to win.','Obby', bots.obby, 'obby', '#00a2ff', '🏝️', 0, 15230, 1204);
  mkGame('Coin Rush Arena','Collect as many coins as you can before time runs out. Avoid the lava!','Adventure', bots.coin, 'coinrush', '#f5cd30', '🪙', 0, 9870, 876);
  mkGame('Block Dodge','Dodge the falling blocks for as long as you can survive.','Action', bots.builder, 'dodge', '#c4281c', '🧱', 0, 6540, 543);
  mkGame('Vlox Tycoon','Build your Vlox empire! Click, earn, and upgrade your way to riches.','Tycoon', bots.vet, 'tycoon', '#00b06f', '🏭', 0, 21040, 1987);
  mkGame('Lava Tower Obby','Climb the tower of lava platforms. One wrong step and... splash!','Obby', bots.queen, 'obby', '#ff66cc', '🌋', 25, 7650, 654);
  mkGame('Pirate Cove Coin Hunt','Explore Pirate Cove and grab every coin. Watch out for traps!','Adventure', bots.pirate, 'coinrush', '#6b327c', '🏴‍☠️', 0, 4320, 321);

  // Groups
  const mkGroup = (name, owner, desc, color) => {
    const ex = db.prepare('SELECT id FROM groups WHERE name = ?').get(name);
    if (ex) return ex.id;
    const info = db.prepare('INSERT INTO groups (name, owner_id, description, color, created_at) VALUES (?,?,?,?,?)').run(name, owner, desc, color, now() - 86400000 * 20);
    const gid = info.lastInsertRowid;
    db.prepare('INSERT OR IGNORE INTO group_members (group_id, user_id, role, joined_at) VALUES (?,?,?,?)').run(gid, owner, 'owner', now() - 86400000 * 20);
    return gid;
  };
  const g1 = mkGroup('Vlox Builders Club', bots.builder, 'For builders, by builders. Share your creations!', '#c4281c');
  const g2 = mkGroup('Obby Masters', bots.obby, 'The best obby players in the universe.', '#00a2ff');
  const g3 = mkGroup('Vlox Veterans', bots.vet, 'Old-timers only. Tell us your stories!', '#1b1b1b');
  db.prepare('INSERT OR IGNORE INTO group_members (group_id, user_id, role, joined_at) VALUES (?,?,?,?)').run(g1, bots.brick, 'member', now());
  db.prepare('INSERT OR IGNORE INTO group_members (group_id, user_id, role, joined_at) VALUES (?,?,?,?)').run(g1, bots.bee, 'member', now());
  db.prepare('INSERT OR IGNORE INTO group_members (group_id, user_id, role, joined_at) VALUES (?,?,?,?)').run(g2, bots.queen, 'member', now());
  db.prepare('INSERT OR IGNORE INTO group_members (group_id, user_id, role, joined_at) VALUES (?,?,?,?)').run(g3, bots.builder, 'member', now());
  db.prepare('INSERT INTO group_posts (group_id, user_id, body, created_at) VALUES (?,?,?,?)').run(g1, bots.builder, 'Welcome to the Builders Club! Post your latest creations here. 🏗️', now() - 86400000 * 5);
  db.prepare('INSERT INTO group_posts (group_id, user_id, body, created_at) VALUES (?,?,?,?)').run(g2, bots.obby, 'New obby record: 47 seconds! Can anyone beat it? 🏆', now() - 86400000 * 2);
}
seed();

// ---------------- Auth ----------------
app.post('/api/auth/register', (req, res) => {
  const { username, password, email } = req.body || {};
  if (!username || !USERNAME_RE.test(username)) return res.status(400).json({ error: 'Username must be 3-20 characters: letters, numbers, underscore only.' });
  if (!password || password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  if (!usernameAvailable(username.toLowerCase())) return res.status(400).json({ error: 'That username is taken or reserved.' });
  const info = db.prepare(`INSERT INTO users (username, username_lower, password_hash, email, vloxbux, avatar, created_at) VALUES (?,?,?,?,?,?,?)`)
    .run(username, username.toLowerCase(), hashPassword(password), email || '', 1000, JSON.stringify(defaultAvatar()), now());
  const id = info.lastInsertRowid;
  const token = createSession(id);
  notify(id, 'welcome', 'Welcome to Vloxora!', 'Your account is ready. You received 1,000 Vloxbux to get started. Explore games, make friends, and have fun!', '/home');
  res.json({ token, user: sanitizeUser(db.prepare('SELECT * FROM users WHERE id = ?').get(id)) });
});
app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: 'Username and password required.' });
  const u = db.prepare('SELECT * FROM users WHERE username_lower = ?').get(username.toLowerCase());
  if (!u || !verifyPassword(password, u.password_hash)) return res.status(401).json({ error: 'Invalid username or password.' });
  if (u.is_banned) return res.status(403).json({ error: 'Your account is banned. Reason: ' + (u.ban_reason || 'Violation of community standards') });
  const token = createSession(u.id);
  res.json({ token, user: sanitizeUser(u) });
});
app.post('/api/auth/logout', auth, (req, res) => {
  db.prepare('DELETE FROM sessions WHERE token = ?').run(req.token);
  res.json({ ok: true });
});
app.get('/api/auth/me', auth, (req, res) => {
  const unreadMsg = db.prepare('SELECT COUNT(*) c FROM messages WHERE recipient_id = ? AND is_read = 0').get(req.user.id).c;
  const unreadNoti = db.prepare('SELECT COUNT(*) c FROM notifications WHERE user_id = ? AND is_read = 0').get(req.user.id).c;
  const friendReqs = db.prepare("SELECT COUNT(*) c FROM friends WHERE friend_id = ? AND status = 'pending'").get(req.user.id).c;
  const tradeReqs = db.prepare("SELECT COUNT(*) c FROM trades WHERE recipient_id = ? AND status = 'pending'").get(req.user.id).c;
  res.json({ user: sanitizeUser(req.user), unread_messages: unreadMsg, unread_notifications: unreadNoti, friend_requests: friendReqs, trade_requests: tradeReqs });
});

// ---------------- Users ----------------
app.get('/api/users/search', auth, (req, res) => {
  const q = (req.query.q || '').trim();
  let rows;
  if (q) rows = db.prepare('SELECT * FROM users WHERE username_lower LIKE ? LIMIT 20').all('%' + q.toLowerCase() + '%');
  else rows = db.prepare('SELECT * FROM users ORDER BY id LIMIT 20').all();
  res.json(rows.map(sanitizeUser));
});
app.get('/api/users/:username', auth, (req, res) => {
  const u = db.prepare('SELECT * FROM users WHERE username_lower = ?').get(req.params.username.toLowerCase());
  if (!u) return res.status(404).json({ error: 'User not found' });
  const badges = db.prepare(`SELECT b.* FROM badges b JOIN user_badges ub ON ub.badge_id = b.id WHERE ub.user_id = ? ORDER BY ub.awarded_at`).all(u.id);
  const games = db.prepare('SELECT * FROM games WHERE creator_id = ? ORDER BY visits DESC LIMIT 10').all(u.id);
  const friendCount = db.prepare("SELECT COUNT(*) c FROM friends WHERE (user_id = ? OR friend_id = ?) AND status='accepted'").get(u.id, u.id).c;
  let rel = 'none';
  if (u.id !== req.user.id) {
    const f = db.prepare('SELECT * FROM friends WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)').get(req.user.id, u.id, u.id, req.user.id);
    if (f) rel = f.status === 'accepted' ? 'friends' : (f.user_id === req.user.id ? 'outgoing' : 'incoming');
  }
  res.json({ user: sanitizeUser(u), badges, games, friend_count: friendCount, relationship: rel });
});
app.patch('/api/users/me', auth, (req, res) => {
  const { bio, avatar } = req.body || {};
  if (bio !== undefined) {
    if (typeof bio !== 'string' || bio.length > 300) return res.status(400).json({ error: 'Bio must be under 300 characters.' });
    db.prepare('UPDATE users SET bio = ? WHERE id = ?').run(bio, req.user.id);
  }
  if (avatar !== undefined) {
    const cur = JSON.parse(req.user.avatar);
    const parts = ['head','torso','leftArm','rightArm','leftLeg','rightLeg'];
    for (const p of parts) if (avatar[p] && AVATAR_COLORS.includes(avatar[p])) cur[p] = avatar[p];
    if (avatar.face && FACES.includes(avatar.face)) cur.face = avatar.face;
    if (avatar.hat !== undefined) cur.hat = avatar.hat;
    db.prepare('UPDATE users SET avatar = ? WHERE id = ?').run(JSON.stringify(cur), req.user.id);
  }
  res.json({ user: sanitizeUser(db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id)) });
});
app.post('/api/users/me/change-username', auth, (req, res) => {
  const { new_username } = req.body || {};
  if (!new_username || !USERNAME_RE.test(new_username)) return res.status(400).json({ error: 'Username must be 3-20 characters: letters, numbers, underscore only.' });
  const lower = new_username.toLowerCase();
  if (lower === req.user.username_lower) return res.status(400).json({ error: 'That is already your username.' });
  if (!usernameAvailable(lower)) return res.status(400).json({ error: 'That username is taken or reserved.' });
  const COOLDOWN = 7 * 24 * 60 * 60 * 1000;
  if (req.user.username_changed_at && now() - req.user.username_changed_at < COOLDOWN)
    return res.status(400).json({ error: 'You can change your username again in ' + Math.ceil((COOLDOWN - (now() - req.user.username_changed_at)) / 86400000) + ' day(s).' });
  const oldLower = req.user.username_lower;
  db.prepare('UPDATE users SET username = ?, username_lower = ?, username_changed_at = ? WHERE id = ?').run(new_username, lower, now(), req.user.id);
  reserveUsername(oldLower, 30);
  notify(req.user.id, 'username', 'Username changed', 'Your username is now "' + new_username + '". Your old name is reserved for 30 days.', '/profile');
  res.json({ user: sanitizeUser(db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id)) });
});
app.post('/api/users/me/change-password', auth, (req, res) => {
  const { current_password, new_password } = req.body || {};
  if (!current_password || !verifyPassword(current_password, req.user.password_hash)) return res.status(400).json({ error: 'Current password is incorrect.' });
  if (!new_password || new_password.length < 6) return res.status(400).json({ error: 'New password must be at least 6 characters.' });
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(new_password), req.user.id);
  res.json({ ok: true });
});
app.post('/api/users/me/bonus', auth, (req, res) => {
  const DAY = 24 * 60 * 60 * 1000;
  if (req.user.last_bonus_at && now() - req.user.last_bonus_at < DAY)
    return res.status(400).json({ error: 'Daily bonus already claimed. Come back tomorrow!' });
  db.prepare('UPDATE users SET last_bonus_at = ? WHERE id = ?').run(now(), req.user.id);
  addVloxbux(req.user.id, 100, 'Daily bonus');
  checkBadges(req.user.id);
  res.json({ user: sanitizeUser(db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id)) });
});
app.get('/api/users/me/transactions', auth, (req, res) => {
  res.json(db.prepare('SELECT * FROM transactions WHERE user_id = ? ORDER BY id DESC LIMIT 50').all(req.user.id));
});

// ---------------- Friends ----------------
app.get('/api/friends', auth, (req, res) => {
  const rows = db.prepare(`SELECT f.*, u.username, u.avatar, u.is_admin, u.is_bot FROM friends f JOIN users u ON u.id = CASE WHEN f.user_id = ? THEN f.friend_id ELSE f.user_id END WHERE (f.user_id = ? OR f.friend_id = ?) ORDER BY f.created_at DESC`).all(req.user.id, req.user.id, req.user.id);
  const friends = [], incoming = [], outgoing = [];
  for (const r of rows) {
    const entry = { id: r.id, username: r.username, avatar: JSON.parse(r.avatar), is_admin: !!r.is_admin, is_bot: !!r.is_bot, created_at: r.created_at };
    if (r.status === 'accepted') friends.push(entry);
    else if (r.friend_id === req.user.id) incoming.push(entry);
    else outgoing.push(entry);
  }
  res.json({ friends, incoming, outgoing });
});
app.post('/api/friends/request', auth, (req, res) => {
  const { username } = req.body || {};
  const target = db.prepare('SELECT * FROM users WHERE username_lower = ?').get((username || '').toLowerCase());
  if (!target) return res.status(404).json({ error: 'User not found' });
  if (target.id === req.user.id) return res.status(400).json({ error: 'You cannot friend yourself.' });
  const ex = db.prepare('SELECT * FROM friends WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)').get(req.user.id, target.id, target.id, req.user.id);
  if (ex) return res.status(400).json({ error: ex.status === 'accepted' ? 'You are already friends.' : 'Request already pending.' });
  db.prepare('INSERT INTO friends (user_id, friend_id, status, created_at) VALUES (?,?,?,?)').run(req.user.id, target.id, 'pending', now());
  notify(target.id, 'friend', 'Friend request', req.user.username + ' sent you a friend request.', '/friends');
  res.json({ ok: true });
});
app.post('/api/friends/:id/accept', auth, (req, res) => {
  const f = db.prepare('SELECT * FROM friends WHERE id = ?').get(req.params.id);
  if (!f || f.friend_id !== req.user.id || f.status !== 'pending') return res.status(400).json({ error: 'Request not found.' });
  db.prepare("UPDATE friends SET status = 'accepted' WHERE id = ?").run(f.id);
  notify(f.user_id, 'friend', 'Friend request accepted', req.user.username + ' accepted your friend request.', '/friends');
  checkBadges(req.user.id); checkBadges(f.user_id);
  res.json({ ok: true });
});
app.post('/api/friends/:id/decline', auth, (req, res) => {
  const f = db.prepare('SELECT * FROM friends WHERE id = ?').get(req.params.id);
  if (!f || f.friend_id !== req.user.id || f.status !== 'pending') return res.status(400).json({ error: 'Request not found.' });
  db.prepare('DELETE FROM friends WHERE id = ?').run(f.id);
  res.json({ ok: true });
});
app.delete('/api/friends/:id', auth, (req, res) => {
  const f = db.prepare('SELECT * FROM friends WHERE id = ?').get(req.params.id);
  if (!f || (f.user_id !== req.user.id && f.friend_id !== req.user.id)) return res.status(400).json({ error: 'Not found.' });
  db.prepare('DELETE FROM friends WHERE id = ?').run(f.id);
  res.json({ ok: true });
});

// ---------------- Messages ----------------
app.get('/api/messages', auth, (req, res) => {
  const inbox = db.prepare(`SELECT m.*, u.username AS sender_name FROM messages m JOIN users u ON u.id = m.sender_id WHERE m.recipient_id = ? ORDER BY m.id DESC LIMIT 50`).all(req.user.id);
  const sent = db.prepare(`SELECT m.*, u.username AS recipient_name FROM messages m JOIN users u ON u.id = m.recipient_id WHERE m.sender_id = ? ORDER BY m.id DESC LIMIT 50`).all(req.user.id);
  res.json({ inbox, sent });
});
app.post('/api/messages', auth, (req, res) => {
  const { to, subject, body } = req.body || {};
  const target = db.prepare('SELECT * FROM users WHERE username_lower = ?').get((to || '').toLowerCase());
  if (!target) return res.status(404).json({ error: 'User not found' });
  if (target.id === req.user.id) return res.status(400).json({ error: 'You cannot message yourself.' });
  if (!body || !body.trim()) return res.status(400).json({ error: 'Message body required.' });
  const info = db.prepare('INSERT INTO messages (sender_id, recipient_id, subject, body, is_read, created_at) VALUES (?,?,?,?,?,?)')
    .run(req.user.id, target.id, (subject || '').slice(0, 100), body.slice(0, 2000), 0, now());
  db.prepare('UPDATE users SET messages_sent = messages_sent + 1 WHERE id = ?').run(req.user.id);
  notify(target.id, 'message', 'New message from ' + req.user.username, (subject || body.slice(0, 80)), '/messages');
  res.json({ id: info.lastInsertRowid });
});
app.get('/api/messages/:id', auth, (req, res) => {
  const m = db.prepare(`SELECT m.*, su.username AS sender_name, ru.username AS recipient_name FROM messages m
    JOIN users su ON su.id = m.sender_id JOIN users ru ON ru.id = m.recipient_id WHERE m.id = ?`).get(req.params.id);
  if (!m || (m.recipient_id !== req.user.id && m.sender_id !== req.user.id)) return res.status(404).json({ error: 'Not found' });
  if (m.recipient_id === req.user.id) db.prepare('UPDATE messages SET is_read = 1 WHERE id = ?').run(m.id);
  res.json(m);
});
app.delete('/api/messages/:id', auth, (req, res) => {
  const m = db.prepare('SELECT * FROM messages WHERE id = ?').get(req.params.id);
  if (!m || (m.recipient_id !== req.user.id && m.sender_id !== req.user.id)) return res.status(404).json({ error: 'Not found' });
  db.prepare('DELETE FROM messages WHERE id = ?').run(m.id);
  res.json({ ok: true });
});

// ---------------- Groups ----------------
app.get('/api/groups', auth, (req, res) => {
  const rows = db.prepare(`SELECT g.*, u.username AS owner_name, (SELECT COUNT(*) FROM group_members WHERE group_id = g.id) AS member_count,
    (SELECT role FROM group_members WHERE group_id = g.id AND user_id = ?) AS my_role FROM groups g JOIN users u ON u.id = g.owner_id ORDER BY g.id DESC`).all(req.user.id);
  res.json(rows);
});
app.post('/api/groups', auth, (req, res) => {
  const { name, description, color } = req.body || {};
  if (!name || name.trim().length < 3 || name.length > 50) return res.status(400).json({ error: 'Group name must be 3-50 characters.' });
  if (db.prepare('SELECT id FROM groups WHERE name = ?').get(name)) return res.status(400).json({ error: 'A group with that name already exists.' });
  const info = db.prepare('INSERT INTO groups (name, owner_id, description, color, created_at) VALUES (?,?,?,?,?)')
    .run(name, req.user.id, (description || '').slice(0, 500), color || '#0d69ac', now());
  db.prepare('INSERT INTO group_members (group_id, user_id, role, joined_at) VALUES (?,?,?,?)').run(info.lastInsertRowid, req.user.id, 'owner', now());
  checkBadges(req.user.id);
  res.json({ id: info.lastInsertRowid });
});
app.get('/api/groups/:id', auth, (req, res) => {
  const g = db.prepare('SELECT * FROM groups WHERE id = ?').get(req.params.id);
  if (!g) return res.status(404).json({ error: 'Group not found' });
  const owner = db.prepare('SELECT username FROM users WHERE id = ?').get(g.owner_id);
  const members = db.prepare(`SELECT u.id, u.username, u.avatar, gm.role FROM group_members gm JOIN users u ON u.id = gm.user_id WHERE gm.group_id = ? ORDER BY gm.joined_at`).all(g.id);
  const posts = db.prepare(`SELECT p.*, u.username FROM group_posts p JOIN users u ON u.id = p.user_id WHERE p.group_id = ? ORDER BY p.id DESC LIMIT 50`).all(g.id);
  const myRole = (members.find(m => m.id === req.user.id) || {}).role || null;
  res.json({ group: g, owner_name: owner.username, members, posts, my_role: myRole });
});
app.post('/api/groups/:id/join', auth, (req, res) => {
  const g = db.prepare('SELECT * FROM groups WHERE id = ?').get(req.params.id);
  if (!g) return res.status(404).json({ error: 'Group not found' });
  const ex = db.prepare('SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?').get(g.id, req.user.id);
  if (ex) return res.status(400).json({ error: 'Already a member.' });
  db.prepare('INSERT INTO group_members (group_id, user_id, role, joined_at) VALUES (?,?,?,?)').run(g.id, req.user.id, 'member', now());
  notify(g.owner_id, 'group', 'New group member', req.user.username + ' joined "' + g.name + '".', '/groups/' + g.id);
  checkBadges(req.user.id);
  res.json({ ok: true });
});
app.post('/api/groups/:id/leave', auth, (req, res) => {
  const g = db.prepare('SELECT * FROM groups WHERE id = ?').get(req.params.id);
  if (!g) return res.status(404).json({ error: 'Group not found' });
  if (g.owner_id === req.user.id) return res.status(400).json({ error: 'The owner cannot leave. Delete the group instead (not supported) — transfer ownership is coming soon.' });
  db.prepare('DELETE FROM group_members WHERE group_id = ? AND user_id = ?').run(g.id, req.user.id);
  res.json({ ok: true });
});
app.post('/api/groups/:id/posts', auth, (req, res) => {
  const g = db.prepare('SELECT * FROM groups WHERE id = ?').get(req.params.id);
  if (!g) return res.status(404).json({ error: 'Group not found' });
  const mem = db.prepare('SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?').get(g.id, req.user.id);
  if (!mem) return res.status(403).json({ error: 'You must be a member to post.' });
  const { body } = req.body || {};
  if (!body || !body.trim()) return res.status(400).json({ error: 'Post body required.' });
  db.prepare('INSERT INTO group_posts (group_id, user_id, body, created_at) VALUES (?,?,?,?)').run(g.id, req.user.id, body.slice(0, 1000), now());
  res.json({ ok: true });
});
app.delete('/api/groups/:id/posts/:postId', auth, (req, res) => {
  const p = db.prepare('SELECT * FROM group_posts WHERE id = ? AND group_id = ?').get(req.params.postId, req.params.id);
  if (!p) return res.status(404).json({ error: 'Post not found' });
  const g = db.prepare('SELECT * FROM groups WHERE id = ?').get(req.params.id);
  if (p.user_id !== req.user.id && g.owner_id !== req.user.id && !req.user.is_admin) return res.status(403).json({ error: 'Cannot delete this post.' });
  db.prepare('DELETE FROM group_posts WHERE id = ?').run(p.id);
  res.json({ ok: true });
});

// ---------------- Games ----------------
const GENRES = ['Adventure','Obby','Action','Tycoon','Racing','Horror','Simulator','Fighting','Puzzle'];
const TEMPLATES = ['obby','coinrush','dodge','tycoon'];
app.get('/api/games', auth, (req, res) => {
  const { genre, q, sort } = req.query;
  let sql = `SELECT g.*, u.username AS creator_name FROM games g JOIN users u ON u.id = g.creator_id WHERE 1=1`;
  const params = [];
  if (genre && genre !== 'All') { sql += ' AND g.genre = ?'; params.push(genre); }
  if (q) { sql += ' AND g.title LIKE ?'; params.push('%' + q + '%'); }
  sql += sort === 'likes' ? ' ORDER BY g.likes DESC' : sort === 'new' ? ' ORDER BY g.id DESC' : ' ORDER BY g.visits DESC';
  res.json(db.prepare(sql).all(...params));
});
app.post('/api/games', auth, (req, res) => {
  const { title, description, genre, template, color, emoji, entry_fee } = req.body || {};
  if (!title || title.trim().length < 3 || title.length > 60) return res.status(400).json({ error: 'Title must be 3-60 characters.' });
  if (!TEMPLATES.includes(template)) return res.status(400).json({ error: 'Invalid game template.' });
  const fee = Math.max(0, Math.min(1000, parseInt(entry_fee) || 0));
  const info = db.prepare(`INSERT INTO games (title, description, genre, creator_id, template, config, color, emoji, entry_fee, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)`)
    .run(title, (description || '').slice(0, 1000), GENRES.includes(genre) ? genre : 'Adventure', req.user.id, template, '{}', color || '#0d69ac', emoji || '🎮', fee, now());
  checkBadges(req.user.id);
  res.json({ id: info.lastInsertRowid });
});
app.get('/api/games/:id', auth, (req, res) => {
  const g = db.prepare('SELECT * FROM games WHERE id = ?').get(req.params.id);
  if (!g) return res.status(404).json({ error: 'Game not found' });
  const creator = db.prepare('SELECT username FROM users WHERE id = ?').get(g.creator_id);
  const servers = db.prepare("SELECT * FROM servers WHERE game_id = ? AND status = 'open' ORDER BY id").all(g.id);
  const myLike = db.prepare('SELECT value FROM game_likes WHERE game_id = ? AND user_id = ?').get(g.id, req.user.id);
  const mySessions = db.prepare('SELECT COUNT(*) c, COALESCE(SUM(vloxbux_earned),0) e FROM game_sessions WHERE game_id = ? AND user_id = ? AND completed = 1').get(g.id, req.user.id);
  res.json({ game: g, creator_name: creator.username, servers, my_like: myLike ? myLike.value : 0, my_plays: mySessions.c, my_earned: mySessions.e });
});
app.post('/api/games/:id/like', auth, (req, res) => {
  const g = db.prepare('SELECT * FROM games WHERE id = ?').get(req.params.id);
  if (!g) return res.status(404).json({ error: 'Game not found' });
  const value = parseInt(req.body.value) === -1 ? -1 : 1;
  const ex = db.prepare('SELECT value FROM game_likes WHERE game_id = ? AND user_id = ?').get(g.id, req.user.id);
  if (ex && ex.value === value) {
    db.prepare('DELETE FROM game_likes WHERE game_id = ? AND user_id = ?').run(g.id, req.user.id);
    db.prepare(`UPDATE games SET ${value === 1 ? 'likes' : 'dislikes'} = MAX(0, ${value === 1 ? 'likes' : 'dislikes'} - 1) WHERE id = ?`).run(g.id);
  } else {
    if (ex) db.prepare(`UPDATE games SET ${ex.value === 1 ? 'likes' : 'dislikes'} = MAX(0, ${ex.value === 1 ? 'likes' : 'dislikes'} - 1) WHERE id = ?`).run(g.id);
    db.prepare('INSERT OR REPLACE INTO game_likes (game_id, user_id, value) VALUES (?,?,?)').run(g.id, req.user.id, value);
    db.prepare(`UPDATE games SET ${value === 1 ? 'likes' : 'dislikes'} = ${value === 1 ? 'likes' : 'dislikes'} + 1 WHERE id = ?`).run(g.id);
  }
  res.json({ ok: true });
});
app.post('/api/games/:id/servers', auth, (req, res) => {
  const g = db.prepare('SELECT * FROM games WHERE id = ?').get(req.params.id);
  if (!g) return res.status(404).json({ error: 'Game not found' });
  const max = Math.max(2, Math.min(12, parseInt(req.body.max_players) || 8));
  const players = [{ id: req.user.id, username: req.user.username }];
  const info = db.prepare('INSERT INTO servers (game_id, host_id, players, max_players, status, created_at) VALUES (?,?,?,?,?,?)')
    .run(g.id, req.user.id, JSON.stringify(players), max, 'open', now());
  res.json({ id: info.lastInsertRowid });
});
app.post('/api/games/:id/play', auth, (req, res) => {
  const g = db.prepare('SELECT * FROM games WHERE id = ?').get(req.params.id);
  if (!g) return res.status(404).json({ error: 'Game not found' });
  if (g.entry_fee > 0) {
    if (req.user.vloxbux < g.entry_fee) return res.status(400).json({ error: 'Not enough Vloxbux. This game costs ' + g.entry_fee + ' Vloxbux to play.' });
    addVloxbux(req.user.id, -g.entry_fee, 'Entry fee: ' + g.title);
    addVloxbux(g.creator_id, g.entry_fee, 'Entry fee from ' + g.title);
  }
  db.prepare('UPDATE games SET visits = visits + 1 WHERE id = ?').run(g.id);
  // find or create server
  let server = db.prepare("SELECT * FROM servers WHERE game_id = ? AND status = 'open' ORDER BY id LIMIT 1").all(g.id)
    .find(s => { try { return JSON.parse(s.players).length < s.max_players; } catch { return false; } });
  const bots = db.prepare('SELECT id, username FROM users WHERE is_bot = 1 ORDER BY RANDOM() LIMIT 3').all();
  if (!server) {
    const players = [{ id: req.user.id, username: req.user.username }, ...bots.map(b => ({ id: b.id, username: b.username }))];
    const info = db.prepare('INSERT INTO servers (game_id, host_id, players, max_players, status, created_at) VALUES (?,?,?,?,?,?)')
      .run(g.id, req.user.id, JSON.stringify(players), 8, 'open', now());
    server = db.prepare('SELECT * FROM servers WHERE id = ?').get(info.lastInsertRowid);
  } else {
    const players = JSON.parse(server.players);
    if (!players.find(p => p.id === req.user.id)) {
      players.push({ id: req.user.id, username: req.user.username });
      db.prepare('UPDATE servers SET players = ? WHERE id = ?').run(JSON.stringify(players), server.id);
      server.players = JSON.stringify(players);
    }
  }
  const sess = db.prepare('INSERT INTO game_sessions (user_id, game_id, server_id, created_at) VALUES (?,?,?,?)')
    .run(req.user.id, g.id, server.id, now());
  res.json({ session_id: sess.lastInsertRowid, server: { id: server.id, players: JSON.parse(server.players), max_players: server.max_players }, game: g });
});
app.post('/api/games/:id/complete', auth, (req, res) => {
  const { session_id, score, won } = req.body || {};
  const s = db.prepare('SELECT * FROM game_sessions WHERE id = ? AND user_id = ?').get(session_id, req.user.id);
  if (!s || s.completed) return res.status(400).json({ error: 'Invalid session.' });
  const sc = Math.max(0, Math.min(100000, parseInt(score) || 0));
  const earned = Math.max(5, Math.min(300, 10 + Math.floor(sc * 0.5) + (won ? 25 : 0)));
  db.prepare('UPDATE game_sessions SET score = ?, vloxbux_earned = ?, won = ?, completed = 1 WHERE id = ?').run(sc, earned, won ? 1 : 0, s.id);
  db.prepare('UPDATE users SET games_played = games_played + 1 WHERE id = ?').run(req.user.id);
  addVloxbux(req.user.id, earned, 'Played ' + (db.prepare('SELECT title FROM games WHERE id = ?').get(s.game_id) || {}).title);
  // leave server
  if (s.server_id) {
    const srv = db.prepare('SELECT * FROM servers WHERE id = ?').get(s.server_id);
    if (srv) {
      const players = JSON.parse(srv.players).filter(p => p.id !== req.user.id);
      db.prepare('UPDATE servers SET players = ?, status = ? WHERE id = ?').run(JSON.stringify(players), players.length === 0 ? 'closed' : 'open', srv.id);
    }
  }
  checkBadges(req.user.id);
  res.json({ earned, score: sc });
});
app.post('/api/games/:id/report', auth, (req, res) => {
  const g = db.prepare('SELECT * FROM games WHERE id = ?').get(req.params.id);
  if (!g) return res.status(404).json({ error: 'Game not found' });
  db.prepare('INSERT INTO reports (reporter_id, target_type, target_id, reason, status, created_at) VALUES (?,?,?,?,?,?)')
    .run(req.user.id, 'game', g.id, (req.body.reason || 'Inappropriate content').slice(0, 500), 'open', now());
  res.json({ ok: true });
});
app.delete('/api/games/:id', auth, (req, res) => {
  const g = db.prepare('SELECT * FROM games WHERE id = ?').get(req.params.id);
  if (!g) return res.status(404).json({ error: 'Game not found' });
  if (g.creator_id !== req.user.id && !req.user.is_admin) return res.status(403).json({ error: 'Not your game.' });
  db.prepare('DELETE FROM games WHERE id = ?').run(g.id);
  res.json({ ok: true });
});

// ---------------- Catalog & Inventory ----------------
app.get('/api/catalog', auth, (req, res) => {
  const items = db.prepare('SELECT * FROM catalog_items ORDER BY price').all();
  const owned = db.prepare('SELECT item_id, equipped FROM inventory WHERE user_id = ?').all(req.user.id);
  const ownedMap = {};
  for (const o of owned) ownedMap[o.item_id] = !!o.equipped;
  res.json(items.map(i => ({ ...i, owned: !!ownedMap[i.id], equipped: !!ownedMap[i.id] })));
});
app.post('/api/catalog/:id/buy', auth, (req, res) => {
  const item = db.prepare('SELECT * FROM catalog_items WHERE id = ?').get(req.params.id);
  if (!item) return res.status(404).json({ error: 'Item not found' });
  if (db.prepare('SELECT 1 FROM inventory WHERE user_id = ? AND item_id = ?').get(req.user.id, item.id))
    return res.status(400).json({ error: 'You already own this item.' });
  if (req.user.vloxbux < item.price) return res.status(400).json({ error: 'Not enough Vloxbux.' });
  addVloxbux(req.user.id, -item.price, 'Purchased ' + item.name);
  db.prepare('INSERT INTO inventory (user_id, item_id, equipped, acquired_at) VALUES (?,?,?,?)').run(req.user.id, item.id, 0, now());
  notify(req.user.id, 'purchase', 'Purchase complete', 'You bought "' + item.name + '" for ' + item.price + ' Vloxbux.', '/inventory');
  checkBadges(req.user.id);
  res.json({ ok: true });
});
app.get('/api/inventory', auth, (req, res) => {
  const rows = db.prepare(`SELECT i.*, c.name, c.type, c.price, c.color, c.emoji, c.description FROM inventory i JOIN catalog_items c ON c.id = i.item_id WHERE i.user_id = ? ORDER BY i.id DESC`).all(req.user.id);
  res.json(rows);
});
app.post('/api/inventory/:id/equip', auth, (req, res) => {
  const inv = db.prepare('SELECT * FROM inventory WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!inv) return res.status(404).json({ error: 'Item not found' });
  const item = db.prepare('SELECT * FROM catalog_items WHERE id = ?').get(inv.item_id);
  // unequip other items of same type
  db.prepare(`UPDATE inventory SET equipped = 0 WHERE user_id = ? AND item_id IN (SELECT id FROM catalog_items WHERE type = ?)`).run(req.user.id, item.type);
  db.prepare('UPDATE inventory SET equipped = 1 WHERE id = ?').run(inv.id);
  const avatar = JSON.parse(req.user.avatar);
  if (item.type === 'hat') avatar.hat = item.id;
  db.prepare('UPDATE users SET avatar = ? WHERE id = ?').run(JSON.stringify(avatar), req.user.id);
  res.json({ ok: true });
});
app.post('/api/inventory/:id/unequip', auth, (req, res) => {
  const inv = db.prepare('SELECT * FROM inventory WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!inv) return res.status(404).json({ error: 'Item not found' });
  const item = db.prepare('SELECT * FROM catalog_items WHERE id = ?').get(inv.item_id);
  db.prepare('UPDATE inventory SET equipped = 0 WHERE id = ?').run(inv.id);
  const avatar = JSON.parse(req.user.avatar);
  if (item.type === 'hat' && avatar.hat === item.id) avatar.hat = null;
  db.prepare('UPDATE users SET avatar = ? WHERE id = ?').run(JSON.stringify(avatar), req.user.id);
  res.json({ ok: true });
});
app.post('/api/inventory/:id/sell', auth, (req, res) => {
  const inv = db.prepare('SELECT * FROM inventory WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!inv) return res.status(404).json({ error: 'Item not found' });
  const item = db.prepare('SELECT * FROM catalog_items WHERE id = ?').get(inv.item_id);
  const refund = Math.floor(item.price * 0.5);
  db.prepare('DELETE FROM inventory WHERE id = ?').run(inv.id);
  addVloxbux(req.user.id, refund, 'Sold ' + item.name);
  res.json({ refund });
});

// ---------------- Trades ----------------
app.get('/api/trades', auth, (req, res) => {
  const rows = db.prepare(`SELECT t.*, su.username AS sender_name, ru.username AS recipient_name FROM trades t
    JOIN users su ON su.id = t.sender_id JOIN users ru ON ru.id = t.recipient_id
    WHERE t.sender_id = ? OR t.recipient_id = ? ORDER BY t.id DESC LIMIT 50`).all(req.user.id, req.user.id);
  res.json(rows.map(t => ({ ...t, sender_items: JSON.parse(t.sender_items), recipient_items: JSON.parse(t.recipient_items) })));
});
app.post('/api/trades', auth, (req, res) => {
  const { to, offer_items, offer_vloxbux, request_items, request_vloxbux } = req.body || {};
  const target = db.prepare('SELECT * FROM users WHERE username_lower = ?').get((to || '').toLowerCase());
  if (!target) return res.status(404).json({ error: 'User not found' });
  if (target.id === req.user.id) return res.status(400).json({ error: 'Cannot trade with yourself.' });
  const oi = Array.isArray(offer_items) ? offer_items : [];
  const ri = Array.isArray(request_items) ? request_items : [];
  const ov = Math.max(0, parseInt(offer_vloxbux) || 0);
  const rv = Math.max(0, parseInt(request_vloxbux) || 0);
  if (oi.length === 0 && ov === 0 && ri.length === 0 && rv === 0) return res.status(400).json({ error: 'Trade must include something.' });
  for (const iid of oi) if (!db.prepare('SELECT 1 FROM inventory WHERE id = ? AND user_id = ?').get(iid, req.user.id))
    return res.status(400).json({ error: 'You do not own one of the offered items.' });
  for (const iid of ri) if (!db.prepare('SELECT 1 FROM inventory WHERE id = ? AND user_id = ?').get(iid, target.id))
    return res.status(400).json({ error: 'They do not own one of the requested items.' });
  if (req.user.vloxbux < ov) return res.status(400).json({ error: 'Not enough Vloxbux to offer.' });
  if (target.vloxbux < rv) return res.status(400).json({ error: 'They do not have enough Vloxbux to offer.' });
  const info = db.prepare(`INSERT INTO trades (sender_id, recipient_id, sender_items, sender_vloxbux, recipient_items, recipient_vloxbux, status, created_at) VALUES (?,?,?,?,?,?,?,?)`)
    .run(req.user.id, target.id, JSON.stringify(oi), ov, JSON.stringify(ri), rv, 'pending', now());
  notify(target.id, 'trade', 'Trade offer from ' + req.user.username, 'Review the trade offer in your trades.', '/trades');
  res.json({ id: info.lastInsertRowid });
});
function executeTrade(t) {
  const sItems = JSON.parse(t.sender_items), rItems = JSON.parse(t.recipient_items);
  // re-validate ownership
  for (const iid of sItems) if (!db.prepare('SELECT 1 FROM inventory WHERE id = ? AND user_id = ?').get(iid, t.sender_id)) return false;
  for (const iid of rItems) if (!db.prepare('SELECT 1 FROM inventory WHERE id = ? AND user_id = ?').get(iid, t.recipient_id)) return false;
  const s = db.prepare('SELECT * FROM users WHERE id = ?').get(t.sender_id);
  const r = db.prepare('SELECT * FROM users WHERE id = ?').get(t.recipient_id);
  if (s.vloxbux < t.sender_vloxbux || r.vloxbux < t.recipient_vloxbux) return false;
  const tx = db.transaction(() => {
    for (const iid of sItems) db.prepare('UPDATE inventory SET user_id = ? WHERE id = ?').run(t.recipient_id, iid);
    for (const iid of rItems) db.prepare('UPDATE inventory SET user_id = ? WHERE id = ?').run(t.sender_id, iid);
    if (t.sender_vloxbux) { addVloxbux(t.sender_id, -t.sender_vloxbux, 'Trade to ' + r.username); addVloxbux(t.recipient_id, t.sender_vloxbux, 'Trade from ' + s.username); }
    if (t.recipient_vloxbux) { addVloxbux(t.recipient_id, -t.recipient_vloxbux, 'Trade to ' + s.username); addVloxbux(t.sender_id, t.recipient_vloxbux, 'Trade from ' + r.username); }
    db.prepare("UPDATE trades SET status = 'accepted' WHERE id = ?").run(t.id);
    db.prepare('UPDATE users SET trades_completed = trades_completed + 1 WHERE id IN (?,?)').run(t.sender_id, t.recipient_id);
  });
  tx();
  return true;
}
app.post('/api/trades/:id/accept', auth, (req, res) => {
  const t = db.prepare('SELECT * FROM trades WHERE id = ?').get(req.params.id);
  if (!t || t.recipient_id !== req.user.id || t.status !== 'pending') return res.status(400).json({ error: 'Trade not found.' });
  if (!executeTrade(t)) return res.status(400).json({ error: 'Trade can no longer be completed (items or Vloxbux changed).' });
  notify(t.sender_id, 'trade', 'Trade accepted', req.user.username + ' accepted your trade offer.', '/trades');
  checkBadges(t.sender_id); checkBadges(t.recipient_id);
  res.json({ ok: true });
});
app.post('/api/trades/:id/decline', auth, (req, res) => {
  const t = db.prepare('SELECT * FROM trades WHERE id = ?').get(req.params.id);
  if (!t || t.recipient_id !== req.user.id || t.status !== 'pending') return res.status(400).json({ error: 'Trade not found.' });
  db.prepare("UPDATE trades SET status = 'declined' WHERE id = ?").run(t.id);
  res.json({ ok: true });
});
app.post('/api/trades/:id/cancel', auth, (req, res) => {
  const t = db.prepare('SELECT * FROM trades WHERE id = ?').get(req.params.id);
  if (!t || t.sender_id !== req.user.id || t.status !== 'pending') return res.status(400).json({ error: 'Trade not found.' });
  db.prepare("UPDATE trades SET status = 'cancelled' WHERE id = ?").run(t.id);
  res.json({ ok: true });
});

// ---------------- Badges ----------------
app.get('/api/badges', auth, (req, res) => {
  const all = db.prepare('SELECT * FROM badges ORDER BY id').all();
  const mine = new Set(db.prepare('SELECT badge_id FROM user_badges WHERE user_id = ?').all(req.user.id).map(r => r.badge_id));
  res.json(all.map(b => ({ ...b, earned: mine.has(b.id) })));
});

// ---------------- Notifications ----------------
app.get('/api/notifications', auth, (req, res) => {
  res.json(db.prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 50').all(req.user.id));
});
app.post('/api/notifications/:id/read', auth, (req, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  res.json({ ok: true });
});
app.post('/api/notifications/read-all', auth, (req, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user.id);
  res.json({ ok: true });
});

// ---------------- Reports ----------------
app.post('/api/reports', auth, (req, res) => {
  const { target_type, target_id, reason } = req.body || {};
  if (!['user','game','group'].includes(target_type)) return res.status(400).json({ error: 'Invalid target type.' });
  db.prepare('INSERT INTO reports (reporter_id, target_type, target_id, reason, status, created_at) VALUES (?,?,?,?,?,?)')
    .run(req.user.id, target_type, parseInt(target_id) || 0, (reason || 'No reason given').slice(0, 500), 'open', now());
  res.json({ ok: true });
});

// ---------------- Username Marketplace ----------------
app.get('/api/marketplace', auth, (req, res) => {
  const rows = db.prepare(`SELECT l.*, u.username AS seller_name FROM username_listings l JOIN users u ON u.id = l.seller_id WHERE l.status = 'active' ORDER BY l.id DESC`).all();
  res.json(rows);
});
app.post('/api/marketplace', auth, (req, res) => {
  const { price, new_username } = req.body || {};
  const p = parseInt(price) || 0;
  if (p < 100) return res.status(400).json({ error: 'Minimum listing price is 100 Vloxbux.' });
  if (!new_username || !USERNAME_RE.test(new_username)) return res.status(400).json({ error: 'Your new username must be 3-20 characters: letters, numbers, underscore.' });
  const newLower = new_username.toLowerCase();
  if (newLower === req.user.username_lower) return res.status(400).json({ error: 'New username must differ from your current one.' });
  if (!usernameAvailable(newLower)) return res.status(400).json({ error: 'That new username is taken or reserved.' });
  if (db.prepare("SELECT 1 FROM username_listings WHERE seller_id = ? AND status = 'active'").get(req.user.id))
    return res.status(400).json({ error: 'You already have an active listing.' });
  db.prepare(`INSERT INTO username_listings (seller_id, username, username_lower, price, new_username, new_username_lower, status, created_at) VALUES (?,?,?,?,?,?,?,?)`)
    .run(req.user.id, req.user.username, req.user.username_lower, p, new_username, newLower, 'active', now());
  res.json({ ok: true });
});
app.post('/api/marketplace/:id/buy', auth, (req, res) => {
  const l = db.prepare('SELECT * FROM username_listings WHERE id = ?').get(req.params.id);
  if (!l || l.status !== 'active') return res.status(400).json({ error: 'Listing not available.' });
  if (l.seller_id === req.user.id) return res.status(400).json({ error: 'You cannot buy your own listing.' });
  const seller = db.prepare('SELECT * FROM users WHERE id = ?').get(l.seller_id);
  if (!seller || seller.username_lower !== l.username_lower) return res.status(400).json({ error: 'Listing is stale (seller changed name).' });
  if (req.user.vloxbux < l.price) return res.status(400).json({ error: 'Not enough Vloxbux.' });
  if (!usernameAvailable(l.new_username_lower)) return res.status(400).json({ error: 'Seller\'s new username is no longer available.' });
  const fee = Math.floor(l.price * 0.1);
  const tx = db.transaction(() => {
    // 1. Move buyer to a temporary placeholder so no name is ever duplicated
    const tmp = '__transfer_' + req.user.id + '_' + crypto.randomBytes(4).toString('hex');
    db.prepare('UPDATE users SET username = ?, username_lower = ? WHERE id = ?').run(tmp, tmp, req.user.id);
    // 2. Seller takes their new username (frees the listed name)
    db.prepare('UPDATE users SET username = ?, username_lower = ?, username_changed_at = ? WHERE id = ?').run(l.new_username, l.new_username_lower, now(), seller.id);
    // 3. Buyer takes the listed username
    db.prepare('UPDATE users SET username = ?, username_lower = ?, username_changed_at = ? WHERE id = ?').run(l.username, l.username_lower, now(), req.user.id);
    // 4. Buyer's original name is reserved for 30 days
    reserveUsername(req.user.username_lower, 30);
    addVloxbux(req.user.id, -l.price, 'Bought username "' + l.username + '"');
    addVloxbux(seller.id, l.price - fee, 'Sold username "' + l.username + '" (10% fee)');
    db.prepare("UPDATE username_listings SET status = 'sold', buyer_id = ?, sold_at = ? WHERE id = ?").run(req.user.id, now(), l.id);
    db.prepare('UPDATE users SET username_purchases = username_purchases + 1 WHERE id = ?').run(req.user.id);
  });
  tx();
  notify(seller.id, 'marketplace', 'Username sold!', 'Your username "' + l.username + '" was sold for ' + (l.price - fee) + ' Vloxbux. You are now "' + l.new_username + '".', '/marketplace');
  notify(req.user.id, 'marketplace', 'Username acquired!', 'You now own the username "' + l.username + '".', '/profile');
  checkBadges(req.user.id); checkBadges(seller.id);
  res.json({ ok: true });
});
app.post('/api/marketplace/:id/cancel', auth, (req, res) => {
  const l = db.prepare('SELECT * FROM username_listings WHERE id = ?').get(req.params.id);
  if (!l || l.seller_id !== req.user.id || l.status !== 'active') return res.status(400).json({ error: 'Listing not found.' });
  db.prepare("UPDATE username_listings SET status = 'cancelled' WHERE id = ?").run(l.id);
  res.json({ ok: true });
});

// ---------------- Admin ----------------
app.get('/api/admin/stats', auth, adminOnly, (req, res) => {
  const c = (t) => db.prepare(`SELECT COUNT(*) c FROM ${t}`).get().c;
  res.json({
    users: c('users'), games: c('games'), groups: c('groups'), messages: c('messages'),
    open_reports: db.prepare("SELECT COUNT(*) c FROM reports WHERE status = 'open'").get().c,
    active_listings: db.prepare("SELECT COUNT(*) c FROM username_listings WHERE status = 'active'").get().c,
    total_vloxbux: db.prepare('SELECT COALESCE(SUM(vloxbux),0) s FROM users').get().s,
    banned: db.prepare('SELECT COUNT(*) c FROM users WHERE is_banned = 1').get().c,
  });
});
app.get('/api/admin/users', auth, adminOnly, (req, res) => {
  const q = (req.query.q || '').toLowerCase();
  const rows = q ? db.prepare('SELECT * FROM users WHERE username_lower LIKE ? ORDER BY id DESC LIMIT 50').all('%' + q + '%')
                 : db.prepare('SELECT * FROM users ORDER BY id DESC LIMIT 50').all();
  res.json(rows.map(sanitizeUser));
});
app.post('/api/admin/users/:id/ban', auth, adminOnly, (req, res) => {
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!u) return res.status(404).json({ error: 'User not found' });
  if (u.is_admin) return res.status(400).json({ error: 'Cannot ban an admin.' });
  db.prepare('UPDATE users SET is_banned = 1, ban_reason = ? WHERE id = ?').run((req.body.reason || 'Violation of community standards').slice(0, 300), u.id);
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(u.id);
  notify(u.id, 'moderation', 'Account banned', 'Your account was banned: ' + (req.body.reason || 'Violation of community standards'), '');
  res.json({ ok: true });
});
app.post('/api/admin/users/:id/unban', auth, adminOnly, (req, res) => {
  db.prepare('UPDATE users SET is_banned = 0, ban_reason = NULL WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});
app.post('/api/admin/users/:id/grant', auth, adminOnly, (req, res) => {
  const amount = Math.max(1, Math.min(1000000, parseInt(req.body.amount) || 0));
  addVloxbux(req.params.id, amount, 'Admin grant');
  notify(req.params.id, 'admin', 'Vloxbux granted', 'An admin granted you ' + amount + ' Vloxbux.', '/home');
  res.json({ ok: true });
});
app.get('/api/admin/reports', auth, adminOnly, (req, res) => {
  const rows = db.prepare(`SELECT r.*, u.username AS reporter_name FROM reports r JOIN users u ON u.id = r.reporter_id ORDER BY r.id DESC LIMIT 100`).all();
  res.json(rows);
});
app.post('/api/admin/reports/:id/resolve', auth, adminOnly, (req, res) => {
  const r = db.prepare('SELECT * FROM reports WHERE id = ?').get(req.params.id);
  if (!r) return res.status(404).json({ error: 'Report not found' });
  const action = req.body.action || 'dismiss';
  if (action === 'ban' && r.target_type === 'user') {
    db.prepare('UPDATE users SET is_banned = 1, ban_reason = ? WHERE id = ?').run('Banned after report review: ' + r.reason, r.target_id);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(r.target_id);
  }
  if (action === 'delete' && r.target_type === 'game') db.prepare('DELETE FROM games WHERE id = ?').run(r.target_id);
  if (action === 'delete' && r.target_type === 'group') db.prepare('DELETE FROM groups WHERE id = ?').run(r.target_id);
  db.prepare('UPDATE reports SET status = ? WHERE id = ?').run(action === 'dismiss' ? 'dismissed' : 'resolved', r.id);
  notify(r.reporter_id, 'moderation', 'Report resolved', 'Your report was reviewed and action was taken (' + action + ').', '/home');
  res.json({ ok: true });
});
app.post('/api/admin/broadcast', auth, adminOnly, (req, res) => {
  const { title, body } = req.body || {};
  if (!title) return res.status(400).json({ error: 'Title required.' });
  const users = db.prepare('SELECT id FROM users').all();
  for (const u of users) notify(u.id, 'admin', title, body || '', '/home');
  res.json({ ok: true, sent: users.length });
});
app.post('/api/admin/catalog', auth, adminOnly, (req, res) => {
  const { name, type, price, color, emoji, description } = req.body || {};
  if (!name || !['hat','face','shirt','pants','gear'].includes(type)) return res.status(400).json({ error: 'Name and valid type required.' });
  const info = db.prepare('INSERT INTO catalog_items (name, type, price, color, emoji, description, created_at) VALUES (?,?,?,?,?,?,?)')
    .run(name, type, Math.max(1, parseInt(price) || 100), color || '#888888', emoji || '✨', description || '', now());
  res.json({ id: info.lastInsertRowid });
});
app.delete('/api/admin/catalog/:id', auth, adminOnly, (req, res) => {
  db.prepare('DELETE FROM inventory WHERE item_id = ?').run(req.params.id);
  db.prepare('DELETE FROM catalog_items WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});
app.delete('/api/admin/games/:id', auth, adminOnly, (req, res) => {
  db.prepare('DELETE FROM games WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// ---------------- Static ----------------
app.use(express.static(path.join(__dirname, 'public')));
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.use((err, req, res, next) => { console.error(err); res.status(500).json({ error: 'Internal server error' }); });

app.listen(PORT, '0.0.0.0', () => console.log('Vloxora running on http://0.0.0.0:' + PORT));
