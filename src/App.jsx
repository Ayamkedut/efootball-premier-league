import React, { useEffect, useMemo, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { Trophy, LayoutDashboard, TableProperties, CalendarDays, Goal, Users, Settings, LogIn, LogOut, Plus, RefreshCw, Save, ShieldCheck, Menu, X, ChevronDown, Medal, Activity } from 'lucide-react';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = url && key ? createClient(url, key) : null;

const demo = {
  season: { id: 'demo-season', name: 'Season 01', status: 'active' },
  players: [
    { id:'p1', name:'Player One', team_name:'FC Nova' },
    { id:'p2', name:'Player Two', team_name:'Blue Wolves' },
    { id:'p3', name:'Player Three', team_name:'Apex United' },
    { id:'p4', name:'Player Four', team_name:'Phantom FC' }
  ],
  fixtures: [
    { id:'f1', matchweek:1, home_player_id:'p1', away_player_id:'p2', status:'completed', home_score:2, away_score:1 },
    { id:'f2', matchweek:1, home_player_id:'p3', away_player_id:'p4', status:'scheduled' },
    { id:'f3', matchweek:2, home_player_id:'p2', away_player_id:'p3', status:'scheduled' },
    { id:'f4', matchweek:2, home_player_id:'p4', away_player_id:'p1', status:'scheduled' }
  ]
};

function makeFixtures(players) {
  if (players.length < 2) throw new Error('Add at least 2 players before generating fixtures.');
  const ids = players.map(p => p.id);
  const list = [...ids];
  if (list.length % 2) list.push(null);
  const n = list.length, rounds = n - 1, half = n / 2;
  const firstLeg = [];
  for (let r = 0; r < rounds; r++) {
    const games = [];
    for (let i = 0; i < half; i++) {
      const a = list[i], b = list[n - 1 - i];
      if (a && b) {
        const flip = (r + i) % 2 === 1;
        games.push(flip ? [b,a] : [a,b]);
      }
    }
    firstLeg.push(games);
    const fixed = list[0], rotating = list.slice(1);
    rotating.unshift(rotating.pop());
    list.splice(0, list.length, fixed, ...rotating);
  }
  const roundsShuffled = [...firstLeg].sort(() => Math.random() - 0.5);
  const result = [];
  let week = 1;
  for (const games of roundsShuffled) {
    const shuffledGames = [...games].sort(() => Math.random() - 0.5);
    for (const [home, away] of shuffledGames) result.push({matchweek:week, home_player_id:home, away_player_id:away, status:'scheduled'});
    week++;
  }
  const secondLeg = roundsShuffled.map(games => games.map(([h,a]) => [a,h])).sort(() => Math.random() - 0.5);
  for (const games of secondLeg) {
    for (const [home, away] of [...games].sort(() => Math.random() - 0.5)) result.push({matchweek:week, home_player_id:home, away_player_id:away, status:'scheduled'});
    week++;
  }
  return result;
}

function standings(players, fixtures) {
  const rows = players.map(p => ({...p, played:0,w:0,d:0,l:0,gf:0,ga:0,gd:0,pts:0}));
  const byId = Object.fromEntries(rows.map(p => [p.id,p]));
  fixtures.filter(f => f.status === 'completed' && Number.isFinite(+f.home_score) && Number.isFinite(+f.away_score)).forEach(f => {
    const h = byId[f.home_player_id], a = byId[f.away_player_id]; if (!h || !a) return;
    const hs = Number(f.home_score), as = Number(f.away_score);
    h.played++; a.played++; h.gf += hs; h.ga += as; a.gf += as; a.ga += hs;
    if (hs > as) { h.w++; h.pts += 3; a.l++; }
    else if (hs < as) { a.w++; a.pts += 3; h.l++; }
    else { h.d++; a.d++; h.pts++; a.pts++; }
  });
  rows.forEach(p => p.gd = p.gf - p.ga);
  return rows.sort((a,b) => b.pts-a.pts || b.gd-a.gd || b.gf-a.gf || a.name.localeCompare(b.name));
}

const nav = [
  ['overview','Overview',LayoutDashboard],['standings','Standings',TableProperties],
  ['fixtures','Fixtures',CalendarDays],['results','Results',Goal],['players','Players',Users]
];

export default function App() {
  const [page,setPage] = useState('overview');
  const [players,setPlayers] = useState(demo.players);
  const [fixtures,setFixtures] = useState(demo.fixtures);
  const [season,setSeason] = useState(demo.season);
  const [seasons,setSeasons] = useState([demo.season]);
  const [leagueName,setLeagueName] = useState('EFOOTBALL PREMIER LEAGUE');
  const [session,setSession] = useState(null);
  const [admin,setAdmin] = useState(false);
  const [email,setEmail] = useState('');
  const [password,setPassword] = useState('');
  const [recoveryMode,setRecoveryMode] = useState(false);
  const [newPassword,setNewPassword] = useState('');
  const [confirmPassword,setConfirmPassword] = useState('');
  const [notice,setNotice] = useState('Preview mode — connect Supabase to enable persistent public and admin data.');
  const [loading,setLoading] = useState(false);
  const [mobileOpen,setMobileOpen] = useState(false);
  const [newPlayer,setNewPlayer] = useState('');
  const [newTeam,setNewTeam] = useState('');
  const [filterWeek,setFilterWeek] = useState('all');
  const [editing,setEditing] = useState(null);
  const [seasonName,setSeasonName] = useState('');

  const connected = !!supabase;
  const table = useMemo(() => standings(players,fixtures),[players,fixtures]);
  const total = players.length * Math.max(0,players.length-1);
  const completed = fixtures.filter(f => f.status === 'completed').length;
  const upcoming = fixtures.filter(f => f.status !== 'completed');
  const playerMap = Object.fromEntries(players.map(p => [p.id,p]));
  const matchLabel = f => `${playerMap[f.home_player_id]?.name || 'Unknown'} vs ${playerMap[f.away_player_id]?.name || 'Unknown'}`;

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({data}) => { setSession(data.session); setAdmin(!!data.session); });
    const {data:{subscription}} = supabase.auth.onAuthStateChange((event,s) => {
      setSession(s); setAdmin(!!s);
      if (event === 'PASSWORD_RECOVERY') { setRecoveryMode(true); setPage('admin'); setNotice('Choose a new password for your EPL administrator account.'); }
    });
    loadData();
    return () => subscription.unsubscribe();
  },[]);

  async function loadData() {
    if (!supabase) return;
    setLoading(true);
    try {
      const [{data:sData,error:sErr},{data:pData,error:pErr}] = await Promise.all([
        supabase.from('seasons').select('*').order('created_at',{ascending:false}),
        supabase.from('players').select('*').order('name')
      ]);
      if (sErr) throw sErr; if (pErr) throw pErr;
      if (sData?.length) {
        setSeasons(sData); const active = sData.find(s=>s.status==='active') || sData[0]; setSeason(active);
        const {data:fData,error:fErr} = await supabase.from('fixtures').select('*').eq('season_id',active.id).order('matchweek');
        if (fErr) throw fErr; setFixtures(fData || []);
      }
      setPlayers(pData || []);
      setNotice('Connected to league database.');
    } catch(e) { setNotice(e.message); }
    finally { setLoading(false); }
  }

  async function signIn(e) {
    e.preventDefault(); if (!supabase) return setNotice('Connect Supabase first using the setup guide.');
    const {error} = await supabase.auth.signInWithPassword({email,password});
    setNotice(error ? error.message : 'Admin signed in.');
  }
  async function sendPasswordReset(e) {
    e.preventDefault();
    if (!supabase) return setNotice('Connect Supabase first.');
    if (!email.trim()) return setNotice('Enter your admin email address first.');
    const {error} = await supabase.auth.resetPasswordForEmail(email.trim(), {redirectTo: window.location.origin});
    setNotice(error ? error.message : 'Password reset email sent. Open the newest email to continue.');
  }
  async function saveNewPassword(e) {
    e.preventDefault();
    if (newPassword.length < 8) return setNotice('Use a password with at least 8 characters.');
    if (newPassword !== confirmPassword) return setNotice('The passwords do not match.');
    const {error} = await supabase.auth.updateUser({password:newPassword});
    if (error) return setNotice(error.message);
    setRecoveryMode(false); setNewPassword(''); setConfirmPassword(''); setPassword('');
    setNotice('Password updated successfully. You can now use your new password to sign in.');
    await supabase.auth.signOut(); setAdmin(false); setSession(null);
  }
  async function signOut() { if (supabase) await supabase.auth.signOut(); setAdmin(false); setSession(null); setRecoveryMode(false); }

  async function addPlayer(e) {
    e.preventDefault(); if (!newPlayer.trim()) return;
    const row = {name:newPlayer.trim(),team_name:newTeam.trim() || 'Unassigned'};
    if (connected) {
      const {data,error} = await supabase.from('players').insert(row).select().single();
      if (error) return setNotice(error.message); setPlayers(v=>[...v,data]);
    } else setPlayers(v=>[...v,{...row,id:crypto.randomUUID()}]);
    setNewPlayer(''); setNewTeam(''); setNotice('Player added.');
  }
  async function removePlayer(p) {
    if (!confirm(`Remove ${p.name}? This player may have existing fixtures.`)) return;
    if (connected) { const {error}=await supabase.from('players').delete().eq('id',p.id); if(error) return setNotice(error.message); }
    setPlayers(v=>v.filter(x=>x.id!==p.id)); setFixtures(v=>v.filter(x=>x.home_player_id!==p.id && x.away_player_id!==p.id));
  }
  async function generate() {
    if (!admin && connected) return setNotice('Admin access required.');
    if (!confirm('Generate a new randomized double round-robin schedule? Existing fixtures for this season will be replaced.')) return;
    try {
      const generated = makeFixtures(players);
      if (connected) {
        const {error:delErr}=await supabase.from('fixtures').delete().eq('season_id',season.id);
        if(delErr) throw delErr;
        const rows=generated.map(f=>({...f,season_id:season.id}));
        const {data,error}=await supabase.from('fixtures').insert(rows).select();
        if(error) throw error; setFixtures(data || []);
      } else setFixtures(generated.map(f=>({...f,id:crypto.randomUUID()})));
      setNotice(`Generated ${generated.length} fixtures across ${Math.max(...generated.map(f=>f.matchweek))} matchweeks.`);
    } catch(e) { setNotice(e.message); }
  }
  async function saveResult(e) {
    e.preventDefault(); const f=editing; if (!f) return;
    const hs=Number(f.home_score), as=Number(f.away_score);
    if (!Number.isInteger(hs)||!Number.isInteger(as)||hs<0||as<0) return setNotice('Enter valid non-negative whole-number scores.');
    const patch={home_score:hs,away_score:as,status:'completed',played_at:new Date().toISOString()};
    if (connected) {
      const {data,error}=await supabase.from('fixtures').update(patch).eq('id',f.id).select().single();
      if(error) return setNotice(error.message); setFixtures(v=>v.map(x=>x.id===f.id?data:x));
    } else setFixtures(v=>v.map(x=>x.id===f.id?{...x,...patch}:x));
    setEditing(null); setNotice('Match result saved and standings updated.');
  }
  async function createSeason(e) {
    e.preventDefault(); const name=seasonName.trim(); if(!name) return;
    if (connected) {
      const {data,error}=await supabase.from('seasons').insert({name,status:'active'}).select().single();
      if(error) return setNotice(error.message); setSeasons(v=>[data,...v]); setSeason(data); setFixtures([]);
    } else { const s={id:crypto.randomUUID(),name,status:'active'}; setSeasons(v=>[s,...v]); setSeason(s); setFixtures([]); }
    setSeasonName(''); setNotice(`Created ${name}. Add/select players and generate fixtures.`);
  }
  async function switchSeason(id) {
    const s=seasons.find(x=>x.id===id); if(!s) return; setSeason(s);
    if(connected) { const {data,error}=await supabase.from('fixtures').select('*').eq('season_id',id).order('matchweek'); if(error) return setNotice(error.message); setFixtures(data||[]); }
    else setFixtures([]);
  }

  const stats = [
    ['Registered Players',players.length,Users],['Total Fixtures',total,CalendarDays],
    ['Matches Played',completed,Activity],['Remaining',Math.max(0,total-completed),Goal]
  ];
  const filtered = fixtures.filter(f => filterWeek==='all' || String(f.matchweek)===filterWeek);
  const isAdmin = !connected || admin;

  return <div className="app-shell">
    <aside className={`sidebar ${mobileOpen?'open':''}`}>
      <div className="brand"><div className="brand-mark">EPL</div><div><b>EFOOTBALL</b><strong>PREMIER LEAGUE</strong><small>COMPETE · DOMINATE · CHAMPION</small></div><button className="mobile-close" onClick={()=>setMobileOpen(false)}><X size={18}/></button></div>
      <div className="side-label">LEAGUE MENU</div>
      {nav.map(([id,label,Icon])=><button key={id} className={`nav-item ${page===id?'active':''}`} onClick={()=>{setPage(id);setMobileOpen(false)}}><Icon size={18}/>{label}</button>)}
      <div className="side-bottom"><div className="season-pill"><span className="pulse"/> {season?.name || 'No season'} <ChevronDown size={14}/></div><p>OFFICIAL LEAGUE PLATFORM</p></div>
    </aside>
    <main className="main">
      <header className="topbar"><button className="mobile-menu" onClick={()=>setMobileOpen(true)}><Menu/></button><div className="breadcrumb">EPL <span>/</span> {page.toUpperCase()}</div><div className="top-actions"><span className="connection">{connected?'DATABASE CONNECTED':'PREVIEW MODE'}</span>{admin?<button className="outline-btn" onClick={signOut}><LogOut size={15}/> Sign out</button>:<button className="outline-btn" onClick={()=>setPage('admin')}><LogIn size={15}/> Admin</button>}</div></header>
      <div className="content">
        <div className="welcome"><div><div className="eyebrow">OFFICIAL COMPETITION PORTAL</div><h1>{page==='overview'?'League Dashboard':page.charAt(0).toUpperCase()+page.slice(1)}</h1><p>{leagueName} <span>•</span> {season?.name || 'Season not created'}</p></div><div className="season-select"><label>SEASON</label><select value={season?.id||''} onChange={e=>switchSeason(e.target.value)}>{seasons.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></div></div>
        {notice && <div className="notice"><ShieldCheck size={16}/>{notice}</div>}
        {page==='overview' && <>
          <div className="hero"><div><div className="hero-tag"><span className="pulse"/> {season?.status==='active'?'SEASON IN PROGRESS':'LEAGUE OVERVIEW'}</div><h2>THE ROAD TO<br/><em>GLORY STARTS HERE.</em></h2><p>Every match matters. Every point counts.</p></div><div className="hero-emblem"><Trophy size={70}/><b>EPL</b></div></div>
          <div className="stats-grid">{stats.map(([label,value,Icon])=><div className="stat-card" key={label}><div className="stat-icon"><Icon size={19}/></div><span>{label}</span><strong>{value}</strong></div>)}</div>
          <div className="section-heading"><div><h3>League Standings</h3><p>Current season rankings</p></div><button className="text-btn" onClick={()=>setPage('standings')}>Full table →</button></div>
          <Standings rows={table.slice(0,5)}/>
          <div className="section-heading"><div><h3>Latest Results</h3><p>Recently completed matches</p></div><button className="text-btn" onClick={()=>setPage('results')}>All results →</button></div>
          <MatchList fixtures={fixtures.filter(f=>f.status==='completed').slice(-4).reverse()} playerMap={playerMap}/>
        </>}
        {page==='standings' && <><div className="section-heading"><div><h3>Official League Table</h3><p>3 points for a win · 1 for a draw</p></div></div><Standings rows={table}/></>}
        {page==='fixtures' && <><div className="section-heading"><div><h3>Match Schedule</h3><p>Randomized double round-robin fixtures</p></div>{admin&&<button className="primary-btn" onClick={generate}><RefreshCw size={15}/> Generate fixtures</button>}</div><div className="filter-row"><label>Matchweek</label><select value={filterWeek} onChange={e=>setFilterWeek(e.target.value)}><option value="all">All matchweeks</option>{[...new Set(fixtures.map(f=>f.matchweek))].sort((a,b)=>a-b).map(w=><option key={w} value={w}>Matchweek {w}</option>)}</select></div><MatchList fixtures={filtered} playerMap={playerMap} admin={admin} onEdit={setEditing}/></>}
        {page==='results' && <><div className="section-heading"><div><h3>Match Results</h3><p>Confirmed scores from the league</p></div></div><MatchList fixtures={fixtures.filter(f=>f.status==='completed').slice().reverse()} playerMap={playerMap}/></>}
        {page==='players' && <><div className="section-heading"><div><h3>Registered Players</h3><p>{players.length} competitors in the league</p></div></div>{admin&&<form className="add-form" onSubmit={addPlayer}><input value={newPlayer} onChange={e=>setNewPlayer(e.target.value)} placeholder="Player name" required/><input value={newTeam} onChange={e=>setNewTeam(e.target.value)} placeholder="Team name"/><button className="primary-btn"><Plus size={16}/> Add player</button></form>}<div className="player-grid">{players.map((p,i)=><div className="player-card" key={p.id}><div className="player-avatar">{p.name.slice(0,1).toUpperCase()}</div><div><b>{p.name}</b><span>{p.team_name||'Unassigned'}</span></div><strong>#{String(i+1).padStart(2,'0')}</strong>{admin&&<button className="danger-link" onClick={()=>removePlayer(p)}>Remove</button>}</div>)}</div></>}
        {page==='admin' && <div className="admin-layout"><div className="panel"><div className="panel-title"><ShieldCheck/><div><h3>{recoveryMode?'Set a new password':'Administrator Access'}</h3><p>{recoveryMode?'Update your administrator password':'Restricted league management'}</p></div></div>{recoveryMode?<form className="login-form" onSubmit={saveNewPassword}><label>New password</label><input type="password" autoComplete="new-password" value={newPassword} onChange={e=>setNewPassword(e.target.value)} minLength={8} required placeholder="At least 8 characters"/><label>Confirm new password</label><input type="password" autoComplete="new-password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} minLength={8} required placeholder="Enter it again"/><button className="primary-btn"><Save size={16}/> Update password</button></form>:admin?<div className="success-state">You are signed in as an administrator.<button className="outline-btn" onClick={signOut}>Sign out</button></div>:<><form className="login-form" onSubmit={signIn}><label>Email address</label><input type="email" value={email} onChange={e=>setEmail(e.target.value)} required placeholder="admin@example.com"/><label>Password</label><input type="password" value={password} onChange={e=>setPassword(e.target.value)} required placeholder="Your admin password"/><button className="primary-btn"><LogIn size={16}/> Sign in</button>{!connected&&<small>Supabase setup is required to activate secure admin login.</small>}</form><form className="login-form" onSubmit={sendPasswordReset}><button type="submit" className="text-btn">Forgot password? Reset your password here</button></form></>}</div>
          {admin&&<><div className="panel"><h3>Season management</h3><form className="add-form" onSubmit={createSeason}><input value={seasonName} onChange={e=>setSeasonName(e.target.value)} placeholder="New season name" required/><button className="primary-btn"><Plus size={16}/> Create season</button></form><p className="muted">Previous season records remain stored when you create a new season.</p></div><div className="panel"><h3>League settings</h3><label>League name</label><input value={leagueName} onChange={e=>setLeagueName(e.target.value)}/><p className="muted">Persistent league settings can be added to the database in the next setup step.</p></div></>}
        </div>}
      </div>
      <footer>© {new Date().getFullYear()} EFOOTBALL PREMIER LEAGUE <span>POWERED BY EPL MANAGEMENT</span></footer>
    </main>
    {editing&&<div className="modal-backdrop"><form className="modal" onSubmit={saveResult}><button type="button" className="modal-close" onClick={()=>setEditing(null)}>×</button><div className="eyebrow">ADMIN · MATCH RESULT</div><h2>Update score</h2><p>{matchLabel(editing)}</p><div className="score-inputs"><label>Home score<input type="number" min="0" step="1" value={editing.home_score??''} onChange={e=>setEditing({...editing,home_score:e.target.value})} required/></label><b>:</b><label>Away score<input type="number" min="0" step="1" value={editing.away_score??''} onChange={e=>setEditing({...editing,away_score:e.target.value})} required/></label></div><button className="primary-btn"><Save size={16}/> Save result</button></form></div>}
  </div>;
}

function Standings({rows}) {
  return <div className="table-wrap"><table><thead><tr><th>#</th><th>PLAYER / TEAM</th><th>P</th><th>W</th><th>D</th><th>L</th><th>GF</th><th>GA</th><th>GD</th><th>PTS</th></tr></thead><tbody>{rows.map((p,i)=><tr key={p.id}><td className="rank">{String(i+1).padStart(2,'0')}</td><td><b>{p.name}</b><small>{p.team_name||'Unassigned'}</small></td><td>{p.played}</td><td>{p.w}</td><td>{p.d}</td><td>{p.l}</td><td>{p.gf}</td><td>{p.ga}</td><td className={p.gd>0?'positive':p.gd<0?'negative':''}>{p.gd>0?'+':''}{p.gd}</td><td className="points">{p.pts}</td></tr>)}</tbody></table>{!rows.length&&<div className="empty">No players registered yet.</div>}</div>;
}
function MatchList({fixtures,playerMap,admin,onEdit}) {
  if (!fixtures.length) return <div className="empty">No matches to display yet. Add players and generate fixtures.</div>;
  return <div className="matches">{fixtures.map(f=><div className="match-card" key={f.id}><div className="match-week">MW {f.matchweek}</div><div className="match-team home"><b>{playerMap[f.home_player_id]?.name||'Unknown'}</b><small>{playerMap[f.home_player_id]?.team_name||''}</small></div><div className="match-score">{f.status==='completed'?`${f.home_score} - ${f.away_score}`:'VS'}<small className={f.status==='completed'?'done':'pending'}>{f.status==='completed'?'FULL TIME':'SCHEDULED'}</small></div><div className="match-team away"><b>{playerMap[f.away_player_id]?.name||'Unknown'}</b><small>{playerMap[f.away_player_id]?.team_name||''}</small></div>{admin&&onEdit&&<button className="edit-btn" onClick={()=>onEdit(f)}>{f.status==='completed'?'Edit':'Enter score'}</button>}</div>)}</div>;
}
