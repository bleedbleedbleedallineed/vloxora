/* ================= VLOXORA frontend ================= */
const $ = (s, el) => (el || document).querySelector(s);
const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = (n) => Number(n || 0).toLocaleString();
const timeAgo = (ts) => {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return Math.floor(s / 60) + 'm ago';
  if (s < 86400) return Math.floor(s / 3600) + 'h ago';
  return Math.floor(s / 86400) + 'd ago';
};

const state = {
  user: null, token: localStorage.getItem('vloxora_token') || null,
  era: localStorage.getItem('vloxora_era') || '2017',
  view: 'landing', catalog: [], badges: [],
};
const ERAS = Array.from({ length: 17 }, (_, i) => String(2007 + i));
const NAV = [
  ['home','🏠','Home'], ['games','🎮','Games'], ['create','🛠️','Create'], ['catalog','🛒','Catalog'],
  ['groups','🏳️','Groups'], ['friends','👥','Friends'], ['messages','✉️','Messages'],
  ['marketplace','🏷️','Marketplace'], ['trades','🔄','Trades'], ['badges','🏅','Badges'],
];
const FACE_EMOJI = { classic:'🙂', smile:'😊', cool:'😎', robot:'🤖', cat:'🐱', wink:'😉', surprised:'😲', sleepy:'😴' };
const AVATAR_COLORS = ['#f5cd30','#0d69ac','#a4bd47','#c4281c','#6b327c','#e8e8e8','#1b1b1b','#f8a13a','#00a2ff','#ff66cc','#7c5cbf','#00b06f'];
const GENRES = ['Adventure','Obby','Action','Tycoon','Racing','Horror','Simulator','Fighting','Puzzle'];
const TEMPLATES = [
  ['obby','🏝️','Obby','Jump across platforms and reach the goal.'],
  ['coinrush','🪙','Coin Rush','Collect coins, dodge lava, beat the clock.'],
  ['dodge','🧱','Block Dodge','Survive the falling blocks.'],
  ['tycoon','🏭','Tycoon','Click, earn, and upgrade your empire.'],
];

/* ---------- API ---------- */
async function api(method, path, body) {
  const opts = { method, headers: { 'Content-Type': 'application/json' } };
  if (state.token) opts.headers.Authorization = 'Bearer ' + state.token;
  if (body !== undefined) opts.body = JSON.stringify(body);
  const res = await fetch(path, opts);
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && state.token) { logout(true); throw new Error('Session expired. Please log in again.'); }
  if (!res.ok) throw new Error(data.error || 'Something went wrong.');
  return data;
}
function toast(msg, isErr) {
  const t = document.createElement('div');
  t.className = 'toast' + (isErr ? ' err' : '');
  t.textContent = msg;
  $('#toastRoot').appendChild(t);
  setTimeout(() => t.remove(), 4200);
}
function openModal(html) { $('#modalRoot').innerHTML = '<div class="modal-back" id="modalBack"><div class="modal">' + html + '</div></div>'; $('#modalBack').addEventListener('click', e => { if (e.target.id === 'modalBack') closeModal(); }); }
function closeModal() { $('#modalRoot').innerHTML = ''; }
async function guard(fn) { try { await fn(); } catch (e) { toast(e.message, true); } }

/* ---------- Era ---------- */
function setEra(year, save = true) {
  if (!ERAS.includes(String(year))) year = '2017';
  state.era = String(year);
  document.body.dataset.era = state.era;
  document.body.className = parseInt(state.era) <= 2011 ? 'layout-classic' : 'layout-modern';
  $('#eraSelect').value = state.era;
  $('#footerEra').textContent = 'Browsing the ' + state.era + ' design — same account, same data.';
  if (save) localStorage.setItem('vloxora_era', state.era);
}

/* ---------- Avatar ---------- */
function avatarSVG(av, size = 120) {
  if (!av) av = { head:'#f5cd30', torso:'#0d69ac', leftArm:'#f5cd30', rightArm:'#f5cd30', leftLeg:'#a4bd47', rightLeg:'#a4bd47', face:'classic', hat:null };
  const hatItem = av.hat ? state.catalog.find(i => i.id === av.hat) : null;
  const hatEmoji = hatItem ? hatItem.emoji : null;
  return `<svg class="avatar-svg" width="${size}" height="${size * 1.15}" viewBox="0 0 100 115">
    <rect x="26" y="80" width="20" height="32" rx="3" fill="${av.leftLeg}"/>
    <rect x="54" y="80" width="20" height="32" rx="3" fill="${av.rightLeg}"/>
    <rect x="20" y="44" width="60" height="38" rx="4" fill="${av.torso}"/>
    <rect x="6" y="46" width="13" height="34" rx="3" fill="${av.leftArm}"/>
    <rect x="81" y="46" width="13" height="34" rx="3" fill="${av.rightArm}"/>
    <rect x="28" y="8" width="44" height="36" rx="6" fill="${av.head}"/>
    <text x="50" y="36" font-size="24" text-anchor="middle">${FACE_EMOJI[av.face] || '🙂'}</text>
    ${hatEmoji ? `<text x="50" y="14" font-size="26" text-anchor="middle">${hatEmoji}</text>` : ''}
  </svg>`;
}
function avatarMini(av, size = 40) { return `<span class="avatar-wrap">${avatarSVG(av, size)}</span>`; }

