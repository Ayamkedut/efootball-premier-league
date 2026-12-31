import React, { useEffect, useMemo, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import {
  Trophy, LayoutDashboard, TableProperties, CalendarDays, Goal, Users,
  LogIn, LogOut, Plus, RefreshCw, Save, ShieldCheck, Menu, X,
  ChevronDown, Activity, Pencil, Trash2, ArrowUp, ArrowDown
} from 'lucide-react';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = url && key ? createClient(url, key) : null;

const nav = [
  ['overview', 'Overview', LayoutDashboard],
  ['standings', 'Standings', TableProperties],
  ['fixtures', 'Fixtures', CalendarDays],
  ['results', 'Results', Goal],
  ['players', 'Players', Users]
];

function shuffle(items) {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function makeFixtures(players) {
  if (players.length < 2) throw new Error('Add at least 2 active players first.');
  const wheel = shuffle(players.map(p => p.id));
  if (wheel.length % 2) wheel.push(null);

  const n = wheel.length;
  const rounds = n - 1;
  const half = n / 2;
  const firstLeg = [];

  for (let r = 0; r < rounds; r++) {
    const games = [];
    for (let i = 0; i < half; i++) {
      const a = wheel[i];
      const b = wheel[n - 1 - i];
      if (a && b) {
        const flip = Math.random() < 0.5;
        games.push(flip ? [b, a] : [a, b]);
      }
    }
    firstLeg.push(shuffle(games));
    const fixed = wheel[0];
    const rotating = wheel.slice(1);
    rotating.unshift(rotating.pop());
    wheel.splice(0, wheel.length, fixed, ...rotating);
  }

  const roundsOne = shuffle(firstLeg);
  const result = [];
  let week = 1;

  roundsOne.forEach(games => {
    shuffle(games).forEach(([home, away]) => {
      result.push({
        matchweek: week,
        home_player_id: home,
        away_player_id: away,
        status: 'scheduled'
      });
    });
    week++;
  });

  shuffle(roundsOne).forEach(games => {
    shuffle(games).forEach(([home, away]) => {
      result.push({
        matchweek: week,
        home_player_id: away,
        away_player_id: home,
        status: 'scheduled'
      });
    });
    week++;
  });

  return result;
}

function calculateStandings(players, fixtures) {
  const rows = players.filter(p => p.is_active !== false).map(p => ({
    ...p, played: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, gd: 0, pts: 0
  }));
  const byId = Object.fromEntries(rows.map(p => [p.id, p]));

  fixtures.filter(f =>
    f.status === 'completed' &&
    Number.isFinite(Number(f.home_score)) &&
    Number.isFinite(Number(f.away_score))
  ).forEach(f => {
    const h = byId[f.home_player_id];
    const a = byId[f.away_player_id];
    if (!h || !a) return;
    const hs = Number(f.home_score);
    const as = Number(f.away_score);
    h.played++; a.played++;
    h.gf += hs; h.ga += as;
    a.gf += as; a.ga += hs;
    if (hs > as) { h.w++; h.pts += 3; a.l++; }
    else if (hs < as) { a.w++; a.pts += 3; h.l++; }
    else { h.d++; a.d++; h.pts++; a.pts++; }
  });

  rows.forEach(p => { p.gd = p.gf - p.ga; });
  return rows.sort((a, b) =>
    b.pts - a.pts || b.gd - a.gd || b.gf - a.gf || a.name.localeCompare(b.name)
  );
}

export default function App() {
  const [page, setPage] = useState('overview');
  const [players, setPlayers] = useState([]);
  const [fixtures, setFixtures] = useState([]);
  const [seasons, setSeasons] = useState([]);
  const [season, setSeason] = useState(null);
  const [session, setSession] = useState(null);
  const [admin, setAdmin] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [notice, setNotice] = useState('Loading EPL database...');
  const [loading, setLoading] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [playerName, setPlayerName] = useState('');
  const [teamName, setTeamName] = useState('');
  const [editingPlayer, setEditingPlayer] = useState(null);
  const [seasonName, setSeasonName] = useState('');
  const [filterWeek, setFilterWeek] = useState('all');
  const [editingMatch, setEditingMatch] = useState(null);

  const connected = !!supabase;
  const activePlayers = players.filter(p => p.is_active !== false);
  const table = useMemo(() => calculateStandings(players, fixtures), [players, fixtures]);
  const completed = fixtures.filter(f => f.status === 'completed').length;
  const playerMap = Object.fromEntries(players.map(p => [p.id, p]));
  const filteredFixtures = fixtures.filter(f =>
    filterWeek === 'all' || String(f.matchweek) === filterWeek
  );

  async function checkAdmin(currentSession) {
    if (!supabase || !currentSession) {
      setAdmin(false);
      return false;
    }
    const { data, error } = await supabase.rpc('is_admin');
    if (error) {
      setAdmin(false);
      setNotice(`Admin check failed: ${error.message}`);
      return false;
    }
    setAdmin(data === true);
    return data === true;
  }

  async function loadData() {
    if (!supabase) {
      setNotice('Supabase is not connected. Check the Vercel environment variables.');
      return;
    }
    setLoading(true);
    try {
      const [
        { data: seasonData, error: seasonError },
        { data: playerData, error: playerError }
      ] = await Promise.all([
        supabase.from('seasons').select('*').order('created_at', { ascending: false }),
        supabase.from('players').select('*').order('name')
      ]);
      if (seasonError) throw seasonError;
      if (playerError) throw playerError;

      const seasonList = seasonData || [];
      setSeasons(seasonList);
      setPlayers(playerData || []);

      const activeSeason = seasonList.find(s => s.status === 'active') || seasonList[0] || null;
      setSeason(activeSeason);

      if (activeSeason) {
        const { data: fixtureData, error: fixtureError } = await supabase
          .from('fixtures').select('*')
          .eq('season_id', activeSeason.id)
          .order('matchweek');
        if (fixtureError) throw fixtureError;
        setFixtures(fixtureData || []);
      } else {
        setFixtures([]);
      }
      setNotice('Connected to EPL database.');
    } catch (error) {
      setNotice(error.message || 'Unable to load EPL data.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!supabase) {
      setNotice('Supabase is not connected. Check Vercel environment variables.');
      return;
    }

    let mounted = true;
    supabase.auth.getSession().then(async ({ data, error }) => {
      if (error) setNotice(error.message);
      if (!mounted) return;
      setSession(data.session);
      await checkAdmin(data.session);
      await loadData();
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, currentSession) => {
      if (!mounted) return;
      setSession(currentSession);
      // Run the database check after the auth callback returns.
      Promise.resolve().then(() => {
        if (mounted) checkAdmin(currentSession);
      });
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  async function signIn(e) {
    e.preventDefault();
    if (!supabase) return setNotice('Supabase is not connected.');
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return setNotice(error.message);
    setSession(data.session);
    const ok = await checkAdmin(data.session);
    setNotice(ok ? 'Administrator signed in.' : 'This account is not listed as an EPL admin.');
  }

  async function signOut() {
    if (supabase) await supabase.auth.signOut();
    setSession(null);
    setAdmin(false);
    setNotice('Signed out.');
  }

  async function savePlayer(e) {
    e.preventDefault();
    if (!admin) return setNotice('Admin access required.');
    const name = playerName.trim();
    if (!name) return setNotice('Enter a player name.');
    const row = { name, team_name: teamName.trim() || 'Unassigned' };

    try {
      if (editingPlayer) {
        const { data, error } = await supabase
          .from('players').update(row).eq('id', editingPlayer.id).select().single();
        if (error) throw error;
        setPlayers(current => current.map(p => p.id === data.id ? data : p));
        setNotice('Player details updated.');
      } else {
        const { data, error } = await supabase
          .from('players').insert(row).select().single();
        if (error) throw error;
        setPlayers(current => [...current, data]);
        setNotice('Player added.');
      }
      setPlayerName('');
      setTeamName('');
      setEditingPlayer(null);
    } catch (error) {
      setNotice(error.message || 'Could not save player.');
    }
  }

  function startEditPlayer(player) {
    setEditingPlayer(player);
    setPlayerName(player.name || '');
    setTeamName(player.team_name || '');
    setPage('players');
  }

  async function archivePlayer(player) {
    if (!admin) return setNotice('Admin access required.');
    if (!window.confirm(`Archive ${player.name}? Old match records will remain in the database.`)) return;
    const { data, error } = await supabase
      .from('players')
      .update({ is_active: false })
      .eq('id', player.id)
      .select()
      .single();
    if (error) return setNotice(error.message);
    setPlayers(current => current.map(p => p.id === data.id ? data : p));
    setNotice(`${player.name} archived. Historical match records are retained.`);
  }

  async function restorePlayer(player) {
    if (!admin) return setNotice('Admin access required.');
    const { data, error } = await supabase
      .from('players').update({ is_active: true }).eq('id', player.id).select().single();
    if (error) return setNotice(error.message);
    setPlayers(current => current.map(p => p.id === data.id ? data : p));
    setNotice(`${player.name} restored.`);
  }

  async function generateFixtures() {
    if (!admin) return setNotice('Admin access required.');
    if (!season) return setNotice('Create a season first.');
    if (!window.confirm('Generate a new randomized double round-robin schedule? Existing fixtures for this season will be replaced.')) return;

    try {
      const generated = makeFixtures(activePlayers);
      const { error: deleteError } = await supabase
        .from('fixtures').delete().eq('season_id', season.id);
      if (deleteError) throw deleteError;

      const rows = generated.map(f => ({ ...f, season_id: season.id }));
      const { data, error } = await supabase.from('fixtures').insert(rows).select();
      if (error) throw error;
      setFixtures(data || []);
      const weeks = generated.length ? Math.max(...generated.map(f => f.matchweek)) : 0;
      setNotice(`Generated ${generated.length} matches across ${weeks} matchweeks. Every pair meets twice.`);
    } catch (error) {
      setNotice(error.message || 'Could not generate fixtures.');
    }
  }

  async function createSeason(e) {
    e.preventDefault();
    if (!admin) return setNotice('Admin access required.');
    const name = seasonName.trim();
    if (!name) return;
    const { data, error } = await supabase
      .from('seasons').insert({ name, status: 'active' }).select().single();
    if (error) return setNotice(error.message);
    setSeasons(current => [data, ...current]);
    setSeason(data);
    setFixtures([]);
    setSeasonName('');
    setNotice(`Season ${name} created.`);
  }

  async function changeSeason(id) {
    const selected = seasons.find(s => s.id === id);
    if (!selected) return;
    setSeason(selected);
    const { data, error } = await supabase
      .from('fixtures').select('*').eq('season_id', id).order('matchweek');
    if (error) return setNotice(error.message);
    setFixtures(data || []);
  }

  async function saveResult(e) {
    e.preventDefault();
    if (!admin || !editingMatch) return;
    const home = Number(editingMatch.home_score);
    const away = Number(editingMatch.away_score);
    if (!Number.isInteger(home) || !Number.isInteger(away) || home < 0 || away < 0) {
      return setNotice('Enter valid whole-number scores.');
    }
    const patch = {
      home_score: home,
      away_score: away,
      status: 'completed',
      played_at: new Date().toISOString()
    };
    const { data, error } = await supabase
      .from('fixtures').update(patch).eq('id', editingMatch.id).select().single();
    if (error) return setNotice(error.message);
    setFixtures(current => current.map(f => f.id === data.id ? data : f));
    setEditingMatch(null);
    setNotice('Match result saved. Standings updated.');
  }

  const stats = [
    ['Active Players', activePlayers.length, Users],
    ['Total Fixtures', fixtures.length, CalendarDays],
    ['Matches Played', completed, Activity],
    ['Remaining', Math.max(0, fixtures.length - completed), Goal]
  ];

  return <div className="app-shell">
    <aside className={`sidebar ${mobileOpen ? 'open' : ''}`}>
      <div className="brand">
        <div className="brand-mark">EPL</div>
        <div><b>EFOOTBALL</b><strong>PREMIER LEAGUE</strong><small>COMPETE · DOMINATE · CHAMPION</small></div>
        <button className="mobile-close" onClick={() => setMobileOpen(false)}><X size={18}/></button>
      </div>
      <div className="side-label">LEAGUE MENU</div>
      {nav.map(([id, label, Icon]) => (
        <button key={id} className={`nav-item ${page === id ? 'active' : ''}`}
          onClick={() => { setPage(id); setMobileOpen(false); }}>
          <Icon size={18}/>{label}
        </button>
      ))}
      <div className="side-bottom">
        <div className="season-pill"><span className="pulse"/> {season?.name || 'No season'} <ChevronDown size={14}/></div>
        <p>OFFICIAL LEAGUE PLATFORM</p>
      </div>
    </aside>

    <main className="main">
      <header className="topbar">
        <button className="mobile-menu" onClick={() => setMobileOpen(true)}><Menu/></button>
        <div className="breadcrumb">EPL <span>/</span> {page.toUpperCase()}</div>
        <div className="top-actions">
          <span className="connection">{connected ? 'DATABASE CONNECTED' : 'NOT CONNECTED'}</span>
          {admin
            ? <button className="outline-btn" onClick={signOut}><LogOut size={15}/> Sign out</button>
            : <button className="outline-btn" onClick={() => setPage('admin')}><LogIn size={15}/> Admin</button>}
        </div>
      </header>

      <div className="content">
        <div className="welcome">
          <div><div className="eyebrow">OFFICIAL COMPETITION PORTAL</div>
            <h1>{page === 'overview' ? 'League Dashboard' : page.charAt(0).toUpperCase() + page.slice(1)}</h1>
            <p>EFOOTBALL PREMIER LEAGUE <span>•</span> {season?.name || 'No season created'}</p>
          </div>
          <div className="season-select"><label>SEASON</label>
            <select value={season?.id || ''} onChange={e => changeSeason(e.target.value)}>
              {seasons.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
        </div>

        {notice && <div className="notice"><ShieldCheck size={16}/>{notice}</div>}

        {page === 'overview' && <>
          <div className="hero">
            <div><div className="hero-tag"><span className="pulse"/> {season?.status === 'active' ? 'SEASON IN PROGRESS' : 'LEAGUE OVERVIEW'}</div>
              <h2>THE ROAD TO<br/><em>GLORY STARTS HERE.</em></h2>
              <p>Every match matters. Every point counts.</p>
            </div>
            <div className="hero-emblem"><Trophy size={70}/><b>EPL</b></div>
          </div>
          <div className="stats-grid">
            {stats.map(([label, value, Icon]) => <div className="stat-card" key={label}>
              <div className="stat-icon"><Icon size={19}/></div><span>{label}</span><strong>{value}</strong>
            </div>)}
          </div>
          <div className="section-heading"><div><h3>League Standings</h3><p>Current season rankings</p></div>
            <button className="text-btn" onClick={() => setPage('standings')}>Full table →</button>
          </div>
          <Standings rows={table.slice(0, 5)}/>
          <div className="section-heading"><div><h3>Latest Results</h3><p>Recently completed matches</p></div>
            <button className="text-btn" onClick={() => setPage('results')}>All results →</button>
          </div>
          <MatchList fixtures={fixtures.filter(f => f.status === 'completed').slice(-4).reverse()}
            playerMap={playerMap}/>
        </>}

        {page === 'standings' && <>
          <div className="section-heading"><div><h3>Official League Table</h3><p>3 points for a win · 1 for a draw</p></div></div>
          <Standings rows={table}/>
        </>}

        {page === 'players' && <>
          <div className="section-heading"><div><h3>Player Management</h3>
            <p>{activePlayers.length} active players · {players.length - activePlayers.length} archived</p></div></div>
          {admin && <form className="add-form" onSubmit={savePlayer}>
            <input value={playerName} onChange={e => setPlayerName(e.target.value)}
              placeholder="Player name" required/>
            <input value={teamName} onChange={e => setTeamName(e.target.value)}
              placeholder="Team name"/>
            <button className="primary-btn" type="submit">
              {editingPlayer ? <Save size={16}/> : <Plus size={16}/>}
              {editingPlayer ? 'Save changes' : 'Add player'}
            </button>
            {editingPlayer && <button type="button" className="outline-btn" onClick={() => {
              setEditingPlayer(null); setPlayerName(''); setTeamName('');
            }}>Cancel</button>}
          </form>}
          <div className="player-grid">
            {activePlayers.map((p, i) => <div className="player-card" key={p.id}>
              <div className="player-avatar">{(p.name || '?').slice(0, 1).toUpperCase()}</div>
              <div><b>{p.name}</b><span>{p.team_name || 'Unassigned'}</span></div>
              <strong>#{String(i + 1).padStart(2, '0')}</strong>
              {admin && <button className="edit-btn" onClick={() => startEditPlayer(p)}><Pencil size={14}/> Edit</button>}
              {admin && <button className="danger-link" onClick={() => archivePlayer(p)}><Trash2 size={14}/> Archive</button>}
            </div>)}
            {!activePlayers.length && <div className="empty">No active players registered yet.</div>}
          </div>
          {admin && players.some(p => p.is_active === false) && <>
            <div className="section-heading"><div><h3>Archived Players</h3><p>Old match records are retained.</p></div></div>
            <div className="player-grid">
              {players.filter(p => p.is_active === false).map(p => <div className="player-card" key={p.id}>
                <div className="player-avatar">{(p.name || '?').slice(0, 1).toUpperCase()}</div>
                <div><b>{p.name}</b><span>{p.team_name || 'Unassigned'}</span></div>
                <button className="outline-btn" onClick={() => restorePlayer(p)}>Restore</button>
              </div>)}
            </div>
          </>}
        </>}

        {page === 'fixtures' && <>
          <div className="section-heading"><div><h3>Match Schedule</h3>
            <p>Randomized double round-robin · Every pair plays twice</p></div>
            {admin && <button className="primary-btn" onClick={generateFixtures}><RefreshCw size={15}/> Generate random matches</button>}
          </div>
          <div className="filter-row"><label>Matchweek</label>
            <select value={filterWeek} onChange={e => setFilterWeek(e.target.value)}>
              <option value="all">All matchweeks</option>
              {[...new Set(fixtures.map(f => f.matchweek))].sort((a, b) => a - b)
                .map(w => <option key={w} value={w}>Matchweek {w}</option>)}
            </select>
          </div>
          <MatchList fixtures={filteredFixtures} playerMap={playerMap}
            admin={admin} onEdit={setEditingMatch}/>
        </>}

        {page === 'results' && <>
          <div className="section-heading"><div><h3>Match Results</h3><p>Confirmed scores from the league</p></div></div>
          <MatchList fixtures={fixtures.filter(f => f.status === 'completed').slice().reverse()}
            playerMap={playerMap} admin={admin} onEdit={setEditingMatch}/>
        </>}

        {page === 'admin' && <div className="admin-layout">
          <div className="panel">
            <div className="panel-title"><ShieldCheck/><div><h3>Administrator Access</h3><p>Restricted league management</p></div></div>
            {admin
              ? <div className="success-state">You are signed in as an EPL administrator.
                  <button className="outline-btn" onClick={signOut}>Sign out</button>
                </div>
              : <form className="login-form" onSubmit={signIn}>
                  <label>Email address</label>
                  <input type="email" value={email} onChange={e => setEmail(e.target.value)}
                    required placeholder="admin@example.com"/>
                  <label>Password</label>
                  <input type="password" value={password} onChange={e => setPassword(e.target.value)}
                    required placeholder="Your admin password"/>
                  <button className="primary-btn"><LogIn size={16}/> Sign in</button>
                </form>}
          </div>
          {admin && <div className="panel">
            <h3>Season management</h3>
            <form className="add-form" onSubmit={createSeason}>
              <input value={seasonName} onChange={e => setSeasonName(e.target.value)}
                placeholder="New season name" required/>
              <button className="primary-btn"><Plus size={16}/> Create season</button>
            </form>
            <p className="muted">Previous seasons and their fixtures remain stored.</p>
          </div>}
        </div>}
      </div>

      <footer>© {new Date().getFullYear()} EFOOTBALL PREMIER LEAGUE <span>POWERED BY EPL MANAGEMENT</span></footer>
    </main>

    {editingMatch && <div className="modal-backdrop">
      <form className="modal" onSubmit={saveResult}>
        <button type="button" className="modal-close" onClick={() => setEditingMatch(null)}>×</button>
        <div className="eyebrow">ADMIN · MATCH RESULT</div><h2>Update score</h2>
        <p>{playerMap[editingMatch.home_player_id]?.name || 'Archived player'} vs {playerMap[editingMatch.away_player_id]?.name || 'Archived player'}</p>
        <div className="score-inputs">
          <label>Home score<input type="number" min="0" step="1" required
            value={editingMatch.home_score ?? ''}
            onChange={e => setEditingMatch({ ...editingMatch, home_score: e.target.value })}/></label>
          <b>:</b>
          <label>Away score<input type="number" min="0" step="1" required
            value={editingMatch.away_score ?? ''}
            onChange={e => setEditingMatch({ ...editingMatch, away_score: e.target.value })}/></label>
        </div>
        <button className="primary-btn"><Save size={16}/> Save result</button>
      </form>
    </div>}
  </div>;
}

function Standings({ rows }) {
  return <div className="table-wrap"><table><thead><tr>
    <th>#</th><th>PLAYER / TEAM</th><th>P</th><th>W</th><th>D</th><th>L</th>
    <th>GF</th><th>GA</th><th>GD</th><th>PTS</th>
  </tr></thead><tbody>
    {rows.map((p, i) => <tr key={p.id}>
      <td className="rank">{String(i + 1).padStart(2, '0')}</td>
      <td><b>{p.name}</b><small>{p.team_name || 'Unassigned'}</small></td>
      <td>{p.played}</td><td>{p.w}</td><td>{p.d}</td><td>{p.l}</td>
      <td>{p.gf}</td><td>{p.ga}</td>
      <td className={p.gd > 0 ? 'positive' : p.gd < 0 ? 'negative' : ''}>{p.gd > 0 ? '+' : ''}{p.gd}</td>
      <td className="points">{p.pts}</td>
    </tr>)}
  </tbody></table>{!rows.length && <div className="empty">No players registered yet.</div>}</div>;
}

function MatchList({ fixtures, playerMap, admin, onEdit }) {
  if (!fixtures.length) return <div className="empty">No matches to display yet. Add players and generate random matches.</div>;
  return <div className="matches">{fixtures.map(f => <div className="match-card" key={f.id}>
    <div className="match-week">MW {f.matchweek}</div>
    <div className="match-team home"><b>{playerMap[f.home_player_id]?.name || 'Archived player'}</b>
      <small>{playerMap[f.home_player_id]?.team_name || ''}</small></div>
    <div className="match-score">{f.status === 'completed' ? `${f.home_score} - ${f.away_score}` : 'VS'}
      <small className={f.status === 'completed' ? 'done' : 'pending'}>
        {f.status === 'completed' ? 'FULL TIME' : 'SCHEDULED'}
      </small></div>
    <div className="match-team away"><b>{playerMap[f.away_player_id]?.name || 'Archived player'}</b>
      <small>{playerMap[f.away_player_id]?.team_name || ''}</small></div>
    {admin && onEdit && <button className="edit-btn" onClick={() => onEdit(f)}>
      {f.status === 'completed' ? 'Edit score' : 'Enter score'}
    </button>}
  </div>)}</div>;
}
