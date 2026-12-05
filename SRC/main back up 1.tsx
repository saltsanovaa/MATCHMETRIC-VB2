import React, { useMemo, useState } from "react";
import { createRoot } from "react-dom/client";

type Page = "Dashboard" | "Teams" | "Players" | "Matches" | "Live Scouting" | "Player Statistics" | "Team Statistics" | "Match Analysis" | "Reports";

const nav: { label: Page; icon: string }[] = [
  { label: "Dashboard", icon: "▦" }, { label: "Teams", icon: "◈" },
  { label: "Players", icon: "♙" }, { label: "Matches", icon: "▤" },
  { label: "Live Scouting", icon: "◎" }, { label: "Player Statistics", icon: "▥" },
  { label: "Team Statistics", icon: "▧" }, { label: "Match Analysis", icon: "⌁" },
  { label: "Reports", icon: "▱" },
];

function App() {
  const [page, setPage] = useState<Page>("Dashboard");
  const [teamFilter, setTeamFilter] = useState("All Teams");
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");

  const players = [
    { no: 1, name: "Rizky Pratama", team: "ABVI Putra", pos: "Setter", age: 17 },
    { no: 7, name: "Dimas Saputra", team: "ABVI Putra", pos: "Outside Hitter", age: 16 },
    { no: 10, name: "Andi Kurniawan", team: "ABVI Putra", pos: "Middle Blocker", age: 17 },
    { no: 4, name: "Nadia Putri", team: "ABVI Putri", pos: "Libero", age: 16 },
    { no: 8, name: "Salsa Maharani", team: "ABVI Putri", pos: "Outside Hitter", age: 17 },
  ];
  const filteredPlayers = useMemo(() => players.filter(p =>
    (teamFilter === "All Teams" || p.team === teamFilter) &&
    `${p.name} ${p.pos} ${p.team}`.toLowerCase().includes(search.toLowerCase())
  ), [teamFilter, search]);

  const pageTitle = page === "Dashboard" ? "Dashboard Overview" : page;
  const comingSoon = ["Teams", "Matches", "Player Statistics", "Team Statistics", "Match Analysis", "Reports"].includes(page);

  return <div className="app">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark">V</div><div><b>VOLLEY<span>DATA</span></b><small>VOLLEYBALL PERFORMANCE</small></div></div>
      <div className="side-label">WORKSPACE</div>
      <nav>{nav.map(item => <button key={item.label} className={page === item.label ? "nav-item active" : "nav-item"} onClick={() => setPage(item.label)}><span className="nav-icon">{item.icon}</span>{item.label}{item.label === "Live Scouting" && <i className="live-dot"/>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="status"><span/> SYSTEM ONLINE</div><small>VOLLEYDATA · VERSION 0.1</small></div>
    </aside>
    <main className="main">
      <header className="topbar"><div className="crumb">VOLLEYDATA <span>/</span> <b>{page}</b></div><div className="top-right"><span className="date">PERFORMANCE MANAGEMENT</span><div className="avatar">VD</div></div></header>
      <section className="content">
        <div className="heading-row"><div><div className="eyebrow">VOLLEYBALL ANALYTICS PLATFORM</div><h1>{pageTitle}</h1><p className="subheading">{page === "Dashboard" ? "Monitor teams, athletes, and performance in one workspace." : `Manage and review ${page.toLowerCase()} data.`}</p></div><div className="heading-actions"><button className="outline-btn" onClick={() => setNotice("Data VOLLEYDATA v0.1 siap dikelola.")}>↻ Refresh</button><button className="primary-btn" onClick={() => setNotice("Fitur tambah data akan tersedia pada pembaruan berikutnya.")}>＋ Add New</button></div></div>
        {notice && <div className="notice" onClick={() => setNotice("")}>{notice} <b>×</b></div>}
        {page === "Dashboard" && <>
          <div className="stats-grid">
            <Stat label="REGISTERED TEAMS" value="02" change="Putra & Putri" icon="◈"/>
            <Stat label="TOTAL ATHLETES" value="48" change="+6 this month" icon="♙"/>
            <Stat label="MATCHES RECORDED" value="12" change="Across all teams" icon="▤"/>
            <Stat label="SCOUTING SESSIONS" value="08" change="3 this week" icon="◎"/>
          </div>
          <div className="section-grid">
            <div className="panel"><div className="panel-head"><div><h2>Team Overview</h2><p>Registered teams in your workspace</p></div><button className="text-btn" onClick={() => setPage("Teams")}>View all →</button></div>
              <div className="team-row"><div className="team-badge blue">AB</div><div className="team-info"><b>ABVI Putra</b><small>Men's Team · Sidoarjo</small></div><strong>26 <small>ATHLETES</small></strong><span className="tag">ACTIVE</span></div>
              <div className="team-row"><div className="team-badge purple">AB</div><div className="team-info"><b>ABVI Putri</b><small>Women's Team · Sidoarjo</small></div><strong>22 <small>ATHLETES</small></strong><span className="tag">ACTIVE</span></div>
            </div>
            <div className="panel quick-panel"><div className="panel-head"><div><h2>Quick Access</h2><p>Jump into your workflow</p></div></div>
              <button onClick={() => setPage("Live Scouting")} className="quick-link"><span className="quick-icon">◎</span><span><b>Live Scouting</b><small>Record match actions live</small></span><i>→</i></button>
              <button onClick={() => setPage("Players")} className="quick-link"><span className="quick-icon">♙</span><span><b>Player Database</b><small>View athlete profiles</small></span><i>→</i></button>
              <button onClick={() => setPage("Match Analysis")} className="quick-link"><span className="quick-icon">⌁</span><span><b>Match Analysis</b><small>Review team performance</small></span><i>→</i></button>
            </div>
          </div>
          <div className="panel activity"><div className="panel-head"><div><h2>Recent Activity</h2><p>Latest updates from your workspace</p></div><span className="muted">LATEST UPDATES</span></div>
            <div className="activity-row"><span className="activity-icon">♙</span><div><b>Player database initialized</b><small>Initial athlete records are ready to be managed.</small></div><time>Today</time></div>
            <div className="activity-row"><span className="activity-icon">◈</span><div><b>ABVI teams added</b><small>Putra and Putri team workspaces are available.</small></div><time>Today</time></div>
            <div className="activity-row"><span className="activity-icon">◎</span><div><b>VOLLEYDATA workspace created</b><small>Your volleyball analysis workspace is ready.</small></div><time>Today</time></div>
          </div>
        </>}
        {page === "Players" && <div className="panel"><div className="panel-head"><div><h2>Player Database</h2><p>Sample athlete records · replace with your actual data</p></div><span className="count">05 PLAYERS</span></div><div className="filters"><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search player or position..."/><select value={teamFilter} onChange={e => setTeamFilter(e.target.value)}><option>All Teams</option><option>ABVI Putra</option><option>ABVI Putri</option></select></div><div className="table-wrap"><table><thead><tr><th>NO.</th><th>PLAYER NAME</th><th>TEAM</th><th>POSITION</th><th>AGE</th><th>STATUS</th></tr></thead><tbody>{filteredPlayers.map(p => <tr key={p.no}><td>{p.no}</td><td><b>{p.name}</b></td><td>{p.team}</td><td>{p.pos}</td><td>{p.age}</td><td><span className="tag">ACTIVE</span></td></tr>)}</tbody></table></div></div>}
        {page === "Live Scouting" && <div className="scout-placeholder panel"><div className="scout-symbol">◎</div><div className="eyebrow">MATCH WORKSPACE</div><h2>Live Scouting</h2><p>Area pencatatan pertandingan akan dikembangkan di pembaruan berikutnya.</p><button className="primary-btn" onClick={() => setNotice("Live Scouting disiapkan sebagai modul pengembangan berikutnya.")}>Prepare Scouting Session</button></div>}
        {comingSoon && <div className="panel empty-state"><div className="empty-icon">{nav.find(n => n.label === page)?.icon}</div><h2>{page} Workspace</h2><p>Modul ini sudah disiapkan di navigasi VOLLEYDATA. Fungsinya akan ditambahkan bertahap pada versi berikutnya.</p><button className="outline-btn" onClick={() => setPage("Dashboard")}>Back to Dashboard</button></div>}
        <footer>VOLLEYDATA <span>·</span> Volleyball Performance & Analysis System <span className="footer-right">BUILD 0.1.0</span></footer>
      </section>
    </main>
  </div>;
}

function Stat({label, value, change, icon}: {label:string; value:string; change:string; icon:string}) {
  return <div className="stat-card"><div className="stat-top"><span>{label}</span><i>{icon}</i></div><div className="stat-value">{value}</div><div className="stat-change">{change}</div></div>;
}

const css = `
@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Manrope:wght@400;500;600;700;800&display=swap');
:root{font-family:'DM Sans',sans-serif;color:#172033;background:#f5f7fb;font-synthesis:none;text-rendering:optimizeLegibility}*{box-sizing:border-box}body{margin:0;min-width:320px}.app{min-height:100vh;display:flex}.sidebar{width:250px;background:#101a2c;color:#c2ccdc;display:flex;flex-direction:column;padding:27px 17px 20px;position:fixed;inset:0 auto 0 0}.brand{display:flex;align-items:center;gap:11px;padding:0 9px 39px}.brand-mark{width:38px;height:38px;border-radius:11px;background:#2768e8;color:white;display:grid;place-items:center;font:800 22px Manrope;box-shadow:0 5px 16px #1e5bcb55}.brand b{font:800 17px Manrope;letter-spacing:.6px;color:#fff}.brand b span{color:#6da1ff}.brand small{display:block;font-size:8px;letter-spacing:1.2px;color:#7f91ad;margin-top:3px}.side-label,.eyebrow{font-size:9px;font-weight:700;letter-spacing:1.5px;color:#8494ad}.side-label{padding:0 12px 12px}.sidebar nav{display:grid;gap:5px}.nav-item{height:43px;border:0;background:transparent;color:#aab7ca;text-align:left;border-radius:8px;padding:0 12px;display:flex;align-items:center;gap:12px;font:500 12px 'DM Sans';cursor:pointer}.nav-item:hover{background:#1b2a43;color:white}.nav-item.active{background:#245ed0;color:white;box-shadow:0 5px 14px #0a122455}.nav-icon{font-size:17px;width:19px;text-align:center}.live-dot{width:6px;height:6px;border-radius:50%;background:#36d69a;margin-left:auto}.sidebar-bottom{margin-top:auto;padding:14px 10px 0;border-top:1px solid #26344a}.status{font-size:9px;letter-spacing:1px;color:#91a3bc;margin-bottom:9px}.status span{display:inline-block;width:6px;height:6px;background:#34d399;border-radius:50%;margin-right:7px}.sidebar-bottom small{font-size:8px;letter-spacing:.8px;color:#657791}.main{margin-left:250px;width:calc(100% - 250px)}.topbar{height:66px;background:#fff;border-bottom:1px solid #e9edf4;display:flex;align-items:center;justify-content:space-between;padding:0 38px}.crumb{font-size:11px;color:#8995a8;letter-spacing:.5px}.crumb span{padding:0 10px;color:#c5ccd7}.crumb b{color:#344056;font-weight:600}.top-right{display:flex;align-items:center;gap:18px}.date{font-size:9px;color:#8a96a8;letter-spacing:1px}.avatar{width:31px;height:31px;border-radius:50%;background:#eaf1ff;color:#2768df;display:grid;place-items:center;font-size:10px;font-weight:700}.content{max-width:1450px;margin:auto;padding:36px 39px 22px}.heading-row{display:flex;align-items:flex-end;justify-content:space-between;margin-bottom:26px}.eyebrow{color:#477be0;margin-bottom:8px}h1,h2,p{margin-top:0}h1{font:800 27px Manrope;margin-bottom:6px;letter-spacing:-.8px;color:#17243a}.subheading{font-size:12px;color:#8792a4;margin:0}.heading-actions{display:flex;gap:9px}.primary-btn,.outline-btn{border-radius:7px;padding:10px 14px;font:600 11px 'DM Sans';cursor:pointer}.primary-btn{border:1px solid #2865dc;background:#2865dc;color:#fff;box-shadow:0 4px 10px #2865dc25}.primary-btn:hover{background:#1d55c2}.outline-btn{border:1px solid #dce3ed;background:#fff;color:#536176}.stats-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:15px;margin-bottom:18px}.stat-card,.panel{background:white;border:1px solid #e9edf3;border-radius:10px;box-shadow:0 2px 8px #172b4d05}.stat-card{padding:18px 19px}.stat-top{display:flex;justify-content:space-between;align-items:center;color:#8792a3;font-size:9px;font-weight:700;letter-spacing:.8px}.stat-top i{font-style:normal;width:30px;height:30px;background:#edf3ff;color:#3974e5;border-radius:8px;display:grid;place-items:center;font-size:16px}.stat-value{font:800 27px Manrope;color:#1a2940;margin:11px 0 2px}.stat-change{font-size:10px;color:#8c98aa}.section-grid{display:grid;grid-template-columns:1.25fr 1fr;gap:16px;margin-bottom:17px}.panel{padding:20px}.panel-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:17px}.panel-head h2{font:700 14px Manrope;color:#1d2a40;margin:0 0 4px}.panel-head p{font-size:10px;color:#929cad;margin:0}.text-btn{border:0;background:none;color:#3973df;font:600 10px 'DM Sans';cursor:pointer}.team-row{display:flex;align-items:center;padding:13px 0;border-top:1px solid #f0f2f6;gap:12px}.team-badge{width:37px;height:37px;border-radius:9px;display:grid;place-items:center;font-weight:700;font-size:11px}.blue{background:#eaf1ff;color:#3470dc}.purple{background:#f1edff;color:#8162d6}.team-info{flex:1}.team-info b{display:block;font-size:11px;color:#27344a}.team-info small{display:block;color:#9aa4b3;font-size:9px;margin-top:3px}.team-row strong{font:700 14px Manrope;color:#29364b;text-align:right}.team-row strong small{display:block;font:600 7px 'DM Sans';color:#9aa4b3;letter-spacing:.7px}.tag{font-size:8px;font-weight:700;letter-spacing:.5px;color:#16966a;background:#e8f8f1;padding:5px 7px;border-radius:4px}.quick-panel{padding-bottom:10px}.quick-link{width:100%;display:flex;align-items:center;gap:11px;padding:10px 0;border:0;border-top:1px solid #f0f2f6;background:white;text-align:left;cursor:pointer}.quick-icon{width:32px;height:32px;background:#eff4ff;color:#3973df;border-radius:8px;display:grid;place-items:center;font-size:16px}.quick-link span:nth-child(2){flex:1}.quick-link b{display:block;font-size:10px;color:#344056}.quick-link small{display:block;font-size:9px;color:#98a2b1;margin-top:3px}.quick-link i{font-style:normal;color:#8b9ab0}.activity{margin-bottom:15px}.muted,.count{font-size:8px;color:#9aa5b5;letter-spacing:.9px;font-weight:700}.activity-row{display:flex;align-items:center;gap:11px;padding:11px 0;border-top:1px solid #f0f2f6}.activity-icon{width:30px;height:30px;display:grid;place-items:center;background:#f0f4fb;border-radius:8px;color:#5478b9}.activity-row div{flex:1}.activity-row b{display:block;font-size:10px;color:#344056}.activity-row small{display:block;font-size:9px;color:#98a2b1;margin-top:3px}.activity-row time{font-size:9px;color:#a2abba}.notice{background:#edf5ff;border:1px solid #d8e7ff;color:#3567b7;padding:10px 13px;border-radius:7px;font-size:11px;margin:-10px 0 17px;cursor:pointer}.notice b{float:right}.filters{display:flex;gap:9px;margin:5px 0 15px}.filters input,.filters select{height:35px;border:1px solid #e1e6ef;border-radius:6px;padding:0 11px;font:11px 'DM Sans';color:#536176;background:white}.filters input{width:260px}.table-wrap{overflow:auto}table{width:100%;border-collapse:collapse;text-align:left}th{font-size:8px;letter-spacing:.8px;color:#98a3b2;background:#f8f9fc;padding:12px}td{font-size:10px;color:#647187;padding:13px 12px;border-bottom:1px solid #f0f2f6}td b{color:#29364b}.scout-placeholder,.empty-state{text-align:center;padding:65px 20px}.scout-symbol,.empty-icon{font-size:34px;color:#3973df;margin-bottom:13px}.scout-placeholder h2,.empty-state h2{font:800 19px Manrope;margin:7px 0}.scout-placeholder p,.empty-state p{font-size:11px;color:#8995a6;margin:0 auto 20px;max-width:440px;line-height:1.7}.empty-state{margin-top:5px}footer{font-size:9px;color:#9aa4b3;padding:15px 2px;border-top:1px solid #e8edf3;margin-top:24px}footer span{padding:0 4px}.footer-right{float:right;letter-spacing:1px;font-size:8px}@media(max-width:1000px){.sidebar{width:210px}.main{margin-left:210px;width:calc(100% - 210px)}.stats-grid{grid-template-columns:repeat(2,1fr)}.section-grid{grid-template-columns:1fr}.content{padding:28px 22px}}@media(max-width:650px){.sidebar{width:60px;padding:18px 8px}.brand{padding:0 3px 30px}.brand>div:last-child,.side-label,.nav-item:not(.active){font-size:0}.brand-mark{width:38px;flex:none}.nav-item{font-size:0;padding:0;justify-content:center}.nav-icon{font-size:17px}.nav-item.active{font-size:0}.sidebar-bottom{display:none}.main{margin-left:60px;width:calc(100% - 60px)}.topbar{padding:0 15px}.date{display:none}.content{padding:25px 14px}.heading-row{align-items:flex-start;gap:15px;flex-direction:column}.stats-grid{gap:9px}.stat-card{padding:13px}.stat-value{font-size:23px}.filters{flex-direction:column}.filters input{width:100%}}
`;

const style = document.createElement("style");
style.textContent = css;
document.head.appendChild(style);

createRoot(document.getElementById("root")!).render(<React.StrictMode><App /></React.StrictMode>);