/* ---------- Header / nav ---------- */
function renderNav() {
  const html = NAV.map(([v, em, lbl]) => `<a href="#" data-nav="${v}" class="${state.view === v ? 'active' : ''}">${em} ${lbl}</a>`).join('');
  $('#topnavLinks').innerHTML = html;
  $('#sidebarLinks').innerHTML = html;
  $$('[data-nav]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); go(a.dataset.nav); }));
}
async function refreshMe() {
  if (!state.token) { state.user = null; updateHeader(); return; }
  try { const d = await api('GET', '/api/auth/me'); state.user = d.user; state.unread = d; }
  catch { state.user = null; }
  updateHeader();
}
function updateHeader() {
  const u = state.user;
  $('#headerUser').style.display = u ? 'flex' : 'none';
  $('#headerGuest').style.display = u ? 'none' : 'flex';
  $('#sidebarUserBox').style.display = u ? 'block' : 'none';
  if (u) {
    $('#vloxbuxAmt').textContent = fmt(u.vloxbux);
    $('#userMenuName').textContent = u.username;
    $('#userMenuAvatar').innerHTML = avatarMini(u.avatar, 26);
    $('#adminMenuLink').style.display = u.is_admin ? 'block' : 'none';
    $('#bellDot').style.display = (state.unread && (state.unread.unread_notifications > 0 || state.unread.unread_messages > 0 || state.unread.friend_requests > 0 || state.unread.trade_requests > 0)) ? 'block' : 'none';
    $('#sidebarUserInfo').innerHTML = `<div class="row">${avatarMini(u.avatar, 44)}<div><b>${esc(u.username)}</b><br><span class="muted">💎 ${fmt(u.vloxbux)}</span></div></div>`;
  }
}
function go(view, param) {
  if (!state.user && !['landing','login','register'].includes(view)) view = 'landing';
  state.view = view; state.param = param;
  renderNav();
  const views = { landing: vLanding, login: vLogin, register: vRegister, home: vHome, games: vGames, game: vGameDetail, create: vCreateGame,
    catalog: vCatalog, inventory: vInventory, avatar: vAvatar, profile: vProfile, friends: vFriends, messages: vMessages,
    groups: vGroups, group: vGroupDetail, marketplace: vMarketplace, trades: vTrades, badges: vBadges,
    notifications: vNotifications, settings: vSettings, admin: vAdmin, search: vSearch };
  (views[view] || vLanding)();
  window.scrollTo(0, 0);
}

/* ---------- Shared components ---------- */
function gameCard(g) {
  return `<div class="game-card" data-game="${g.id}">
    <div class="game-thumb" style="background:linear-gradient(135deg, ${g.color}, #1b1b1b)">${g.emoji}<span class="fee-tag">${g.entry_fee > 0 ? '💎 ' + g.entry_fee : 'FREE'}</span></div>
    <div class="game-info"><h3>${esc(g.title)}</h3>
    <div class="game-meta"><span>👤 ${esc(g.creator_name || '')}</span><span>▶️ ${fmt(g.visits)}</span><span>👍 ${fmt(g.likes)}</span><span>${esc(g.genre)}</span></div></div></div>`;
}
function bindGameCards() { $$('.game-card').forEach(c => c.addEventListener('click', () => go('game', c.dataset.game))); }
function userRow(u, extra = '') {
  return `<div class="list-row">${avatarMini(u.avatar, 40)}<div class="grow"><a href="#" data-user="${esc(u.username)}"><b>${esc(u.username)}</b></a> ${u.is_admin ? '🛡️' : ''} ${u.is_bot ? '🤖' : ''}<br><span class="muted" style="font-size:12px">${extra}</span></div></div>`;
}
function bindUserLinks() { $$('[data-user]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); go('profile', a.dataset.user); })); }

/* ---------- Views ---------- */
function vLanding() {
  $('#app').innerHTML = `
  <div class="hero">
    <div class="logo-big">VL<span class="logo-o">O</span>XORA</div>
    <h1>A blocky universe, revived.</h1>
    <p>Vloxora recreates the golden age of blocky gaming — play games, build your avatar, trade, join groups, and explore every era from 2007 to 2023. One account. One universe. Every design.</p>
    <div class="row" style="justify-content:center">
      <button class="btn btn-primary" id="ctaSignup">Create Free Account</button>
      <button class="btn btn-secondary" id="ctaLogin">Log In</button>
    </div>
    <div class="feature-grid">
      <div class="feature"><span class="em">🎮</span><b>Play Games</b><br><span class="muted">Obbies, tycoons, coin rush and more — always on the modern 2023 game system.</span></div>
      <div class="feature"><span class="em">🧍</span><b>Avatars & Catalog</b><br><span class="muted">Customize your blocky character with hats, faces and gear.</span></div>
      <div class="feature"><span class="em">👥</span><b>Friends & Groups</b><br><span class="muted">Message friends, join groups, and trade items.</span></div>
      <div class="feature"><span class="em">🏷️</span><b>Username Marketplace</b><br><span class="muted">Buy and sell rare usernames for Vloxbux.</span></div>
      <div class="feature"><span class="em">🕰️</span><b>17 Browser Eras</b><br><span class="muted">Switch between 2007–2023 website designs. Your data never changes.</span></div>
      <div class="feature"><span class="em">🛠️</span><b>Create Games</b><br><span class="muted">Build and publish your own games for the universe.</span></div>
    </div>
  </div>
  <div class="card"><h2>🔥 Featured Games</h2><div class="grid" id="featGames"><p class="muted">Loading...</p></div></div>`;
  $('#ctaSignup').addEventListener('click', () => go('register'));
  $('#ctaLogin').addEventListener('click', () => go('login'));
  api('GET', '/api/games?sort=likes').then(d => { $('#featGames').innerHTML = d.slice(0, 8).map(gameCard).join('') || '<p class="muted">No games yet.</p>'; bindGameCards(); }).catch(() => {});
}
function authForm(mode) {
  const isReg = mode === 'register';
  $('#app').innerHTML = `<div class="auth-box card">
    <h2>${isReg ? 'Create your account' : 'Welcome back'}</h2>
    <div id="authErr"></div>
    <label class="f">Username<input type="text" id="aUser" maxlength="20" placeholder="3-20 chars: letters, numbers, _"></label>
    ${isReg ? '<label class="f">Email (optional)<input type="email" id="aEmail" placeholder="you@example.com"></label>' : ''}
    <label class="f">Password<input type="password" id="aPass" placeholder="At least 6 characters"></label>
    <button class="btn btn-primary" id="aSubmit" style="width:100%">${isReg ? 'Sign Up — get 1,000 Vloxbux!' : 'Log In'}</button>
    <p class="muted mt" style="text-align:center">${isReg ? 'Already have an account? <a href="#" id="swapAuth">Log in</a>' : 'New to Vloxora? <a href="#" id="swapAuth">Create an account</a>'}</p>
    ${isReg ? '<p class="muted" style="font-size:12px;text-align:center">Usernames are unique and locked to your account forever — even if banned. You can change your username later under platform rules.</p>' : ''}
  </div>`;
  $('#swapAuth').addEventListener('click', e => { e.preventDefault(); go(isReg ? 'login' : 'register'); });
  const submit = async () => {
    const body = { username: $('#aUser').value.trim(), password: $('#aPass').value };
    if (isReg) body.email = $('#aEmail').value.trim();
    try {
      const d = await api('POST', isReg ? '/api/auth/register' : '/api/auth/login', body);
      state.token = d.token; localStorage.setItem('vloxora_token', d.token);
      await refreshMe();
      toast(isReg ? 'Account created! Welcome to Vloxora 🎉' : 'Welcome back, ' + state.user.username + '!');
      go('home');
    } catch (e) { $('#authErr').innerHTML = `<div class="error-box">${esc(e.message)}</div>`; }
  };
  $('#aSubmit').addEventListener('click', submit);
  $('#aPass').addEventListener('keydown', e => { if (e.key === 'Enter') submit(); });
}
function vLogin() { authForm('login'); }
function vRegister() { authForm('register'); }

async function vHome() {
  const u = state.user;
  const [games, friends, notifs] = await Promise.all([
    api('GET', '/api/games?sort=likes').catch(() => []),
    api('GET', '/api/friends').catch(() => ({ friends: [] })),
    api('GET', '/api/notifications').catch(() => []),
  ]);
  const canBonus = !u.last_bonus_at || Date.now() - u.last_bonus_at > 86400000;
  $('#app').innerHTML = `
  <div class="card"><div class="spread">
    <div class="row">${avatarMini(u.avatar, 64)}<div><h2 style="margin:0">Welcome back, ${esc(u.username)}! 👋</h2><span class="muted">💎 ${fmt(u.vloxbux)} Vloxbux · ${fmt(u.games_played)} games played</span></div></div>
    ${canBonus ? '<button class="btn btn-green" id="bonusBtn">🎁 Claim Daily Bonus (+100)</button>' : '<span class="muted">🎁 Daily bonus claimed — come back tomorrow!</span>'}
  </div></div>
  <div class="grid-2">
    <div class="card"><h3>🔥 Top Games</h3><div id="topGames"></div><button class="btn btn-secondary btn-small mt" id="allGames">Browse all games →</button></div>
    <div>
      <div class="card"><h3>👥 Friends (${friends.friends.length})</h3><div id="friendList">${friends.friends.slice(0,5).map(f => userRow(f, 'Friend')).join('') || '<p class="muted">No friends yet. Find some in the Friends tab!</p>'}</div></div>
      <div class="card"><h3>🔔 Latest Notifications</h3>${notifs.slice(0,4).map(n => `<div class="list-row"><div class="grow"><b>${esc(n.title)}</b><br><span class="muted" style="font-size:12px">${esc(n.body)} · ${timeAgo(n.created_at)}</span></div></div>`).join('') || '<p class="muted">No notifications.</p>'}<button class="btn btn-secondary btn-small mt" id="allNotifs">View all →</button></div>
    </div>
  </div>
  <div class="card"><h3>🎮 Recommended for you</h3><div class="grid" id="recGames"></div></div>`;
  $('#topGames').innerHTML = games.slice(0, 5).map(g => `<div class="list-row"><div class="grow"><a href="#" data-game="${g.id}"><b>${esc(g.title)}</b></a><br><span class="muted" style="font-size:12px">▶️ ${fmt(g.visits)} · 👍 ${fmt(g.likes)}</span></div><span>${g.emoji}</span></div>`).join('');
  $$('#topGames [data-game]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); go('game', a.dataset.game); }));
  $('#recGames').innerHTML = games.slice(0, 8).map(gameCard).join('');
  bindGameCards(); bindUserLinks();
  $('#allGames').addEventListener('click', () => go('games'));
  $('#allNotifs').addEventListener('click', () => go('notifications'));
  const bb = $('#bonusBtn');
  if (bb) bb.addEventListener('click', () => guard(async () => { await api('POST', '/api/users/me/bonus'); await refreshMe(); toast('🎁 +100 Vloxbux daily bonus!'); go('home'); }));
}

async function vGames() {
  const genre = state.param?.genre || 'All';
  const q = state.param?.q || '';
  const sort = state.param?.sort || 'visits';
  const games = await api('GET', `/api/games?genre=${encodeURIComponent(genre)}&q=${encodeURIComponent(q)}&sort=${sort}`).catch(() => []);
  $('#app').innerHTML = `
  <h1>🎮 Games</h1>
  <div class="card"><div class="row">
    <input type="text" id="gSearch" placeholder="Search games..." value="${esc(q)}" style="max-width:240px">
    <select id="gGenre" style="max-width:180px"><option>All</option>${GENRES.map(g => `<option ${g === genre ? 'selected' : ''}>${g}</option>`).join('')}</select>
    <select id="gSort" style="max-width:180px">
      <option value="visits" ${sort === 'visits' ? 'selected' : ''}>Most played</option>
      <option value="likes" ${sort === 'likes' ? 'selected' : ''}>Most liked</option>
      <option value="new" ${sort === 'new' ? 'selected' : ''}>Newest</option>
    </select>
    <button class="btn btn-primary" id="gGo">Search</button>
    <button class="btn btn-green" id="gCreate">+ Create Game</button>
  </div></div>
  <div class="grid">${games.map(gameCard).join('') || '<div class="empty"><span class="big">🎮</span>No games found. Be the first to create one!</div>'}</div>`;
  bindGameCards();
  $('#gGo').addEventListener('click', () => go('games', { genre: $('#gGenre').value, q: $('#gSearch').value, sort: $('#gSort').value }));
  $('#gCreate').addEventListener('click', () => go('create'));
}

async function vGameDetail() {
  const id = state.param;
  const d = await api('GET', '/api/games/' + id).catch(() => null);
  if (!d) { $('#app').innerHTML = '<div class="empty"><span class="big">😢</span>Game not found.</div>'; return; }
  const g = d.game;
  const mine = g.creator_id === state.user.id;
  $('#app').innerHTML = `
  <button class="btn btn-secondary btn-small mb" id="backBtn">← All Games</button>
  <div class="card">
    <div class="row" style="align-items:flex-start">
      <div class="game-thumb" style="width:180px;height:140px;border-radius:var(--radius);background:linear-gradient(135deg, ${g.color}, #1b1b1b);font-size:64px">${g.emoji}</div>
      <div style="flex:1;min-width:240px">
        <h1 style="margin-bottom:4px">${esc(g.title)}</h1>
        <p class="muted">by <a href="#" data-user="${esc(d.creator_name)}">${esc(d.creator_name)}</a> · ${esc(g.genre)} · ${TEMPLATES.find(t => t[0] === g.template)?.[2] || g.template}</p>
        <p class="mt">${esc(g.description || 'No description.')}</p>
        <div class="game-meta mt"><span>▶️ ${fmt(g.visits)} visits</span><span>👍 ${fmt(g.likes)} likes</span><span>👎 ${fmt(g.dislikes)} dislikes</span>${g.entry_fee > 0 ? `<span>💎 ${g.entry_fee} entry fee</span>` : '<span>🆓 Free</span>'}</div>
        <div class="row mt">
          <button class="btn btn-primary" id="playBtn" style="font-size:16px;padding:10px 26px">▶️ Play</button>
          <button class="btn ${d.my_like === 1 ? 'btn-green' : 'btn-secondary'}" id="likeBtn">👍 Like</button>
          <button class="btn ${d.my_like === -1 ? 'btn-danger' : 'btn-secondary'}" id="dislikeBtn">👎 Dislike</button>
          <button class="btn btn-secondary" id="reportGameBtn">🚩 Report</button>
          ${mine || state.user.is_admin ? '<button class="btn btn-danger" id="delGameBtn">🗑️ Delete</button>' : ''}
        </div>
        ${d.my_plays ? `<p class="muted mt">You played this ${d.my_plays} time(s) and earned ${fmt(d.my_earned)} Vloxbux here.</p>` : ''}
      </div>
    </div>
  </div>
  <div class="card"><h3>🖥️ Servers</h3><div id="serverList">${d.servers.map(s => {
    const players = JSON.parse(s.players);
    return `<div class="list-row"><div class="grow"><b>Server #${s.id}</b> — ${players.length}/${s.max_players} players<br><span class="muted" style="font-size:12px">${players.map(p => esc(p.username)).join(', ')}</span></div><button class="btn btn-primary btn-small" data-join="${s.id}">Join</button></div>`;
  }).join('') || '<p class="muted">No active servers. Create one or just press Play!</p>'}</div>
  <button class="btn btn-secondary btn-small mt" id="createServerBtn">+ Create Server</button></div>`;
  bindUserLinks();
  $('#backBtn').addEventListener('click', () => go('games'));
  $('#playBtn').addEventListener('click', () => guard(async () => { await launchGame(g.id); }));
  $$('#serverList [data-join]').forEach(b => b.addEventListener('click', () => guard(async () => { await launchGame(g.id); })));
  $('#likeBtn').addEventListener('click', () => guard(async () => { await api('POST', `/api/games/${g.id}/like`, { value: 1 }); go('game', g.id); }));
  $('#dislikeBtn').addEventListener('click', () => guard(async () => { await api('POST', `/api/games/${g.id}/like`, { value: -1 }); go('game', g.id); }));
  $('#createServerBtn').addEventListener('click', () => guard(async () => { await api('POST', `/api/games/${g.id}/servers`, { max_players: 8 }); toast('Server created!'); go('game', g.id); }));
  $('#reportGameBtn').addEventListener('click', () => reportModal('game', g.id, 'game'));
  const del = $('#delGameBtn');
  if (del) del.addEventListener('click', () => confirmModal('Delete this game permanently?', async () => { await api('DELETE', `/api/games/${g.id}`); toast('Game deleted.'); go('games'); }));
}

function vCreateGame() {
  $('#app').innerHTML = `
  <h1>🛠️ Create a Game</h1>
  <div class="card" style="max-width:640px">
    <div id="cgErr"></div>
    <label class="f">Game title<input type="text" id="cgTitle" maxlength="60" placeholder="My Awesome Game"></label>
    <label class="f">Description<textarea id="cgDesc" rows="3" maxlength="1000" placeholder="What is your game about?"></textarea></label>
    <label class="f">Genre<select id="cgGenre">${GENRES.map(g => `<option>${g}</option>`).join('')}</select></label>
    <label class="f">Game template (runs on the modern 2023 game system)
      <div class="grid-2" id="cgTemplates">${TEMPLATES.map(([k, em, nm, desc], i) => `<label class="item-card" style="cursor:pointer"><input type="radio" name="tpl" value="${k}" ${i === 0 ? 'checked' : ''} style="width:auto"> <span class="em">${em}</span><b>${nm}</b><br><span class="muted" style="font-size:12px">${desc}</span></label>`).join('')}</div>
    </label>
    <label class="f">Thumbnail color<input type="color" id="cgColor" value="#0d69ac" style="height:44px;padding:2px"></label>
    <label class="f">Thumbnail emoji<input type="text" id="cgEmoji" maxlength="4" value="🎮"></label>
    <label class="f">Entry fee (Vloxbux, 0 = free)<input type="number" id="cgFee" min="0" max="1000" value="0"></label>
    <button class="btn btn-primary" id="cgSubmit" style="width:100%">Publish Game</button>
    <p class="muted" style="font-size:12px">Your game is instantly playable by everyone, in every browser era.</p>
  </div>`;
  $('#cgSubmit').addEventListener('click', async () => {
    const body = { title: $('#cgTitle').value.trim(), description: $('#cgDesc').value.trim(), genre: $('#cgGenre').value,
      template: $('input[name=tpl]:checked').value, color: $('#cgColor').value, emoji: $('#cgEmoji').value || '🎮', entry_fee: parseInt($('#cgFee').value) || 0 };
    try { const d = await api('POST', '/api/games', body); toast('🎉 Game published!'); go('game', d.id); }
    catch (e) { $('#cgErr').innerHTML = `<div class="error-box">${esc(e.message)}</div>`; }
  });
}

async function vCatalog() {
  const type = state.param || 'All';
  const items = await api('GET', '/api/catalog').catch(() => []);
  state.catalog = items;
  const types = ['All','hat','face','shirt','pants','gear'];
  const shown = items.filter(i => type === 'All' || i.type === type);
  $('#app').innerHTML = `
  <h1>🛒 Catalog</h1>
  <div class="tabs">${types.map(t => `<button data-t="${t}" class="${t === type ? 'active' : ''}">${t === 'All' ? 'All Items' : t[0].toUpperCase() + t.slice(1) + 's'}</button>`).join('')}</div>
  <div class="grid">${shown.map(i => `
    <div class="item-card">
      <span class="em">${i.emoji}</span><b>${esc(i.name)}</b><br>
      <span class="muted" style="font-size:12px">${esc(i.description || '')}</span><br>
      <span class="price">💎 ${fmt(i.price)}</span><br>
      ${i.owned ? '<span class="muted">✅ Owned</span>' : `<button class="btn btn-primary btn-small mt" data-buy="${i.id}">Buy</button>`}
    </div>`).join('') || '<div class="empty"><span class="big">🛒</span>No items here yet.</div>'}</div>`;
  $$('.tabs [data-t]').forEach(b => b.addEventListener('click', () => go('catalog', b.dataset.t)));
  $$('[data-buy]').forEach(b => b.addEventListener('click', () => guard(async () => { await api('POST', `/api/catalog/${b.dataset.buy}/buy`); await refreshMe(); toast('🛍️ Purchased! Check your inventory.'); go('catalog', type); })));
}

async function vInventory() {
  const items = await api('GET', '/api/inventory').catch(() => []);
  const u = state.user;
  $('#app').innerHTML = `
  <h1>🎒 Inventory</h1>
  <div class="card"><div class="row">${avatarMini(u.avatar, 80)}<div><b>Your avatar</b><br><span class="muted">Equip items to show them off. Hats appear on your character!</span><br><button class="btn btn-secondary btn-small mt" id="editAv">🧍 Edit Avatar</button></div></div></div>
  <div class="grid">${items.map(i => `
    <div class="item-card ${i.equipped ? 'equipped' : ''}">
      <span class="em">${i.emoji}</span><b>${esc(i.name)}</b><br><span class="muted" style="font-size:12px">${esc(i.type)}</span><br>
      ${i.equipped ? '<span class="muted">✅ Equipped</span>' : `<button class="btn btn-primary btn-small mt" data-eq="${i.id}">Equip</button>`}
      ${i.equipped ? `<button class="btn btn-secondary btn-small mt" data-ueq="${i.id}">Unequip</button>` : ''}
      <button class="btn btn-secondary btn-small mt" data-sell="${i.id}">Sell (+${Math.floor(i.price / 2)} 💎)</button>
    </div>`).join('') || '<div class="empty"><span class="big">🎒</span>Your inventory is empty. Visit the Catalog!</div>'}</div>`;
  $('#editAv').addEventListener('click', () => go('avatar'));
  $$('[data-eq]').forEach(b => b.addEventListener('click', () => guard(async () => { await api('POST', `/api/inventory/${b.dataset.eq}/equip`); await refreshMe(); go('inventory'); })));
  $$('[data-ueq]').forEach(b => b.addEventListener('click', () => guard(async () => { await api('POST', `/api/inventory/${b.dataset.ueq}/unequip`); await refreshMe(); go('inventory'); })));
  $$('[data-sell]').forEach(b => b.addEventListener('click', () => confirmModal('Sell this item for 50% of its price?', async () => { const d = await api('POST', `/api/inventory/${b.dataset.sell}/sell`); await refreshMe(); toast('Sold for +' + d.refund + ' Vloxbux'); go('inventory'); })));
}

async function vAvatar() {
  const u = state.user;
  const inv = await api('GET', '/api/inventory').catch(() => []);
  const hats = inv.filter(i => i.type === 'hat');
  let av = JSON.parse(JSON.stringify(u.avatar));
  const parts = [['head','Head'],['torso','Torso'],['leftArm','Left Arm'],['rightArm','Right Arm'],['leftLeg','Left Leg'],['rightLeg','Right Leg']];
  $('#app').innerHTML = `
  <h1>🧍 Avatar Editor</h1>
  <div class="avatar-editor-grid">
    <div class="card" style="text-align:center"><div id="avPreview">${avatarSVG(av, 200)}</div><p class="muted">Live preview</p></div>
    <div class="card">
      ${parts.map(([k, lbl]) => `<h4>${lbl}</h4><div class="color-swatches" data-part="${k}">${AVATAR_COLORS.map(c => `<button class="swatch ${av[k] === c ? 'sel' : ''}" data-c="${c}" style="background:${c}" title="${c}"></button>`).join('')}</div>`).join('')}
      <h4>Face</h4><div class="face-pick">${Object.entries(FACE_EMOJI).map(([k, em]) => `<button data-f="${k}" class="${av.face === k ? 'sel' : ''}">${em}</button>`).join('')}</div>
      <h4>Hat (from your inventory)</h4><div class="hat-pick"><button data-h="none" class="${!av.hat ? 'sel' : ''}">🚫</button>${hats.map(h => `<button data-h="${h.id}" class="${av.hat === h.id ? 'sel' : ''}" title="${esc(h.name)}">${h.emoji}</button>`).join('') || '<span class="muted">No hats owned — visit the Catalog!</span>'}</div>
      <button class="btn btn-primary" id="avSave">Save Avatar</button>
    </div>
  </div>`;
  const redraw = () => { $('#avPreview').innerHTML = avatarSVG(av, 200); };
  $$('.color-swatches').forEach(row => row.addEventListener('click', e => {
    const b = e.target.closest('.swatch'); if (!b) return;
    av[row.dataset.part] = b.dataset.c;
    $$(`.color-swatches[data-part="${row.dataset.part}"] .swatch`).forEach(s => s.classList.toggle('sel', s.dataset.c === b.dataset.c));
    redraw();
  }));
  $$('.face-pick button').forEach(b => b.addEventListener('click', () => { av.face = b.dataset.f; $$('.face-pick button').forEach(x => x.classList.toggle('sel', x === b)); redraw(); }));
  $$('.hat-pick button').forEach(b => b.addEventListener('click', () => { av.hat = b.dataset.h === 'none' ? null : parseInt(b.dataset.h); $$('.hat-pick button').forEach(x => x.classList.toggle('sel', x === b)); redraw(); }));
  $('#avSave').addEventListener('click', () => guard(async () => { await api('PATCH', '/api/users/me', { avatar: av }); await refreshMe(); toast('✅ Avatar saved!'); }));
}

async function vProfile() {
  const uname = state.param || state.user.username;
  const d = await api('GET', '/api/users/' + encodeURIComponent(uname)).catch(() => null);
  if (!d) { $('#app').innerHTML = '<div class="empty"><span class="big">😢</span>User not found.</div>'; return; }
  const u = d.user, me = u.id === state.user.id;
  $('#app').innerHTML = `
  <div class="card"><div class="profile-head">
    ${avatarMini(u.avatar, 130)}
    <div style="flex:1;min-width:240px">
      <h1 style="margin-bottom:2px">${esc(u.username)} ${u.is_admin ? '🛡️' : ''} ${u.is_bot ? '🤖' : ''}</h1>
      <p class="muted">Joined ${new Date(u.created_at).toLocaleDateString()} · ${u.is_banned ? '<span style="color:#c4281c">🚫 Banned</span>' : ''}</p>
      <p class="mt">${esc(u.bio || 'No bio yet.')}</p>
      <div class="profile-stats mt">
        <div class="stat-box"><div class="num">${fmt(d.friend_count)}</div><div class="lbl">Friends</div></div>
        <div class="stat-box"><div class="num">${fmt(u.games_played)}</div><div class="lbl">Games Played</div></div>
        <div class="stat-box"><div class="num">${fmt(u.total_earned)}</div><div class="lbl">Vloxbux Earned</div></div>
        <div class="stat-box"><div class="num">${d.badges.length}</div><div class="lbl">Badges</div></div>
      </div>
      ${me ? '<div class="row mt"><button class="btn btn-primary" id="editBioBtn">✏️ Edit Bio</button><button class="btn btn-secondary" id="goAvatar">🧍 Avatar</button><button class="btn btn-secondary" id="goSettings">⚙️ Settings</button></div>' : `
      <div class="row mt">
        ${d.relationship === 'friends' ? '<button class="btn btn-secondary" id="unfriendBtn">Remove Friend</button>' :
          d.relationship === 'incoming' ? '<button class="btn btn-green" id="acceptBtn">Accept Friend</button><button class="btn btn-secondary" id="declineBtn">Decline</button>' :
          d.relationship === 'outgoing' ? '<span class="muted">Request sent ⏳</span>' :
          `<button class="btn btn-primary" id="addFriendBtn">➕ Add Friend</button>`}
        <button class="btn btn-secondary" id="msgBtn">✉️ Message</button>
        <button class="btn btn-secondary" id="tradeBtn">🔄 Trade</button>
        <button class="btn btn-secondary" id="reportUserBtn">🚩 Report</button>
      </div>`}
    </div>
  </div></div>
  <div class="grid-2">
    <div class="card"><h3>🏅 Badges</h3><div class="badge-row">${d.badges.map(b => `<div class="badge-chip"><div class="em">${b.emoji}</div><div class="nm">${esc(b.name)}</div></div>`).join('') || '<p class="muted">No badges yet.</p>'}</div></div>
    <div class="card"><h3>🎮 Games Created</h3>${d.games.map(g => `<div class="list-row"><div class="grow"><a href="#" data-game="${g.id}"><b>${esc(g.title)}</b></a><br><span class="muted" style="font-size:12px">▶️ ${fmt(g.visits)}</span></div><span>${g.emoji}</span></div>`).join('') || '<p class="muted">No games created yet.</p>'}</div>
  </div>`;
  $$('[data-game]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); go('game', a.dataset.game); }));
  if (me) {
    $('#editBioBtn').addEventListener('click', () => {
      openModal(`<h3>Edit Bio</h3><textarea id="bioIn" rows="3" maxlength="300">${esc(u.bio)}</textarea><div class="row mt"><button class="btn btn-primary" id="bioSave">Save</button><button class="btn btn-secondary" onclick="closeModal()">Cancel</button></div>`);
      $('#bioSave').addEventListener('click', () => guard(async () => { await api('PATCH', '/api/users/me', { bio: $('#bioIn').value }); closeModal(); await refreshMe(); toast('Bio updated!'); go('profile', uname); }));
    });
    $('#goAvatar').addEventListener('click', () => go('avatar'));
    $('#goSettings').addEventListener('click', () => go('settings'));
  } else {
    const af = $('#addFriendBtn'); if (af) af.addEventListener('click', () => guard(async () => { await api('POST', '/api/friends/request', { username: u.username }); toast('Friend request sent!'); go('profile', uname); }));
    const ac = $('#acceptBtn'); if (ac) ac.addEventListener('click', () => guard(async () => { const f = await api('GET', '/api/friends'); const rel = f.incoming.find(x => x.username === u.username); if (rel) await api('POST', `/api/friends/${rel.id}/accept`); await refreshMe(); toast('Friend added! 🎉'); go('profile', uname); }));
    const dc = $('#declineBtn'); if (dc) dc.addEventListener('click', () => guard(async () => { const f = await api('GET', '/api/friends'); const rel = f.incoming.find(x => x.username === u.username); if (rel) await api('POST', `/api/friends/${rel.id}/decline`); go('profile', uname); }));
    const uf = $('#unfriendBtn'); if (uf) uf.addEventListener('click', () => confirmModal('Remove this friend?', async () => { const f = await api('GET', '/api/friends'); const rel = f.friends.find(x => x.username === u.username); if (rel) await api('DELETE', '/api/friends/' + rel.id); go('profile', uname); }));
    $('#msgBtn').addEventListener('click', () => messageModal(u.username));
    $('#tradeBtn').addEventListener('click', () => go('trades'));
    $('#reportUserBtn').addEventListener('click', () => reportModal('user', u.id, u.username));
  }
}

async function vFriends() {
  const tab = state.param || 'friends';
  const d = await api('GET', '/api/friends').catch(() => ({ friends: [], incoming: [], outgoing: [] }));
  const list = tab === 'friends' ? d.friends : tab === 'incoming' ? d.incoming : d.outgoing;
  $('#app').innerHTML = `
  <h1>👥 Friends</h1>
  <div class="card"><div class="row">
    <input type="text" id="frSearch" placeholder="Username..." style="max-width:220px">
    <button class="btn btn-primary" id="frAdd">➕ Send Friend Request</button>
  </div></div>
  <div class="tabs">
    <button data-t="friends" class="${tab === 'friends' ? 'active' : ''}">Friends (${d.friends.length})</button>
    <button data-t="incoming" class="${tab === 'incoming' ? 'active' : ''}">Requests (${d.incoming.length})</button>
    <button data-t="outgoing" class="${tab === 'outgoing' ? 'active' : ''}">Sent (${d.outgoing.length})</button>
  </div>
  <div>${list.map(f => userRow(f, tab === 'friends' ? 'Friend' : tab === 'incoming' ? 'Wants to be friends' : 'Request sent') +
    `<div class="row">${tab === 'incoming' ? `<button class="btn btn-green btn-small" data-acc="${f.id}">Accept</button><button class="btn btn-secondary btn-small" data-dec="${f.id}">Decline</button>` : `<button class="btn btn-secondary btn-small" data-rem="${f.id}">${tab === 'friends' ? 'Remove' : 'Cancel'}</button>`}</div></div>`).join('') || '<div class="empty"><span class="big">👥</span>Nothing here yet.</div>'}</div>`;
  bindUserLinks();
  $$('.tabs [data-t]').forEach(b => b.addEventListener('click', () => go('friends', b.dataset.t)));
  $('#frAdd').addEventListener('click', () => guard(async () => { await api('POST', '/api/friends/request', { username: $('#frSearch').value.trim() }); toast('Request sent!'); go('friends', 'outgoing'); }));
  $$('[data-acc]').forEach(b => b.addEventListener('click', () => guard(async () => { await api('POST', `/api/friends/${b.dataset.acc}/accept`); await refreshMe(); go('friends', 'friends'); })));
  $$('[data-dec]').forEach(b => b.addEventListener('click', () => guard(async () => { await api('POST', `/api/friends/${b.dataset.dec}/decline`); go('friends', 'incoming'); })));
  $$('[data-rem]').forEach(b => b.addEventListener('click', () => guard(async () => { await api('DELETE', `/api/friends/${b.dataset.rem}`); go('friends', tab); })));
}

async function vMessages() {
  const tab = state.param || 'inbox';
  const d = await api('GET', '/api/messages').catch(() => ({ inbox: [], sent: [] }));
  const list = tab === 'inbox' ? d.inbox : d.sent;
  $('#app').innerHTML = `
  <h1>✉️ Messages</h1>
  <button class="btn btn-primary mb" id="composeBtn">✏️ New Message</button>
  <div class="tabs">
    <button data-t="inbox" class="${tab === 'inbox' ? 'active' : ''}">Inbox (${d.inbox.filter(m => !m.is_read).length} unread)</button>
    <button data-t="sent" class="${tab === 'sent' ? 'active' : ''}">Sent</button>
  </div>
  <div>${list.map(m => `<div class="list-row" style="${!m.is_read && tab === 'inbox' ? 'border-color:var(--accent)' : ''}">
    <div class="grow"><b>${esc(m.subject || '(no subject)')}</b> ${!m.is_read && tab === 'inbox' ? '🔵' : ''}<br>
    <span class="muted" style="font-size:12px">${tab === 'inbox' ? 'From' : 'To'}: ${esc(tab === 'inbox' ? m.sender_name : m.recipient_name)} · ${timeAgo(m.created_at)}</span><br>
    <span style="font-size:13px">${esc(m.body.slice(0, 90))}${m.body.length > 90 ? '…' : ''}</span></div>
    <button class="btn btn-secondary btn-small" data-open="${m.id}">Open</button>
    <button class="btn btn-secondary btn-small" data-del="${m.id}">🗑️</button></div>`).join('') || '<div class="empty"><span class="big">✉️</span>No messages.</div>'}</div>`;
  $$('.tabs [data-t]').forEach(b => b.addEventListener('click', () => go('messages', b.dataset.t)));
  $('#composeBtn').addEventListener('click', () => messageModal());
  $$('[data-open]').forEach(b => b.addEventListener('click', () => guard(async () => {
    const m = await api('GET', '/api/messages/' + b.dataset.open);
    openModal(`<h3>${esc(m.subject || '(no subject)')}</h3><p class="muted">From ${esc(m.sender_name)} · ${new Date(m.created_at).toLocaleString()}</p><p class="mt">${esc(m.body)}</p><div class="row mt"><button class="btn btn-secondary" onclick="closeModal()">Close</button><button class="btn btn-primary" id="replyBtn">Reply</button></div>`);
    $('#replyBtn').addEventListener('click', () => messageModal(m.sender_name));
    await refreshMe();
  })));
  $$('[data-del]').forEach(b => b.addEventListener('click', () => guard(async () => { await api('DELETE', '/api/messages/' + b.dataset.del); go('messages', tab); })));
}
function messageModal(to = '') {
  openModal(`<h3>✉️ New Message</h3><div id="msgErr"></div>
    <label class="f">To (username)<input type="text" id="mTo" value="${esc(to)}"></label>
    <label class="f">Subject<input type="text" id="mSubj" maxlength="100"></label>
    <label class="f">Message<textarea id="mBody" rows="4" maxlength="2000"></textarea></label>
    <div class="row"><button class="btn btn-primary" id="mSend">Send</button><button class="btn btn-secondary" onclick="closeModal()">Cancel</button></div>`);
  $('#mSend').addEventListener('click', async () => {
    try { await api('POST', '/api/messages', { to: $('#mTo').value.trim(), subject: $('#mSubj').value.trim(), body: $('#mBody').value.trim() }); closeModal(); toast('✉️ Message sent!'); await refreshMe(); }
    catch (e) { $('#msgErr').innerHTML = `<div class="error-box">${esc(e.message)}</div>`; }
  });
}

async function vGroups() {
  const groups = await api('GET', '/api/groups').catch(() => []);
  $('#app').innerHTML = `
  <h1>🏳️ Groups</h1>
  <div class="card"><h3>Create a Group</h3><div id="grErr"></div>
    <div class="row">
      <input type="text" id="grName" placeholder="Group name (3-50 chars)" maxlength="50" style="max-width:240px">
      <input type="color" id="grColor" value="#0d69ac" style="width:50px;height:40px;padding:2px">
      <button class="btn btn-primary" id="grCreate">Create</button>
    </div>
    <input type="text" id="grDesc" placeholder="Description (optional)" maxlength="500" class="mt">
  </div>
  <div class="grid">${groups.map(g => `
    <div class="game-card" data-g="${g.id}">
      <div class="game-thumb" style="background:linear-gradient(135deg, ${g.color}, #1b1b1b);font-size:44px">🏳️</div>
      <div class="game-info"><h3>${esc(g.name)}</h3><div class="game-meta"><span>👤 ${esc(g.owner_name)}</span><span>👥 ${g.member_count} members</span>${g.my_role ? '<span>✅ Member</span>' : ''}</div></div>
    </div>`).join('') || '<div class="empty"><span class="big">🏳️</span>No groups yet.</div>'}</div>`;
  $$('[data-g]').forEach(c => c.addEventListener('click', () => go('group', c.dataset.g)));
  $('#grCreate').addEventListener('click', async () => {
    try { const d = await api('POST', '/api/groups', { name: $('#grName').value.trim(), description: $('#grDesc').value.trim(), color: $('#grColor').value }); toast('🏳️ Group created!'); go('group', d.id); }
    catch (e) { $('#grErr').innerHTML = `<div class="error-box">${esc(e.message)}</div>`; }
  });
}
async function vGroupDetail() {
  const d = await api('GET', '/api/groups/' + state.param).catch(() => null);
  if (!d) { $('#app').innerHTML = '<div class="empty"><span class="big">😢</span>Group not found.</div>'; return; }
  const g = d.group;
  $('#app').innerHTML = `
  <button class="btn btn-secondary btn-small mb" id="backBtn">← All Groups</button>
  <div class="card"><div class="spread">
    <div><h1 style="margin-bottom:2px">${esc(g.name)}</h1><p class="muted">Owner: <a href="#" data-user="${esc(d.owner_name)}">${esc(d.owner_name)}</a> · ${d.members.length} members</p><p class="mt">${esc(g.description || '')}</p></div>
    ${d.my_role ? (g.owner_id === state.user.id ? '<span class="muted">You own this group 👑</span>' : '<button class="btn btn-secondary" id="leaveBtn">Leave Group</button>') : '<button class="btn btn-primary" id="joinBtn">Join Group</button>'}
  </div></div>
  <div class="grid-2">
    <div class="card"><h3>📣 Group Wall</h3>
      ${d.my_role ? '<div class="row mb"><input type="text" id="postIn" placeholder="Write something..." maxlength="1000" style="flex:1"><button class="btn btn-primary" id="postBtn">Post</button></div>' : '<p class="muted">Join the group to post.</p>'}
      <div>${d.posts.map(p => `<div class="list-row"><div class="grow"><b>${esc(p.username)}</b> <span class="muted" style="font-size:12px">${timeAgo(p.created_at)}</span><br>${esc(p.body)}</div>${p.user_id === state.user.id || g.owner_id === state.user.id || state.user.is_admin ? `<button class="btn btn-secondary btn-small" data-dp="${p.id}">🗑️</button>` : ''}</div>`).join('') || '<p class="muted">No posts yet.</p>'}</div>
    </div>
    <div class="card"><h3>👥 Members</h3>${d.members.map(m => userRow(m, m.role === 'owner' ? '👑 Owner' : 'Member')).join('')}</div>
  </div>`;
  bindUserLinks();
  $('#backBtn').addEventListener('click', () => go('groups'));
  const jb = $('#joinBtn'); if (jb) jb.addEventListener('click', () => guard(async () => { await api('POST', `/api/groups/${g.id}/join`); toast('Joined!'); go('group', g.id); }));
  const lb = $('#leaveBtn'); if (lb) lb.addEventListener('click', () => confirmModal('Leave this group?', async () => { await api('POST', `/api/groups/${g.id}/leave`); go('groups'); }));
  const pb = $('#postBtn'); if (pb) pb.addEventListener('click', () => guard(async () => { await api('POST', `/api/groups/${g.id}/posts`, { body: $('#postIn').value.trim() }); go('group', g.id); }));
  $$('[data-dp]').forEach(b => b.addEventListener('click', () => guard(async () => { await api('DELETE', `/api/groups/${g.id}/posts/${b.dataset.dp}`); go('group', g.id); })));
}

async function vMarketplace() {
  const listings = await api('GET', '/api/marketplace').catch(() => []);
  const mine = listings.find(l => l.seller_id === state.user.id);
  $('#app').innerHTML = `
  <h1>🏷️ Username Marketplace</h1>
  <div class="card"><h3>Sell your username</h3>
    <p class="muted">List your current username <b>"${esc(state.user.username)}"</b> for Vloxbux. When someone buys it, ownership transfers securely and you take the new username you choose below. A 10% fee applies. Usernames are otherwise permanently locked to their account — even banned accounts keep theirs.</p>
    <div id="mkErr"></div>
    ${mine ? `<p class="mt">✅ Your listing is active: <b>"${esc(mine.username)}"</b> for 💎 ${fmt(mine.price)} <button class="btn btn-secondary btn-small" id="mkCancel">Cancel listing</button></p>` : `
    <div class="row mt">
      <input type="number" id="mkPrice" placeholder="Price (min 100)" min="100" style="max-width:160px">
      <input type="text" id="mkNew" placeholder="Your new username after sale" maxlength="20" style="max-width:240px">
      <button class="btn btn-primary" id="mkList">List Username</button>
    </div>`}
  </div>
  <div class="grid">${listings.map(l => `
    <div class="item-card">
      <span class="em">🏷️</span><b style="font-size:18px">"${esc(l.username)}"</b><br>
      <span class="muted" style="font-size:12px">Sold by ${esc(l.seller_name)}</span><br>
      <span class="price">💎 ${fmt(l.price)}</span><br>
      ${l.seller_id === state.user.id ? '<span class="muted">Your listing</span>' : `<button class="btn btn-primary btn-small mt" data-buy="${l.id}">Buy Username</button>`}
    </div>`).join('') || '<div class="empty"><span class="big">🏷️</span>No usernames for sale right now.</div>'}</div>`;
  const mc = $('#mkCancel'); if (mc) mc.addEventListener('click', () => guard(async () => { await api('POST', `/api/marketplace/${mine.id}/cancel`); go('marketplace'); }));
  const ml = $('#mkList'); if (ml) ml.addEventListener('click', async () => {
    try { await api('POST', '/api/marketplace', { price: parseInt($('#mkPrice').value), new_username: $('#mkNew').value.trim() }); toast('🏷️ Listed!'); go('marketplace'); }
    catch (e) { $('#mkErr').innerHTML = `<div class="error-box">${esc(e.message)}</div>`; }
  });
  $$('[data-buy]').forEach(b => b.addEventListener('click', () => confirmModal('Buy this username? You will take ownership of it and your current name becomes reserved for 30 days.', async () => {
    await api('POST', `/api/marketplace/${b.dataset.buy}/buy`); await refreshMe(); toast('🏷️ You now own that username!'); go('profile', state.user.username);
  })));
}

async function vTrades() {
  const trades = await api('GET', '/api/trades').catch(() => []);
  const inv = await api('GET', '/api/inventory').catch(() => []);
  const itemName = (id) => { const it = inv.find(i => i.id === id); return it ? it.name : 'Item #' + id; };
  $('#app').innerHTML = `
  <h1>🔄 Trading</h1>
  <div class="card"><h3>New Trade Offer</h3><div id="trErr"></div>
    <label class="f">Trade with (username)<input type="text" id="trTo" placeholder="Username"></label>
    <label class="f">You offer (your items)<div class="row" id="trOfferItems">${inv.map(i => `<label class="row" style="font-weight:400"><input type="checkbox" value="${i.id}" style="width:auto"> ${i.emoji} ${esc(i.name)}</label>`).join('') || '<span class="muted">No items owned.</span>'}</div></label>
    <label class="f">You offer Vloxbux<input type="number" id="trOfferVx" min="0" value="0"></label>
    <label class="f">You request Vloxbux<input type="number" id="trReqVx" min="0" value="0"></label>
    <p class="muted" style="font-size:12px">Note: item-for-item trades require knowing the other player's item IDs — use Vloxbux offers for simple trades, or message them first to agree on items.</p>
    <button class="btn btn-primary" id="trSend">Send Trade Offer</button>
  </div>
  <div class="card"><h3>Trades</h3>${trades.map(t => {
    const incoming = t.recipient_id === state.user.id;
    const other = incoming ? t.sender_name : t.recipient_name;
    const desc = `Offers: ${t.sender_items.map(itemName).join(', ') || '—'} + 💎${fmt(t.sender_vloxbux)} · Requests: ${t.recipient_items.map(itemName).join(', ') || '—'} + 💎${fmt(t.recipient_vloxbux)}`;
    return `<div class="list-row"><div class="grow"><b>${incoming ? '📥 From' : '📤 To'} ${esc(other)}</b> <span class="muted">(${t.status})</span><br><span style="font-size:12px">${desc}</span></div>
    ${t.status === 'pending' && incoming ? `<button class="btn btn-green btn-small" data-acc="${t.id}">Accept</button><button class="btn btn-secondary btn-small" data-dec="${t.id}">Decline</button>` : ''}
    ${t.status === 'pending' && !incoming ? `<button class="btn btn-secondary btn-small" data-can="${t.id}">Cancel</button>` : ''}</div>`;
  }).join('') || '<p class="muted">No trades yet.</p>'}</div>`;
  $('#trSend').addEventListener('click', async () => {
    const offer_items = $$('#trOfferItems input:checked').map(i => parseInt(i.value));
    try { await api('POST', '/api/trades', { to: $('#trTo').value.trim(), offer_items, offer_vloxbux: parseInt($('#trOfferVx').value) || 0, request_items: [], request_vloxbux: parseInt($('#trReqVx').value) || 0 }); toast('🔄 Trade offer sent!'); go('trades'); }
    catch (e) { $('#trErr').innerHTML = `<div class="error-box">${esc(e.message)}</div>`; }
  });
  $$('[data-acc]').forEach(b => b.addEventListener('click', () => guard(async () => { await api('POST', `/api/trades/${b.dataset.acc}/accept`); await refreshMe(); toast('🔄 Trade completed!'); go('trades'); })));
  $$('[data-dec]').forEach(b => b.addEventListener('click', () => guard(async () => { await api('POST', `/api/trades/${b.dataset.dec}/decline`); go('trades'); })));
  $$('[data-can]').forEach(b => b.addEventListener('click', () => guard(async () => { await api('POST', `/api/trades/${b.dataset.can}/cancel`); go('trades'); })));
}

async function vBadges() {
  const badges = await api('GET', '/api/badges').catch(() => []);
  $('#app').innerHTML = `<h1>🏅 Badges & Achievements</h1>
  <div class="grid">${badges.map(b => `<div class="badge-chip ${b.earned ? '' : 'locked'}" style="width:auto;padding:18px"><div class="em" style="font-size:40px">${b.emoji}</div><div class="nm">${esc(b.name)}</div><div class="muted" style="font-size:12px">${esc(b.description)}</div><div class="muted" style="font-size:11px">${b.earned ? '✅ Earned' : '🔒 Locked'}</div></div>`).join('')}</div>`;
}

async function vNotifications() {
  const notifs = await api('GET', '/api/notifications').catch(() => []);
  $('#app').innerHTML = `<h1>🔔 Notifications</h1>
  <button class="btn btn-secondary mb" id="readAll">Mark all read</button>
  <div>${notifs.map(n => `<div class="list-row" style="${!n.is_read ? 'border-color:var(--accent)' : ''}"><div class="grow"><b>${esc(n.title)}</b> ${!n.is_read ? '🔵' : ''}<br><span class="muted" style="font-size:12px">${esc(n.body)} · ${timeAgo(n.created_at)}</span></div>${!n.is_read ? `<button class="btn btn-secondary btn-small" data-rd="${n.id}">Mark read</button>` : ''}</div>`).join('') || '<div class="empty"><span class="big">🔔</span>No notifications.</div>'}</div>`;
  $('#readAll').addEventListener('click', () => guard(async () => { await api('POST', '/api/notifications/read-all'); await refreshMe(); go('notifications'); }));
  $$('[data-rd]').forEach(b => b.addEventListener('click', () => guard(async () => { await api('POST', `/api/notifications/${b.dataset.rd}/read`); await refreshMe(); go('notifications'); })));
}

async function vSettings() {
  const u = state.user;
  const txs = await api('GET', '/api/users/me/transactions').catch(() => []);
  const cooldownLeft = u.username_changed_at ? Math.max(0, 7 - Math.floor((Date.now() - u.username_changed_at) / 86400000)) : 0;
  $('#app').innerHTML = `
  <h1>⚙️ Settings</h1>
  <div class="grid-2">
    <div>
      <div class="card"><h3>🏷️ Change Username</h3><div id="setErr"></div>
        <p class="muted">Current: <b>"${esc(u.username)}"</b>. Rules: 3-20 chars (letters, numbers, underscore), permanently unique, one change every 7 days. Your old name is reserved for 30 days. Banned accounts keep their names locked.</p>
        ${cooldownLeft ? `<p class="mt">⏳ You can change again in ${cooldownLeft} day(s).</p>` : `
        <div class="row mt"><input type="text" id="newName" placeholder="New username" maxlength="20" style="max-width:220px"><button class="btn btn-primary" id="chgName">Change</button></div>`}
      </div>
      <div class="card"><h3>🔑 Change Password</h3>
        <label class="f">Current password<input type="password" id="curPass"></label>
        <label class="f">New password<input type="password" id="newPass"></label>
        <button class="btn btn-primary" id="chgPass">Update Password</button>
      </div>
      <div class="card"><h3>🕰️ Browser Era</h3>
        <p class="muted">Switch the website design. Your account, games, friends, and Vloxbux stay exactly the same in every era.</p>
        <select id="setEra" class="mt">${ERAS.map(e => `<option value="${e}" ${e === state.era ? 'selected' : ''}>${e} design</option>`).join('')}</select>
      </div>
    </div>
    <div class="card"><h3>💎 Vloxbux History</h3>
      ${txs.map(t => `<div class="list-row"><div class="grow">${esc(t.reason)}<br><span class="muted" style="font-size:12px">${new Date(t.created_at).toLocaleString()}</span></div><b style="color:${t.amount >= 0 ? '#00b06f' : '#c4281c'}">${t.amount >= 0 ? '+' : ''}${fmt(t.amount)}</b></div>`).join('') || '<p class="muted">No transactions yet.</p>'}
    </div>
  </div>`;
  const cn = $('#chgName'); if (cn) cn.addEventListener('click', async () => {
    try { await api('POST', '/api/users/me/change-username', { new_username: $('#newName').value.trim() }); await refreshMe(); toast('🏷️ Username changed!'); go('settings'); }
    catch (e) { $('#setErr').innerHTML = `<div class="error-box">${esc(e.message)}</div>`; }
  });
  $('#chgPass').addEventListener('click', async () => {
    try { await api('POST', '/api/users/me/change-password', { current_password: $('#curPass').value, new_password: $('#newPass').value }); toast('🔑 Password updated!'); }
    catch (e) { $('#setErr').innerHTML = `<div class="error-box">${esc(e.message)}</div>`; }
  });
  $('#setEra').addEventListener('change', e => { setEra(e.target.value); toast('🕰️ Now viewing the ' + e.target.value + ' design. Same account, same data!'); });
}

async function vAdmin() {
  if (!state.user.is_admin) { $('#app').innerHTML = '<div class="empty"><span class="big">🛡️</span>Admin access required.</div>'; return; }
  const [stats, users, reports] = await Promise.all([
    api('GET', '/api/admin/stats').catch(() => ({})),
    api('GET', '/api/admin/users').catch(() => []),
    api('GET', '/api/admin/reports').catch(() => []),
  ]);
  $('#app').innerHTML = `
  <h1>🛡️ Admin Panel</h1>
  <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr))">
    ${[['Users', stats.users],['Games', stats.games],['Groups', stats.groups],['Messages', stats.messages],['Open Reports', stats.open_reports],['Active Listings', stats.active_listings],['Banned Users', stats.banned],['Total Vloxbux', fmt(stats.total_vloxbux)]].map(([l, v]) => `<div class="stat-box card"><div class="num">${v ?? 0}</div><div class="lbl">${l}</div></div>`).join('')}
  </div>
  <div class="grid-2">
    <div class="card"><h3>👤 Users</h3>
      <div class="row mb"><input type="text" id="admQ" placeholder="Search users..." style="max-width:200px"><button class="btn btn-secondary btn-small" id="admSearch">Search</button></div>
      <div id="admUsers">${users.map(u => `<div class="list-row">${avatarMini(u.avatar, 34)}<div class="grow"><b>${esc(u.username)}</b> ${u.is_admin ? '🛡️' : ''}<br><span class="muted" style="font-size:11px">💎 ${fmt(u.vloxbux)} · ${u.is_banned ? '🚫 Banned' : 'Active'}</span></div>
        ${u.is_banned ? `<button class="btn btn-green btn-small" data-unban="${u.id}">Unban</button>` : `<button class="btn btn-danger btn-small" data-ban="${u.id}">Ban</button>`}
        <button class="btn btn-secondary btn-small" data-grant="${u.id}">+💎</button></div>`).join('')}</div>
    </div>
    <div>
      <div class="card"><h3>🚩 Reports Queue</h3>${reports.map(r => `<div class="list-row"><div class="grow"><b>${esc(r.target_type)} #${r.target_id}</b> by ${esc(r.reporter_name)}<br><span class="muted" style="font-size:12px">${esc(r.reason)} · ${r.status}</span></div>
        ${r.status === 'open' ? `<button class="btn btn-secondary btn-small" data-dismiss="${r.id}">Dismiss</button>${r.target_type === 'user' ? `<button class="btn btn-danger btn-small" data-rban="${r.id}">Ban user</button>` : `<button class="btn btn-danger btn-small" data-rdel="${r.id}">Delete content</button>`}` : ''}</div>`).join('') || '<p class="muted">No reports.</p>'}</div>
      <div class="card"><h3>📢 Broadcast</h3>
        <label class="f">Title<input type="text" id="bcTitle"></label>
        <label class="f">Message<textarea id="bcBody" rows="2"></textarea></label>
        <button class="btn btn-primary" id="bcSend">Send to all users</button>
      </div>
      <div class="card"><h3>🛒 Add Catalog Item</h3>
        <label class="f">Name<input type="text" id="ciName"></label>
        <div class="row"><select id="ciType" style="max-width:130px">${['hat','face','shirt','pants','gear'].map(t => `<option>${t}</option>`).join('')}</select>
        <input type="number" id="ciPrice" placeholder="Price" style="max-width:110px">
        <input type="text" id="ciEmoji" placeholder="Emoji" maxlength="4" style="max-width:80px">
        <input type="color" id="ciColor" value="#888888" style="width:50px;height:38px;padding:2px"></div>
        <button class="btn btn-primary mt" id="ciAdd">Add Item</button>
      </div>
    </div>
  </div>`;
  const bindAdmin = () => {
    $$('[data-ban]').forEach(b => b.addEventListener('click', () => openModal(`<h3>Ban user</h3><label class="f">Reason<input type="text" id="banReason" value="Violation of community standards"></label><div class="row"><button class="btn btn-danger" id="banGo">Ban</button><button class="btn btn-secondary" onclick="closeModal()">Cancel</button></div>`) || ($('#banGo').addEventListener('click', () => guard(async () => { await api('POST', `/api/admin/users/${b.dataset.ban}/ban`, { reason: $('#banReason').value }); closeModal(); toast('User banned.'); go('admin'); })))));
    $$('[data-unban]').forEach(b => b.addEventListener('click', () => guard(async () => { await api('POST', `/api/admin/users/${b.dataset.unban}/unban`); go('admin'); })));
    $$('[data-grant]').forEach(b => b.addEventListener('click', () => openModal(`<h3>Grant Vloxbux</h3><label class="f">Amount<input type="number" id="grantAmt" value="1000"></label><div class="row"><button class="btn btn-primary" id="grantGo">Grant</button><button class="btn btn-secondary" onclick="closeModal()">Cancel</button></div>`) || ($('#grantGo').addEventListener('click', () => guard(async () => { await api('POST', `/api/admin/users/${b.dataset.grant}/grant`, { amount: parseInt($('#grantAmt').value) }); closeModal(); toast('Granted!'); go('admin'); })))));
    $$('[data-dismiss]').forEach(b => b.addEventListener('click', () => guard(async () => { await api('POST', `/api/admin/reports/${b.dataset.dismiss}/resolve`, { action: 'dismiss' }); go('admin'); })));
    $$('[data-rban]').forEach(b => b.addEventListener('click', () => guard(async () => { await api('POST', `/api/admin/reports/${b.dataset.rban}/resolve`, { action: 'ban' }); toast('User banned.'); go('admin'); })));
    $$('[data-rdel]').forEach(b => b.addEventListener('click', () => guard(async () => { await api('POST', `/api/admin/reports/${b.dataset.rdel}/resolve`, { action: 'delete' }); toast('Content deleted.'); go('admin'); })));
  };
  bindAdmin();
  $('#admSearch').addEventListener('click', () => guard(async () => { const us = await api('GET', '/api/admin/users?q=' + encodeURIComponent($('#admQ').value)); $('#admUsers').innerHTML = us.map(u => `<div class="list-row"><div class="grow"><b>${esc(u.username)}</b></div></div>`).join(''); }));
  $('#bcSend').addEventListener('click', () => guard(async () => { const d = await api('POST', '/api/admin/broadcast', { title: $('#bcTitle').value, body: $('#bcBody').value }); toast('📢 Sent to ' + d.sent + ' users.'); }));
  $('#ciAdd').addEventListener('click', () => guard(async () => { await api('POST', '/api/admin/catalog', { name: $('#ciName').value, type: $('#ciType').value, price: parseInt($('#ciPrice').value), emoji: $('#ciEmoji').value, color: $('#ciColor').value }); toast('🛒 Item added to catalog!'); }));
}

async function vSearch() {
  const q = state.param || '';
  const [users, games] = await Promise.all([
    api('GET', '/api/users/search?q=' + encodeURIComponent(q)).catch(() => []),
    api('GET', '/api/games?q=' + encodeURIComponent(q)).catch(() => []),
  ]);
  $('#app').innerHTML = `<h1>🔍 Results for "${esc(q)}"</h1>
  <div class="grid-2">
    <div class="card"><h3>👤 Users</h3>${users.map(u => userRow(u, u.is_admin ? 'Admin' : u.is_bot ? 'Bot' : 'Player')).join('') || '<p class="muted">No users found.</p>'}</div>
    <div class="card"><h3>🎮 Games</h3><div class="grid" style="grid-template-columns:1fr">${games.map(gameCard).join('') || '<p class="muted">No games found.</p>'}</div></div>
  </div>`;
  bindUserLinks(); bindGameCards();
}

/* ---------- Modals ---------- */
function confirmModal(text, onYes) {
  openModal(`<h3>Are you sure?</h3><p>${esc(text)}</p><div class="row mt"><button class="btn btn-danger" id="cfYes">Yes, continue</button><button class="btn btn-secondary" onclick="closeModal()">Cancel</button></div>`);
  $('#cfYes').addEventListener('click', async () => { closeModal(); try { await onYes(); } catch (e) { toast(e.message, true); } });
}
function reportModal(target_type, target_id, label) {
  openModal(`<h3>🚩 Report ${esc(label)}</h3><label class="f">Reason<textarea id="repReason" rows="3" maxlength="500" placeholder="What happened?"></textarea></label><div class="row"><button class="btn btn-primary" id="repGo">Submit Report</button><button class="btn btn-secondary" onclick="closeModal()">Cancel</button></div>`);
  $('#repGo').addEventListener('click', () => guard(async () => { await api('POST', '/api/reports', { target_type, target_id, reason: $('#repReason').value.trim() || 'No reason given' }); closeModal(); toast('🚩 Report submitted. Moderators will review it.'); }));
}

/* ================= GAME CLIENT (always 2023 system) ================= */
let GC = null;
async function launchGame(gameId) {
  const d = await api('POST', `/api/games/${gameId}/play`);
  $('#gameClient').style.display = 'flex';
  $('#gcGameTitle').textContent = d.game.title;
  $('#gcServerInfo').textContent = 'Server #' + d.server.id + ' · ' + d.server.players.length + '/' + d.server.max_players + ' players';
  $('#gcPlayers').innerHTML = d.server.players.map(p => `<div class="gc-player"><span class="dot"></span>${esc(p.username)}${p.id === state.user.id ? ' (you)' : ''}</div>`).join('');
  $('#gcChat').innerHTML = '<div class="msg sys">Welcome to the server! Good luck! 🎮</div>';
  GC = { game: d.game, session_id: d.session_id, server: d.server, raf: null, keys: {}, done: false, chatTimer: null };
  startEngine();
  botChatLoop();
}
function endGame(score, won, label) {
  if (!GC || GC.done) return;
  GC.done = true;
  cancelAnimationFrame(GC.raf);
  clearInterval(GC.chatTimer);
  api('POST', `/api/games/${GC.game.id}/complete`, { session_id: GC.session_id, score, won }).then(d => {
    $('#gcOverlay').innerHTML = `<div class="panel"><h2>${won ? '🏆 You Win!' : '🎮 Game Over'}</h2>
      <p>${esc(label || '')}</p><p style="font-size:20px;margin:10px 0">Score: <b>${fmt(score)}</b></p>
      <p style="color:#ffd94d;font-size:18px">💎 +${fmt(d.earned)} Vloxbux earned!</p>
      <div class="row" style="justify-content:center;margin-top:14px"><button class="btn btn-primary" id="gcAgain">▶️ Play Again</button><button class="btn btn-secondary" id="gcExit">Leave</button></div></div>`;
    $('#gcAgain').addEventListener('click', async () => { $('#gcOverlay').innerHTML = ''; GC.done = false; const d2 = await api('POST', `/api/games/${GC.game.id}/play`); GC.session_id = d2.session_id; startEngine(); botChatLoop(); });
    $('#gcExit').addEventListener('click', leaveGame);
    refreshMe();
  }).catch(e => toast(e.message, true));
}
function leaveGame() {
  if (GC && !GC.done) { GC.done = true; cancelAnimationFrame(GC.raf); clearInterval(GC.chatTimer); api('POST', `/api/games/${GC.game.id}/complete`, { session_id: GC.session_id, score: 0, won: false }).catch(() => {}); }
  $('#gameClient').style.display = 'none';
  $('#gcOverlay').innerHTML = '';
  GC = null;
  refreshMe();
  go('game', $('#gcGameTitle').dataset?.id || state.param);
}
const BOT_LINES = ['gg!','this game is awesome','lol','nice one','how did you do that?!','lets gooo','i love this game','watch out!','almost had it','gg everyone','this is my favorite game','vloxora is the best','nice save!','oops 😅','pro moves only'];
function botChatLoop() {
  if (!GC) return;
  GC.chatTimer = setInterval(() => {
    if (!GC || GC.done) return;
    const bots = GC.server.players.filter(p => p.id !== state.user.id);
    if (!bots.length) return;
    const b = bots[Math.floor(Math.random() * bots.length)];
    const line = BOT_LINES[Math.floor(Math.random() * BOT_LINES.length)];
    $('#gcChat').innerHTML += `<div class="msg"><b>${esc(b.username)}:</b> ${esc(line)}</div>`;
    $('#gcChat').scrollTop = $('#gcChat').scrollHeight;
  }, 6000);
}
function startEngine() {
  const canvas = $('#gcCanvas'), ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const tpl = GC.game.template;
  GC.keys = {};
  const kd = e => { GC.keys[e.key.toLowerCase()] = true; if (['arrowup','arrowdown','arrowleft','arrowright',' '].includes(e.key.toLowerCase())) e.preventDefault(); };
  const ku = e => { GC.keys[e.key.toLowerCase()] = false; };
  window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
  GC.cleanup = () => { window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); };
  const hud = (t) => { $('#gcHud').textContent = t; };

  if (tpl === 'obby') {
    const seed = GC.game.id * 137;
    const rnd = () => { const x = Math.sin(seed++) * 10000; return x - Math.floor(x); };
    const plats = [{ x: 0, y: H - 60, w: 220, h: 20 }];
    let px = 220, py = H - 60;
    for (let i = 0; i < 14; i++) { const w = 90 + rnd() * 70; px += 70 + rnd() * 60; py = Math.max(90, Math.min(H - 90, py + (rnd() - 0.5) * 130)); plats.push({ x: px, y: py, w, h: 16 }); }
    const goalX = px + 220;
    plats.push({ x: px + 130, y: py, w: 220, h: 20 });
    const coins = plats.slice(2).map(p => ({ x: p.x + p.w / 2, y: p.y - 26, got: false }));
    const p = { x: 40, y: H - 110, w: 26, h: 38, vx: 0, vy: 0, ground: false };
    const t0 = Date.now();
    const loop = () => {
      if (!GC || GC.done) return;
      const k = GC.keys;
      p.vx = (k['arrowright'] || k['d'] ? 4.2 : 0) - (k['arrowleft'] || k['a'] ? 4.2 : 0);
      if ((k['arrowup'] || k['w'] || k[' ']) && p.ground) { p.vy = -13.5; p.ground = false; }
      p.vy += 0.6; p.x += p.vx; p.y += p.vy; p.ground = false;
      for (const pl of plats) if (p.x + p.w > pl.x && p.x < pl.x + pl.w && p.y + p.h > pl.y && p.y + p.h < pl.y + pl.h + 14 && p.vy >= 0) { p.y = pl.y - p.h; p.vy = 0; p.ground = true; }
      let got = 0;
      for (const c of coins) if (!c.got && Math.abs(p.x + 13 - c.x) < 24 && Math.abs(p.y + 19 - c.y) < 30) { c.got = true; got++; }
      const secs = Math.floor((Date.now() - t0) / 1000);
      const cam = Math.max(0, Math.min(p.x - 300, goalX - W + 200));
      ctx.fillStyle = '#87ceeb'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#fff'; for (let i = 0; i < 8; i++) { const cx = ((i * 260 - cam * 0.3) % (W + 200) + W + 200) % (W + 200) - 100; ctx.beginPath(); ctx.ellipse(cx, 60 + (i % 3) * 30, 46, 18, 0, 0, 7); ctx.fill(); }
      ctx.fillStyle = '#00b06f'; for (const pl of plats) ctx.fillRect(pl.x - cam, pl.y, pl.w, pl.h);
      ctx.fillStyle = '#ffd94d'; for (const c of coins) if (!c.got) { ctx.beginPath(); ctx.arc(c.x - cam, c.y, 9, 0, 7); ctx.fill(); }
      ctx.fillStyle = '#c4281c'; ctx.fillRect(goalX - cam, py - 70, 10, 70); ctx.fillStyle = '#ffd94d'; ctx.beginPath(); ctx.moveTo(goalX - cam + 10, py - 70); ctx.lineTo(goalX - cam + 40, py - 58); ctx.lineTo(goalX - cam + 10, py - 46); ctx.fill();
      ctx.fillStyle = '#f5cd30'; ctx.fillRect(p.x - cam, p.y, p.w, p.h); ctx.fillStyle = '#1b1b1b'; ctx.fillRect(p.x - cam + 6, p.y + 10, 5, 5); ctx.fillRect(p.x - cam + 15, p.y + 10, 5, 5);
      hud(`🪙 ${got} coins · ⏱️ ${secs}s · Reach the flag!`);
      if (p.y > H + 60) { endGame(got * 10, false, 'You fell!'); return; }
      if (p.x > goalX + 10) { endGame(got * 10 + 100 + Math.max(0, 200 - secs * 2), true, 'You reached the goal!'); return; }
      GC.raf = requestAnimationFrame(loop);
    };
    loop();
  } else if (tpl === 'coinrush') {
    const p = { x: W / 2, y: H / 2, r: 16 };
    let coins = [], lives = 3, got = 0;
    const lavas = [{ x: 100, y: 120, w: 150, h: 24, vx: 2.2 }, { x: 500, y: 300, w: 150, h: 24, vx: -2.6 }, { x: 250, y: 420, w: 150, h: 24, vx: 1.8 }];
    const spawn = () => { while (coins.length < 5) coins.push({ x: 40 + Math.random() * (W - 80), y: 40 + Math.random() * (H - 80) }); };
    spawn();
    const t0 = Date.now();
    const loop = () => {
      if (!GC || GC.done) return;
      const k = GC.keys, sp = 4.4;
      if (k['arrowleft'] || k['a']) p.x -= sp; if (k['arrowright'] || k['d']) p.x += sp;
      if (k['arrowup'] || k['w']) p.y -= sp; if (k['arrowdown'] || k['s']) p.y += sp;
      p.x = Math.max(p.r, Math.min(W - p.r, p.x)); p.y = Math.max(p.r, Math.min(H - p.r, p.y));
      for (const c of coins) if (Math.hypot(p.x - c.x, p.y - c.y) < p.r + 12) { c.got = true; got++; }
      coins = coins.filter(c => !c.got); spawn();
      for (const l of lavas) {
        l.x += l.vx; if (l.x < 0 || l.x + l.w > W) l.vx *= -1;
        if (p.x + p.r > l.x && p.x - p.r < l.x + l.w && p.y + p.r > l.y && p.y - p.r < l.y + l.h) {
          lives--; p.x = W / 2; p.y = H / 2;
          if (lives <= 0) { endGame(got * 10, false, 'The lava got you!'); return; }
        }
      }
      const left = Math.max(0, 60 - Math.floor((Date.now() - t0) / 1000));
      ctx.fillStyle = '#2b2b2b'; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = '#3d3d3d'; for (let x = 0; x < W; x += 44) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); } for (let y = 0; y < H; y += 44) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      ctx.fillStyle = '#ff5722'; for (const l of lavas) ctx.fillRect(l.x, l.y, l.w, l.h);
      ctx.fillStyle = '#ffd94d'; for (const c of coins) { ctx.beginPath(); ctx.arc(c.x, c.y, 10, 0, 7); ctx.fill(); }
      ctx.fillStyle = '#f5cd30'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
      ctx.fillStyle = '#1b1b1b'; ctx.beginPath(); ctx.arc(p.x - 5, p.y - 3, 2.5, 0, 7); ctx.arc(p.x + 5, p.y - 3, 2.5, 0, 7); ctx.fill();
      hud(`🪙 ${got} coins · ❤️ ${lives} · ⏱️ ${left}s`);
      if (left <= 0) { endGame(got * 10 + (lives > 0 ? 50 : 0), true, 'Time up — great collecting!'); return; }
      GC.raf = requestAnimationFrame(loop);
    };
    loop();
  } else if (tpl === 'dodge') {
    const p = { x: W / 2, y: H - 60, w: 34, h: 34 };
    let blocks = [], speed = 3, t0 = Date.now();
    const loop = () => {
      if (!GC || GC.done) return;
      const k = GC.keys;
      if (k['arrowleft'] || k['a']) p.x -= 6; if (k['arrowright'] || k['d']) p.x += 6;
      p.x = Math.max(0, Math.min(W - p.w, p.x));
      const secs = Math.floor((Date.now() - t0) / 1000);
      speed = 3 + secs * 0.12;
      if (Math.random() < 0.06 + secs * 0.001) blocks.push({ x: Math.random() * (W - 40), y: -40, w: 34, h: 34, vy: speed + Math.random() * 2 });
      for (const b of blocks) {
        b.y += b.vy;
        if (p.x < b.x + b.w && p.x + p.w > b.x && p.y < b.y + b.h && p.y + p.h > b.y) { endGame(secs * 10, false, 'Squashed by a block!'); return; }
      }
      blocks = blocks.filter(b => b.y < H + 50);
      ctx.fillStyle = '#1a1a2e'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#16213e'; ctx.fillRect(0, H - 24, W, 24);
      ctx.fillStyle = '#e94560'; for (const b of blocks) ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.fillStyle = '#f5cd30'; ctx.fillRect(p.x, p.y, p.w, p.h);
      ctx.fillStyle = '#1b1b1b'; ctx.fillRect(p.x + 8, p.y + 10, 6, 6); ctx.fillRect(p.x + 20, p.y + 10, 6, 6);
      hud(`⏱️ Survived: ${secs}s · Score: ${secs * 10} · Survive 45s!`);
      if (secs >= 45) { endGame(450 + 100, true, 'You survived the block storm!'); return; }
      GC.raf = requestAnimationFrame(loop);
    };
    loop();
  } else if (tpl === 'tycoon') {
    let money = 0, perClick = 1, auto = 0, spent = 0;
    const t0 = Date.now();
    const click = (e) => {
      const r = canvas.getBoundingClientRect();
      const x = (e.clientX - r.left) * (W / r.width), y = (e.clientY - r.top) * (H / r.height);
      if (x > W / 2 - 90 && x < W / 2 + 90 && y > 150 && y < 330) { money += perClick; }
      else if (x > 60 && x < 260 && y > H - 90 && y < H - 30 && money >= 50) { money -= 50; spent += 50; perClick += 1; }
      else if (x > W - 260 && x < W - 60 && y > H - 90 && y < H - 30 && money >= 100) { money -= 100; spent += 100; auto += 2; }
    };
    canvas.addEventListener('click', click);
    GC.tycoonCleanup = () => canvas.removeEventListener('click', click);
    const loop = () => {
      if (!GC || GC.done) return;
      const secs = Math.floor((Date.now() - t0) / 1000);
      money += auto / 60;
      const left = Math.max(0, 60 - secs);
      ctx.fillStyle = '#0f3460'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#f5cd30'; ctx.fillRect(W / 2 - 90, 150, 180, 180);
      ctx.fillStyle = '#1b1b1b'; ctx.font = 'bold 28px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('💎 CLICK!', W / 2, 250);
      ctx.font = '16px sans-serif'; ctx.fillText('+' + perClick + ' per click', W / 2, 285);
      ctx.fillStyle = money >= 50 ? '#00b06f' : '#555'; ctx.fillRect(60, H - 90, 200, 60);
      ctx.fillStyle = '#fff'; ctx.fillText('Upgrade Click (50)', 160, H - 52);
      ctx.fillStyle = money >= 100 ? '#00b06f' : '#555'; ctx.fillRect(W - 260, H - 90, 200, 60);
      ctx.fillStyle = '#fff'; ctx.fillText('Auto Income (100)', W - 160, H - 52);
      hud(`💎 ${Math.floor(money)} · ⏱️ ${left}s · Auto: ${auto}/s`);
      if (left <= 0) { endGame(Math.floor(money), true, 'Your empire is complete!'); return; }
      GC.raf = requestAnimationFrame(loop);
    };
    loop();
  }
}

/* ---------- Boot ---------- */
function logout(silent) {
  state.token = null; state.user = null;
  localStorage.removeItem('vloxora_token');
  updateHeader();
  if (!silent) toast('Logged out. See you soon!');
  go('landing');
}
function init() {
  // era selector
  $('#eraSelect').innerHTML = ERAS.map(e => `<option value="${e}">${e}</option>`).join('');
  setEra(state.era, false);
  $('#eraSelect').addEventListener('change', e => { setEra(e.target.value); toast('🕰️ Switched to the ' + e.target.value + ' design — same account, same data!'); });
  // header buttons
  $('#loginBtn').addEventListener('click', () => go('login'));
  $('#signupBtn').addEventListener('click', () => go('register'));
  $('#logoLink').addEventListener('click', e => { e.preventDefault(); go(state.user ? 'home' : 'landing'); });
  $('#logoutLink').addEventListener('click', e => { e.preventDefault(); api('POST', '/api/auth/logout').catch(() => {}); logout(); });
  $('#bellBtn').addEventListener('click', () => go('notifications'));
  $('#userMenuBtn').addEventListener('click', e => { e.stopPropagation(); const m = $('#userMenu'); m.style.display = m.style.display === 'none' ? 'block' : 'none'; });
  document.addEventListener('click', () => { $('#userMenu').style.display = 'none'; });
  $$('#userMenu a[data-nav]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); go(a.dataset.nav); }));
  // search
  const doSearch = () => { const q = $('#searchInput').value.trim(); if (q) go('search', q); };
  $('#searchBtn').addEventListener('click', doSearch);
  $('#searchInput').addEventListener('keydown', e => { if (e.key === 'Enter') doSearch(); });
  // game client
  $('#gcLeaveBtn').addEventListener('click', () => { if (GC && !GC.done) confirmModal('Leave the game? Your current score will be submitted.', leaveGame); else leaveGame(); });
  $('#gcChatSend').addEventListener('click', sendChat);
  $('#gcChatInput').addEventListener('keydown', e => { if (e.key === 'Enter') sendChat(); });
  function sendChat() {
    const v = $('#gcChatInput').value.trim(); if (!v || !GC) return;
    $('#gcChat').innerHTML += `<div class="msg"><b>${esc(state.user.username)}:</b> ${esc(v)}</div>`;
    $('#gcChat').scrollTop = $('#gcChat').scrollHeight;
    $('#gcChatInput').value = '';
  }
  // mobile controls
  const ctrl = document.createElement('div');
  ctrl.className = 'gc-controls';
  ctrl.innerHTML = '<button data-k="arrowleft">◀</button><button data-k="arrowup">▲</button><button data-k="arrowright">▶</button>';
  $('.gc-stage').appendChild(ctrl);
  $$('.gc-controls button').forEach(b => {
    b.addEventListener('touchstart', e => { e.preventDefault(); if (GC) GC.keys[b.dataset.k] = true; });
    b.addEventListener('touchend', () => { if (GC) GC.keys[b.dataset.k] = false; });
    b.addEventListener('mousedown', () => { if (GC) GC.keys[b.dataset.k] = true; });
    b.addEventListener('mouseup', () => { if (GC) GC.keys[b.dataset.k] = false; });
  });
  // start
  refreshMe().then(() => go(state.user ? 'home' : 'landing'));
}
document.addEventListener('DOMContentLoaded', init);
