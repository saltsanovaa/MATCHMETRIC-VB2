import React, { useEffect, useMemo, useState } from "react";
/* VOLLEYDATA v1.27.32 — streamlined dashboard overview and removed redundant helper copy. */
import { createRoot } from "react-dom/client";

type Page = "Dashboard" | "Tim & Atlet" | "Live Scouting" | "Video Analysis" | "Statistik" | "Analisis Rotasi & Posisi" | "Heatmap Lapangan" | "Reports";
type Player = { id:number; no:number; name:string; team:string; pos:string; rosterRole?:"Inti"|"Libero"|"Cadangan"; age:number; height:number; weight:number; dominant:string; status:string; matches:number; attack:number; ace:number; block:number; dig:number; assist:number; errors:number };
type TeamPlayerDraft = { team:string; no:number; name:string; pos:string; role?:"Inti"|"Libero"|"Cadangan"; added?:boolean };

/* MATCHMETRIC VB 2 update marker: clear temporary match/scouting inputs once per app version,
   while preserving the saved roster, team list, and match identity. */
const NV_APP_VERSION = "1.27.60";
const nvUpdateNotice = (() => {
  try {
    const previousVersion = localStorage.getItem("nv-analytics-app-version");
    if (previousVersion === NV_APP_VERSION) return false;
    const hasExistingData = !!(previousVersion || localStorage.getItem("volleydata-team-rows") || localStorage.getItem("volleydata-players") || localStorage.getItem("nv-analytics-match-name") || sessionStorage.length);
    sessionStorage.clear();
    [
      "volleydata-home-score", "volleydata-away-score", "volleydata-current-set",
      "volleydata-sets-won", "volleydata-completed-sets", "volleydata-match-finished",
      "volleydata-set-opening-server", "volleydata-serving-side", "volleydata-scout-events",
      "volleydata-video-lineups", "volleydata-video-home-team", "volleydata-video-away-team"
    ].forEach(key => localStorage.removeItem(key));
    localStorage.setItem("nv-analytics-app-version", NV_APP_VERSION);
    return hasExistingData;
  } catch { return false; }
})();

const nav: { label: Page; icon: string }[] = [
  { label: "Dashboard", icon: "dashboard" }, { label: "Tim & Atlet", icon: "team" },
  { label: "Live Scouting", icon: "live" }, { label: "Video Analysis", icon: "video" },
  { label: "Statistik", icon: "stats" },
  { label: "Analisis Rotasi & Posisi", icon: "rotation" },
  { label: "Heatmap Lapangan", icon: "heatmap" },
  { label: "Reports", icon: "report" },
];

function NavIcon({ name }: { name: string }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  const paths: Record<string, React.ReactNode> = {
    dashboard: <><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.3"/><rect x="14" y="11" width="7" height="10" rx="1.5"/><rect x="3" y="13" width="7" height="8" rx="1.5"/></>,
    team: <><circle cx="9" cy="8" r="3"/><path d="M3.5 20v-1.4A4.6 4.6 0 0 1 8.1 14h1.8a4.6 4.6 0 0 1 4.6 4.6V20"/><path d="M16 5.3a3 3 0 0 1 0 5.8M17 14.2a4.5 4.5 0 0 1 3.5 4.4V20"/></>,
    live: <><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4.2V3h6v1.2M8.5 10h7M8.5 14h5"/><circle cx="18.5" cy="17.5" r="3.5" fill="currentColor" stroke="none"/></>,
    video: <><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3z" fill="currentColor" stroke="none"/><path d="M7 22h10"/></>,
    stats: <><path d="M4 20V11h4v9M10 20V5h4v15M16 20v-7h4v7"/><path d="M3 21h18"/></>,
    rotation: <><circle cx="12" cy="4.5" r="2"/><circle cx="19" cy="12" r="2"/><circle cx="12" cy="19.5" r="2"/><circle cx="5" cy="12" r="2"/><path d="M14 5.5a7 7 0 0 1 4 4M18 14a7 7 0 0 1-4 4M10 18a7 7 0 0 1-4-4M6 10a7 7 0 0 1 4-4"/></>,
    heatmap: <><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M12 3v18M3 12h18"/><circle cx="7.5" cy="7.5" r="2" fill="currentColor" stroke="none"/><circle cx="16.5" cy="15.5" r="2.5" fill="currentColor" stroke="none"/></>,
    report: <><path d="M6 3h9l4 4v14H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M14.5 3v5H19M8 16l3-3 2 2 3-4M8 18h8"/></>,
  };
  return <svg className="nav-svg" viewBox="0 0 24 24" aria-hidden="true" {...common}>{paths[name] || paths.dashboard}</svg>;
}

function resolveAnalysisVideoUrl(raw: string): { kind: "embed" | "invalid"; url: string } {
  const value = raw.trim();
  if (!value) return { kind: "invalid", url: "" };
  try {
    const parsed = new URL(value);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    let id = "";
    if (host === "youtu.be") id = parsed.pathname.split("/").filter(Boolean)[0] || "";
    else if (["youtube.com", "m.youtube.com", "youtube-nocookie.com"].includes(host)) {
      id = parsed.searchParams.get("v") || parsed.pathname.match(/^\/(?:embed|shorts|live)\/([^/?]+)/)?.[1] || "";
    }
    if (!/^[a-zA-Z0-9_-]{11}$/.test(id)) return { kind: "invalid", url: "" };
    return { kind: "embed", url: `https://www.youtube-nocookie.com/embed/${id}?playsinline=1` };
  } catch { return { kind: "invalid", url: "" }; }
}


/** Keep in-progress UI/session state across a page refresh. Persistent user data remains in its existing localStorage keys. */
function useSessionState<T>(key: string, initial: T | (() => T)) {
  const storageKey = `volleydata-session:${key}`;
  const [state, setState] = useState<T>(() => {
    try {
      const saved = sessionStorage.getItem(storageKey);
      if (saved !== null) return JSON.parse(saved) as T;
    } catch {}
    return typeof initial === "function" ? (initial as () => T)() : initial;
  });
  useEffect(() => {
    try { sessionStorage.setItem(storageKey, JSON.stringify(state)); } catch {}
  }, [storageKey, state]);
  return [state, setState] as const;
}

function App() {
  const [showUpdateNotice, setShowUpdateNotice] = useState(nvUpdateNotice);
  useEffect(() => { document.title = "MATCHMETRIC VB 2"; }, []);
  const [page, setPage] = useSessionState<Page>("page", "Dashboard");
  const [sidebarCollapsed, setSidebarCollapsed] = useSessionState<boolean>("sidebarCollapsed", false);
  const [statisticsTab, setStatisticsTab] = useSessionState<"Player Statistics"|"Team Statistics"|"Match Analysis">("statisticsTab", "Player Statistics");
  const [theme, setTheme] = useSessionState<"light" | "dark">("theme", () => {
    try { return (localStorage.getItem("volleydata-theme") as "light" | "dark") || "light"; }
    catch { return "light"; }
  });
  useEffect(() => {
    try { localStorage.setItem("volleydata-theme", theme); } catch {}
  }, [theme]);
  useEffect(() => {
    const handleFullscreenKeys = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTyping = !!target && (
        target.isContentEditable ||
        ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)
      );

      if (event.key.toLowerCase() === "f" && !event.ctrlKey && !event.altKey && !event.metaKey && !isTyping) {
        if (!document.fullscreenElement) {
          event.preventDefault();
          void document.documentElement.requestFullscreen().catch(() => {});
        }
      }

      if (event.key === "Escape" && document.fullscreenElement) {
        void document.exitFullscreen().catch(() => {});
      }
    };

    window.addEventListener("keydown", handleFullscreenKeys);
    return () => window.removeEventListener("keydown", handleFullscreenKeys);
  }, []);
  const [teamFilter, setTeamFilter] = useSessionState("teamFilter", "All Teams");
  const [search, setSearch] = useSessionState("search", "");
  const [notice, setNotice] = useSessionState("notice", "");
  const [homeScore, setHomeScore] = useSessionState("homeScore", () => { try { return Number(localStorage.getItem("volleydata-home-score") || 0); } catch { return 0; } });
  const [awayScore, setAwayScore] = useSessionState("awayScore", () => { try { return Number(localStorage.getItem("volleydata-away-score") || 0); } catch { return 0; } });
  const [setNumber, setSetNumber] = useSessionState("setNumber", () => { try { return Number(localStorage.getItem("volleydata-current-set") || 1); } catch { return 1; } });
  const [setsWon, setSetsWon] = useSessionState<{Home:number;Away:number}>("setsWon", () => { try { return JSON.parse(localStorage.getItem("volleydata-sets-won") || "null") || {Home:0,Away:0}; } catch { return {Home:0,Away:0}; } });
  const [completedSets, setCompletedSets] = useSessionState<{set:number;home:number;away:number;winner:"Home"|"Away";time:string;date?:string}[]>("completedSets", () => { try { return JSON.parse(localStorage.getItem("volleydata-completed-sets") || "[]"); } catch { return []; } });
  const [playerStatsSetFilter, setPlayerStatsSetFilter] = useSessionState<"all"|number>("playerStatsSetFilter", "all");
  type PlayerMatchArchive = { id:string; matchName:string; date:string; homeName:string; awayName:string; players:{side:"Home"|"Away";player:string;serve:number;ace:number;serveError:number;attack:number;block:number;assist:number;receive:number;receivePositive:number;dig:number;defense:number;errors:number;mvpScore:number}[] };
  const [playerMatchArchives, setPlayerMatchArchives] = useState<PlayerMatchArchive[]>(() => { try { return JSON.parse(localStorage.getItem("matchmetric-player-match-archives") || "[]"); } catch { return []; } });
  const [playerAnalysisTeam, setPlayerAnalysisTeam] = useSessionState<"Home"|"Away"|"All">("playerAnalysisTeam", "All");
  const [playerAnalysisSelection, setPlayerAnalysisSelection] = useSessionState("playerAnalysisSelection", "");
  const [rotationSource, setRotationSource] = useSessionState<"live"|"video">("rotationSource", "live");
  const [rotationTeam, setRotationTeam] = useSessionState<"Home"|"Away"|"All">("rotationTeam", "All");
  const [matchFinished, setMatchFinished] = useSessionState("matchFinished", () => { try { return JSON.parse(localStorage.getItem("volleydata-match-finished") || "false"); } catch { return false; } });
  const [setOpeningServer, setSetOpeningServer] = useSessionState<"Home"|"Away">("setOpeningServer", () => { try { return (localStorage.getItem("volleydata-set-opening-server") as "Home"|"Away") || "Home"; } catch { return "Home"; } });
  const [homeName, setHomeName] = useSessionState("homeName", "");
  const [awayName, setAwayName] = useSessionState("awayName", "");
  const [homeLineup, setHomeLineup] = useSessionState("homeLineup", ["", "", "", "", "", ""]);
  const [homeLineupNumbers, setHomeLineupNumbers] = useSessionState("homeLineupNumbers", ["", "", "", "", "", "", "", ""]);
  const [showLineupTable, setShowLineupTable] = useSessionState("showLineupTable", false);
  const [editingCourtSlot, setEditingCourtSlot] = useSessionState<{side:"Home"|"Away";index:number}|null>("editingCourtSlot", null);
  const [liveTechniquePlayer, setLiveTechniquePlayer] = useState<{side:"Home"|"Away";player:string;position:number;x:number;y:number}|null>(null);
  const [liveTechniqueGroup, setLiveTechniqueGroup] = useState<string|null>(null);
  const [courtNumberDraft, setCourtNumberDraft] = useSessionState("courtNumberDraft", "");
  const [courtPositionDraft, setCourtPositionDraft] = useSessionState("courtPositionDraft", "OH");
  const [awayLineup, setAwayLineup] = useSessionState("awayLineup", ["", "", "", "", "", ""]);
  const [awayLineupNumbers, setAwayLineupNumbers] = useSessionState("awayLineupNumbers", ["", "", "", "", "", "", "", ""]);
  const [homeLibero, setHomeLibero] = useSessionState("homeLibero", "");
  const [awayLibero, setAwayLibero] = useSessionState("awayLibero", "");
  // null = pilih otomatis dari MD barisan belakang saat awal; "" = libero sedang di luar;
  // string = MD tertentu yang sedang digantikan libero.
  const [homeLiberoTarget, setHomeLiberoTarget] = useSessionState<string|null>("homeLiberoTarget", null);
  const [awayLiberoTarget, setAwayLiberoTarget] = useSessionState<string|null>("awayLiberoTarget", null);
  const [homePendingLiberoTarget, setHomePendingLiberoTarget] = useSessionState("homePendingLiberoTarget", "");
  const [awayPendingLiberoTarget, setAwayPendingLiberoTarget] = useSessionState("awayPendingLiberoTarget", "");
  const [homeReserve, setHomeReserve] = useSessionState("homeReserve", "");
  const [awayReserve, setAwayReserve] = useSessionState("awayReserve", "");
  const [scoreHistory, setScoreHistory] = useSessionState<{home:number;away:number;servingSide:"Home"|"Away";setNumber?:number;setsWon?:{Home:number;Away:number};completedSets?:{set:number;home:number;away:number;winner:"Home"|"Away";time:string;date?:string}[];matchFinished?:boolean;setOpeningServer?:"Home"|"Away";eventIds?:number[];homeLineup:string[];awayLineup:string[];homeLiberoTarget:string|null;awayLiberoTarget:string|null;homePendingLiberoTarget:string;awayPendingLiberoTarget:string;videoLineups:{Home:Record<number,string>;Away:Record<number,string>}}[]>("scoreHistory", []);
  const [servingSide, setServingSide] = useSessionState<"Home"|"Away">("servingSide", () => { try { return (localStorage.getItem("volleydata-serving-side") as "Home"|"Away") || "Home"; } catch { return "Home"; } });
  const [rotationAnimationSide, setRotationAnimationSide] = useSessionState<"Home"|"Away"|null>("rotationAnimationSide", null);
  const [rotationNumbers, setRotationNumbers] = useSessionState<{live:{Home:number;Away:number};video:{Home:number;Away:number}}>("rotationNumbers", {live:{Home:1,Away:1},video:{Home:1,Away:1}});
  const [selectedReceiveArea, setSelectedReceiveArea] = useSessionState<number| null>("selectedReceiveArea", null);
  const [selectedAttackTargetArea, setSelectedAttackTargetArea] = useSessionState<number| null>("selectedAttackTargetArea", null);
  const [analysisSource, setAnalysisSource] = useSessionState<"live"|"video">("analysisSource", "live");
  const [heatmapSource, setHeatmapSource] = useSessionState<"live"|"video">("heatmapSource", "live");
  const [heatmapTeam, setHeatmapTeam] = useSessionState<"Home"|"Away">("heatmapTeam", "Home");
  const [heatmapSet, setHeatmapSet] = useSessionState<"all"|number>("heatmapSet", "all");
  const [heatmapMode, setHeatmapMode] = useSessionState<"attack"|"serve"|"receive"|"defense">("heatmapMode", "attack");
  const [heatmapSelectedZone, setHeatmapSelectedZone] = useSessionState<number|null>("heatmapSelectedZone", null);
  const [scoutEvents, setScoutEvents] = useSessionState<{id:number;side:"Home"|"Away";player:string;action:string;result:string;code?:string;set:number;time:string;pointSide:"Home"|"Away"|null;source?:"live"|"video";rotation?:number;playerPosition?:string;courtArea?:number;targetArea?:number;serveTargetArea?:number}[]>("scoutEvents", () => { try { return JSON.parse(localStorage.getItem("volleydata-scout-events") || "[]"); } catch { return []; } });
  const analysisEvents = useMemo(() => scoutEvents.filter(e => (e.source || "live") === analysisSource), [scoutEvents, analysisSource]);
  const [scoutLog, setScoutLog] = useSessionState<string[]>("scoutLog", []);
  // Catatan antarmuka Live dan Video dipisah; scoutEvents tetap satu sumber gabungan untuk Statistik.
  const [videoScoutLog, setVideoScoutLog] = useSessionState<string[]>("videoScoutLog", []);
  const [lastScore, setLastScore] = useSessionState<{home:number;away:number}|null>("lastScore", null);
  const [scoutAction, setScoutAction] = useSessionState("scoutAction", "Servis");
  const [scoutSide, setScoutSide] = useSessionState<"Home"|"Away">("scoutSide", "Home");
  const [scoutPlayer, setScoutPlayer] = useSessionState("scoutPlayer", "");
  const [analysisCodeDraft, setAnalysisCodeDraft] = useSessionState("analysisCodeDraft", "");
  const [scoutResult, setScoutResult] = useSessionState("scoutResult", "Ace");
  const [matchNotes, setMatchNotes] = useSessionState("matchNotes", "");
  const [videoMatchNotes, setVideoMatchNotes] = useSessionState("videoMatchNotes", "");
  const [matchName, setMatchName] = useSessionState<string>("matchName", () => { try { return localStorage.getItem("nv-analytics-match-name") || ""; } catch { return ""; } });
  const [analysisVideoUrl, setAnalysisVideoUrl] = useSessionState("analysisVideoUrl", "");
  const [analysisVideoName, setAnalysisVideoName] = useSessionState("analysisVideoName", "");
  const [videoAnalysisNotes, setVideoAnalysisNotes] = useSessionState<{id:number;time:string;text:string}[]>("videoAnalysisNotes", []);
  const [videoNoteDraft, setVideoNoteDraft] = useSessionState("videoNoteDraft", "");
  const [videoHomeTeam, setVideoHomeTeam] = useSessionState("videoHomeTeam", () => { try { return localStorage.getItem("volleydata-video-home-team") || ""; } catch { return ""; } });
  const [videoAwayTeam, setVideoAwayTeam] = useSessionState("videoAwayTeam", () => { try { return localStorage.getItem("volleydata-video-away-team") || ""; } catch { return ""; } });
  const [videoLineups, setVideoLineups] = useSessionState<{Home:Record<number,string>;Away:Record<number,string>}> ("videoLineups", () => { try { const saved=JSON.parse(localStorage.getItem("volleydata-video-lineups")||"null"); return saved&&saved.Home&&saved.Away?saved:{Home:{},Away:{}}; } catch { return {Home:{},Away:{}}; } });
  const [videoSubstitutionPairs, setVideoSubstitutionPairs] = useSessionState<{side:"Home"|"Away";position:number;starter:string;substitute:string;active:boolean}[]>("videoSubstitutionPairs", []);
  const [videoLiberoPairs, setVideoLiberoPairs] = useSessionState<{side:"Home"|"Away";position:number;starter:string;libero:string;active:boolean}[]>("videoLiberoPairs", []);
  const [videoLiberoTarget, setVideoLiberoTarget] = useSessionState<{side:"Home"|"Away";position:number}|null>("videoLiberoTarget", null);
  const [videoSubstitutionTarget, setVideoSubstitutionTarget] = useSessionState<{side:"Home"|"Away";position:number}|null>("videoSubstitutionTarget", null);
  const [videoSubstitutionSelection, setVideoSubstitutionSelection] = useSessionState("videoSubstitutionSelection", "");
  const [videoSubstitutionPickerTop, setVideoSubstitutionPickerTop] = useState(12);
  const [showVideoPlayerForm, setShowVideoPlayerForm] = useSessionState("showVideoPlayerForm", false);
  const [videoLineupDraft, setVideoLineupDraft] = useSessionState<{Home:string[];Away:string[]}>("videoLineupDraft", () => { try { const saved=JSON.parse(localStorage.getItem("volleydata-video-lineups")||"null"); return {Home:Array.from({length:7},(_,i)=>String(saved?.Home?.[i+1]||"")),Away:Array.from({length:7},(_,i)=>String(saved?.Away?.[i+1]||""))}; } catch { return {Home:Array(7).fill(""),Away:Array(7).fill("")}; } });
  const [videoPlayerSide, setVideoPlayerSide] = useSessionState<"Home"|"Away">("videoPlayerSide", "Home");
  const [videoPlayerNumber, setVideoPlayerNumber] = useSessionState("videoPlayerNumber", "");
  const [videoPlayerPosition, setVideoPlayerPosition] = useSessionState("videoPlayerPosition", "1");
  useEffect(() => { try { localStorage.setItem("volleydata-video-lineups", JSON.stringify(videoLineups)); } catch {} }, [videoLineups]);
  useEffect(() => { try { localStorage.setItem("volleydata-video-home-team", videoHomeTeam); localStorage.setItem("volleydata-video-away-team", videoAwayTeam); } catch {} }, [videoHomeTeam, videoAwayTeam]);
  const [subSide, setSubSide] = useSessionState<"Home"|"Away">("subSide", "Home");
  const [subOut, setSubOut] = useSessionState("subOut", "");
  const [subIn, setSubIn] = useSessionState("subIn", "");
  const [slotSubstitution, setSlotSubstitution] = useSessionState<{side:"Home"|"Away";index:number}|null>("slotSubstitution", null);
  const [slotSubIn, setSlotSubIn] = useSessionState("slotSubIn", "");
  const [substitutionPairs, setSubstitutionPairs] = useSessionState<{side:"Home"|"Away";starter:string;substitute:string;completed:boolean}[]>("substitutionPairs", []);
  const [liveLiberoPairs, setLiveLiberoPairs] = useSessionState<{side:"Home"|"Away";index:number;starter:string;libero:string;active:boolean}[]>("liveLiberoPairs", []);
  const [liveLiberoTarget, setLiveLiberoTarget] = useSessionState<{side:"Home"|"Away";index:number;position:number}|null>("liveLiberoTarget", null);
  const [showPlayerForm, setShowPlayerForm] = useSessionState("showPlayerForm", false);
  const [teamNames, setTeamNames] = useSessionState<string[]>("teamNames", () => { try { const saved = JSON.parse(localStorage.getItem("volleydata-team-names") || "[]"); return Array.isArray(saved) && saved.length ? saved.slice(0,2) : ["Home", "Away"]; } catch { return ["Home", "Away"]; } });
  const [teamNameDraft, setTeamNameDraft] = useSessionState("teamNameDraft", "");
  const [teamRows, setTeamRows] = useSessionState<Record<string, TeamPlayerDraft[]>>("teamRows", () => { try { return JSON.parse(localStorage.getItem("volleydata-team-rows") || "{}"); } catch { return {}; } });
  const [analysisMode, setAnalysisMode] = useSessionState<"single" | "compare">("analysisMode", "compare");
  const [analysisTeamA, setAnalysisTeamA] = useSessionState("analysisTeamA", "");
  const [analysisTeamB, setAnalysisTeamB] = useSessionState("analysisTeamB", "");
  const [selectedPlayer, setSelectedPlayer] = useSessionState<Player | null>("selectedPlayer", null);
  const [players, setPlayers] = useSessionState<Player[]>("players", () => { try { return JSON.parse(localStorage.getItem("volleydata-players") || "[]"); } catch { return []; } });
  useEffect(() => { try { localStorage.setItem("volleydata-serving-side", servingSide); } catch {} }, [servingSide]);
  useEffect(() => { try { localStorage.setItem("volleydata-scout-events", JSON.stringify(scoutEvents)); } catch { setNotice("Riwayat scouting tidak dapat disimpan di browser."); } }, [scoutEvents]);
  useEffect(() => { try { localStorage.setItem("volleydata-current-set", String(setNumber)); localStorage.setItem("volleydata-home-score", String(homeScore)); localStorage.setItem("volleydata-away-score", String(awayScore)); localStorage.setItem("volleydata-completed-sets", JSON.stringify(completedSets)); localStorage.setItem("volleydata-sets-won", JSON.stringify(setsWon)); localStorage.setItem("volleydata-match-finished", JSON.stringify(matchFinished)); localStorage.setItem("volleydata-set-opening-server", setOpeningServer); } catch { setNotice("Ringkasan set tidak dapat disimpan di browser."); } }, [setNumber,homeScore,awayScore,completedSets,setsWon,matchFinished,setOpeningServer]);
  useEffect(() => {
    try {
      localStorage.setItem("volleydata-team-names", JSON.stringify(teamNames));
      localStorage.setItem("volleydata-team-rows", JSON.stringify(teamRows));
      localStorage.setItem("volleydata-players", JSON.stringify(players));
    } catch { setNotice("Penyimpanan browser penuh atau tidak tersedia. Ekspor/cadangkan data sebelum menutup browser."); }
  }, [teamNames, teamRows, players]);

  const filteredPlayers = useMemo(() => players.filter(p =>
    (teamFilter === "All Teams" || p.team === teamFilter) &&
    `${p.name} ${p.pos} ${p.team} ${p.no}`.toLowerCase().includes(search.toLowerCase())
  ), [players, teamFilter, search]);
  const addPlayer = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const num = (key:string) => Number(f.get(key) || 0);
    const next:Player = { id:Date.now(), no:num("no"), name:String(f.get("name")||""), team:String(f.get("team")||teamNames[0]||""), pos:String(f.get("pos")||"Outside Hitter"), age:num("age"), height:num("height"), weight:num("weight"), dominant:String(f.get("dominant")||"Right"), status:String(f.get("status")||"Active"), matches:num("matches"), attack:num("attack"), ace:num("ace"), block:num("block"), dig:num("dig"), assist:num("assist"), errors:num("errors") };
    setPlayers(old => [...old,next]); setShowPlayerForm(false); setNotice("Profil atlet berhasil ditambahkan pada sesi ini.");
  };

  const teamRoster = (team:string) => players.filter(p => p.team === team);
  const videoSideTeam = (side:"Home"|"Away") => side === "Home" ? videoHomeTeam : videoAwayTeam;
  const videoPositionAbbreviation = (position:string) => {
    const normalized = String(position || "").trim().toLowerCase().replace(/[._-]+/g," ").replace(/\s+/g," ");
    const abbreviations:Record<string,string> = {
      "outside hitter":"OH", "oh":"OH", "opposite":"OP", "op":"OP",
      "setter":"S", "set":"S", "s":"S", "libero":"L", "l":"L",
      "middle blocker":"MD", "middle":"MD", "md":"MD"
    };
    return abbreviations[normalized] || String(position || "").trim();
  };
  const getVideoSubstitutionCandidates = (side:"Home"|"Away", position:number) => {
    const roster = teamRoster(videoSideTeam(side));
    const lineup = videoLineups[side] || {};
    return roster.filter(player => !isLiberoOrMDRosterPlayer(player) && !Object.entries(lineup).some(([slot,no]) => Number(slot) >= 1 && Number(slot) <= 6 && String(no) === String(player.no)));
  };
  const isLiberoRosterPlayer = (player:Player) => /^(L|LIBERO)$/i.test(String(player.pos).trim());
  const isMDRosterPlayer = (player:Player) => /^(MD|MIDDLE BLOCKER)$/i.test(String(player.pos).trim());
  const isLiberoOrMDRosterPlayer = (player:Player) => isLiberoRosterPlayer(player)||isMDRosterPlayer(player);
  const getVideoLiberoCandidates = (side:"Home"|"Away", position:number) => {
    const current = String(videoLineups[side]?.[position] || "");
    const currentPlayer = teamRoster(videoSideTeam(side)).find(player=>String(player.no)===current);
    if (!currentPlayer || !isLiberoOrMDRosterPlayer(currentPlayer)) return [];
    const wantsMD = isLiberoRosterPlayer(currentPlayer);
    const activePair = videoLiberoPairs.find(pair=>pair.side===side&&pair.position===position&&pair.active&&pair.libero===current);
    const activeElsewhere = videoLiberoPairs.filter(pair=>pair.side===side&&pair.active&&pair.position!==position).map(pair=>pair.libero);
    const roster = teamRoster(videoSideTeam(side));
    const onCourt = Object.entries(videoLineups[side]||{}).filter(([slot])=>Number(slot)>=1&&Number(slot)<=6).map(([,no])=>String(no));
    const candidates = roster.filter(player=>(wantsMD?isMDRosterPlayer(player):isLiberoRosterPlayer(player))&&String(player.no)!==current&&!activeElsewhere.includes(String(player.no))&&!onCourt.includes(String(player.no)));
    if (activePair) {
      const original = roster.find(player=>String(player.no)===activePair.starter);
      return [...candidates,...(original&&!candidates.some(player=>player.no===original.no)?[original]:[])];
    }
    return candidates;
  };
  const openVideoLibero = (side:"Home"|"Away", position:number, trigger?:HTMLElement) => {
    const current=String(videoLineups[side]?.[position]||"");
    if(!current){setNotice("Isi pemain pada posisi ini terlebih dahulu sebelum melakukan pergantian libero/MD.");return;}
    const currentPlayer=teamRoster(videoSideTeam(side)).find(player=>String(player.no)===current);
    if(!currentPlayer||!isLiberoOrMDRosterPlayer(currentPlayer)){setNotice("Tombol 🔄 hanya digunakan pada pemain Libero (L) atau Middle Blocker (MD).");return;}
    const candidates=getVideoLiberoCandidates(side,position);
    if(!candidates.length){setNotice("Tidak ada pemain Libero/MD yang tersedia untuk posisi ini.");return;}
    const panel=trigger?.closest(".video-court-mirror") as HTMLElement|null;
    if(panel&&trigger){const pr=panel.getBoundingClientRect(),tr=trigger.getBoundingClientRect();const h=Math.min(70+candidates.length*39,window.innerHeight-32);const below=pr.bottom-tr.bottom,above=tr.top-pr.top;setVideoSubstitutionPickerTop(below>=h+12?tr.bottom-pr.top+8:above>=h+12?tr.top-pr.top-h-8:Math.max(8,Math.min(tr.bottom-pr.top+8,pr.height-h-8)));}
    setVideoLiberoTarget({side,position});
    setVideoSubstitutionTarget(null);setVideoSubstitutionSelection("");
  };
  const applyVideoLibero = (selectedNo:string) => {
    if(!videoLiberoTarget||!selectedNo)return;
    const {side,position}=videoLiberoTarget;
    const current=String(videoLineups[side]?.[position]||"");
    const activePair=videoLiberoPairs.find(pair=>pair.side===side&&pair.position===position&&pair.active&&pair.libero===current);
    const roster=teamRoster(videoSideTeam(side));
    const incoming=roster.find(player=>String(player.no)===String(selectedNo));
    if(!incoming){setNotice("Pemain yang dipilih tidak ditemukan di roster tim.");return;}
    const setter=(old:typeof videoLineups)=>({...old,[side]:{...old[side],[position]:String(incoming.no)}});
    if(activePair&&String(incoming.no)===activePair.starter){
      setVideoLineups(setter);setVideoLiberoPairs(old=>old.map(pair=>pair===activePair?{...pair,active:false}:pair));
      setNotice(`Libero keluar dari P${position}; pemain #${activePair.starter} kembali ke lapangan.`);
    }else if(activePair&&(isLiberoRosterPlayer(roster.find(player=>String(player.no)===current)!)?isMDRosterPlayer(incoming):isLiberoRosterPlayer(incoming))){
      setVideoLineups(setter);setVideoLiberoPairs(old=>old.map(pair=>pair===activePair?{...pair,libero:String(incoming.no)}:pair));
      setNotice(`Pemain ${videoPositionAbbreviation(roster.find(player=>String(player.no)===current)?.pos||"")} #${current} ditukar dengan ${videoPositionAbbreviation(incoming.pos)} #${incoming.no} di P${position}.`);
    }else if(!activePair&&(isLiberoRosterPlayer(roster.find(player=>String(player.no)===current)!)?isMDRosterPlayer(incoming):isLiberoRosterPlayer(incoming))){
      setVideoLineups(setter);setVideoLiberoPairs(old=>[...old.filter(pair=>!(pair.side===side&&pair.position===position)),{side,position,starter:current,libero:String(incoming.no),active:true}]);
      setNotice(`${videoPositionAbbreviation(roster.find(player=>String(player.no)===current)?.pos||"")} #${current} ditukar dengan ${videoPositionAbbreviation(incoming.pos)} #${incoming.no} di P${position}.`);
    }else{setNotice("Pilih pemain Libero/MD yang tersedia atau pemain yang sebelumnya digantikan.");return;}
    setVideoLiberoTarget(null);
  };
  const openVideoSubstitution = (side:"Home"|"Away", position:number, trigger?:HTMLElement) => {
    const current = String(videoLineups[side]?.[position] || "");
    if (!current) { setNotice("Isi pemain pada posisi ini terlebih dahulu sebelum melakukan pergantian."); return; }
    const activePair = videoSubstitutionPairs.find(pair => pair.side === side && pair.position === position && pair.active && pair.substitute === current);
    if (activePair) {
      setVideoLineups(old => ({...old,[side]:{...old[side],[position]:activePair.starter}}));
      setVideoSubstitutionPairs(old => old.map(pair => pair === activePair ? {...pair,active:false} : pair));
      setVideoSubstitutionTarget(null); setVideoSubstitutionSelection("");
      setNotice(`Pemain #${activePair.starter} kembali ke posisi P${position}; pemain pengganti #${activePair.substitute} keluar.`);
      return;
    }
    const candidates = getVideoSubstitutionCandidates(side,position);
    if (!candidates.length) { setNotice(`Tidak ada pemain cadangan ${side} yang tersedia di luar lapangan.`); return; }
    const panel = trigger?.closest(".video-court-mirror") as HTMLElement | null;
    if (panel && trigger) {
      const panelRect = panel.getBoundingClientRect();
      const triggerRect = trigger.getBoundingClientRect();
      const estimatedHeight = Math.min(70 + candidates.length * 39, window.innerHeight - 32);
      const below = panelRect.bottom - triggerRect.bottom;
      const above = triggerRect.top - panelRect.top;
      const nextTop = below >= estimatedHeight + 12 ? triggerRect.bottom - panelRect.top + 8 : above >= estimatedHeight + 12 ? triggerRect.top - panelRect.top - estimatedHeight - 8 : Math.max(8, Math.min(triggerRect.bottom - panelRect.top + 8, panelRect.height - estimatedHeight - 8));
      setVideoSubstitutionPickerTop(nextTop);
    }
    setVideoLiberoTarget(null);
    setVideoSubstitutionTarget({side,position});
    setVideoSubstitutionSelection("");
  };
  const applyVideoSubstitution = (selectedNo:string) => {
    if (!videoSubstitutionTarget || !selectedNo) return;
    const {side,position} = videoSubstitutionTarget;
    const incoming = teamRoster(videoSideTeam(side)).find(player => String(player.no) === String(selectedNo));
    if (!incoming) { setNotice("Pemain pengganti tidak ditemukan di Tim & Atlet."); return; }
    const current = String(videoLineups[side]?.[position] || "");
    const alreadyOnCourt = Object.entries(videoLineups[side] || {}).some(([slot,no]) => Number(slot) >= 1 && Number(slot) <= 6 && Number(slot) !== position && String(no) === String(incoming.no));
    if (alreadyOnCourt) { setNotice("Pemain tersebut sudah berada di lapangan."); return; }
    if (!current) { setNotice("Posisi pemain inti kosong. Isi susunan pemain terlebih dahulu."); return; }
    setVideoLineups(old => ({...old,[side]:{...old[side],[position]:String(incoming.no)}}));
    setVideoSubstitutionPairs(old => [...old.filter(pair => !(pair.side === side && pair.position === position)),{side,position,starter:current,substitute:String(incoming.no),active:true}]);
    setVideoSubstitutionTarget(null); setVideoSubstitutionSelection("");
    setNotice(`Pemain #${incoming.no} masuk menggantikan #${current} di posisi P${position}. Tekan 🔁 lagi untuk mengembalikan pemain inti.`);
  };
  const teamMetrics = (team:string) => {
    const roster = teamRoster(team);
    return { roster:roster.length, attack:roster.reduce((a,p)=>a+p.attack,0), ace:roster.reduce((a,p)=>a+p.ace,0), block:roster.reduce((a,p)=>a+p.block,0), dig:roster.reduce((a,p)=>a+p.dig,0), assist:roster.reduce((a,p)=>a+p.assist,0), errors:roster.reduce((a,p)=>a+p.errors,0) };
  };
  const createTeam = (e:React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const name = teamNameDraft.trim();
    if (!name) return;
    if (teamNames.some(t => t.toLowerCase() === name.toLowerCase())) { setNotice("Nama tim tersebut sudah terdaftar."); return; }
    if (teamNames.length >= 2) { setNotice("Untuk analisis ini, maksimal dua tim dapat didaftarkan."); return; }
    setTeamNames(old => [...old, name]);
    setTeamRows(old => ({ ...old, [name]: Array.from({length:6}, () => ({team:name,no:0,name:"",pos:"OH",role:"Inti" as const})) }));
    if (!analysisTeamA) setAnalysisTeamA(name); else if (!analysisTeamB) setAnalysisTeamB(name);
    setTeamNameDraft(""); setNotice(`Tim ${name} berhasil dibuat dengan 6 baris pemain awal.`);
  };
  const renameTeam = (oldName:string, rawName:string) => {
    const newName = rawName.trim();
    if (!newName || newName === oldName) return;
    if (teamNames.some(t => t.toLowerCase() === newName.toLowerCase() && t !== oldName)) {
      setNotice("Nama tim tersebut sudah digunakan. Gunakan nama yang berbeda.");
      return;
    }
    setTeamNames(old => old.map(t => t === oldName ? newName : t));
    setTeamRows(old => {
      const next = {...old};
      const rows = next[oldName] || [];
      delete next[oldName];
      next[newName] = rows.map(row => ({...row, team:newName}));
      return next;
    });
    setPlayers(old => old.map(player => player.team === oldName ? {...player, team:newName} : player));
    if (homeName === oldName) setHomeName(newName);
    if (awayName === oldName) setAwayName(newName);
    if (videoHomeTeam === oldName) setVideoHomeTeam(newName);
    if (videoAwayTeam === oldName) setVideoAwayTeam(newName);
    if (analysisTeamA === oldName) setAnalysisTeamA(newName);
    if (analysisTeamB === oldName) setAnalysisTeamB(newName);
    setNotice(`Nama tim berhasil diperbarui menjadi ${newName}.`);
  };
  const updateTeamRow = (team:string, index:number, key:"no"|"name"|"pos"|"role", value:string) => {
    setTeamRows(old => {
      const current = old[team] || [];
      const base = current.length ? [...current] : [
        ...teamRoster(team).map(p=>({team,no:p.no,name:p.name,pos:({"Outside Hitter":"OH",Opposite:"OP",Setter:"S",Libero:"L","Middle Blocker":"MD"} as Record<string,string>)[p.pos]||p.pos,role:p.rosterRole||"Inti" as const})),
        ...Array.from({length:Math.max(0,6-teamRoster(team).length)},()=>({team,no:0,name:"",pos:"OH",role:"Inti" as const}))
      ];
      while (base.length <= index) base.push({team,no:0,name:"",pos:"OH",role:"Inti" as const});
      base[index] = {...base[index],[key]:key==="no"?(value===""?0:Number(value)):value};
      return {...old,[team]:base};
    });
  };
  const saveTeamRow = (team:string, index:number) => {
    const row = teamRows[team]?.[index];
    if (!row || !row.name.trim() || !Number.isFinite(row.no) || row.no < 0) { setNotice("Lengkapi nomor punggung dan nama pemain terlebih dahulu."); return; }
    const roster = teamRoster(team);
    if (roster.length >= 25) { setNotice(`${team} sudah mencapai batas maksimal 25 pemain.`); return; }
    if (roster.some(p=>p.no===row.no)) { setNotice(`Nomor punggung ${row.no} sudah digunakan di ${team}.`); return; }
    const posMap:Record<string,string>={OH:"Outside Hitter",OP:"Opposite",S:"Setter",L:"Libero",MD:"Middle Blocker"};
    const draft:Player={id:Date.now()+index,no:row.no,name:row.name.trim(),team,pos:posMap[row.pos]||row.pos,age:0,height:0,weight:0,dominant:"Right",status:"Active",matches:0,attack:0,ace:0,block:0,dig:0,assist:0,errors:0};
    setPlayers(old=>[...old,draft]);
    setTeamRows(old=>({...old,[team]:old[team].map((r,i)=>i===index?{team,no:0,name:"",pos:"OH",role:"Inti" as const}:r)}));
    setNotice(`Pemain ${draft.name} berhasil disimpan ke ${team}.`);
  };
  const deleteRosterPlayer = (team:string, index:number) => {
    // Jika roster belum pernah diedit, tabel ditampilkan langsung dari data players.
    // Karena itu, bentuk draft dari roster terlebih dahulu agar baris yang diklik tetap ditemukan.
    const roster = teamRoster(team);
    const existingRows = teamRows[team];
    const rows:TeamPlayerDraft[] = existingRows?.length ? [...existingRows] : roster.map(p=>({
      team, no:p.no, name:p.name,
      pos:({"Outside Hitter":"OH",Opposite:"OP",Setter:"S",Libero:"L","Middle Blocker":"MD"} as Record<string,string>)[p.pos]||p.pos,
      role:p.rosterRole||"Inti"
    }));
    const row = rows[index];
    if (!row || (!row.name.trim() && !row.no)) return;

    const match = roster.find(p => p.no === Number(row.no) && p.name.trim().toLowerCase() === row.name.trim().toLowerCase());
    const updatedPlayers = match ? players.filter(p => p.id !== match.id) : players;
    const updatedRows = {...teamRows, [team]: rows.map((r,i)=>i===index?{team,no:0,name:"",pos:"OH",role:"Inti" as const}:r)};

    // Persist both sources together so the deleted athlete cannot reappear from the roster fallback.
    setPlayers(updatedPlayers);
    setTeamRows(updatedRows);
    try {
      localStorage.setItem("volleydata-players", JSON.stringify(updatedPlayers));
      localStorage.setItem("volleydata-team-rows", JSON.stringify(updatedRows));
    } catch { setNotice("Pemain dihapus dari tampilan, tetapi penyimpanan browser gagal. Periksa ruang penyimpanan browser."); return; }
    setNotice(match ? `Pemain ${match.name} berhasil dihapus dari roster ${team}.` : `Data pada baris ${index+1} di ${team} berhasil dikosongkan.`);
  };
  const addTeamRow = (team:string) => {
    // Selalu mulai dengan tepat 6 baris; setiap klik menambahkan SATU baris di paling bawah.
    const savedDraft = teamRows[team] || [];
    const rosterDraft = teamRoster(team).map(p=>({team,no:p.no,name:p.name,pos:({"Outside Hitter":"OH",Opposite:"OP",Setter:"S",Libero:"L","Middle Blocker":"MD"} as Record<string,string>)[p.pos]||p.pos,role:p.rosterRole||"Inti" as const}));
    const current = savedDraft.length ? [...savedDraft] : rosterDraft;
    // Abaikan baris kosong warisan dari versi lama; pertahankan baris kosong yang memang ditambahkan lewat tombol.
    let lastNeeded = 0;
    current.forEach((row,i)=>{ if(row.name.trim() || row.no>0 || row.added) lastNeeded=i+1; });
    const normalized = Array.from({length:Math.max(6,lastNeeded)},(_,i)=>current[i]||({team,no:0,name:"",pos:"OH",role:"Inti" as const}));
    if (normalized.length >= 25) { setNotice(`${team} sudah mencapai batas maksimal 25 baris pemain.`); return; }
    const updated = [...normalized,{team,no:0,name:"",pos:"OH",role:"Inti" as const,added:true}];
    setTeamRows(old=>{
      const next={...old,[team]:updated};
      try { localStorage.setItem("volleydata-team-rows",JSON.stringify(next)); } catch { setNotice("Baris ditambahkan, tetapi penyimpanan browser gagal."); }
      return next;
    });
    setNotice(`Satu baris baru ditambahkan di bawah baris ${updated.length-1}. Total sekarang ${updated.length} baris untuk ${team}.`);
  };
  const saveTeamRoster = (team:string) => {
    const storedRows = teamRows[team] || [];
    const sourceRows = storedRows.length ? storedRows : teamRoster(team).map(p=>({team,no:p.no,name:p.name,pos:({"Outside Hitter":"OH",Opposite:"OP",Setter:"S",Libero:"L","Middle Blocker":"MD"} as Record<string,string>)[p.pos]||p.pos,role:p.rosterRole||"Inti" as const}));
    const rows = Array.from({length:Math.max(6,sourceRows.length)},(_,i)=>sourceRows[i]||({team,no:0,name:"",pos:"OH",role:"Inti" as const}));
    const filled = rows.filter(row=>row.name.trim() || row.no>0);
    if (!filled.length) { setNotice(`Isi nomor punggung dan nama minimal satu pemain ${team} sebelum menyimpan.`); return; }
    if (filled.length > 25) { setNotice(`${team} maksimal memiliki 25 pemain.`); return; }
    if (filled.some(row=>!row.name.trim() || !Number.isInteger(Number(row.no)) || Number(row.no)<0 || Number(row.no)>99 || !row.pos)) {
      setNotice("Periksa kembali: setiap baris yang digunakan harus memiliki nomor punggung 0–99, nama, dan posisi."); return;
    }
    const numbers = filled.map(row=>Number(row.no));
    if (new Set(numbers).size !== numbers.length) { setNotice(`Nomor punggung tidak boleh sama dalam tim ${team}.`); return; }
    const posMap:Record<string,string>={OH:"Outside Hitter",OP:"Opposite",S:"Setter",L:"Libero",MD:"Middle Blocker"};
    const existing = teamRoster(team);
    const updatedRoster:Player[] = filled.map((row,index)=>{
      const previous = existing.find(player=>player.no===Number(row.no) || player.name.trim().toLowerCase()===row.name.trim().toLowerCase());
      return {...(previous || {id:Date.now()+index,no:Number(row.no),name:row.name.trim(),team,pos:posMap[row.pos]||row.pos,age:0,height:0,weight:0,dominant:"Right",status:"Active",matches:0,attack:0,ace:0,block:0,dig:0,assist:0,errors:0}),no:Number(row.no),name:row.name.trim(),team,pos:posMap[row.pos]||row.pos,rosterRole:row.role||"Inti"};
    });
    const updatedPlayers=[...players.filter(player=>player.team!==team),...updatedRoster];
    const updatedRows={...teamRows,[team]:rows};
    try {
      localStorage.setItem("volleydata-team-names",JSON.stringify(teamNames));
      localStorage.setItem("volleydata-team-rows",JSON.stringify(updatedRows));
      localStorage.setItem("volleydata-players",JSON.stringify(updatedPlayers));
      setTeamRows(updatedRows); setPlayers(updatedPlayers);
      setNotice(`${updatedRoster.length} pemain ${team} berhasil disimpan. Susunan ${rows.length} baris tetap tersimpan di browser dan tersedia di Live Scouting.`);
    } catch { setNotice("Penyimpanan gagal. Pastikan penyimpanan browser tidak penuh dan jangan tutup halaman sebelum mencoba lagi."); }
  };

  const scoutingRoster = (side:"Home"|"Away") => players.filter(p => p.team === (side === "Home" ? homeName : awayName));
  const playerLabel = (p:Player) => `#${p.no} ${p.name} · ${p.pos}`;
  const playerNumberLabel = (value:string) => value.match(/^#?\s*(\d+)/)?.[1] ? `#${value.match(/^#?\s*(\d+)/)![1]}` : value;
  // Tombol 🔁 memiliki dua perilaku:
  // 1) Pemain inti: buka daftar semua pemain roster yang belum berada di lapangan.
  // 2) Pemain pengganti yang sedang bermain: langsung kembalikan pasangan pemain yang keluar.
  const getAvailableSlotSubstitutes = (side:"Home"|"Away", index:number) => {
    const current = side === "Home" ? homeLineup : awayLineup;
    return scoutingRoster(side).filter(player =>
      !isLiberoOrMDRosterPlayer(player) && !current.some((value, activeIndex) => activeIndex !== index && value === playerLabel(player))
    );
  };
  const openSlotSubstitution = (side:"Home"|"Away", index:number) => {
    const current = side === "Home" ? homeLineup : awayLineup;
    const activePlayer = current[index] || "";
    if (!activePlayer) { setNotice("Isi posisi pemain terlebih dahulu sebelum melakukan pergantian."); return; }

    // Setelah pasangan A-B terbentuk, tombol 🔁 pada siapa pun yang sedang
    // berada di posisi itu selalu menukar kembali dengan pasangannya.
    // Jadi urutannya dapat berulang: A → B → A → B, tanpa memilih nama lagi.
    const activePair = substitutionPairs.find(pair =>
      pair.side === side && (pair.starter === activePlayer || pair.substitute === activePlayer)
    );
    if (activePair) {
      const incomingPlayer = activePlayer === activePair.starter ? activePair.substitute : activePair.starter;
      const setter = side === "Home" ? setHomeLineup : setAwayLineup;
      setter(old => old.map((value,i) => i === index ? incomingPlayer : value));
      setSubstitutionPairs(old => old.map(pair =>
        pair.side === side && pair.starter === activePair.starter && pair.substitute === activePair.substitute
          ? {...pair,completed: incomingPlayer === pair.starter}
          : pair
      ));
      setScoutSide(side);
      setScoutPlayer(incomingPlayer);
      setScoutLog(old => [`Pergantian ${side}: ${playerNumberLabel(activePlayer)} keluar, ${playerNumberLabel(incomingPlayer)} masuk`, ...old]);
      setNotice(`${playerNumberLabel(activePlayer)} keluar. ${playerNumberLabel(incomingPlayer)} otomatis masuk sebagai pasangan pergantiannya.`);
      return;
    }

    if (getAvailableSlotSubstitutes(side,index).length === 0) {
      setNotice("Tidak ada pemain roster yang sedang berada di luar lapangan untuk dipilih.");
      return;
    }
    setSlotSubstitution({side,index});
    setSlotSubIn("");
  };
  const applySlotSubstitution = () => {
    if (!slotSubstitution || !slotSubIn) return;
    const {side,index} = slotSubstitution;
    const current = side === "Home" ? homeLineup : awayLineup;
    const incoming = scoutingRoster(side).find(player => playerLabel(player) === slotSubIn);
    if (!incoming) { setNotice("Pemain pengganti tidak ditemukan pada roster tim."); return; }
    if (current.some((value,i) => i !== index && value === slotSubIn)) { setNotice("Pemain tersebut sudah berada di lapangan."); return; }
    const outgoing = current[index];
    const setter = side === "Home" ? setHomeLineup : setAwayLineup;
    // Simpan pasangan pergantian: pemain pengganti hanya boleh mengembalikan
    // pemain yang sama yang keluar pada pergantian pertama.
    setSubstitutionPairs(old => [...old.filter(pair => !(pair.side === side && (pair.starter === outgoing || pair.substitute === slotSubIn))), {side,starter:outgoing,substitute:slotSubIn,completed:false}]);
    setter(old => old.map((value,i) => i === index ? slotSubIn : value));
    setScoutSide(side);
    setScoutPlayer(slotSubIn);
    setScoutLog(old => [`Pergantian ${side} posisi ${index+1}: ${playerNumberLabel(outgoing)} keluar, ${playerNumberLabel(slotSubIn)} masuk`, ...old]);
    setNotice(`Pergantian berhasil: ${playerNumberLabel(slotSubIn)} masuk menggantikan ${playerNumberLabel(outgoing)}.`);
    setSlotSubstitution(null);
    setSlotSubIn("");
  };
  // Satu libero hanya menggantikan SATU MD pada satu waktu. Dua MD tetap tersimpan
  // sebagai pemain rotasi; libero berpindah pasangan saat MD pengganti kembali ke depan.
  const isMDLabel = (label:string) => /(?:·\s*)(MD|MIDDLE BLOCKER)$/i.test(label.trim());
  const isLiberoLabel = (label:string) => /(?:·\s*)(L|LIBERO)$/i.test(label.trim());
  const isLiberoOrMDLabel = (label:string) => isMDLabel(label)||isLiberoLabel(label);
  const getActiveLiberoTarget = (side:"Home"|"Away") => {
    const lineup = side === "Home" ? homeLineup : awayLineup;
    const explicit = side === "Home" ? homeLiberoTarget : awayLiberoTarget;
    // Kondisi awal: Libero menggantikan MD yang berada di posisi 5 (index 4).
    // Jangan mencari MD di posisi belakang lain karena itu bisa memilih pemain yang salah.
    if (explicit !== null) return explicit;
    return lineup[4] && isMDLabel(lineup[4]) ? lineup[4] : "";
  };
  // Simpan Libero dan pemain pengganti umum secara TERPISAH. Kotak luar hanya
  // menampilkan pemain yang sedang berada di luar: MD target saat Libero aktif,
  // atau Libero saat MD kembali bermain.
  const getLiberoPlayer = (side:"Home"|"Away") => side === "Home" ? homeLibero : awayLibero;
  const getExternalPlayer = (side:"Home"|"Away") => getLiberoPlayer(side) || (side === "Home" ? homeReserve : awayReserve) || "";
  const isLiberoExternalPlayer = (side:"Home"|"Away") => /(?:·\s*)(L|LIBERO)$/i.test(getLiberoPlayer(side).trim());
  const getDisplayedExternalPlayer = (side:"Home"|"Away") => {
    const activeTarget = getActiveLiberoTarget(side);
    if (activeTarget && getLiberoPlayer(side)) return activeTarget;
    return getLiberoPlayer(side) || (side === "Home" ? homeReserve : awayReserve) || "";
  };
  const getDisplayedCourtPlayer = (side:"Home"|"Away", index:number) => {
    const lineup = side === "Home" ? homeLineup : awayLineup;
    const actual = lineup[index] || "";
    const target = getActiveLiberoTarget(side);
    const libero = getLiberoPlayer(side);
    return actual && actual === target && libero ? libero : actual;
  };
  const getLiveLiberoCandidates = (side:"Home"|"Away", index:number) => {
    const current=(side==="Home"?homeLineup:awayLineup)[index]||"";
    const currentIsL=isLiberoLabel(current), currentIsMD=isMDLabel(current);
    if(!currentIsL&&!currentIsMD)return [];
    const activePair=liveLiberoPairs.find(pair=>pair.side===side&&pair.index===index&&pair.active&&pair.libero===current);
    const activeElsewhere=liveLiberoPairs.filter(pair=>pair.side===side&&pair.active&&pair.index!==index).map(pair=>pair.libero);
    const roster=scoutingRoster(side);
    const onCourt=(side==="Home"?homeLineup:awayLineup).filter(Boolean);
    const eligible=roster.filter(player=>(currentIsL?isMDLabel(playerLabel(player)):isLiberoLabel(playerLabel(player)))&&playerLabel(player)!==current&&!activeElsewhere.includes(playerLabel(player))&&!onCourt.includes(playerLabel(player)));
    if(activePair){const original=roster.find(player=>playerLabel(player)===activePair.starter);return [...eligible,...(original&&!eligible.some(player=>playerLabel(player)===activePair.starter)?[original]:[])];}
    return eligible;
  };
  const openLiveLibero = (side:"Home"|"Away",index:number,position:number) => {
    const current=(side==="Home"?homeLineup:awayLineup)[index]||"";
    if(!current){setNotice("Isi pemain pada posisi ini terlebih dahulu sebelum melakukan pertukaran Libero/MD.");return;}
    if(!isLiberoOrMDLabel(current)){setNotice("Tombol 🔄 hanya digunakan pada pemain Libero (L) atau Middle Blocker (MD).");return;}
    if(!getLiveLiberoCandidates(side,index).length){setNotice("Tidak ada pemain L/MD dari posisi lawan yang tersedia di bangku cadangan.");return;}
    setLiveLiberoTarget({side,index,position});
  };
  const applyLiveLibero = (selectedLabel:string) => {
    if(!liveLiberoTarget||!selectedLabel)return;
    const {side,index,position}=liveLiberoTarget;
    const lineup=side==="Home"?homeLineup:awayLineup;
    const current=lineup[index]||"";
    const activePair=liveLiberoPairs.find(pair=>pair.side===side&&pair.index===index&&pair.active&&pair.libero===current);
    const incoming=scoutingRoster(side).find(player=>playerLabel(player)===selectedLabel);
    if(!incoming){setNotice("Pemain yang dipilih tidak ditemukan di roster tim.");return;}
    const setter=side==="Home"?setHomeLineup:setAwayLineup;
    if(activePair&&selectedLabel===activePair.starter){setter(old=>old.map((value,i)=>i===index?selectedLabel:value));setLiveLiberoPairs(old=>old.map(pair=>pair===activePair?{...pair,active:false}:pair));setNotice(`Libero keluar dari P${position}; pemain ${playerNumberLabel(activePair.starter)} kembali ke lapangan.`);}
    else if(activePair&&((isLiberoLabel(current)&&isMDLabel(selectedLabel))||(isMDLabel(current)&&isLiberoLabel(selectedLabel)))){setter(old=>old.map((value,i)=>i===index?selectedLabel:value));setLiveLiberoPairs(old=>old.map(pair=>pair===activePair?{...pair,libero:selectedLabel}:pair));setNotice(`${playerNumberLabel(current)} ditukar dengan ${playerNumberLabel(selectedLabel)} di P${position}.`);}
    else if(!activePair&&((isLiberoLabel(current)&&isMDLabel(selectedLabel))||(isMDLabel(current)&&isLiberoLabel(selectedLabel)))){setter(old=>old.map((value,i)=>i===index?selectedLabel:value));setLiveLiberoPairs(old=>[...old.filter(pair=>!(pair.side===side&&pair.index===index)),{side,index,starter:current,libero:selectedLabel,active:true}]);setScoutSide(side);setScoutPlayer(selectedLabel);setNotice(`${playerNumberLabel(current)} ditukar dengan ${playerNumberLabel(selectedLabel)} di P${position}.`);}
    else{setNotice("Pilih pemain Libero/MD yang tersedia atau pemain yang sebelumnya digantikan.");return;}
    setScoutSide(side);setScoutPlayer(selectedLabel);setLiveLiberoTarget(null);
  };
  const renderCourtPlayerBox = (side:"Home"|"Away", index:number, position:number, row:string) => {
    const lineup = side === "Home" ? homeLineup : awayLineup;
    const actualValue = lineup[index] || "";
    const value = getDisplayedCourtPlayer(side,index);
    const isAutoLibero = !!value && value !== actualValue;
    const isAway = side === "Away";
    return <div className={`player-box lineup-player manual-player-box ${isAway?"away-player":""} ${isAutoLibero?"auto-libero-on-court":""}`} key={`${side}-${index}`}>
      <button type="button" className="manual-player-content" onClick={(e)=>{if(value){const rect=e.currentTarget.getBoundingClientRect();const panelW=190;const panelH=liveTechniqueGroup?250:150;const gap=8;let left=rect.right+gap;if(left+panelW>window.innerWidth-8)left=rect.left-panelW-gap;if(left<8)left=Math.max(8,Math.min(rect.left,window.innerWidth-panelW-8));let top=rect.top;if(top<170)top=Math.min(window.innerHeight-155,rect.bottom+165);if(top+panelH>window.innerHeight-8)top=Math.max(8,window.innerHeight-panelH-8);if(top<8)top=8;setScoutSide(side);setScoutPlayer(value);setLiveTechniquePlayer({side,player:value,position,x:left,y:top});setLiveTechniqueGroup(null);}else{setEditingCourtSlot({side,index});setCourtNumberDraft("");setCourtPositionDraft("OH");}}}>
        <small>{row} · POSISI {position}{isAutoLibero?" · LIBERO MASUK":""}</small>{value?<><b className="court-player-jersey-number">{playerNumberLabel(value)}</b><span>{videoPositionAbbreviation(value.split("·").pop()?.trim()||"")}</span></>:<b>＋</b>}
      </button>
      {value&&<button type="button" className="slot-edit-player-btn" title="Edit penempatan pemain" aria-label={`Edit pemain posisi ${position}`} onClick={e=>{e.preventDefault();e.stopPropagation();setLiveTechniquePlayer(null);setEditingCourtSlot({side,index});setCourtNumberDraft(actualValue.match(/^#(\d+)/)?.[1]||"");setCourtPositionDraft(actualValue.split("·").pop()?.trim()||"OH");}}>✎</button>}
      <button type="button" className="slot-libero-btn" title="Pertukaran Libero / MD" aria-label={`Pertukaran Libero / MD ${side} posisi ${position}`} onClick={e=>{e.preventDefault();e.stopPropagation();openLiveLibero(side,index,position);}}>🔄</button>
      <button type="button" className="slot-substitute-btn" title="Ganti pemain non-libero" aria-label={`Ganti pemain ${side} posisi ${position}`} onClick={()=>openSlotSubstitution(side,index)}>🔁</button>
    </div>;
  };
  const assignRosterNumber = (side:"Home"|"Away", rawNumber:string) => {
    const number = Number(rawNumber);
    if (!rawNumber.trim() || !Number.isInteger(number) || number < 0 || number > 99) { setNotice("Masukkan nomor punggung 0–99."); return false; }
    const player = scoutingRoster(side).find(p => p.no === number);
    if (!player) { setNotice(`Nomor punggung ${number} tidak ditemukan di roster Tim ${side}.`); return false; }
    const label = playerLabel(player);
    const lineup = side === "Home" ? homeLineup : awayLineup;
    const libero = side === "Home" ? homeLibero : awayLibero;
    const reserve = side === "Home" ? homeReserve : awayReserve;
    if (lineup.includes(label) || libero === label || reserve === label) { setNotice(`${label} sudah ditempatkan di susunan ${side}.`); return false; }
    const role = player.rosterRole || (player.pos.toLowerCase().includes("libero") ? "Libero" : "Inti");
    if (role === "Libero") {
      if (libero) { setNotice(`Slot libero ${side} sudah terisi. Kosongkan slot terlebih dahulu.`); return false; }
      (side === "Home" ? setHomeLibero : setAwayLibero)(label);
      setNotice(`${label} otomatis ditempatkan pada slot Libero ${side}.`);
      return true;
    }
    if (role === "Cadangan") {
      if (reserve) { setNotice(`Slot pemain tambahan ${side} sudah terisi. Kosongkan slot terlebih dahulu.`); return false; }
      (side === "Home" ? setHomeReserve : setAwayReserve)(label);
      setNotice(`${label} otomatis ditempatkan di luar lapangan sebagai pemain tambahan ${side}.`);
      return true;
    }
    const emptyIndex = lineup.findIndex(value => !value);
    if (emptyIndex < 0) { setNotice(`Enam posisi lapangan Tim ${side} sudah terisi. Atur peran pemain menjadi Cadangan untuk slot tambahan.`); return false; }
    (side === "Home" ? setHomeLineup : setAwayLineup)(old => old.map((value,index) => index === emptyIndex ? label : value));
    setNotice(`${label} otomatis masuk ke posisi Rotasi ${emptyIndex + 1} Tim ${side}.`);
    return true;
  };
  const pageTitle = page === "Dashboard" ? "Dashboard" : page;
  const playerMatchStats = useMemo(() => {
    const keys = new Map<string, {side:"Home"|"Away";player:string;serve:number;ace:number;serveError:number;attack:number;block:number;assist:number;receive:number;receivePositive:number;dig:number;defense:number;errors:number;mvpScore:number}>();
    for (const e of analysisEvents) {
      const key = `${e.side}::${e.player}`;
      if (!keys.has(key)) keys.set(key,{side:e.side,player:e.player,serve:0,ace:0,serveError:0,attack:0,block:0,assist:0,receive:0,receivePositive:0,dig:0,defense:0,errors:0,mvpScore:0});
      const st = keys.get(key)!;
      if (e.action === "Servis") { st.serve++; if (e.result === "Ace") {st.ace++;st.mvpScore+=3;} if (e.result === "Error") {st.serveError++;st.errors++;st.mvpScore-=1;} }
      if (e.action === "Attack" && e.result === "Kill") {st.attack++;st.mvpScore+=3;}
      if (e.action === "Attack" && (e.result === "Error" || e.result === "Blocked")) {st.errors++;st.mvpScore-=1;}
      if (e.action === "Block" && e.result === "Point") {st.block++;st.mvpScore+=3;}
      if (e.action === "Block" && e.result === "Error") {st.errors++;st.mvpScore-=1;}
      if (e.action === "Set" && e.result === "Good") {st.assist++;st.mvpScore+=2;}
      if (e.action === "Set" && e.result === "Error") {st.errors++;st.mvpScore-=1;}
      if (e.action === "Receive") {st.receive++; if (e.result === "Perfect" || e.result === "Positive") {st.receivePositive++;st.mvpScore+=e.result === "Perfect"?2:1;} if (e.result === "Error") {st.errors++;st.mvpScore-=1;} }
      if (e.action === "Dig" && e.result === "Berhasil") {st.dig++;st.mvpScore+=1;}
      if (e.action === "Dig" && e.result === "Gagal") {st.errors++;st.mvpScore-=1;}
      if (e.action === "Defense" && e.result === "Berhasil") {st.defense++;st.mvpScore+=1;}
      if (e.action === "Defense" && e.result === "Gagal") {st.errors++;st.mvpScore-=1;}
      if (e.action === "Unforced Error" && e.result === "Error") {st.errors++;st.mvpScore-=1;}
    }
    return [...keys.values()].sort((a,b)=>b.mvpScore-a.mvpScore || (b.attack+b.ace+b.block)-(a.attack+a.ace+a.block));
  }, [analysisEvents]);
  useEffect(() => {
    if (!matchFinished || !scoutEvents.length || !completedSets.length) return;
    const signature = scoutEvents.map(e => e.id).sort((a,b)=>a-b).join(",");
    if (!signature) return;
    const id = `${matchName.trim() || "Pertandingan"}|${signature}`;
    setPlayerMatchArchives(old => {
      if (old.some(item => item.id === id)) return old;
      const archive: PlayerMatchArchive = { id, matchName: matchName.trim() || "Pertandingan tanpa nama", date: new Date().toLocaleDateString("id-ID"), homeName: homeName || teamNames[0] || "HOME", awayName: awayName || teamNames[1] || "AWAY", players: playerMatchStats.map(p => ({...p})) };
      const next = [archive, ...old].slice(0,100);
      try { localStorage.setItem("matchmetric-player-match-archives", JSON.stringify(next)); } catch {}
      return next;
    });
  }, [matchFinished, scoutEvents, completedSets, playerMatchStats, matchName, homeName, awayName, teamNames]);
  useEffect(() => { try { localStorage.setItem("matchmetric-player-match-archives", JSON.stringify(playerMatchArchives)); } catch {} }, [playerMatchArchives]);
  const selectedSetPlayerStats = useMemo(() => {
    const events = playerStatsSetFilter === "all" ? analysisEvents : analysisEvents.filter(e => e.set === playerStatsSetFilter);
    const keys = new Map<string, {side:"Home"|"Away";player:string;serve:number;ace:number;serveError:number;attack:number;block:number;assist:number;receive:number;receivePositive:number;dig:number;defense:number;errors:number;mvpScore:number}>();
    for (const e of events) {
      const key = `${e.side}::${e.player}`;
      if (!keys.has(key)) keys.set(key,{side:e.side,player:e.player,serve:0,ace:0,serveError:0,attack:0,block:0,assist:0,receive:0,receivePositive:0,dig:0,defense:0,errors:0,mvpScore:0});
      const st = keys.get(key)!;
      if (e.action === "Servis") { st.serve++; if (e.result === "Ace") {st.ace++;st.mvpScore+=3;} if (e.result === "Error") {st.serveError++;st.errors++;st.mvpScore-=1;} }
      if (e.action === "Attack" && e.result === "Kill") {st.attack++;st.mvpScore+=3;}
      if (e.action === "Attack" && (e.result === "Error" || e.result === "Blocked")) {st.errors++;st.mvpScore-=1;}
      if (e.action === "Block" && e.result === "Point") {st.block++;st.mvpScore+=3;}
      if (e.action === "Block" && e.result === "Error") {st.errors++;st.mvpScore-=1;}
      if (e.action === "Set" && e.result === "Good") {st.assist++;st.mvpScore+=2;}
      if (e.action === "Set" && e.result === "Error") {st.errors++;st.mvpScore-=1;}
      if (e.action === "Receive") {st.receive++; if (e.result === "Perfect" || e.result === "Positive") {st.receivePositive++;st.mvpScore+=e.result === "Perfect"?2:1;} if (e.result === "Error") {st.errors++;st.mvpScore-=1;} }
      if (e.action === "Dig" && e.result === "Berhasil") {st.dig++;st.mvpScore+=1;}
      if (e.action === "Dig" && e.result === "Gagal") {st.errors++;st.mvpScore-=1;}
      if (e.action === "Defense" && e.result === "Berhasil") {st.defense++;st.mvpScore+=1;}
      if (e.action === "Defense" && e.result === "Gagal") {st.errors++;st.mvpScore-=1;}
      if (e.action === "Unforced Error" && e.result === "Error") {st.errors++;st.mvpScore-=1;}
    }
    return [...keys.values()].sort((a,b)=>b.mvpScore-a.mvpScore || (b.attack+b.ace+b.block)-(a.attack+a.ace+a.block));
  }, [analysisEvents, playerStatsSetFilter]);
  const dashboardMetrics = useMemo(() => {
    const totalPoints = analysisEvents.filter(e => e.pointSide === "Home" || e.pointSide === "Away").length;
    const attackEvents = analysisEvents.filter(e => e.action === "Attack");
    const attackWins = attackEvents.filter(e => e.result === "Kill").length;
    const serveEvents = analysisEvents.filter(e => e.action === "Servis");
    const serveWins = serveEvents.filter(e => e.result === "Ace" || e.result === "Berhasil").length;
    const receiveEvents = analysisEvents.filter(e => e.action === "Receive");
    const receiveWins = receiveEvents.filter(e => e.result === "Perfect" || e.result === "Positive").length;
    const unforcedErrors = analysisEvents.filter(e => e.action === "Unforced Error" && e.result === "Error").length;
    const rate = (n:number,d:number) => d ? Math.round(n/d*100) : 0;
    const sets = [...new Set([...analysisEvents.map(e=>e.set), ...completedSets.map(x=>x.set), ...(setNumber > 1 || homeScore || awayScore ? [setNumber] : [])])].sort((a,b)=>a-b);
    const bySet = sets.map(set => {
      const events = analysisEvents.filter(e=>e.set===set);
      const result = completedSets.find(x=>x.set===set);
      return {set, home:result?.home ?? events.filter(e=>e.pointSide==="Home").length, away:result?.away ?? events.filter(e=>e.pointSide==="Away").length,
        attack:rate(events.filter(e=>e.action==="Attack"&&e.result==="Kill").length,events.filter(e=>e.action==="Attack").length)};
    });
    return {totalPoints, attackRate:rate(attackWins,attackEvents.length), attackWins, attackAttempts:attackEvents.length,
      serveRate:rate(serveWins,serveEvents.length), serveWins, serveAttempts:serveEvents.length,
      receiveRate:rate(receiveWins,receiveEvents.length), receiveWins, receiveAttempts:receiveEvents.length,
      unforcedErrors, bySet};
  }, [analysisEvents, completedSets, setNumber, homeScore, awayScore]);
  const selectedSetMvpPlayers = selectedSetPlayerStats.length ? selectedSetPlayerStats.filter(p=>p.mvpScore===selectedSetPlayerStats[0].mvpScore) : [];
  const selectedSetResult = playerStatsSetFilter === "all" ? null : completedSets.find(result=>result.set===playerStatsSetFilter) || null;
  const playerStatsDate = (selectedSetResult?.date || completedSets.slice().sort((a,b)=>b.set-a.set)[0]?.date || new Date().toLocaleDateString("id-ID"));
  const mvpPlayers = playerMatchStats.length ? playerMatchStats.filter(p=>p.mvpScore===playerMatchStats[0].mvpScore) : [];
  const reportTimestamp = new Date().toLocaleString("id-ID");
  const saveMatchName = () => {
    const value = matchName.trim();
    if (!value) { setNotice("Masukkan nama pertandingan terlebih dahulu."); return; }
    setMatchName(value);
    try { localStorage.setItem("nv-analytics-match-name", value); } catch {}
    setNotice(`Nama pertandingan “${value}” berhasil disimpan.`);
  };
  const exportMatchExcel = () => {
    const esc = (v:unknown) => String(v ?? "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
    const pct = (n:number,d:number) => d ? `${Math.round(n/d*100)}%` : "-";
    const worksheet = (name:string, headers:string[], rows:(string|number)[][]) => `<Worksheet ss:Name="${esc(name)}"><Table><Row>${headers.map(h=>`<Cell><Data ss:Type="String">${esc(h)}</Data></Cell>`).join("")}</Row>${rows.map(row=>`<Row>${row.map(v=>`<Cell><Data ss:Type="${typeof v === "number" ? "Number" : "String"}">${esc(v)}</Data></Cell>`).join("")}</Row>`).join("")}</Table></Worksheet>`;
    const headers = ["Pemain","Set tercatat","Servis","Ace","Attack berhasil","Attack percobaan","Attack %","Block berhasil","Block percobaan","Block %","Receive berhasil","Receive percobaan","Receive %","Set berhasil","Set percobaan","Dig berhasil","Dig percobaan","Defense berhasil","Defense percobaan","Error","Skor performa","Jumlah event"];
    const sheets = (["Home","Away"] as const).map(side => {
      const rows = teamMatchStats.filter(p=>p.side===side).sort((a,b)=>b.score-a.score||b.attackPoint-a.attackPoint).map(p=>[p.player,[...p.sets].sort((a,b)=>a-b).join(", "),p.serve,p.ace,p.attackPoint,p.attackAttempt,pct(p.attackPoint,p.attackAttempt),p.blockPoint,p.blockAttempt,pct(p.blockPoint,p.blockAttempt),p.receiveSuccess,p.receiveAttempt,pct(p.receiveSuccess,p.receiveAttempt),p.setSuccess,p.setAttempt,p.digSuccess,p.digAttempt,p.defenseSuccess,p.defenseAttempt,p.errors,p.score,p.events]);
      return worksheet(side==="Home"?(homeName||teamNames[0]||"HOME").slice(0,31):(awayName||teamNames[1]||"AWAY").slice(0,31),headers,rows);
    }).join("");
    const setRows = Array.from(new Set([...analysisEvents.map(e=>e.set),...completedSets.map(item=>item.set)])).sort((a,b)=>a-b).map(set=>{const result=completedSets.find(item=>item.set===set);return [set,result?`${result.home} - ${result.away}`:"Belum selesai",result?(result.winner==="Home"?homeName||"HOME":awayName||"AWAY"):"-",analysisEvents.filter(e=>e.set===set).length,analysisEvents.filter(e=>e.set===set&&e.pointSide==="Home").length,analysisEvents.filter(e=>e.set===set&&e.pointSide==="Away").length];});
    const eventRows = analysisEvents.map(e=>[e.source==="video"?"Video Analysis":"Live Scouting",e.set,e.time,e.side==="Home"?(homeName||teamNames[0]||"HOME"):(awayName||teamNames[1]||"AWAY"),e.player,e.action,e.result,e.pointSide||""]);
    const reportName = matchName.trim() || "Pertandingan Bola Voli";
    const identitySheet = worksheet("Identitas", ["Nama Pertandingan", "Tanggal Ekspor", "Platform"], [[reportName, reportTimestamp, "MATCHMETRIC VB 2"]]);
    const xml=`<?xml version="1.0"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><DocumentProperties xmlns="urn:schemas-microsoft-com:office:office"><Title>${esc(reportName)}</Title><Subject>Rekap Analisis Pertandingan Bola Voli</Subject><Author>MATCHMETRIC VB 2</Author></DocumentProperties>${identitySheet}${worksheet("Ringkasan Set",["Set","Skor akhir","Pemenang set","Jumlah event","Poin HOME tercatat","Poin AWAY tercatat"],setRows)}${sheets}${worksheet("Riwayat Scouting",["Mode","Set","Waktu","Tim","Pemain","Teknik","Hasil","Poin untuk"],eventRows)}</Workbook>`;
    const blob = new Blob(["\ufeff",xml],{type:"application/vnd.ms-excel;charset=utf-8"});
    const url=URL.createObjectURL(blob); const a=document.createElement("a"); a.href=url; const safeName=reportName.replace(/[^a-z0-9-_]+/gi,"_").replace(/^_+|_+$/g,"").slice(0,70)||"Pertandingan"; a.download=`NV_Analytics_${safeName}_${new Date().toISOString().slice(0,10)}.xls`; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
    setNotice("Laporan Excel berhasil dibuat. Buka file .xls menggunakan Microsoft Excel atau aplikasi spreadsheet yang kompatibel.");
  };
  const exportMatchPdf = () => {
    const reportName = matchName.trim() || "Pertandingan Bola Voli";
    const htmlEsc = (value:string) => value.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
    const safeReportName = htmlEsc(reportName);
    const pct = (n:number,d:number) => d ? `${Math.round(n/d*100)}%` : "-";
    const popup=window.open("","_blank");
    if(!popup){setNotice("Popup diblokir browser. Izinkan pop-up untuk MATCHMETRIC VB 2, lalu coba Export PDF lagi.");return;}
    const teamSection=(side:"Home"|"Away")=>{
      const label=side==="Home"?(homeName||teamNames[0]||"HOME"):(awayName||teamNames[1]||"AWAY");
      const rows=teamMatchStats.filter(p=>p.side===side).sort((a,b)=>b.score-a.score||b.attackPoint-a.attackPoint);
      const rated=rows.filter(p=>p.events>0); const best=rated.length>1?Math.max(...rated.map(p=>p.score)):null; const worst=rated.length>1?Math.min(...rated.map(p=>p.score)):null;
      return `<h2>${label}</h2><table><thead><tr><th>Pemain</th><th>Set</th><th>Servis/Ace</th><th>Attack</th><th>Attack %</th><th>Block</th><th>Block %</th><th>Receive</th><th>Receive %</th><th>Set berhasil</th><th>Dig</th><th>Defense</th><th>Error</th><th>Skor</th><th>Status</th></tr></thead><tbody>${rows.map(p=>`<tr class="${p.events>0&&best!==null&&p.score===best?"best":p.events>0&&worst!==null&&p.score===worst&&p.score!==best?"worst":""}"><td>${p.player}</td><td>${[...p.sets].sort((a,b)=>a-b).join(", ")||"-"}</td><td>${p.serve}/${p.ace}</td><td>${p.attackPoint}/${p.attackAttempt}</td><td>${pct(p.attackPoint,p.attackAttempt)}</td><td>${p.blockPoint}/${p.blockAttempt}</td><td>${pct(p.blockPoint,p.blockAttempt)}</td><td>${p.receiveSuccess}/${p.receiveAttempt}</td><td>${pct(p.receiveSuccess,p.receiveAttempt)}</td><td>${p.setSuccess}/${p.setAttempt}</td><td>${p.digSuccess}/${p.digAttempt}</td><td>${p.defenseSuccess}/${p.defenseAttempt}</td><td>${p.errors}</td><td>${p.score}</td><td>${p.events>0&&best!==null&&p.score===best?"TERBAIK":p.events>0&&worst!==null&&p.score===worst&&p.score!==best?"TERENDAH":"-"}</td></tr>`).join("")}</tbody></table>`;
    };
    const sets=[...new Set([...analysisEvents.map(e=>e.set),...completedSets.map(item=>item.set)])].sort((a,b)=>a-b);
    const setResultRows=sets.map(set=>{const item=completedSets.find(result=>result.set===set);const current=set===setNumber&&!matchFinished;const score=item?`${item.home} – ${item.away}`:current?`${homeScore} – ${awayScore}`:"—";const winner=item?(item.winner==="Home"?(homeName||teamNames[0]||"HOME"):(awayName||teamNames[1]||"AWAY")):current?"Sedang berlangsung":"Belum tercatat";return `<tr><td>${set}</td><td>${score}</td><td>${winner}</td><td>${analysisEvents.filter(e=>e.set===set).length}</td></tr>`;}).join("")||"<tr><td colspan=\"4\">Belum ada set tercatat</td></tr>";
    popup.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${safeReportName} - MATCHMETRIC VB 2</title><style>body{font:12px Arial,sans-serif;color:#233047;padding:24px}.pdf-brand{display:flex;align-items:center;gap:14px;border-bottom:3px solid #1e4f91;padding:0 0 14px;margin:0 0 18px}.pdf-brand-mark{width:78px;height:58px;flex:0 0 78px;display:flex;align-items:center}.pdf-brand-mark img{width:100%;height:100%;object-fit:contain}.pdf-brand h1{margin:0;color:#1e4f91;font-size:27px;letter-spacing:1px}.pdf-brand p{margin:3px 0;color:#285d9f;font-size:9px;font-weight:800;letter-spacing:1.2px}.pdf-brand small{color:#65748a;font-size:10px}h1{margin:0;color:#1e4f91}h2{margin:24px 0 8px;color:#285d9f}p{color:#65748a}.meta{padding:12px;background:#f1f5fb;margin:16px 0}table{width:100%;border-collapse:collapse;margin:8px 0 18px;font-size:9px}th{background:#eaf0f8;text-align:left}th,td{border:1px solid #d7e0eb;padding:6px 5px}.best{background:#e5f7ec;color:#176b43}.worst{background:#ffeded;color:#a83d3d}.note{font-size:9px;color:#6b7789}.pdf-mvp{border:2px solid #e4bd55;background:#fff9e8;padding:20px;margin:0 0 22px;text-align:center;page-break-after:avoid}.pdf-mvp-label{font-weight:800;letter-spacing:1px;color:#94620a;font-size:12px}.pdf-mvp h2{font-size:24px;margin:10px 0 4px;color:#233047}.pdf-mvp p{margin:4px 0 10px}.pdf-mvp strong{display:inline-block;background:#fff;padding:8px 16px;border-radius:8px;color:#94620a;font-size:15px}@page{size:landscape;margin:12mm}@media print{body{padding:0}}
.statistics-workspace-tabs{display:flex;gap:10px;flex-wrap:wrap;padding:10px 12px;margin:0 0 16px;background:var(--panel-bg,#fff);border:1px solid var(--border,#e4eaf2);border-radius:12px}
.statistics-workspace-tabs button{min-height:42px;padding:0 20px;border:1px solid var(--border,#dfe6f0);border-radius:9px;background:transparent;color:var(--text,#34445c);font:700 11px 'DM Sans';cursor:pointer;transition:.15s}
.statistics-workspace-tabs button:hover{border-color:#8db7ff;background:#f3f7ff;color:#1769dc}
.statistics-workspace-tabs button.active{background:#2468e8;border-color:#2468e8;color:#fff;box-shadow:0 5px 13px #2468e833,inset 0 -2px 0 #174fb8}
.statistics-workspace-tabs button:focus-visible{outline:3px solid #9bc2ff;outline-offset:2px}
.theme-dark .statistics-workspace-tabs button:hover{background:#1b3151;border-color:#477bc4;color:#c4dcff}
.theme-dark .statistics-workspace-tabs button.active{background:#2868d8;border-color:#4a83e8;color:#fff;box-shadow:0 5px 13px #0005,inset 0 -2px 0 #174a9c}

.player-side-panel.home{border-top:3px solid #3478e8}.player-side-panel.away{border-top:3px solid #df6470}
.player-side-panel.home .panel-head h2{color:#286bd0}.player-side-panel.away .panel-head h2{color:#c34b59}

.video-analysis-workspace{display:flex;flex-direction:column;gap:14px}.video-analysis-intro .panel-head{align-items:flex-start}.video-analysis-stage{display:grid;grid-template-columns:minmax(0,1.12fr) minmax(300px,.88fr);gap:14px;align-items:start}.video-court-mirror{min-width:0}.video-court-mirror .manual-court-layout{padding:0}.video-court-mirror .manual-court-layout .volleyball-court{min-height:330px}.video-court-mirror .manual-court-layout .player-grid{grid-template-rows:repeat(2,minmax(82px,1fr));gap:7px}.video-court-mirror .manual-court-layout .manual-player-box{min-height:72px}.video-court-mirror .court-libero-box{display:flex;flex-direction:column;align-items:center;gap:4px;margin:0 0 8px;padding:8px;border:1px solid var(--border,#dbe3ef);border-radius:8px;background:var(--panel-bg,#fff);color:var(--text,#34445c)}.video-court-mirror .court-libero-box small{font-size:8px;font-weight:800}.video-court-mirror .court-libero-box b{font-size:17px}.video-court-mirror .court-libero-box span{font-size:9px}.video-court-mirror .court-legend{display:flex;gap:12px;flex-wrap:wrap;margin-top:10px;font-size:9px;color:var(--muted,#718096)}.video-analysis-stage .analysis-video-player{max-height:520px}.video-analysis-stage .video-empty{min-height:300px}.video-analysis-grid{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(280px,1fr);gap:14px;align-items:start}.analysis-video-player{display:block;width:100%;max-height:520px;background:#101827;border-radius:9px}.video-empty{min-height:260px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:9px;border:1px dashed var(--border,#dbe3ef);border-radius:10px;color:var(--muted,#718096);text-align:center}.video-empty span{font-size:32px;color:#2468e8}.video-empty b{color:var(--text,#34445c);font-size:13px}.video-empty small{font-size:10px}.video-note-form{display:flex;flex-direction:column;gap:9px}.video-note-form textarea{min-height:92px;width:100%;resize:vertical;border:1px solid var(--border,#dbe3ef);border-radius:8px;padding:10px;font:12px 'DM Sans';background:var(--panel-bg,#fff);color:var(--text,#34445c)}.video-note-form .primary-btn{align-self:flex-start}.video-note-list{display:flex;flex-direction:column;gap:8px;margin-top:14px}.video-note-item{display:grid;grid-template-columns:auto 1fr auto;align-items:start;gap:9px;padding:10px;border:1px solid var(--border,#e4eaf2);border-radius:8px}.video-note-item p{margin:2px 0;font-size:11px;line-height:1.5;overflow-wrap:anywhere}.video-note-time{border:0;border-radius:6px;background:#eaf1ff;color:#205dbb;padding:6px 8px;font:800 10px 'DM Sans';cursor:pointer}.video-analysis-hint{margin:0;color:var(--muted,#718096);font-size:10px}.theme-dark .video-note-time{background:#20385c;color:#b9d2ff}@media(max-width:900px){.video-analysis-grid,.video-analysis-stage{grid-template-columns:1fr}}

.video-analysis-stage-v2{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;align-items:start}
.video-analysis-stage-court-only{grid-template-columns:minmax(0,1fr)}
.video-analysis-left-column{display:flex;flex-direction:column;gap:14px;min-width:0}
.video-analysis-stage-v2 .analysis-video-player{max-height:300px;min-height:180px;object-fit:contain}
.video-analysis-stage-v2 .video-empty{min-height:190px}
.video-analysis-stage-v2 .video-court-mirror{min-width:0}
.video-lineup-form{display:grid;grid-template-columns:repeat(3,minmax(0,1fr)) auto;gap:9px;align-items:end;padding:12px;margin:0 0 14px;border:1px solid var(--border,#dbe3ef);border-radius:9px;background:var(--panel-bg,#fff)}
.video-lineup-form label{display:flex;flex-direction:column;gap:5px;font-size:9px;font-weight:800;color:var(--muted,#718096)}
.video-lineup-form input,.video-lineup-form select{height:36px;min-width:0;width:100%;border:1px solid var(--border,#dbe3ef);border-radius:7px;padding:6px 8px;background:var(--panel-bg,#fff);color:var(--text,#34445c);font:11px 'DM Sans'}
.video-courts-row{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;align-items:start}
.video-mini-court{min-width:0;border-radius:10px;padding:9px;background:linear-gradient(135deg,#10243e,#1b3554);color:#fff}
.video-mini-court-title{text-align:center;font-size:10px;font-weight:900;letter-spacing:.08em;margin-bottom:8px;overflow-wrap:anywhere}
.video-mini-court-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:repeat(3,minmax(62px,1fr));gap:5px;padding:7px;border:2px solid rgba(255,255,255,.9);background:linear-gradient(135deg,#e7b979,#c98a4c)}
.video-mini-court.away .video-mini-court-grid{background:linear-gradient(135deg,#d99b76,#b96f50)}
.video-mini-player{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;min-width:0;border:1px solid rgba(255,255,255,.85);border-radius:5px;background:#ffffffd9;color:#24415f;text-align:center;padding:4px 2px}
.video-mini-player small{font-size:7px;font-weight:800;line-height:1.2}.video-mini-player b{font-size:18px;line-height:1.1}
.video-mini-court.away .video-mini-player{color:#584276}
.video-mini-court-foot{text-align:center;font-size:8px;margin-top:7px;color:#e6edf8}
.theme-dark .video-lineup-form{background:var(--panel-bg,#172235)}
@media(max-width:900px){.video-analysis-stage-v2{grid-template-columns:1fr}.video-lineup-form{grid-template-columns:1fr 1fr}.video-lineup-form button{grid-column:1/-1}}
@media(max-width:520px){.video-courts-row{grid-template-columns:1fr 1fr;gap:6px}.video-mini-court{padding:6px}.video-mini-court-grid{grid-template-rows:repeat(3,minmax(54px,1fr));gap:3px;padding:5px}.video-mini-player small{font-size:6px}.video-mini-player b{font-size:15px}}

/* VOLLEYDATA v1.26.0 — Scoreboard dan input pemain tetap di atas, video kiri dan lapangan kanan. */
/* VOLLEYDATA v1.25.5 — Video Analysis: lapangan kembali proporsional dan berorientasi vertikal (Home di atas, Away di bawah), tanpa mengubah Live Scouting. */
/* VOLLEYDATA v1.25.2 — Scoreboard Video Analysis sticky seperti Live Scouting. */
/* VOLLEYDATA v1.25.3 — Tambahkan kontrol set, reset, undo, dan switch sides di bawah scoreboard Video Analysis. */
.video-manual-court-layout{padding:0!important}
/* Portrait court: Home occupies the upper half, Away the lower half. Keep the full width so player slots remain easy to read and select. */
.video-manual-court-layout .volleyball-court{width:min(100%,460px)!important;height:auto!important;min-height:0!important;aspect-ratio:9/18!important;margin-inline:auto!important;grid-template-columns:minmax(0,1fr)!important;grid-template-rows:minmax(0,1fr) 14px minmax(0,1fr)!important;padding:10px!important;border-radius:10px!important;box-sizing:border-box!important}
.video-manual-court-layout .court-half{min-width:0!important;min-height:0!important;padding:8px 10px!important;gap:5px!important}
.video-manual-court-layout .court-half:before{inset:7px!important;border-width:1px!important}
.video-manual-court-layout .court-half:after{top:auto!important;bottom:33.333%!important;left:7px!important;right:7px!important;width:auto!important;height:1px!important}
.video-manual-court-layout .away-half:after{top:33.333%!important;bottom:auto!important;left:7px!important;right:7px!important}
.video-manual-court-layout .court-team-label{padding:4px 9px!important;font-size:8px!important;letter-spacing:.6px!important}
.video-manual-court-layout .player-grid{grid-template-columns:repeat(3,minmax(0,1fr))!important;grid-template-rows:repeat(2,minmax(0,1fr))!important;gap:5px!important;padding:2px 0!important;min-height:0!important;flex:1 1 auto!important}
.video-manual-court-layout .manual-player-box{min-width:0!important;min-height:0!important;height:auto!important;gap:3px!important;padding:4px 3px!important;border-radius:6px!important;box-shadow:0 2px 5px rgba(68,47,24,.12)!important;cursor:default!important}
.video-manual-court-layout .manual-player-box small{padding:2px 4px!important;font-size:7px!important;letter-spacing:.15px!important;line-height:1.1!important}
.video-manual-court-layout .manual-player-box b{font-size:17px!important}
.video-manual-court-layout .manual-player-box span{font-size:7px!important;line-height:1.05!important}
.video-manual-court-layout .court-net{margin:-10px 0!important;border-left:0!important;border-right:0!important;border-top:3px solid #f7fbff!important;border-bottom:3px solid #f7fbff!important;background:repeating-linear-gradient(90deg,rgba(255,255,255,.95) 0 2px,rgba(22,39,60,.55) 2px 5px),repeating-linear-gradient(0deg,transparent 0 5px,rgba(255,255,255,.75) 5px 7px)!important}
.video-manual-court-layout .court-net span{transform:translate(-50%,-50%)!important;padding:4px 8px!important;font-size:7px!important;letter-spacing:1px!important}
.video-court-fill-count{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:9px;color:var(--muted,#718096);font-size:9px;font-weight:700}
@media(max-width:520px){.video-manual-court-layout .volleyball-court{width:100%!important;height:auto!important;min-height:0!important;aspect-ratio:9/18!important;padding:7px!important;grid-template-rows:minmax(0,1fr) 12px minmax(0,1fr)!important}.video-manual-court-layout .court-half{padding:6px 5px!important}.video-manual-court-layout .player-grid{grid-template-columns:repeat(3,minmax(0,1fr))!important;grid-template-rows:repeat(2,minmax(0,1fr))!important;gap:3px!important}.video-manual-court-layout .manual-player-box b{font-size:14px!important}.video-manual-court-layout .manual-player-box small{font-size:6px!important}.video-manual-court-layout .manual-player-box span{font-size:6px!important}}

/* VOLLEYDATA v1.26.8 — Video Analysis court adapts to its available panel width while preserving a complete portrait court. */
.video-court-mirror{min-width:0!important;width:100%!important;box-sizing:border-box!important}
.video-manual-court-layout{display:flex!important;justify-content:center!important;width:100%!important;min-width:0!important}
.video-manual-court-layout .volleyball-court{flex:0 1 460px!important;width:min(100%,460px)!important;max-width:100%!important;aspect-ratio:9/18!important}
.video-manual-court-layout .court-half,.video-manual-court-layout .player-grid,.video-manual-court-layout .manual-player-box{min-width:0!important}
.video-manual-court-layout .manual-player-box{overflow:hidden!important}
@media(max-width:520px){.video-manual-court-layout .volleyball-court{width:100%!important;max-width:100%!important;aspect-ratio:9/18!important}}

/* MATCHMETRIC VB 2 — isolated analysis source selector */
</style></head><body><header class="pdf-brand"><div class="pdf-brand-mark"><img src="/mvb2-full-logo.png" alt="MATCHMETRIC VB 2" /></div><div><h1>${safeReportName}</h1><p>MATCHMETRIC VB 2 · VOLLEYBALL ANALYTICS</p><small>${htmlEsc(homeName||teamNames[0]||"HOME")} vs ${htmlEsc(awayName||teamNames[1]||"AWAY")}</small></div></header>${playerMatchStats.length?`<section class="pdf-mvp"><div class="pdf-mvp-label">🏆 MOST VALUABLE PLAYER · MVP MATCH</div><h2>${mvpPlayers.map(p=>p.player).join(" / ")}</h2><p>${mvpPlayers.map(p=>p.side==="Home"?(homeName||teamNames[0]||"HOME"):(awayName||teamNames[1]||"AWAY")).filter((v,i,a)=>a.indexOf(v)===i).join(" · ")}</p><strong>${playerMatchStats[0].mvpScore} POIN MVP</strong></section>`:""}<div class="meta"><b>${homeName||teamNames[0]||"HOME"} vs ${awayName||teamNames[1]||"AWAY"}</b><br>Set tercatat: ${sets.length?sets.join(", "):"Belum ada"} · Total event: ${analysisEvents.length}<br>Diekspor: ${reportTimestamp}</div><h2>Ringkasan Set</h2><table><thead><tr><th>Set</th><th>Skor akhir</th><th>Pemenang</th><th>Jumlah event</th></tr></thead><tbody>${setResultRows}</tbody></table>${teamSection("Home")}${teamSection("Away")}<h2>Riwayat Scouting · ${analysisSource==="video"?"Video Analysis":"Live Scouting"}</h2><table><thead><tr><th>Mode</th><th>Set</th><th>Waktu</th><th>Tim</th><th>Pemain</th><th>Teknik</th><th>Hasil</th><th>Poin untuk</th></tr></thead><tbody>${analysisEvents.map(e=>`<tr><td>${e.source==="video"?"Video Analysis":"Live Scouting"}</td><td>${e.set}</td><td>${e.time}</td><td>${e.side==="Home"?(homeName||teamNames[0]||"HOME"):(awayName||teamNames[1]||"AWAY")}</td><td>${e.player}</td><td>${e.action}</td><td>${e.result}</td><td>${e.pointSide||"-"}</td></tr>`).join("")||"<tr><td colspan=\"7\">Belum ada event</td></tr>"}</tbody></table><p class="note">Persentase = keberhasilan dibagi total percobaan yang tercatat. Warna hijau/merah menunjukkan performa terbaik/terendah dalam tim masing-masing. Gunakan perintah Print pada jendela ini, lalu pilih Save as PDF.</p><script>window.onload=()=>setTimeout(()=>window.print(),350);</script></body></html>`);
    popup.document.close();
  };
  const comingSoon = false;
  const teamMatchStats = useMemo(() => {
    const map = new Map<string, {side:"Home"|"Away";player:string;sets:Set<number>;serve:number;ace:number;attackAttempt:number;attackPoint:number;blockAttempt:number;blockPoint:number;receiveAttempt:number;receiveSuccess:number;setAttempt:number;setSuccess:number;digAttempt:number;digSuccess:number;defenseAttempt:number;defenseSuccess:number;errors:number;score:number;events:number}>();
    for (const e of analysisEvents) {
      const key = `${e.side}::${e.player}`;
      if (!map.has(key)) map.set(key,{side:e.side,player:e.player,sets:new Set(),serve:0,ace:0,attackAttempt:0,attackPoint:0,blockAttempt:0,blockPoint:0,receiveAttempt:0,receiveSuccess:0,setAttempt:0,setSuccess:0,digAttempt:0,digSuccess:0,defenseAttempt:0,defenseSuccess:0,errors:0,score:0,events:0});
      const st=map.get(key)!; st.sets.add(e.set); st.events++;
      if(e.action==="Servis"){st.serve++;if(e.result==="Ace"){st.ace++;st.score+=3;}else if(e.result==="Error"){st.errors++;st.score--;}}
      if(e.action==="Attack"){st.attackAttempt++;if(e.result==="Kill"){st.attackPoint++;st.score+=3;}else if(e.result==="Error"||e.result==="Blocked"){st.errors++;st.score--;}}
      if(e.action==="Block"){st.blockAttempt++;if(e.result==="Point"){st.blockPoint++;st.score+=3;}else if(e.result==="Error"){st.errors++;st.score--;}}
      if(e.action==="Receive"){st.receiveAttempt++;if(e.result==="Perfect"||e.result==="Positive"){st.receiveSuccess++;st.score+=e.result==="Perfect"?2:1;}else if(e.result==="Error"){st.errors++;st.score--;}}
      if(e.action==="Set"){st.setAttempt++;if(e.result==="Good"){st.setSuccess++;st.score+=2;}else if(e.result==="Error"){st.errors++;st.score--;}}
      if(e.action==="Dig"){st.digAttempt++;if(e.result==="Berhasil"){st.digSuccess++;st.score++;}else if(e.result==="Gagal"){st.errors++;st.score--;}}
      if(e.action==="Defense"){st.defenseAttempt++;if(e.result==="Berhasil"){st.defenseSuccess++;st.score++;}else if(e.result==="Gagal"){st.errors++;st.score--;}}
      if(e.action==="Unforced Error"&&e.result==="Error"){st.errors++;st.score--;}
    }
    for (const side of ["Home","Away"] as const) {
      for (const player of scoutingRoster(side)) {
        const label=playerLabel(player); const key=`${side}::${label}`;
        if(!map.has(key)) map.set(key,{side,player:label,sets:new Set(),serve:0,ace:0,attackAttempt:0,attackPoint:0,blockAttempt:0,blockPoint:0,receiveAttempt:0,receiveSuccess:0,setAttempt:0,setSuccess:0,digAttempt:0,digSuccess:0,defenseAttempt:0,defenseSuccess:0,errors:0,score:0,events:0});
      }
    }
    return [...map.values()];
  },[analysisEvents,players,homeName,awayName]);

  // Siklus Libero–MD sesuai rotasi enam posisi:
  // 1) Saat MD yang sedang digantikan Libero berada di P5 lalu rotasi,
  //    MD tersebut kembali masuk di P4 dan Libero keluar.
  // 2) MD yang berada di P2 pada rotasi yang sama berpindah ke P1.
  // 3) Ketika tim itu kehilangan reli/servis, Libero masuk menggantikan MD P1.
  // Siklus ini berulang setiap kali MD pengganti Libero berputar dari P5 ke P4.
  // Fungsi yang sama dipakai untuk HOME dan AWAY; seluruh lineup, libero, target,
  // serta target tertunda dipilih berdasarkan parameter side agar kedua tim independen.
  const rotateLineup = (side:"Home"|"Away", source:"live"|"video"="live") => {
    const lineup = side === "Home" ? homeLineup : awayLineup;
    const activeTarget = getActiveLiberoTarget(side);
    const activeIndex = activeTarget ? lineup.findIndex(v => v === activeTarget) : -1;
    const liberoReturnsAtP4 = activeIndex === 4 && !!getLiberoPlayer(side);
    // Pemain yang saat ini di P2 akan bergerak ke P1 setelah rotasi.
    const nextMiddleBlockerAtP1 = lineup[1] && isMDLabel(lineup[1]) ? lineup[1] : "";
    const nextLineup = lineup.length === 6 ? [...lineup.slice(1), lineup[0]] : lineup;
    (side === "Home" ? setHomeLineup : setAwayLineup)(nextLineup);

    if (liberoReturnsAtP4) {
      // MD lama kembali ke lapangan di P4; Libero kembali ke kotak luar.
      (side === "Home" ? setHomeLiberoTarget : setAwayLiberoTarget)("");
      // MD dari P2 kini berada di P1 dan menjadi pasangan pengganti berikutnya.
      (side === "Home" ? setHomePendingLiberoTarget : setAwayPendingLiberoTarget)(nextMiddleBlockerAtP1);
      (source === "video" ? setVideoScoutLog : setScoutLog)(old => [`ROTASI ${side}: MD ${playerNumberLabel(activeTarget)} kembali di P4, Libero keluar${nextMiddleBlockerAtP1 ? `; MD ${playerNumberLabel(nextMiddleBlockerAtP1)} di P1 menunggu digantikan Libero saat tim kehilangan servis` : "; MD di P2 tidak terdeteksi, pergantian Libero berikutnya menunggu MD di P1"}`, ...old]);
    }
    setRotationAnimationSide(side);
    window.setTimeout(() => setRotationAnimationSide(current => current === side ? null : current), 720);
  };
  // Rotasi Video Analysis: pemain bergerak satu posisi searah jarum jam.
  // Urutan posisi: P1→P6→P5→P4→P3→P2→P1. Pemain cadangan (P7) tetap.
  const rotateVideoLineupClockwise = (side:"Home"|"Away", announce = true) => {
    const current = videoLineups[side] || {};
    const next:Record<number,string> = {...current};
    const clockwiseDestination:Record<number,number> = {1:6,6:5,5:4,4:3,3:2,2:1};
    for (const [from,to] of Object.entries(clockwiseDestination)) {
      const playerNo = current[Number(from)];
      if (playerNo) next[to] = playerNo; else delete next[to];
    }
    setVideoLineups(old => ({...old,[side]:next}));
    setVideoLineupDraft(old => {
      const updated = [...old[side]];
      for (const [from,to] of Object.entries(clockwiseDestination)) updated[Number(to)-1] = old[side][Number(from)-1] || "";
      return {...old,[side]:updated};
    });
    if (announce) setNotice(`Rotasi ${side} berhasil: pemain bergeser satu posisi searah jarum jam (P1 → P6 → P5 → P4 → P3 → P2 → P1).`);
  };

  // Reset seluruh skor pertandingan tanpa menghapus roster atau susunan pemain.
  const resetMatchScore = () => {
    setHomeScore(0); setAwayScore(0); setSetNumber(1); setSetsWon({Home:0,Away:0}); setCompletedSets([]); setMatchFinished(false);
    setSetOpeningServer("Home"); setServingSide("Home"); setScoreHistory([]); setLastScore(null);
    setHomeLiberoTarget(null); setAwayLiberoTarget(null); setHomePendingLiberoTarget(""); setAwayPendingLiberoTarget("");
    setScoutLog([]); setVideoScoutLog([]); setScoutEvents([]); setRotationNumbers({live:{Home:1,Away:1},video:{Home:1,Away:1}}); setSelectedReceiveArea(null); setSelectedAttackTargetArea(null); setNotice("Skor dan hasil set direset. Pertandingan baru siap dimulai.");
  };

  // Satu jalur pembaruan poin dipakai oleh Live Scouting dan Video Analysis.
  // Set 1–4: 25 poin (selisih minimal 2); set 5: 15 poin (selisih minimal 2).
  const awardPoint = (pointSide:"Home"|"Away",eventIds:number[]=[],source:"live"|"video"="live"):"point"|"set"|"match"|"finished" => {
    if (matchFinished) { setNotice("Pertandingan sudah selesai. Tekan Reset Score untuk memulai pertandingan baru."); return "finished"; }
    setScoreHistory(history => [...history, {home:homeScore, away:awayScore, servingSide, setNumber, setsWon:{...setsWon}, completedSets:[...completedSets], matchFinished, setOpeningServer, eventIds:[...eventIds], homeLineup:[...homeLineup], awayLineup:[...awayLineup],homeLiberoTarget,awayLiberoTarget,homePendingLiberoTarget,awayPendingLiberoTarget,videoLineups:{Home:{...videoLineups.Home},Away:{...videoLineups.Away}}}]);
    const nextHomeScore = homeScore + (pointSide === "Home" ? 1 : 0);
    const nextAwayScore = awayScore + (pointSide === "Away" ? 1 : 0);
    if (pointSide === "Home") setHomeScore(nextHomeScore); else setAwayScore(nextAwayScore);

    if (pointSide !== servingSide) {
      setRotationNumbers(old=>({...old,[source]:{...old[source],[pointSide]:((old[source][pointSide]||1)%6)+1}}));
      if (source === "video") {
        // Mode Video hanya merotasi susunan pemain Video Analysis.
        rotateVideoLineupClockwise(pointSide, false);
      } else {
        // Mode Live hanya merotasi susunan pemain Live Scouting, termasuk aturan libero.
        const pending = servingSide === "Home" ? homePendingLiberoTarget : awayPendingLiberoTarget;
        if (pending) {
          (servingSide === "Home" ? setHomeLiberoTarget : setAwayLiberoTarget)(pending);
          (servingSide === "Home" ? setHomePendingLiberoTarget : setAwayPendingLiberoTarget)("");
          setScoutLog(old => [`LIBERO MASUK: ${playerNumberLabel(getLiberoPlayer(servingSide))} menggantikan MD ${playerNumberLabel(pending)} di P1`, ...old]);
        }
        rotateLineup(pointSide, "live");
      }
      setServingSide(pointSide);
    }

    const targetPoints = setNumber === 5 ? 15 : 25;
    const setHasWinner = Math.max(nextHomeScore,nextAwayScore) >= targetPoints && Math.abs(nextHomeScore-nextAwayScore) >= 2;
    if (setHasWinner) {
      const winner: "Home"|"Away" = nextHomeScore > nextAwayScore ? "Home" : "Away";
      const completedAt = new Date();
      const result = {set:setNumber,home:nextHomeScore,away:nextAwayScore,winner,time:completedAt.toLocaleTimeString(),date:completedAt.toLocaleDateString("id-ID")};
      const nextSetsWon = {...setsWon,[winner]:setsWon[winner]+1};
      setCompletedSets(old=>[...old.filter(item=>item.set!==setNumber),result]);
      setSetsWon(nextSetsWon);
      const winnerName = winner === "Home" ? (homeName||teamNames[0]||"HOME") : (awayName||teamNames[1]||"AWAY");
      if (nextSetsWon[winner] >= 3) {
        setMatchFinished(true);
        (source === "video" ? setVideoScoutLog : setScoutLog)(old=>[`PERTANDINGAN SELESAI: ${winnerName} menang ${nextSetsWon[winner]}–${nextSetsWon[winner === "Home" ? "Away" : "Home"]} set. Set ${setNumber}: ${nextHomeScore}–${nextAwayScore}.`,...old]);
        setNotice(`Pertandingan selesai! ${winnerName} menang ${nextSetsWon[winner]}–${nextSetsWon[winner === "Home" ? "Away" : "Home"]} set.`);
        return "match";
      } else {
        const nextSet = Math.min(5,setNumber+1);
        const nextServer: "Home"|"Away" = setOpeningServer === "Home" ? "Away" : "Home";
        setHomeScore(0); setAwayScore(0); setSetNumber(nextSet);
        setSetOpeningServer(nextServer); setServingSide(nextServer);
        (source === "video" ? setVideoScoutLog : setScoutLog)(old=>[`SET ${setNumber} SELESAI: ${winnerName} menang ${nextHomeScore}–${nextAwayScore}. Skor direset untuk Set ${nextSet}.`,...old]);
        setNotice(`Set ${setNumber} selesai: ${winnerName} menang ${nextHomeScore}–${nextAwayScore}. Skor direset, otomatis masuk Set ${nextSet}.`);
        return "set";
      }
    }
    return "point";
  };
  const getEventPlayerPosition = (side:"Home"|"Away", player:string, source:"live"|"video") => {
    const suffix = player.split("·").pop()?.trim() || "";
    if (source === "video") {
      const lineup = videoLineups[side] || {};
      const found = Object.entries(lineup).find(([,no]) => player.startsWith(`#${no} ·`));
      const role = teamRoster(side === "Home" ? (videoHomeTeam||homeName) : (videoAwayTeam||awayName)).find(p => found && p.no === Number(found[1]))?.pos;
      return role || suffix;
    }
    const lineup = side === "Home" ? homeLineup : awayLineup;
    const found = lineup.find(v => v === player);
    return found ? suffix : suffix;
  };
  const getEventRotation = (side:"Home"|"Away", source:"live"|"video") => rotationNumbers[source][side] || 1;
  const renderZonePicker = (value:number|null, onChange:(n:number)=>void, title:string) => <div className="rotation-zone-picker"><div className="rotation-zone-title">{title}</div><div className="rotation-zone-court" role="group" aria-label={title}>{[4,3,2,5,6,1].map((zone,index)=><button type="button" key={zone} className={value===zone?"selected":""} onClick={()=>onChange(zone)} aria-pressed={value===zone}><b>{zone}</b><small>{index<3?"DEPAN":"BELAKANG"}</small></button>)}</div><div className="rotation-zone-foot"><span>Area terpilih: <b>{value ? `Zona ${value}` : "Belum dipilih"}</b></span><button type="button" className="text-btn" onClick={()=>onChange(0)}>Hapus</button></div></div>;
  const recordTechnique = (source:"live"|"video"="live", override?:{side?:"Home"|"Away";player?:string;action?:string;result?:string;code?:string}) => {
    const activeSide=override?.side||scoutSide; const activePlayer=override?.player||scoutPlayer; const activeAction=override?.action||scoutAction; const activeResult=override?.result||scoutResult;
    if (matchFinished) { setNotice("Pertandingan sudah selesai. Reset Score untuk memulai pertandingan baru."); return; }
    if (!activePlayer) return;
    const otherSide = activeSide === "Home" ? "Away" : "Home";
    let pointSide: "Home" | "Away" | null = null;
    if (activeAction === "Servis" && activeResult === "Ace") pointSide = activeSide;
    else if (activeAction === "Servis" && activeResult === "Error") pointSide = otherSide;
    else if ((activeAction === "Receive" && activeResult === "Error") || (activeAction === "Set" && activeResult === "Error") || (activeAction === "Attack" && (activeResult === "Error" || activeResult === "Blocked")) || (activeAction === "Block" && activeResult === "Error") || (activeAction === "Dig" && activeResult === "Gagal") || (activeAction === "Defense" && activeResult === "Gagal") || (activeAction === "Unforced Error" && activeResult === "Error")) pointSide = otherSide;
    else if (activeAction === "Attack" && activeResult === "Kill") pointSide = activeSide;
    else if (activeAction === "Block" && activeResult === "Point") pointSide = activeSide;
    const time = new Date().toLocaleTimeString();
    const eventData = {id:Date.now(),side:activeSide,player:activePlayer,action:activeAction,result:activeResult,code:override?.code,set:setNumber,time,pointSide,source,rotation:getEventRotation(activeSide,source),playerPosition:getEventPlayerPosition(activeSide,activePlayer,source),courtArea:activeAction==="Receive"?selectedReceiveArea??undefined:undefined,targetArea:activeAction==="Attack"?selectedAttackTargetArea??undefined:undefined};
    setScoutEvents(old=>[eventData,...old]);
    let event = `${activeSide} · ${activePlayer} · ${activeAction} · ${activeResult}${override?.code?` · ${override.code}`:""} · Set ${setNumber} · ${time}`;
    let pointOutcome:"point"|"set"|"match"|"finished"|null=null;
    if (pointSide) {
      pointOutcome=awardPoint(pointSide,[eventData.id],source);
      if (pointSide !== servingSide) event += ` · ROTASI ${pointSide} · SERVIS BERPINDAH`;
      event += ` · POIN ${pointSide === "Home" ? homeName : awayName} +1`;
    }
    (source === "video" ? setVideoScoutLog : setScoutLog)(l => [event, ...l]);
    if (!pointOutcome || pointOutcome === "point") setNotice(pointSide ? `Poin otomatis untuk ${pointSide === "Home" ? homeName : awayName}.` : `Teknik ${activeAction} berhasil dicatat tanpa perubahan skor.`);
  };
  const analysisCodeGroups = [
    {title:"1. SERVIS",items:[{code:"S+",label:"Service Ace",detail:"Servis langsung menghasilkan poin",action:"Servis",result:"Ace"},{code:"S",label:"Service Masuk",detail:"Servis berhasil masuk dan dimainkan lawan",action:"Servis",result:"Berhasil"},{code:"S-",label:"Service Error",detail:"Servis keluar, menyangkut net, atau pelanggaran service",action:"Servis",result:"Error"}]},
    {title:"2. RECEIVE",items:[{code:"R3",label:"Excellent",detail:"Bola diterima sempurna sehingga setter memiliki banyak pilihan serangan",action:"Receive",result:"Perfect"},{code:"R2",label:"Good",detail:"Bola dapat diumpan, tetapi pilihan serangan terbatas",action:"Receive",result:"Positive"},{code:"R1",label:"Poor",detail:"Bola sulit dikontrol dan tidak memungkinkan serangan terencana",action:"Receive",result:"Negative"},{code:"R0",label:"Error",detail:"Receive gagal dan menghasilkan poin untuk lawan",action:"Receive",result:"Error"}]},
    {title:"3. SET / TOS (UMPAN)",items:[{code:"T3",label:"Umpan sangat baik",detail:"Memudahkan penyerang",action:"Set",result:"Good"},{code:"T2",label:"Umpan baik",detail:"Tetapi kurang ideal",action:"Set",result:"Positive"},{code:"T1",label:"Umpan kurang baik",detail:"Menyulitkan penyerang",action:"Set",result:"Negative"},{code:"T0",label:"Umpan gagal",detail:"Umpan gagal atau error",action:"Set",result:"Error"}]},
    {title:"4. ATTACK",items:[{code:"A+",label:"Kill",detail:"Spike langsung menghasilkan poin",action:"Attack",result:"Kill"},{code:"A",label:"Rally",detail:"Spike masuk dan permainan berlanjut",action:"Attack",result:"Berhasil"},{code:"AB",label:"Blocked",detail:"Spike diblok lawan dan langsung menghasilkan poin untuk lawan",action:"Attack",result:"Blocked"},{code:"A-",label:"Error",detail:"Spike keluar, menyangkut net, atau pelanggaran serangan",action:"Attack",result:"Error"}]},
    {title:"5. BLOK",items:[{code:"B+",label:"Block point",detail:"Block menghasilkan poin langsung",action:"Block",result:"Point"},{code:"B",label:"Block touch",detail:"Block menyentuh bola dan permainan berlanjut",action:"Block",result:"Touch"},{code:"B-",label:"Block error",detail:"Block error, misalnya menyentuh net",action:"Block",result:"Error"}]},
    {title:"6. DIG / DEFENSE",items:[{code:"D3",label:"Defense sempurna",detail:"Bola mudah diumpan setter",action:"Dig",result:"Berhasil"},{code:"D2",label:"Defense berhasil",detail:"Tetapi kurang terarah",action:"Defense",result:"Berhasil"},{code:"D1",label:"Bola terselamatkan",detail:"Tetapi sulit dikontrol",action:"Dig",result:"Berhasil"},{code:"D0",label:"Defense gagal",detail:"Gagal saat ada peluang wajar untuk menyelamatkan bola",action:"Defense",result:"Gagal"}]}
  ];
  const analysisCodeOptions = [
    {code:"S+",label:"Service Ace",detail:"Servis langsung menghasilkan poin",action:"Servis",result:"Ace"},
    {code:"S",label:"Service Masuk",detail:"Servis berhasil masuk dan dimainkan lawan",action:"Servis",result:"Berhasil"},
    {code:"S-",label:"Service Error",detail:"Servis keluar, menyangkut net, atau pelanggaran servis",action:"Servis",result:"Error"},
    {code:"R3",label:"Excellent",detail:"Receive sempurna",action:"Receive",result:"Perfect"},{code:"R2",label:"Good",detail:"Receive baik, pilihan serangan terbatas",action:"Receive",result:"Positive"},{code:"R1",label:"Poor",detail:"Receive sulit dikontrol",action:"Receive",result:"Negative"},{code:"R0",label:"Error",detail:"Receive gagal",action:"Receive",result:"Error"},
    {code:"T3",label:"Set sangat baik",detail:"Memudahkan penyerang",action:"Set",result:"Good"},{code:"T2",label:"Set baik",detail:"Kurang ideal",action:"Set",result:"Positive"},{code:"T1",label:"Set kurang baik",detail:"Menyulitkan penyerang",action:"Set",result:"Negative"},{code:"T0",label:"Set error",detail:"Umpan gagal",action:"Set",result:"Error"},
    {code:"A+",label:"Kill",detail:"Spike langsung menghasilkan poin",action:"Attack",result:"Kill"},{code:"A",label:"Rally",detail:"Spike masuk, rally berlanjut",action:"Attack",result:"Berhasil"},{code:"AB",label:"Blocked",detail:"Spike diblok dan lawan mendapat poin",action:"Attack",result:"Blocked"},{code:"A-",label:"Attack Error",detail:"Serangan keluar/net/pelanggaran",action:"Attack",result:"Error"},
    {code:"B+",label:"Block Point",detail:"Blok menghasilkan poin",action:"Block",result:"Point"},{code:"B",label:"Block Touch",detail:"Blok menyentuh bola, rally berlanjut",action:"Block",result:"Touch"},{code:"B-",label:"Block Error",detail:"Kesalahan blok, misalnya menyentuh net",action:"Block",result:"Error"},
    {code:"D3",label:"Defense sempurna",detail:"Bola mudah diumpan setter",action:"Dig",result:"Berhasil"},{code:"D2",label:"Defense berhasil",detail:"Defense kurang terarah",action:"Defense",result:"Berhasil"},{code:"D1",label:"Bola terselamatkan",detail:"Sulit dikontrol",action:"Dig",result:"Berhasil"},{code:"D0",label:"Defense gagal",detail:"Gagal menyelamatkan bola",action:"Defense",result:"Gagal"}
  ];
  const getTeamCode = (side:"Home"|"Away", source:"live"|"video"="live") => {
    const homeLabel=(source==="video"?(videoHomeTeam||homeName||teamNames[0]):(homeName||teamNames[0])||"HOME").trim();
    const awayLabel=(source==="video"?(videoAwayTeam||awayName||teamNames[1]):(awayName||teamNames[1])||"AWAY").trim();
    const clean=(value:string)=>value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^A-Za-z]/g,"").toUpperCase();
    const own=clean(side==="Home"?homeLabel:awayLabel)|| (side==="Home"?"HOME":"AWAY");
    const other=clean(side==="Home"?awayLabel:homeLabel)|| (side==="Home"?"AWAY":"HOME");
    if(own[0]!==other[0]) return own[0];
    if(own.slice(0,2)!==other.slice(0,2)) return own.slice(0,2);
    if(own.slice(0,3)!==other.slice(0,3)) return own.slice(0,3);
    return side==="Home"?"H":"A";
  };
  const recordAnalysisCode = (source:"live"|"video"="live", rawCode=analysisCodeDraft) => {
    if (matchFinished) { setNotice("Pertandingan sudah selesai. Reset Score untuk memulai pertandingan baru."); return; }
    // Terima satu kode atau beberapa kode dalam satu rally, dipisahkan koma.
    const tokens=rawCode.toUpperCase().split(",").map(value=>value.trim().replace(/\s+/g,"" )).filter(Boolean);
    if(!tokens.length){setNotice("Masukkan kode analisis terlebih dahulu.");return;}
    const prefixes=[{side:"Home" as const,code:getTeamCode("Home",source)},{side:"Away" as const,code:getTeamCode("Away",source)}].sort((a,b)=>b.code.length-a.code.length);
    const parsed:{normalized:string;side:"Home"|"Away";player:string;action:string;result:string;label:string;pointSide:"Home"|"Away"|null}[]=[];
    for(const normalized of tokens){
      const matchedPrefix=prefixes.find(entry=>normalized.startsWith(entry.code));
      const remainder=matchedPrefix?normalized.slice(matchedPrefix.code.length):"";
      const match=matchedPrefix?remainder.match(/^(\d{1,2})(S\+|S-|S|R[0-3]|T[0-3]|A\+|A-|A|AB|B\+|B-|B|D[0-3])$/):null;
      if(!match){setNotice(`Kode ${normalized} tidak valid. Pisahkan beberapa kode dengan koma. Contoh: ${getTeamCode("Home",source)}3S+,${getTeamCode("Away",source)}7R3.`);return;}
      const side=matchedPrefix!.side;
      const [,jerseyText,code]=match;
      const jersey=Number(jerseyText);
      const item=analysisCodeOptions.find(x=>x.code===code);
      if(!item){setNotice(`Kode teknik ${code} tidak dikenali.`);return;}
      const teamName=source==="video"?(side==="Home"?(videoHomeTeam||homeName||teamNames[0]):(videoAwayTeam||awayName||teamNames[1])):(side==="Home"?(homeName||teamNames[0]):(awayName||teamNames[1]));
      const rosterPlayer=players.find(p=>p.team===teamName&&p.no===jersey);
      const lineup=side==="Home"?homeLineup:awayLineup;
      const courtPlayer=lineup.find(v=>v.startsWith(`#${jersey} ·`));
      const specialPlayer=[getExternalPlayer(side)].find(v=>v.startsWith(`#${jersey} ·`));
      const isOnVideoCourt=Object.values(videoLineups[side]||{}).some(no=>Number(no)===jersey);
      const player=source==="video"?(rosterPlayer&&isOnVideoCourt?playerLabel(rosterPlayer):""):(rosterPlayer?playerLabel(rosterPlayer):(courtPlayer||specialPlayer||""));
      if(!player){setNotice(`Nomor punggung ${jersey} tidak ditemukan pada roster atau susunan lapangan ${side.toUpperCase()} di mode ${source==="video"?"Video Analysis":"Live Scouting"}. Periksa tim dan nomor punggung.`);return;}
      const otherSide: "Home"|"Away"=side==="Home"?"Away":"Home";
      let pointSide: "Home"|"Away"|null=null;
      if(["S+","A+","B+"].includes(code)) pointSide=side;
      else if(["S-","R0","T0","AB","A-","B-","D0"].includes(code)) pointSide=otherSide;
      parsed.push({normalized,side,player,action:item.action,result:item.result,label:item.label,pointSide});
    }
    const scoringEvents=parsed.filter(event=>event.pointSide!==null);
    if(scoringEvents.length>1){setNotice("Dalam satu rangkaian rally, masukkan satu kode akhir yang menghasilkan poin saja. Kode lainnya dicatat sebagai proses rally.");return;}
    const time=new Date().toLocaleTimeString();
    const eventData=parsed.map((event,index)=>({id:Date.now()+index,side:event.side,player:event.player,action:event.action,result:event.result,code:event.normalized,set:setNumber,time,pointSide:event.pointSide,source,rotation:getEventRotation(event.side,source),playerPosition:getEventPlayerPosition(event.side,event.player,source),courtArea:event.action==="Receive"?selectedReceiveArea??undefined:undefined,targetArea:event.action==="Attack"?selectedAttackTargetArea??undefined:undefined}));
    setScoutEvents(old=>[...eventData,...old]);
    const pointSide=scoringEvents[0]?.pointSide??null;
    const logs=parsed.map(event=>`${event.normalized} · ${event.side} · ${event.player} · ${event.label} · Set ${setNumber} · ${time}`);
    let pointOutcome:"point"|"set"|"match"|"finished"|null=null;
    if(pointSide){
      pointOutcome=awardPoint(pointSide,eventData.map(event=>event.id),source);
      if(pointSide!==servingSide) logs[logs.length-1]+=` · ROTASI ${pointSide} · SERVIS BERPINDAH`;
      logs[logs.length-1]+= ` · POIN ${pointSide==="Home"?homeName||"Home":awayName||"Away"} +1`;
    }
    (source === "video" ? setVideoScoutLog : setScoutLog)(old=>[...logs.reverse(),...old]);
    setAnalysisCodeDraft("");
    if (!pointOutcome || pointOutcome === "point") setNotice(parsed.length>1?`${parsed.length} kode berhasil dicatat dalam satu rally${pointSide?`; poin otomatis untuk ${pointSide}`:"; rally berlanjut tanpa perubahan skor"}.`:`Kode ${parsed[0].normalized} tercatat untuk ${parsed[0].player}${pointSide?`; poin otomatis untuk ${pointSide}`:"; rally berlanjut tanpa perubahan skor"}.`);
  };
  const undoScore = () => {
    if (!scoreHistory.length) return;
    const previous = scoreHistory[scoreHistory.length - 1];
    setHomeScore(previous.home);
    setAwayScore(previous.away);
    setServingSide(previous.servingSide);
    if (previous.setNumber !== undefined) setSetNumber(previous.setNumber);
    if (previous.setsWon) setSetsWon({...previous.setsWon});
    if (previous.completedSets) setCompletedSets([...previous.completedSets]);
    if (previous.matchFinished !== undefined) setMatchFinished(previous.matchFinished);
    if (previous.setOpeningServer) setSetOpeningServer(previous.setOpeningServer);
    if (previous.eventIds?.length) setScoutEvents(events=>events.filter(event=>!previous.eventIds!.includes(event.id)));
    setHomeLineup(previous.homeLineup);
    setAwayLineup(previous.awayLineup);
    setHomeLiberoTarget(previous.homeLiberoTarget);
    setAwayLiberoTarget(previous.awayLiberoTarget);
    setHomePendingLiberoTarget(previous.homePendingLiberoTarget);
    setAwayPendingLiberoTarget(previous.awayPendingLiberoTarget);
    if (previous.videoLineups) {
      setVideoLineups({Home:{...previous.videoLineups.Home},Away:{...previous.videoLineups.Away}});
      setVideoLineupDraft({Home:Array.from({length:7},(_,i)=>String(previous.videoLineups.Home[i+1]||"")),Away:Array.from({length:7},(_,i)=>String(previous.videoLineups.Away[i+1]||""))});
    }
    setScoreHistory(scoreHistory.slice(0, -1));
  };

  return <div className={`app theme-${theme}${sidebarCollapsed ? " sidebar-collapsed" : ""}`}>
    {showUpdateNotice && <div role="dialog" aria-modal="true" aria-labelledby="nv-update-title" className="nv-update-backdrop">
      <section className="nv-update-card">
        <div className="nv-update-badge">✓</div>
        <div className="nv-update-eyebrow">MATCHMETRIC VB 2 · PEMBARUAN BERHASIL</div>
        <h2 id="nv-update-title">Web berhasil diperbarui!</h2>
        <p>Versi <b>{NV_APP_VERSION}</b> sudah aktif. Input sementara pada Live Scouting dan Video Analysis telah direset agar kamu bisa memulai pencatatan baru.</p>
        <div className="nv-update-preserved"><b>Data yang tetap tersimpan</b><span>✓ Tim & Atlet</span><span>✓ Identitas Pertandingan</span></div>
        <button type="button" className="primary-btn" onClick={() => setShowUpdateNotice(false)}>Mengerti, lanjutkan</button>
      </section>
    </div>}
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><img src="/mvb2-mark.png" alt="MATCHMETRIC VB 2 logo" /></div><div><b>MATCHMETRIC VB 2</b><small>VOLLEYBALL ANALYTICS</small></div></div>
      <div className="side-label">WORKSPACE</div>
      <nav>{nav.map(item => <button key={item.label} title={item.label} aria-label={item.label} className={page === item.label ? "nav-item active" : "nav-item"} onClick={() => setPage(item.label)}><span className="nav-icon"><NavIcon name={item.icon}/></span>{item.label}{item.label === "Live Scouting" && <i className="live-dot"/>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="status"><span/> SYSTEM ONLINE</div><small>MATCHMETRIC VB 2 · VERSION 1.27.59</small></div>
    </aside>
    <main className="main">
      <header className="topbar"><div className="crumb">MATCHMETRIC VB 2 <span>/</span> <b>{page}</b></div><div className="top-right"><button type="button" className="workspace-sidebar-toggle" onClick={() => setSidebarCollapsed(value => !value)} aria-label={sidebarCollapsed ? "Tampilkan sidebar workspace" : "Sembunyikan sidebar workspace"} aria-expanded={!sidebarCollapsed} title={sidebarCollapsed ? "Tampilkan menu workspace" : "Sembunyikan menu workspace"}>☰</button></div></header>
      <section className="content">
        <div className="heading-row"><div><div className="eyebrow">MATCHMETRIC VB 2 PLATFORM</div><h1>{pageTitle}</h1>{page !== "Tim & Atlet" && page !== "Dashboard" && page !== "Reports" && <p className="subheading">{`Manage and review ${page.toLowerCase()} data.`}</p>}</div>{page !== "Tim & Atlet" && page !== "Dashboard" && page !== "Reports" && <div className="heading-actions"><button className="outline-btn" onClick={() => { try { const refreshUrl = new URL(window.location.href); refreshUrl.searchParams.set("vd_refresh", "1.27.60"); window.location.replace(refreshUrl.toString()); } catch { window.location.reload(); } }}>↻ Refresh</button>{page !== "Video Analysis" && <button className="primary-btn" onClick={() => setNotice("Fitur tersedia pada modul terkait.")}>＋ Add New</button>}</div>}</div>
        {notice && <div className="notice" onClick={() => setNotice("")}>{notice} <b>×</b></div>}
        {page === "Dashboard" && <div className="dashboard-workspace dashboard-analytics-v2">
          <section className="dashboard-match-hero">
            <div className="dashboard-hero-top"><div><span className="dashboard-kicker">MATCH CENTER · VOLLEYBALL ANALYTICS</span><h2>Ringkasan Analisis Pertandingan</h2><p>Pantau performa tim berdasarkan metode pencatatan yang dipilih.</p></div><span className="dashboard-live-state"><i/> DATA AKTIF</span></div>
            <div className="dashboard-match-identity">
              <div className="dashboard-identity-label"><span className="match-identity-icon">▤</span><div><b>IDENTITAS PERTANDINGAN</b><small>Masukkan nama pertandingan yang akan dianalisis.</small></div></div>
              <div className="match-identity-controls"><input aria-label="Nama pertandingan" value={matchName} onChange={e=>setMatchName(e.target.value)} onKeyDown={e=>{if(e.key==="Enter")saveMatchName();}} placeholder="Contoh: Kejuaraan Bola Voli Antar Klub 2026"/><button className="primary-btn" onClick={saveMatchName}>Simpan Nama</button></div>
              {matchName.trim()&&<small className="match-identity-saved">✓ Pertandingan aktif: {matchName}</small>}
            </div>
            <div className="dashboard-score-strip"><div><small>TIM HOME</small><b>{homeName||teamNames[0]||"HOME"}</b></div><strong>{homeScore}<span>:</span>{awayScore}</strong><div className="dashboard-away-label"><small>TIM AWAY</small><b>{awayName||teamNames[1]||"AWAY"}</b></div><span className="dashboard-set-chip">SET {setNumber} · {setsWon.Home}–{setsWon.Away}</span></div>
          </section>
          <div className="dashboard-section-heading"><div><span>PERFORMA PERTANDINGAN</span><h3>Statistik Utama</h3><small>Analisis hanya menggunakan satu metode pencatatan yang dipilih.</small></div><label className="analysis-source-select">METODE ANALISIS<select value={analysisSource} onChange={e=>setAnalysisSource(e.target.value as "live"|"video")}><option value="live">Live Scouting</option><option value="video">Video Analysis</option></select></label></div>
          <div className="dashboard-analytics-kpis">
            <article className="dashboard-metric-card metric-points"><div className="metric-card-top"><span className="metric-symbol">✦</span><small>TOTAL POIN TERCATAT</small></div><strong>{dashboardMetrics.totalPoints}</strong><p>Poin dari seluruh rally</p></article>
            <article className="dashboard-metric-card"><div className="metric-card-top"><span className="metric-symbol">↗</span><small>KEBERHASILAN ATTACK</small></div><strong>{dashboardMetrics.attackRate}%</strong><p>{dashboardMetrics.attackWins} berhasil dari {dashboardMetrics.attackAttempts} percobaan</p><div className="metric-progress"><i style={{width:`${dashboardMetrics.attackRate}%`}}/></div></article>
            <article className="dashboard-metric-card"><div className="metric-card-top"><span className="metric-symbol">⌁</span><small>KEBERHASILAN SERVIS</small></div><strong>{dashboardMetrics.serveRate}%</strong><p>{dashboardMetrics.serveWins} berhasil dari {dashboardMetrics.serveAttempts} servis</p><div className="metric-progress"><i style={{width:`${dashboardMetrics.serveRate}%`}}/></div></article>
            <article className="dashboard-metric-card"><div className="metric-card-top"><span className="metric-symbol">◎</span><small>EFEKTIVITAS RECEIVE</small></div><strong>{dashboardMetrics.receiveRate}%</strong><p>{dashboardMetrics.receiveWins} positif dari {dashboardMetrics.receiveAttempts} receive</p><div className="metric-progress"><i style={{width:`${dashboardMetrics.receiveRate}%`}}/></div></article>
            <article className="dashboard-metric-card metric-errors"><div className="metric-card-top"><span className="metric-symbol">!</span><small>UNFORCED ERRORS</small></div><strong>{dashboardMetrics.unforcedErrors}</strong><p>Kesalahan sendiri yang tercatat</p></article>
          </div>
          <div className="dashboard-section-heading dashboard-section-spaced"><div><span>SET BY SET</span><h3>Perbandingan Performa Tim</h3></div><small>Skor berdasarkan hasil set dan poin event</small></div>
          <div className="dashboard-analysis-grid">
            <section className="panel dashboard-set-panel"><div className="panel-head"><div><h2>Perbandingan Set</h2><p>Perolehan poin Tim Home dan Tim Away pada setiap set.</p></div><span className="dashboard-data-pill">{dashboardMetrics.bySet.length} SET</span></div>
              {dashboardMetrics.bySet.length ? <div className="dashboard-set-list">{dashboardMetrics.bySet.map(row=><div className="dashboard-set-row" key={row.set}><b>SET {row.set}</b><div className="dashboard-set-bars"><div className="dashboard-team-bar home"><i style={{width:`${Math.max(2,row.home/Math.max(1,row.home+row.away)*100)}%`}}/></div><div className="dashboard-team-bar away"><i style={{width:`${Math.max(2,row.away/Math.max(1,row.home+row.away)*100)}%`}}/></div></div><div className="dashboard-set-score"><b>{row.home}</b><span>–</span><b>{row.away}</b></div></div>)}</div> : <div className="dashboard-empty-inline"><span>▥</span><b>Belum ada data set</b><small>Skor akan muncul setelah pencatatan dimulai.</small></div>}
              <div className="dashboard-chart-legend"><span><i className="legend-home"/> {homeName||teamNames[0]||"Home"}</span><span><i className="legend-away"/> {awayName||teamNames[1]||"Away"}</span></div>
            </section>
            <section className="panel dashboard-trend-panel"><div className="panel-head"><div><h2>Tren Keberhasilan Attack</h2><p>Persentase attack berhasil pada tiap set.</p></div><span className="dashboard-data-pill">ATTACK %</span></div>
              {dashboardMetrics.bySet.some(row=>row.attack>0) ? <div className="dashboard-trend-list">{dashboardMetrics.bySet.map(row=><div className="dashboard-trend-row" key={row.set}><span>SET {row.set}</span><div className="metric-progress"><i style={{width:`${row.attack}%`}}/></div><b>{row.attack}%</b></div>)}</div> : <div className="dashboard-empty-inline"><span>⌁</span><b>Belum ada tren performa</b><small>Catat teknik Attack untuk membentuk grafik perkembangan.</small></div>}
            </section>
          </div>
          <div className="dashboard-bottom-actions"><div><b>Siap melanjutkan analisis?</b><small>Tambahkan event pertandingan untuk memperbarui seluruh indikator dashboard.</small></div><div><button className="outline-btn" onClick={()=>setPage("Live Scouting")}>◎ Live Scouting</button><button className="primary-btn" onClick={()=>setPage("Video Analysis")}>▶ Video Analysis</button></div></div>
        </div>}
        {page === "Tim & Atlet" && <div className="teams-workspace">
          <div className="team-roster-grid">{teamNames.map((team,idx)=>{const roster=teamRoster(team);const storedRows=teamRows[team]||[];const hasDraft=storedRows.some(row=>row.name.trim()||row.no>0||row.added);const baseRows=hasDraft?storedRows:roster.map(p=>({team,no:p.no,name:p.name,pos:({"Outside Hitter":"OH",Opposite:"OP",Setter:"S",Libero:"L","Middle Blocker":"MD"} as Record<string,string>)[p.pos]||p.pos,role:p.rosterRole||"Inti"}));const lastFilled=baseRows.reduce((last,row,index)=>row.name.trim()||row.no>0||row.added?index+1:last,0);const visibleCount=Math.min(25,Math.max(6,roster.length,lastFilled));const rows=Array.from({length:visibleCount},(_,i)=>baseRows[i]||({team,no:0,name:"",pos:"OH",role:"Inti" as const}));const ready=roster.length>=6;return <section className="panel team-roster-card" key={team}><div className="team-card-top"><div className={`team-card-mark ${idx%2===0?"blue":"purple"}`}>{idx===0?"H":"A"}</div><div className="team-card-title"><label className="team-name-field"><span>{idx===0?"TIM HOME":"TIM AWAY"}</span><input key={team} defaultValue={team} aria-label={`Nama tim ${team}`} onBlur={e=>renameTeam(team,e.currentTarget.value)} onKeyDown={e=>{if(e.key==="Enter") e.currentTarget.blur();}} /></label><p>Minimal 6 atlet · Maksimal 25 atlet.</p></div><div className="roster-card-actions"><button type="button" className="roster-add-btn" title="Tambahkan tepat satu baris baru di bagian paling bawah tabel" onClick={()=>addTeamRow(team)} disabled={visibleCount>=25}>＋ Tambah 1 Baris Pemain</button></div></div><div className="roster-table-wrap roster-edit-wrap"><table><thead><tr><th>NO. PUNGGUNG</th><th>NAMA PEMAIN</th><th>POSISI</th><th aria-label="Hapus pemain"></th></tr></thead><tbody>{rows.map((row,i)=><tr key={`${team}-${i}`}><td><input className="roster-input roster-number" type="number" min="0" max="99" value={row.no||""} placeholder="No." onChange={e=>updateTeamRow(team,i,"no",e.target.value)}/></td><td><input className="roster-input" value={row.name} placeholder={`Nama pemain ${i+1}`} onChange={e=>updateTeamRow(team,i,"name",e.target.value)}/></td><td><select className="roster-input roster-position" value={row.pos} onChange={e=>updateTeamRow(team,i,"pos",e.target.value)}><option value="OH">OH</option><option value="OP">OP</option><option value="S">S</option><option value="L">L</option><option value="MD">MD</option></select></td><td className="roster-delete-cell"><button type="button" className="roster-delete-btn" aria-label={`Hapus ${row.name||`baris ${i+1}`}`} title="Hapus pemain" onClick={()=>deleteRosterPlayer(team,i)} disabled={!row.name.trim()&&!row.no}>×</button></td></tr>)}</tbody></table></div><div className="team-card-footer"><span>Minimal 6 atlet · Maksimal 25 atlet</span><button className="row-save-btn roster-save-all" type="button" onClick={()=>saveTeamRoster(team)}>✓ Simpan Pemain</button></div></section>})}</div>
          {teamNames.length===0&&<div className="panel empty-team-state"><div>◈</div><h3>Belum ada roster pemain</h3><p>Buat Tim Home dan Tim Away terlebih dahulu untuk mulai mengisi daftar pemain.</p></div>}
        </div>}
        {page === "Video Analysis" && <div className="video-analysis-workspace">
          <div className="video-analysis-fixed-top">
              <div className="video-lineup-disclosure">
                <button type="button" className="video-lineup-toggle" aria-expanded={showVideoPlayerForm} onClick={()=>{if(!showVideoPlayerForm)setVideoLineupDraft({Home:Array.from({length:7},(_,i)=>String(videoLineups.Home[i+1]||"")),Away:Array.from({length:7},(_,i)=>String(videoLineups.Away[i+1]||""))});setShowVideoPlayerForm(v=>!v);}}>
                  <span><b>♙ Pemain yang Akan Bertanding</b><small>Atur nomor punggung Home dan Away sebelum mengisi lapangan</small></span><strong>{showVideoPlayerForm?"Tutup ▲":"Atur Pemain ▼"}</strong>
                </button>
                {showVideoPlayerForm&&<div className="video-lineup-number-panel">
                  {(["Home","Away"] as const).map(side=><section className={`video-lineup-number-team ${side.toLowerCase()}`} key={side}>
                    <h3>{side==="Home"?(videoHomeTeam||"TIM HOME"):(videoAwayTeam||"TIM AWAY")}</h3>
                    <div className="video-lineup-number-grid">{(side==="Home"?[4,3,2,5,6,1]:[2,3,4,1,6,5]).map((position,slot)=><label key={`${side}-${position}`}><span>{`P${position} · ${position>=2&&position<=4?"DPN":"BLK"}`}</span><input aria-label={`${side} nomor punggung pemain posisi ${position}`} type="number" min="0" max="99" inputMode="numeric" placeholder="No." value={videoLineupDraft[side][position-1]} onChange={e=>setVideoLineupDraft(old=>({...old,[side]:old[side].map((v,i)=>i===position-1?e.target.value:v)}))}/></label>)}</div>
                    <div className="video-lineup-reserve"><span>Pemain Pengganti</span><input aria-label={`${side} nomor pemain pengganti`} type="number" min="0" max="99" inputMode="numeric" placeholder="No." value={videoLineupDraft[side][6]} onChange={e=>setVideoLineupDraft(old=>({...old,[side]:old[side].map((v,i)=>i===6?e.target.value:v)}))}/></div>
                  </section>)}
                  <div className="video-lineup-draft-actions"><button type="button" className="outline-btn" onClick={()=>setShowVideoPlayerForm(false)}>Batal</button><button type="button" className="primary-btn" onClick={()=>{const next={Home:{} as Record<number,string>,Away:{} as Record<number,string>};for(const side of ["Home","Away"] as const){const team=side==="Home"?videoHomeTeam:videoAwayTeam;if(!team){setNotice(`Pilih Tim ${side} terlebih dahulu pada Scoreboard.`);return;}const roster=teamRoster(team);const used=new Set<string>();for(let position=1;position<=6;position++){const no=videoLineupDraft[side][position-1].trim();if(!no)continue;if(used.has(no)){setNotice(`Nomor punggung ${no} digunakan lebih dari sekali di ${team}.`);return;}if(!roster.some(player=>player.no===Number(no))){setNotice(`Nomor punggung ${no} tidak ditemukan di Roster ${team}. Simpan data pemain di menu Tim & Atlet terlebih dahulu.`);return;}used.add(no);next[side][position]=no;}const reserve=videoLineupDraft[side][6].trim();if(reserve&&!roster.some(player=>player.no===Number(reserve))){setNotice(`Nomor punggung pengganti ${reserve} tidak ditemukan di Roster ${team}.`);return;}if(reserve)next[side][7]=reserve;}setVideoLineups(next);setVideoSubstitutionPairs([]);setVideoSubstitutionTarget(null);setVideoSubstitutionSelection("");setShowVideoPlayerForm(false);setNotice("Susunan pemain berhasil disimpan dan dicocokkan dengan Tim & Atlet.");}}>✓ Simpan Susunan Pemain</button></div>
                </div>}
              </div>
              <div className="panel scout-score-panel compact-score-panel video-analysis-scoreboard">
                <div className="scout-topline"><div><h2>Scoreboard</h2></div><span className="live-pill"><i/> VIDEO ANALYSIS</span></div>
                <div className="scoreboard compact-scoreboard">
                  <div className="score-team home-score"><select className="video-score-team-select" aria-label="Pilih tim Home untuk Video Analysis" value={videoHomeTeam} onChange={e=>{setVideoHomeTeam(e.target.value);setHomeName(e.target.value);}}><option value="">Pilih Tim Home</option>{teamNames.filter(t=>t!==videoAwayTeam).map(t=><option key={t} value={t}>{t}</option>)}</select><strong>{homeScore}</strong></div>
                  <div className="score-middle"><span>SET</span><b>{setNumber}</b><small className="set-wins-indicator">{setsWon.Home} – {setsWon.Away} SET</small><small>VS</small><small className="serve-indicator">SERVIS: {servingSide}</small>{matchFinished&&<small className="match-finished-indicator">MATCH SELESAI</small>}</div>
                  <div className="score-team away-score"><select className="video-score-team-select" aria-label="Pilih tim Away untuk Video Analysis" value={videoAwayTeam} onChange={e=>{setVideoAwayTeam(e.target.value);setAwayName(e.target.value);}}><option value="">Pilih Tim Away</option>{teamNames.filter(t=>t!==videoHomeTeam).map(t=><option key={t} value={t}>{t}</option>)}</select><strong>{awayScore}</strong></div>
                </div>
                <div className="scout-toolbar video-analysis-score-toolbar">
                  <label className="current-set-indicator">SET <b>{setNumber}</b></label>
                  <button className="outline-btn" onClick={resetMatchScore}>↺ Reset Score</button>
                  <button className="outline-btn" disabled={!scoreHistory.length} onClick={()=>{undoScore();setVideoScoutLog(l=>["Undo poin otomatis terakhir",...l]);}}>↶ Undo Point</button>
                  <button className="outline-btn" onClick={()=>{setHomeScore(awayScore);setAwayScore(homeScore);setVideoScoutLog(l=>["Pergantian sisi lapangan",...l]);}}>⇄ Switch Sides</button>
                </div>
              </div>
          </div>
          <div className="video-analysis-stage video-analysis-stage-v2 video-analysis-stage-court-only video-analysis-two-column video-analysis-stage-two-column">
            <section className="panel video-analysis-source-panel">
              <label className="video-analysis-url-label">TAUTAN YOUTUBE
                <div className="video-analysis-url-row">
                  <input className="video-analysis-url-input" type="url" value={analysisVideoUrl} onChange={e=>setAnalysisVideoUrl(e.target.value)} placeholder="Tempel link YouTube atau YouTube Live" onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();setAnalysisVideoName("load");}}}/>
                  <button type="button" className="video-analysis-confirm-url" aria-label="Tampilkan video YouTube" title="Tampilkan video YouTube" onClick={()=>setAnalysisVideoName("load")}>✓</button>
                </div>
              </label>
              <div className="video-analysis-screen" key={`${analysisVideoUrl}-${analysisVideoName}`}>
                {analysisVideoName==="load" && analysisVideoUrl.trim() ? (()=>{const resolved=resolveAnalysisVideoUrl(analysisVideoUrl);return resolved.kind==="embed"?<iframe className="analysis-video-frame" src={resolved.url} title="Pemutar YouTube untuk analisis pertandingan" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen />:<div className="video-empty"><span>ⓘ</span><b>Link YouTube tidak valid</b><small>Gunakan link youtube.com/watch?v=..., youtu.be/..., youtube.com/shorts/..., atau youtube.com/live/....</small></div>;})() : <div className="video-empty"><span>▶</span><b>Belum ada video YouTube</b><small>Tempel link YouTube, lalu tekan ✓.</small></div>}
              </div>
              <p className="video-analysis-source-hint">Video YouTube ditampilkan melalui pemutar sematan. Video harus dapat diakses dan mengizinkan pemutaran di situs lain.</p>
            </section>
            <section className={`panel video-court-mirror ${videoSubstitutionTarget ? "video-substitution-open" : ""}`}>
              <h2 className="video-court-section-title">Visualisasi Lapangan</h2>
              {(videoSubstitutionTarget||videoLiberoTarget)&&<div className="video-substitution-picker video-substitution-picker-overlay" style={{top:`${videoSubstitutionPickerTop}px`}}><div className="video-substitution-picker-head"><b>{videoLiberoTarget?"Pilih pemain L / MD cadangan atau kembalikan pemain sebelumnya":"Pilih pemain selain Libero dan MD"} · {videoSideTeam((videoLiberoTarget||videoSubstitutionTarget)!.side)} · P{(videoLiberoTarget||videoSubstitutionTarget)!.position}</b><button type="button" className="text-btn" onClick={()=>{setVideoSubstitutionTarget(null);setVideoLiberoTarget(null);setVideoSubstitutionSelection("");}}>✕</button></div><div className="video-substitution-options">{(videoLiberoTarget?getVideoLiberoCandidates(videoLiberoTarget.side,videoLiberoTarget.position):getVideoSubstitutionCandidates(videoSubstitutionTarget!.side,videoSubstitutionTarget!.position)).map((player,index)=><button type="button" className="video-substitution-option" key={`${(videoLiberoTarget||videoSubstitutionTarget)!.side}-${player.id}`} onClick={()=>videoLiberoTarget?applyVideoLibero(String(player.no)):applyVideoSubstitution(String(player.no))}><em>{index+1}.</em><b>#{player.no}</b><span>{videoPositionAbbreviation(player.pos)}</span><small>{player.name}</small></button>)}</div></div>}
              <div className="court-layout manual-court-layout video-manual-court-layout">
                <div className="volleyball-court">
                  <div className="court-half home-half">
                    <div className="court-team-label">{videoHomeTeam||"HOME"}</div>
                    <div className="player-grid">{[{p:4,r:"DEPAN"},{p:3,r:"DEPAN"},{p:2,r:"DEPAN"},{p:5,r:"BELAKANG"},{p:6,r:"BELAKANG"},{p:1,r:"BELAKANG"}].map(({p,r})=>{const no=videoLineups.Home[p];const athlete=teamRoster(videoHomeTeam).find(player=>player.no===Number(no));return <div className="player-box manual-player-box video-lineup-player" data-position={p} key={`video-home-${p}`}><small>{r==="DEPAN"?`P${p}.DPN`:`P${p}.BLK`}</small>{no?<><b>{no}</b><span>{athlete?videoPositionAbbreviation(athlete.pos):"—"}</span></>:<b>＋</b>}<button type="button" className="video-libero-btn" title="Pertukaran Libero / MD" aria-label={`Pertukaran Libero / MD Home posisi ${p}`} onClick={e=>{e.preventDefault();e.stopPropagation();openVideoLibero("Home",p,e.currentTarget);}}>🔄</button><button type="button" className="video-substitute-btn" title={`Pergantian pemain non-libero posisi ${p}`} aria-label={`Pergantian pemain Home posisi ${p}`} onClick={e=>openVideoSubstitution("Home",p,e.currentTarget)}>🔁</button></div>})}</div>
                  </div>
                  <div className="court-net"><span>NET</span></div>
                  <div className="court-half away-half">
                    <div className="court-team-label">{videoAwayTeam||"AWAY"}</div>
                    <div className="player-grid">{[{p:2,r:"DEPAN"},{p:3,r:"DEPAN"},{p:4,r:"DEPAN"},{p:1,r:"BELAKANG"},{p:6,r:"BELAKANG"},{p:5,r:"BELAKANG"}].map(({p,r})=>{const no=videoLineups.Away[p];const athlete=teamRoster(videoAwayTeam).find(player=>player.no===Number(no));return <div className="player-box manual-player-box video-lineup-player" data-position={p} key={`video-away-${p}`}><small>{r==="DEPAN"?`P${p}.DPN`:`P${p}.BLK`}</small>{no?<><b>{no}</b><span>{athlete?videoPositionAbbreviation(athlete.pos):"—"}</span></>:<b>＋</b>}<button type="button" className="video-libero-btn" title="Pertukaran Libero / MD" aria-label={`Pertukaran Libero / MD Away posisi ${p}`} onClick={e=>{e.preventDefault();e.stopPropagation();openVideoLibero("Away",p,e.currentTarget);}}>🔄</button><button type="button" className="video-substitute-btn" title={`Pergantian pemain non-libero posisi ${p}`} aria-label={`Pergantian pemain Away posisi ${p}`} onClick={e=>openVideoSubstitution("Away",p,e.currentTarget)}>🔁</button></div>})}</div>
                  </div>
                </div>
              </div>
              <div className="video-court-fill-count"><span>Home: {Object.keys(videoLineups.Home).filter(k=>Number(k)>=1&&Number(k)<=6).length}/6 posisi terisi</span><span>Away: {Object.keys(videoLineups.Away).filter(k=>Number(k)>=1&&Number(k)<=6).length}/6 posisi terisi</span></div>
              <div className="court-legend"><span>🔵 Home</span><span>🟣 Away</span><span>Input pemain Video Analysis terpisah dari rotasi Live Scouting.</span></div>
            </section>
          </div>
          <section className="panel analysis-code-panel">
            <div className="panel-head"><div><h2>⌨ Input Kode Analisis</h2></div></div>
            <div className="analysis-code-entry"><input aria-label="Masukkan kode analisis Video Analysis" disabled={matchFinished} value={analysisCodeDraft} onChange={e=>setAnalysisCodeDraft(e.target.value.toUpperCase())} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();recordAnalysisCode("video");}}} placeholder="Masukkan kode analisis, lalu tekan ENTER" /></div>
          </section>
          <div className="scout-bottom-grid video-analysis-bottom-grid">
          <section className="panel action-panel video-analysis-technique-panel">
            <div className="panel-head"><div><h2>⌨ Pencatatan Teknik</h2><p>Pilih tim, pemain, teknik, dan hasil sentuhan.</p></div></div>
            <div className="scout-entry-grid">
              <label>Tim<select value={scoutSide} onChange={e=>{setScoutSide(e.target.value as "Home"|"Away");setScoutPlayer("");}}><option>Home</option><option>Away</option></select></label>
              <label>Pemain<select value={scoutPlayer} onChange={e=>setScoutPlayer(e.target.value)}><option value="">Pilih pemain</option>{Array.from(new Set(Object.entries(videoLineups[scoutSide]||{}).filter(([position,no])=>Number(position)>=1&&Number(position)<=6&&!!no).map(([,no])=>teamRoster(scoutSide==="Home"?videoHomeTeam:videoAwayTeam).find(player=>player.no===Number(no))).filter(Boolean).map(player=>playerLabel(player!)))).map((v,i)=><option key={`video-court-${i}`} value={v}>{v} · Lapangan Video</option>)}</select></label>
              <label>Teknik<select value={scoutAction} onChange={e=>{setScoutAction(e.target.value);const opts:Record<string,string[]>={Servis:["Ace","Berhasil","Error"],Receive:["Perfect","Positive","Negative","Error"],Set:["Good","Error"],Attack:["Kill","Berhasil","Blocked","Error"],Block:["Point","Touch","Error"],Dig:["Berhasil","Gagal"],Defense:["Berhasil","Gagal"],"Unforced Error":["Error"]};setScoutResult(opts[e.target.value]?.[0]||"Berhasil");}}>{["Servis","Receive","Set","Attack","Block","Dig","Defense","Unforced Error"].map(a=><option key={a}>{a}</option>)}</select></label>
              <label>Hasil<select value={scoutResult} onChange={e=>setScoutResult(e.target.value)}>{({Servis:["Ace","Berhasil","Error"],Receive:["Perfect","Positive","Negative","Error"],Set:["Good","Error"],Attack:["Kill","Berhasil","Blocked","Error"],Block:["Point","Touch","Error"],Dig:["Berhasil","Gagal"],Defense:["Berhasil","Gagal"],"Unforced Error":["Error"]} as Record<string,string[]>)[scoutAction].map(v=><option key={v}>{v}</option>)}</select></label>
            </div>
            <div className="serve-control"><span>PEMAIN SERVIS SAAT INI</span><b>{servingSide==="Home"?(videoHomeTeam||homeName||"Tim Home"):(videoAwayTeam||awayName||"Tim Away")}</b><small>Rotasi otomatis diterapkan saat tim penerima memenangkan rally.</small><button type="button" className="outline-btn" onClick={()=>{const next=servingSide==="Home"?"Away":"Home";setServingSide(next);if(homeScore===0&&awayScore===0)setSetOpeningServer(next);}}>⇄ Ubah Pemegang Servis</button></div>
            {scoutAction==="Receive"&&renderZonePicker(selectedReceiveArea,n=>setSelectedReceiveArea(n||null),"AREA RECEIVE")}{scoutAction==="Attack"&&renderZonePicker(selectedAttackTargetArea,n=>setSelectedAttackTargetArea(n||null),"AREA SASARAN SERANGAN") }<button className="primary-btn scout-record-btn" disabled={!scoutPlayer||matchFinished} onClick={()=>recordTechnique("video")}>＋ Catat Teknik & Perbarui Skor Otomatis</button>
            <div className="scout-event-summary"><b>Rekap Event Tercatat</b><div>{["Servis","Receive","Attack","Block","Dig","Unforced Error"].map(action=><span key={action}>{action}<strong>{scoutEvents.filter(e=>(e.source||"live")==="video"&&e.action===action).length}</strong></span>)}</div></div>
          </section>
          <section className="panel log-panel video-analysis-log-panel">
            <div className="panel-head"><div><h2>◷ Riwayat Rally &amp; Event</h2><p>Catatan terbaru pertandingan dari Video Analysis.</p></div><div style={{display:"flex",gap:10}}><button className="text-btn" disabled={!videoScoutLog.length} onClick={()=>setVideoScoutLog(l=>l.slice(1))}>Undo Event</button><button className="text-btn" disabled={!videoScoutLog.length} onClick={()=>setVideoScoutLog([])}>Clear log</button></div></div>
            {videoScoutLog.length===0?<p className="log-empty">Belum ada kejadian tercatat melalui Video Analysis.</p>:<div className="log-list">{videoScoutLog.map((item,i)=><div className="log-item" key={`video-${item}-${i}`}><span>{String(videoScoutLog.length-i).padStart(2,"0")}</span>{item}</div>)}</div>}
            <div className="match-notes"><label>Catatan Pertandingan</label><textarea value={videoMatchNotes} onChange={e=>setVideoMatchNotes(e.target.value)} placeholder="Tulis catatan situasi pertandingan, strategi, atau evaluasi rally..." /></div>
          </section>
          </div>
        </div>}
        {page === "Statistik" && statisticsTab === "Player Statistics" && (() => {
          const filteredPlayers = playerMatchStats.filter(p => playerAnalysisTeam === "All" || p.side === playerAnalysisTeam);
          const selected = filteredPlayers.find(p => `${p.side}::${p.player}` === playerAnalysisSelection) || filteredPlayers[0] || null;
          const selectedEvents = selected ? analysisEvents.filter(e => e.side === selected.side && e.player === selected.player) : [];
          const attempts = (action:string) => selectedEvents.filter(e=>e.action===action);
          const attackAttempts = attempts("Attack");
          const serveAttempts = attempts("Servis");
          const receiveAttempts = attempts("Receive");
          const attackSuccess = attackAttempts.filter(e=>e.result==="Kill").length;
          const serveSuccess = serveAttempts.filter(e=>e.result==="Ace" || e.result==="Berhasil").length;
          const receiveSuccess = receiveAttempts.filter(e=>e.result==="Perfect" || e.result==="Positive").length;
          const percent = (n:number,d:number) => d ? `${Math.round(n/d*100)}%` : "—";
          const history = selected ? playerMatchArchives.filter(a=>a.players.some(p=>p.side===selected.side && p.player===selected.player)).map(a=>({archive:a,stats:a.players.find(p=>p.side===selected.side && p.player===selected.player)!})) : [];
          return <div className="player-analysis-page">
            <section className="player-analysis-hero"><div><span className="player-analysis-kicker">INDIVIDUAL PERFORMANCE CENTER</span><h2>Analisis Performa Individu</h2><p>Analisis performa pemain berdasarkan metode pencatatan yang dipilih.</p></div><div className="player-analysis-count"><b>{playerMatchStats.length}</b><span>PEMAIN TERCATAT</span></div></section>
            <section className="panel player-analysis-filter"><div className="player-analysis-filter-copy"><b>Pilih Atlet</b><small>Pilih tim dan pemain untuk melihat ringkasan performanya.</small></div><div className="player-analysis-controls"><select aria-label="Filter tim pemain" value={playerAnalysisTeam} onChange={e=>{setPlayerAnalysisTeam(e.target.value as "Home"|"Away"|"All");setPlayerAnalysisSelection("");}}><option value="All">Semua Tim</option><option value="Home">{homeName||teamNames[0]||"Tim Home"}</option><option value="Away">{awayName||teamNames[1]||"Tim Away"}</option></select><select aria-label="Pilih pemain" value={selected?`${selected.side}::${selected.player}`:""} onChange={e=>setPlayerAnalysisSelection(e.target.value)} disabled={!filteredPlayers.length}><option value="">{filteredPlayers.length?"Pilih pemain":"Belum ada pemain tercatat"}</option>{filteredPlayers.map(p=><option key={`${p.side}::${p.player}`} value={`${p.side}::${p.player}`}>{p.player} · {p.side==="Home"?(homeName||teamNames[0]||"Home"):(awayName||teamNames[1]||"Away")}</option>)}</select></div></section>
            {selected ? <><section className="player-analysis-profile"><div className={`player-analysis-avatar ${selected.side.toLowerCase()}`}>{selected.player.trim().charAt(0).toUpperCase()}</div><div className="player-analysis-profile-copy"><span>{selected.side==="Home"?(homeName||teamNames[0]||"TIM HOME"):(awayName||teamNames[1]||"TIM AWAY")}</span><h3>{selected.player}</h3><small>{matchName.trim() || "Pertandingan aktif"} · Data saat ini</small></div><div className="player-analysis-score"><b>{selected.mvpScore}</b><small>SKOR KONTRIBUSI</small></div></section>
              <div className="player-analysis-metrics"><article className="panel player-analysis-metric"><span className="metric-symbol">↗</span><small>ATTACK SUCCESS</small><strong>{percent(attackSuccess,attackAttempts.length)}</strong><p>{attackSuccess} berhasil / {attackAttempts.length} percobaan</p></article><article className="panel player-analysis-metric"><span className="metric-symbol">⌁</span><small>SERVICE SUCCESS</small><strong>{percent(serveSuccess,serveAttempts.length)}</strong><p>{serveSuccess} berhasil / {serveAttempts.length} servis</p></article><article className="panel player-analysis-metric"><span className="metric-symbol">◎</span><small>RECEIVE SUCCESS</small><strong>{percent(receiveSuccess,receiveAttempts.length)}</strong><p>{receiveSuccess} positif / {receiveAttempts.length} receive</p></article><article className="panel player-analysis-metric"><span className="metric-symbol">▣</span><small>BLOCK POINT</small><strong>{selected.block}</strong><p>Poin block tercatat</p></article><article className="panel player-analysis-metric metric-errors"><span className="metric-symbol">!</span><small>TOTAL ERROR</small><strong>{selected.errors}</strong><p>Kesalahan yang tercatat</p></article></div>
              <section className="panel player-analysis-history"><div className="panel-head"><div><h3>Riwayat Performa Pertandingan</h3><p>Rekam jejak pemain dari pertandingan yang telah selesai dan tersimpan.</p></div><span className="count">{history.length} PERTANDINGAN</span></div>{history.length ? <div className="table-wrap"><table><thead><tr><th>PERTANDINGAN</th><th>TANGGAL</th><th>ATTACK POINT</th><th>ACE</th><th>RECEIVE BERHASIL</th><th>BLOCK POINT</th><th>ERROR</th><th>SKOR</th></tr></thead><tbody>{history.map(({archive,stats})=><tr key={archive.id}><td><b>{archive.matchName}</b><small className="player-history-teams">{archive.homeName} vs {archive.awayName}</small></td><td>{archive.date}</td><td>{stats.attack}</td><td>{stats.ace}</td><td>{stats.receivePositive}/{stats.receive}</td><td>{stats.block}</td><td>{stats.errors}</td><td><b>{stats.mvpScore}</b></td></tr>)}</tbody></table></div> : <div className="player-analysis-empty"><span>▤</span><b>Riwayat pertandingan belum tersedia</b><p>Setelah pertandingan selesai, statistik pemain akan otomatis disimpan di sini. Riwayat baru mulai terkumpul sejak fitur ini dipasang.</p></div>}</section>
            </> : <div className="panel player-analysis-empty"><span>♙</span><b>Belum ada data performa pemain</b><p>Pastikan roster sudah diisi, lalu catat aksi setiap pemain melalui Live Scouting atau Video Analysis. Data akan muncul otomatis di halaman ini.</p><button className="primary-btn" onClick={()=>setPage("Live Scouting")}>Mulai Live Scouting</button></div>}
            <div className="player-analysis-footnote">Persentase dihitung dari event pemain yang tercatat. Riwayat pertandingan disimpan pada browser/perangkat ini; data lama yang belum pernah diarsipkan tidak dapat ditampilkan kembali secara otomatis.</div>
          </div>;
        })()}
        {page === "Statistik" && <div className="analysis-source-toolbar"><div><b>METODE SUMBER ANALISIS</b><small>Statistik di bawah ini hanya menampilkan metode yang dipilih.</small></div><select aria-label="Pilih metode sumber statistik" value={analysisSource} onChange={e=>setAnalysisSource(e.target.value as "live"|"video")}><option value="live">Live Scouting</option><option value="video">Video Analysis</option></select></div>}
        {page === "Statistik" && <div className="statistics-workspace-tabs" role="tablist" aria-label="Pilihan statistik">
          {(["Player Statistics","Team Statistics","Match Analysis"] as const).map((tab)=> <button key={tab} role="tab" aria-selected={statisticsTab===tab} className={statisticsTab===tab?"active":""} onClick={()=>setStatisticsTab(tab)}>{tab==="Player Statistics"?"♙  Player Statistics":tab==="Team Statistics"?"▧  Team Statistics":"⌁  Match Analysis"}</button>)}
        </div>}
        {page === "Statistik" && statisticsTab === "Match Analysis" && <div className="analysis-workspace">{playerMatchStats.length > 0 && <section className="panel match-mvp-panel analysis-mvp-panel"><div className="mvp-badge">🏆 MVP MATCH</div><div className="mvp-main"><div><span className="eyebrow">MOST VALUABLE PLAYER</span><h2>{mvpPlayers.map(p=>p.player).join(" / ")}</h2><p>{mvpPlayers.map(p=>p.side==="Home"?homeName||teamNames[0]||"Home":awayName||teamNames[1]||"Away").filter((v,i,a)=>a.indexOf(v)===i).join(" · ")}</p></div><strong>{playerMatchStats[0].mvpScore}<small>POIN MVP</small></strong></div><p className="mvp-explain">MVP ditentukan dari kontribusi event yang tercatat: ace, attack point, dan block point (+3); set berhasil (+2); receive positif/perfect (+1/+2); dig dan defense berhasil (+1); kesalahan (-1). Jika nilai tertinggi sama, MVP ditampilkan bersama.</p></section>}<div className="panel analysis-selector"><div className="panel-head"><div><h2>Mode Analisis Tim</h2><p>Pilih analisis satu tim atau perbandingan dua tim.</p></div><span className="count">TEAM ANALYSIS</span></div><div className="analysis-mode-tabs"><button className={analysisMode==="single"?"active":""} onClick={()=>setAnalysisMode("single")}>◎ Analisis 1 Tim</button><button className={analysisMode==="compare"?"active":""} onClick={()=>setAnalysisMode("compare")}>⇄ Analisis 2 Tim</button></div><div className="analysis-team-selects"><label>{analysisMode==="single"?"PILIH TIM":"TIM A"}<select value={analysisTeamA} onChange={e=>setAnalysisTeamA(e.target.value)}>{teamNames.map(t=><option key={t}>{t}</option>)}</select></label>{analysisMode==="compare"&&<><div className="analysis-vs">VS</div><label>TIM B<select value={analysisTeamB} onChange={e=>setAnalysisTeamB(e.target.value)}>{teamNames.filter(t=>t!==analysisTeamA).map(t=><option key={t}>{t}</option>)}</select></label></>}</div></div>
          {(()=>{const a=teamMetrics(analysisTeamA),b=teamMetrics(analysisTeamB);const readyA=a.roster>=6,readyB=b.roster>=6;const metrics:[string,keyof typeof a,string][]=[["Attack point","attack","Serangan"],["Service ace","ace","Servis ace"],["Block point","block","Block"],["Dig / receive","dig","Dig / receive"],["Assist","assist","Assist"],["Errors","errors","Kesalahan"]];return <><div className="analysis-readiness"><span>ⓘ</span>{analysisMode==="single"?`${analysisTeamA}: ${a.roster}/25 pemain. ${readyA?"Roster memenuhi minimal 6 pemain.":"Tambahkan pemain hingga minimal 6 agar analisis tim lebih representatif."}`:`${analysisTeamA}: ${a.roster}/25 pemain · ${analysisTeamB}: ${b.roster}/25 pemain. Analisis akan lebih representatif jika masing-masing tim memiliki minimal 6 pemain.`}</div><div className={`analysis-results ${analysisMode==="single"?"single-analysis":""}`}>{[analysisTeamA,...(analysisMode==="compare"?[analysisTeamB]:[])].map((team,i)=>{const m=i===0?a:b;return <div className="panel analysis-team-panel" key={team}><div className="analysis-team-heading"><div><span className="eyebrow">{analysisMode==="single"?"TEAM PERFORMANCE":"TEAM "+(i===0?"A":"B")}</span><h2>{team}</h2></div><span className="count">{m.roster} PEMAIN</span></div><div className="analysis-metric-grid">{metrics.map(([label,key,desc])=><div className="analysis-metric" key={key}><small>{label}</small><b>{m[key]}</b><span>{desc}</span></div>)}</div></div>})}</div>{analysisMode==="compare"&&<div className="panel analysis-comparison"><div className="panel-head"><div><h2>Perbandingan Statistik</h2><p>Selisih nilai berdasarkan akumulasi statistik pemain yang terdaftar.</p></div></div>{metrics.map(([label,key])=>{const max=Math.max(a[key],b[key],1);return <div className="compare-row" key={key}><div><span>{label}</span><b>{a[key]} : {b[key]}</b></div><div className="compare-bars"><i style={{width:`${a[key]/max*50}%`}}/><i style={{width:`${b[key]/max*50}%`}}/></div></div>})}<div className="compare-legend"><span>■ {analysisTeamA}</span><span>■ {analysisTeamB}</span></div></div>}</>})()}
        </div>}
        {page === "Live Scouting" && <div className="scouting-workspace">
          <div className="panel scout-score-panel compact-score-panel">
            <div className="scout-topline"><div><h2>Live Scouting Board</h2></div><span className="live-pill"><i/> LIVE SESSION</span></div>
            <div className="scoreboard compact-scoreboard">
              <div className="score-team home-score"><select aria-label="Pilih tim Home" value={homeName} onChange={e=>{setHomeName(e.target.value);setVideoHomeTeam(e.target.value);setHomeLineup(["","","","","",""]);setHomeLineupNumbers(["","","","","","","",""]);setHomeLibero("");setHomeLiberoTarget(null);setHomePendingLiberoTarget("");setHomeReserve("");}}><option value="">Pilih Tim Home</option>{teamNames.map(t=><option key={t} value={t}>{t}</option>)}</select><strong>{homeScore}</strong></div>
              <div className="score-middle"><span>SET</span><b>{setNumber}</b><small className="set-wins-indicator">{setsWon.Home} – {setsWon.Away} SET</small><small>VS</small><small className="serve-indicator">SERVIS: {servingSide}</small>{matchFinished&&<small className="match-finished-indicator">MATCH SELESAI</small>}</div>
              <div className="score-team away-score"><select aria-label="Pilih tim Away" value={awayName} onChange={e=>{setAwayName(e.target.value);setVideoAwayTeam(e.target.value);setAwayLineup(["","","","","",""]);setAwayLineupNumbers(["","","","","","","",""]);setAwayLibero("");setAwayLiberoTarget(null);setAwayPendingLiberoTarget("");setAwayReserve("");}}><option value="">Pilih Tim Away</option>{teamNames.filter(t=>t!==homeName).map(t=><option key={t} value={t}>{t}</option>)}</select><strong>{awayScore}</strong></div>
            </div>
            <div className="scout-toolbar"><label className="current-set-indicator">SET <b>{setNumber}</b></label><button className="outline-btn" onClick={resetMatchScore}>↺ Reset Score</button><button className="outline-btn" disabled={!scoreHistory.length} onClick={()=>{undoScore();setScoutLog(l=>["Undo poin otomatis terakhir",...l]);}}>↶ Undo Point</button><button className="outline-btn" onClick={()=>{setHomeScore(awayScore);setAwayScore(homeScore);setScoutLog(l=>["Pergantian sisi lapangan",...l]);}}>⇄ Switch Sides</button></div>
          </div>
          <div className="panel court-panel"><div className="panel-head"><div><h2>Susunan Pemain & Visualisasi Lapangan</h2></div></div>
            <div className="court-layout manual-court-layout">
              <button type="button" className="court-libero-box home-libero-card" onClick={()=>{const external=getExternalPlayer("Home");setEditingCourtSlot({side:"Home",index:-1});setCourtNumberDraft(external.match(/^#(\d+)/)?.[1]||"");setCourtPositionDraft(external.split("·").pop()?.trim()||"OH");}}>
                <small>HOME · PEMAIN PENGGANTI</small><b>{getDisplayedExternalPlayer("Home") ? playerNumberLabel(getDisplayedExternalPlayer("Home")) : "+"}</b><span>{getDisplayedExternalPlayer("Home") ? getDisplayedExternalPlayer("Home").split("·").pop()?.trim() : "Tambah Pemain"}</span>
              </button>
              <div className="volleyball-court">
                <div className={`court-half home-half ${rotationAnimationSide==="Home"?"rotation-animating":""}`}><div className="court-team-label">{homeName||"HOME"}</div><div className="player-grid">{[{i:4,p:5,r:"BELAKANG"},{i:3,p:4,r:"DEPAN"},{i:5,p:6,r:"BELAKANG"},{i:2,p:3,r:"DEPAN"},{i:0,p:1,r:"BELAKANG"},{i:1,p:2,r:"DEPAN"}].map(({i,p,r})=>renderCourtPlayerBox("Home",i,p,r))}</div></div>
                <div className="court-net"><span>NET</span></div>
                <div className={`court-half away-half ${rotationAnimationSide==="Away"?"rotation-animating":""}`}><div className="court-team-label">{awayName||"AWAY"}</div><div className="player-grid">{[{i:1,p:2,r:"DEPAN"},{i:0,p:1,r:"BELAKANG"},{i:2,p:3,r:"DEPAN"},{i:5,p:6,r:"BELAKANG"},{i:3,p:4,r:"DEPAN"},{i:4,p:5,r:"BELAKANG"}].map(({i,p,r})=>renderCourtPlayerBox("Away",i,p,r))}</div></div>
              </div>
              <button type="button" className="court-libero-box away-libero-card" onClick={()=>{const external=getExternalPlayer("Away");setEditingCourtSlot({side:"Away",index:-1});setCourtNumberDraft(external.match(/^#(\d+)/)?.[1]||"");setCourtPositionDraft(external.split("·").pop()?.trim()||"OH");}}>
                <small>AWAY · PEMAIN PENGGANTI</small><b>{getDisplayedExternalPlayer("Away") ? playerNumberLabel(getDisplayedExternalPlayer("Away")) : "+"}</b><span>{getDisplayedExternalPlayer("Away") ? getDisplayedExternalPlayer("Away").split("·").pop()?.trim() : "Tambah Pemain"}</span>
              </button>
            </div>
            {liveTechniquePlayer&&<div className="live-tech-float" role="dialog" aria-label="Pilih teknik pemain" style={{position:"fixed",left:liveTechniquePlayer.x,top:liveTechniquePlayer.y}}>
              <div className="live-tech-float-head"><b>#{liveTechniquePlayer.player.match(/^#?(\d+)/)?.[1]||""} · P{liveTechniquePlayer.position}</b><button type="button" aria-label="Tutup panel teknik" onClick={()=>{setLiveTechniquePlayer(null);setLiveTechniqueGroup(null);}}>×</button></div>
              <div className="live-technique-buttons">{analysisCodeGroups.map(group=><button type="button" key={group.title} className={liveTechniqueGroup===group.title?"active":""} onClick={()=>setLiveTechniqueGroup(group.title)}>{group.title.replace(/^\d+\.\s*/,"")}</button>)}</div>
              {liveTechniqueGroup&&<div className="live-code-float"><div className="live-code-float-head"><b>{liveTechniqueGroup.replace(/^\d+\.\s*/,"")}</b><button type="button" onClick={()=>setLiveTechniqueGroup(null)}>×</button></div><div className="live-code-table">{analysisCodeGroups.find(g=>g.title===liveTechniqueGroup)?.items.map(item=><button type="button" className="live-code-row" key={item.code} onClick={()=>{recordTechnique("live",{side:liveTechniquePlayer.side,player:liveTechniquePlayer.player,action:item.action,result:item.result,code:item.code});setLiveTechniquePlayer(null);setLiveTechniqueGroup(null);}}><strong className="live-code-only">{item.code}</strong></button>)}</div></div>}
            </div>}
            <div className="court-legend"><span><i className="legend-home"/> Home</span><span><i className="legend-away"/> Away</span><span>Tekan kotak pemain untuk memilih teknik; tombol ✎ untuk mengedit penempatan.</span></div>
            {liveLiberoTarget && <div className="modal-backdrop court-player-backdrop" onClick={()=>setLiveLiberoTarget(null)}><div className="player-modal court-player-modal slot-substitution-modal" onClick={e=>e.stopPropagation()}><div className="modal-head"><div><span className="eyebrow">PERTUKARAN LIBERO / MD</span><h2>{liveLiberoTarget.side} · Posisi P{liveLiberoTarget.position}</h2><p>Daftar hanya menampilkan pemain L/MD yang sedang di bangku cadangan dan sesuai pasangan pergantian. Pemain sebelumnya dapat dipilih untuk kembali.</p></div><button type="button" className="modal-close" onClick={()=>setLiveLiberoTarget(null)}>×</button></div><div className="video-substitution-options live-libero-options">{getLiveLiberoCandidates(liveLiberoTarget.side,liveLiberoTarget.index).map((player,index)=><button type="button" className="video-substitution-option" key={`${liveLiberoTarget.side}-libero-${player.id}`} onClick={()=>applyLiveLibero(playerLabel(player))}><em>{index+1}.</em><b>#{player.no}</b><span>{videoPositionAbbreviation(player.pos)}</span><small>{player.name}</small></button>)}</div></div></div>}
            {slotSubstitution && <div className="modal-backdrop court-player-backdrop" onClick={()=>setSlotSubstitution(null)}><form className="player-modal court-player-modal slot-substitution-modal" onSubmit={e=>{e.preventDefault();applySlotSubstitution();}} onClick={e=>e.stopPropagation()}><div className="modal-head"><div><span className="eyebrow">PERGANTIAN PEMAIN</span><h2>{slotSubstitution.side} · Posisi {slotSubstitution.index+1}</h2><p>Pilih nomor punggung pemain yang belum berada di lapangan. Setelah pemain masuk, tekan tombol 🔁 pada pemain tersebut untuk otomatis mengembalikan pemain sebelumnya.</p></div><button type="button" className="modal-close" onClick={()=>setSlotSubstitution(null)}>×</button></div><label className="slot-substitution-label">Pemain masuk<select required value={slotSubIn} onChange={e=>setSlotSubIn(e.target.value)}><option value="">Pilih pemain pengganti</option>{getAvailableSlotSubstitutes(slotSubstitution.side,slotSubstitution.index).map(player=><option key={player.id} value={playerLabel(player)}>#{player.no} · {player.name}</option>)}</select></label><div className="modal-foot"><span>Pemain pengganti akan dipasangkan dengan pemain yang keluar. Tombol 🔁 pada pemain pengganti mengembalikan pasangan tersebut.</span><button type="submit" className="primary-btn" disabled={!slotSubIn}>🔁 Ganti Pemain</button></div></form></div>}
            {editingCourtSlot && <div className="modal-backdrop court-player-backdrop" onClick={()=>setEditingCourtSlot(null)}><form className="player-modal court-player-modal" onSubmit={e=>{e.preventDefault();const number=Number(courtNumberDraft);if(!courtNumberDraft.trim()||!Number.isInteger(number)||number<0||number>99){setNotice("Nomor punggung harus berupa angka 0–99.");return;}const label=`#${number} · ${courtPositionDraft}`;if(editingCourtSlot.index===-1){const isLiberoPosition=courtPositionDraft==="L";if(editingCourtSlot.side==="Home"){if(isLiberoPosition){setHomeLibero(label);setHomeLiberoTarget(null);setHomePendingLiberoTarget("");}else{setHomeReserve(label);}}else{if(isLiberoPosition){setAwayLibero(label);setAwayLiberoTarget(null);setAwayPendingLiberoTarget("");}else{setAwayReserve(label);}}}else{const setter=editingCourtSlot.side==="Home"?setHomeLineup:setAwayLineup;const current=editingCourtSlot.side==="Home"?homeLineup:awayLineup;if(current.some((value,index)=>index!==editingCourtSlot!.index&&value.startsWith(`#${number} ·`))){setNotice(`Nomor punggung ${number} sudah digunakan pada sisi ${editingCourtSlot.side}.`);return;}setter(old=>old.map((value,index)=>index===editingCourtSlot!.index?label:value));}setScoutSide(editingCourtSlot.side);setScoutPlayer(label);setEditingCourtSlot(null);setNotice(`Pemain ${label} dimasukkan ke susunan ${editingCourtSlot.side} dan dipilih untuk pencatatan aksi.`);}} onClick={e=>e.stopPropagation()}><div className="modal-head"><div><span className="eyebrow">INPUT PEMAIN LAPANGAN</span><h2>{editingCourtSlot.side} · {editingCourtSlot.index===-1?"Pemain Pengganti":`Posisi ${[1,2,3,4,5,6][editingCourtSlot.index]}`}</h2><p>Masukkan pemain pengganti. Pilih posisi L jika pemain ini adalah libero; posisi lain akan ditampilkan sebagai pemain cadangan sesuai posisinya.</p></div><button type="button" className="modal-close" onClick={()=>setEditingCourtSlot(null)}>×</button></div><div className="player-form-grid"><label>Nomor punggung<input autoFocus type="number" min="0" max="99" required value={courtNumberDraft} onChange={e=>setCourtNumberDraft(e.target.value)} placeholder="Contoh: 12" /></label><label>Posisi bermain<select value={courtPositionDraft} onChange={e=>setCourtPositionDraft(e.target.value)}><option value="S">S — Setter</option><option value="OH">OH — Outside Hitter</option><option value="OP">OP — Opposite</option><option value="MD">MD — Middle Blocker</option><option value="L">L — Libero</option></select></label></div><div className="modal-foot"><span>Data pemain dimasukkan langsung ke kotak lapangan.</span><button type="submit" className="primary-btn">Simpan ke Lapangan</button></div></form></div>}


          </div>
          <section className="panel analysis-code-panel">
            <div className="panel-head"><div><h2>⌨ Input Kode Analisis</h2></div></div>
            <div className="analysis-code-entry"><input aria-label="Masukkan kode analisis" autoFocus disabled={matchFinished} value={analysisCodeDraft} onChange={e=>setAnalysisCodeDraft(e.target.value.toUpperCase())} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();recordAnalysisCode();}}} placeholder="Masukkan kode analisis, lalu tekan ENTER" /></div>
          </section>
          <div className="scout-bottom-grid">
            <div className="panel action-panel"><div className="panel-head"><div><h2>Pencatatan Teknik</h2><p>Pilih tim, pemain, teknik, dan hasil sentuhan.</p></div></div>
              <div className="scout-entry-grid">
                <label>Tim<select value={scoutSide} onChange={e=>{setScoutSide(e.target.value as "Home"|"Away");setScoutPlayer("");}}><option>Home</option><option>Away</option></select></label>
                <label>Pemain<select value={scoutPlayer} onChange={e=>setScoutPlayer(e.target.value)}><option value="">Pilih pemain</option>{(scoutSide==="Home"?homeLineup:awayLineup).map((v,i)=>getDisplayedCourtPlayer(scoutSide,i)).filter(Boolean).map((v,i)=><option key={`court-${i}`} value={v}>{v} · Lapangan</option>)}{(scoutSide==="Home"?homeLibero:awayLibero)&&!(scoutSide==="Home"?homeLineup:awayLineup).some((_,i)=>getDisplayedCourtPlayer(scoutSide,i)===(scoutSide==="Home"?homeLibero:awayLibero))&&<option value={scoutSide==="Home"?homeLibero:awayLibero}>{scoutSide==="Home"?homeLibero:awayLibero} · Libero</option>}{(scoutSide==="Home"?homeReserve:awayReserve)&&<option value={scoutSide==="Home"?homeReserve:awayReserve}>{scoutSide==="Home"?homeReserve:awayReserve} · Cadangan</option>}</select></label>
                <label>Teknik<select value={scoutAction} onChange={e=>{setScoutAction(e.target.value);const opts:Record<string,string[]>={Servis:["Ace","Berhasil","Error"],Receive:["Perfect","Positive","Negative","Error"],Set:["Good","Error"],Attack:["Kill","Berhasil","Blocked","Error"],Block:["Point","Touch","Error"],Dig:["Berhasil","Gagal"],Defense:["Berhasil","Gagal"],"Unforced Error":["Error"]};setScoutResult(opts[e.target.value]?.[0]||"Berhasil");}}>{["Servis","Receive","Set","Attack","Block","Dig","Defense","Unforced Error"].map(a=><option key={a}>{a}</option>)}</select></label>
                <label>Hasil<select value={scoutResult} onChange={e=>setScoutResult(e.target.value)}>{({Servis:["Ace","Berhasil","Error"],Receive:["Perfect","Positive","Negative","Error"],Set:["Good","Error"],Attack:["Kill","Berhasil","Blocked","Error"],Block:["Point","Touch","Error"],Dig:["Berhasil","Gagal"],Defense:["Berhasil","Gagal"],"Unforced Error":["Error"]} as Record<string,string[]>)[scoutAction].map(v=><option key={v}>{v}</option>)}</select></label>
              </div>{scoutAction==="Receive"&&renderZonePicker(selectedReceiveArea,n=>setSelectedReceiveArea(n||null),"AREA RECEIVE")}{scoutAction==="Attack"&&renderZonePicker(selectedAttackTargetArea,n=>setSelectedAttackTargetArea(n||null),"AREA SASARAN SERANGAN")}<div className="serve-control"><span>PEMAIN SERVIS SAAT INI</span><b>{servingSide === "Home" ? homeName || "Tim Home" : awayName || "Tim Away"}</b><small>Rotasi otomatis diterapkan saat tim penerima memenangkan rally.</small><button type="button" className="outline-btn" onClick={()=>{const next=servingSide==="Home"?"Away":"Home";setServingSide(next);if(homeScore===0&&awayScore===0)setSetOpeningServer(next);}}>⇄ Ubah Pemegang Servis</button></div><button className="primary-btn scout-record-btn" disabled={!scoutPlayer||matchFinished} onClick={recordTechnique}>＋ Catat Teknik & Perbarui Skor Otomatis</button>
              <div className="scout-event-summary"><b>Rekap Event Tercatat</b><div>{["Servis","Receive","Attack","Block","Dig","Unforced Error"].map(action=><span key={action}>{action}<strong>{scoutEvents.filter(e=>(e.source||"live")==="live"&&e.action===action).length}</strong></span>)}</div></div>
              <div className="substitution-box"><h3>⇄ Pergantian Pemain</h3><div className="substitution-controls"><select value={subSide} onChange={e=>{setSubSide(e.target.value as "Home"|"Away");setSubOut("");setSubIn("");}}><option>Home</option><option>Away</option></select><select value={subOut} onChange={e=>setSubOut(e.target.value)}><option value="">Pemain keluar</option>{(subSide==="Home"?homeLineup:awayLineup).filter(Boolean).map((v,i)=><option key={i}>{v}</option>)}</select><select value={subIn} onChange={e=>setSubIn(e.target.value)}><option value="">Pemain masuk</option>{scoutingRoster(subSide).filter(p=>!(subSide==="Home"?homeLineup:awayLineup).includes(playerLabel(p))).map(p=><option key={p.id} value={playerLabel(p)}>{playerLabel(p)}</option>)}</select><button className="outline-btn" disabled={!subOut||!subIn} onClick={()=>{const setter=subSide==="Home"?setHomeLineup:setAwayLineup;setter(a=>a.map(v=>v===subOut?subIn:v));setScoutLog(l=>[`Pergantian ${subSide}: ${subOut} keluar, ${subIn} masuk`,...l]);setSubOut("");setSubIn("");}}>Terapkan</button></div><small>Pemain pengganti diambil dari daftar tim yang dipilih pada papan skor.</small></div>
            </div>
            <div className="panel log-panel"><div className="panel-head"><div><h2>Riwayat Rally & Event</h2><p>Catatan terbaru pertandingan.</p></div><div style={{display:"flex",gap:10}}><button className="text-btn" disabled={!scoutLog.length} onClick={()=>setScoutLog(l=>l.slice(1))}>Undo Event</button><button className="text-btn" onClick={()=>setScoutLog([])}>Clear log</button></div></div>{scoutLog.length===0?<p className="log-empty">Belum ada kejadian tercatat.</p>:<div className="log-list">{scoutLog.map((item,i)=><div className="log-item" key={`${item}-${i}`}><span>{String(scoutLog.length-i).padStart(2,"0")}</span>{item}</div>)}</div>}<div className="match-notes"><label>Catatan Pertandingan</label><textarea value={matchNotes} onChange={e=>setMatchNotes(e.target.value)} placeholder="Tulis catatan situasi pertandingan, strategi, atau evaluasi rally..." /></div></div>
          </div>
        </div>}
        {page === "Statistik" && statisticsTab === "Player Statistics" && <div className="player-match-stats-workspace">
          <div className="dashboard-data-note"><span>ⓘ</span> Statistik diperbarui otomatis dari event yang dicatat melalui Live Scouting maupun Video Analysis. Hasil tiap set dan akumulasi teknik pemain tersimpan pada pertandingan aktif.</div>
          <section className="panel match-set-summary-panel"><div className="panel-head player-set-heading"><div><h2>Hasil Set Pertandingan</h2><p>{playerStatsSetFilter === "all" ? "Pilih set untuk melihat skor dan statistik pemain pada set tersebut." : `Detail hasil dan statistik pemain pada Set ${playerStatsSetFilter}.`}</p></div><div className="player-set-tools"><label className="player-set-select-wrap"><span>SET</span><select aria-label="Pilih set statistik pemain" value={playerStatsSetFilter} onChange={e=>setPlayerStatsSetFilter(e.target.value === "all" ? "all" : Number(e.target.value))}><option value="all">Semua Set</option>{completedSets.slice().sort((a,b)=>a.set-b.set).map(result=><option key={result.set} value={result.set}>Set {result.set}</option>)}</select></label><span className="player-set-date"><small>TANGGAL</small><b>{playerStatsDate}</b></span><span className="count">{setsWon.Home} – {setsWon.Away} SET</span></div></div>{completedSets.length ? (playerStatsSetFilter === "all" ? <div className="match-set-result-list">{completedSets.slice().sort((a,b)=>a.set-b.set).map(result=><div className="match-set-result" key={result.set}><b>SET {result.set}</b><strong>{result.home} – {result.away}</strong><span>{result.winner==="Home"?(homeName||teamNames[0]||"HOME"):(awayName||teamNames[1]||"AWAY")} menang</span></div>)}</div> : selectedSetResult ? <div className="match-set-result-list selected-set-result-list"><div className="match-set-result selected-set-result"><b>HASIL SET {selectedSetResult.set}</b><strong>{selectedSetResult.home} – {selectedSetResult.away}</strong><span>{selectedSetResult.winner==="Home"?(homeName||teamNames[0]||"HOME"):(awayName||teamNames[1]||"AWAY")} memenangkan set</span><small>Waktu selesai: {selectedSetResult.time}</small></div></div> : <p className="log-empty">Belum ada hasil untuk set yang dipilih.</p>) : <p className="log-empty">Belum ada set yang selesai. Skor set akan tersimpan otomatis setelah mencapai 25 poin (set 1–4) atau 15 poin (set 5), dengan selisih minimal dua poin.</p>}</section>
          {selectedSetPlayerStats.length > 0 ? <>
            {(["Home","Away"] as const).map(side=>{const rows=selectedSetPlayerStats.filter(p=>p.side===side);const label=side==="Home"?(homeName||teamNames[0]||"HOME"):(awayName||teamNames[1]||"AWAY");return <section className={`panel player-side-panel ${side==="Home"?"home":"away"}`} key={side}><div className="panel-head"><div><h2>{side==="Home"?"🔵":"🔴"} {label}</h2><p>Statistik individu pemain {side} · {playerStatsSetFilter === "all" ? "seluruh set" : `Set ${playerStatsSetFilter}`}</p></div><span className="count">{rows.length} PEMAIN</span></div>{rows.length?<div className="table-wrap player-match-table"><table><thead><tr><th>PEMAIN</th><th>SERVIS</th><th>ACE</th><th>SERVIS ERROR</th><th>ATTACK POINT</th><th>BLOCK POINT</th><th>ASSIST</th><th>RECEIVE BERHASIL</th><th>DIG</th><th>DEFENSE</th><th>ERROR</th></tr></thead><tbody>{rows.map(p=><tr key={`${side}-${p.player}`}><td><b>{p.player}</b>{selectedSetMvpPlayers.some(m=>m.side===side&&m.player===p.player)&&<span className="mini-mvp">👑 MVP</span>}</td><td>{p.serve}</td><td>{p.ace}</td><td>{p.serveError}</td><td>{p.attack}</td><td>{p.block}</td><td>{p.assist}</td><td>{p.receivePositive}/{p.receive}</td><td>{p.dig}</td><td>{p.defense}</td><td>{p.errors}</td></tr>)}</tbody></table></div>:<div className="empty-table">Belum ada data pemain {side} pada {playerStatsSetFilter === "all" ? "pertandingan ini" : `Set ${playerStatsSetFilter}`}. Catat event melalui Live Scouting atau Video Analysis.</div>}</section>})}
            <p className="stats-footnote">Keterangan: Servis = seluruh servis yang dicatat; Receive berhasil = Perfect + Positive; Assist dihitung dari Set berhasil; Dig dan Defense dihitung dari hasil Berhasil.</p>
          </> : <div className="panel empty-state"><div className="empty-icon">▥</div><h2>Belum Ada Statistik Pemain</h2><p>Catat teknik melalui metode yang dipilih pada bagian atas. Statistik pemain akan ditampilkan sesuai metode tersebut.</p><button className="primary-btn" onClick={()=>setPage("Live Scouting")}>Buka Live Scouting</button></div>}
        </div>}
        {page === "Statistik" && statisticsTab === "Team Statistics" && <div className="team-match-workspace">
          <div className="dashboard-data-note"><span>ⓘ</span> Statistik merupakan akumulasi seluruh set yang sudah dicatat (Set 1–5 sesuai data pertandingan). Persentase dihitung dari keberhasilan dibanding total percobaan pada teknik tersebut. Tim HOME dan AWAY ditampilkan terpisah.</div>
          <section className="panel match-set-summary-panel"><div className="panel-head"><div><h2>Hasil Set Pertandingan</h2><p>Skor dan pemenang setiap set tersimpan otomatis.</p></div><span className="count">{setsWon.Home} – {setsWon.Away} SET</span></div>{completedSets.length?<div className="match-set-result-list">{completedSets.slice().sort((a,b)=>a.set-b.set).map(result=><div className="match-set-result" key={result.set}><b>SET {result.set}</b><strong>{result.home} – {result.away}</strong><span>{result.winner==="Home"?(homeName||teamNames[0]||"HOME"):(awayName||teamNames[1]||"AWAY")} menang</span></div>)}</div>:<p className="log-empty">Belum ada set yang selesai.</p>}</section>
          {["Home","Away"].map(side=>{const rows=teamMatchStats.filter(p=>p.side===side).sort((a,b)=>b.score-a.score||b.attackPoint-a.attackPoint);const rated=rows.filter(p=>p.events>0);const best=rated.length>1?Math.max(...rated.map(p=>p.score)):null;const worst=rated.length>1?Math.min(...rated.map(p=>p.score)):null;const teamLabel=side==="Home"?(homeName||teamNames[0]||"HOME"):(awayName||teamNames[1]||"AWAY");const pct=(n:number,d:number)=>d?`${Math.round(n/d*100)}%`:"—";return <section className="panel team-match-panel" key={side}><div className="panel-head"><div><h2>{side==="Home"?"🔵":"🟣"} {teamLabel}</h2><p>Rekap performa setiap pemain · seluruh set pertandingan</p></div><span className="count">{rows.length} PEMAIN</span></div>{rows.length?<><div className="team-stat-legend"><span className="best-mark">● Performa terbaik tim</span><span className="worst-mark">● Performa terendah tim</span></div><div className="table-wrap team-match-table"><table><thead><tr><th>PEMAIN</th><th>SET</th><th>SERVIS / ACE</th><th>ATTACK POINT</th><th>ATTACK %</th><th>BLOCK POINT</th><th>BLOCK %</th><th>RECEIVE BERHASIL</th><th>RECEIVE %</th><th>SET BERHASIL</th><th>DIG</th><th>DEFENSE</th><th>ERROR</th><th>SKOR PERFORMA</th></tr></thead><tbody>{rows.map(p=><tr key={`${side}-${p.player}`} className={p.events>0&&best!==null&&p.score===best?"team-best-row":p.events>0&&worst!==null&&p.score===worst?"team-worst-row":""}><td><b>{p.player}</b>{mvpPlayers.some(m=>m.side===side&&m.player===p.player)&&<span className="mini-mvp">👑 MVP</span>}{p.events>0&&best!==null&&p.score===best&&<span className="team-status-tag best-tag"> TERBAIK</span>}{p.events>0&&worst!==null&&p.score===worst&&p.score!==best&&<span className="team-status-tag worst-tag"> TERENDAH</span>}</td><td>{[...p.sets].sort((a,b)=>a-b).join(", ")}</td><td>{p.serve} / {p.ace}</td><td>{p.attackPoint}/{p.attackAttempt}</td><td>{pct(p.attackPoint,p.attackAttempt)}</td><td>{p.blockPoint}/{p.blockAttempt}</td><td>{pct(p.blockPoint,p.blockAttempt)}</td><td>{p.receiveSuccess}/{p.receiveAttempt}</td><td>{pct(p.receiveSuccess,p.receiveAttempt)}</td><td>{p.setSuccess}/{p.setAttempt} ({pct(p.setSuccess,p.setAttempt)})</td><td>{p.digSuccess}/{p.digAttempt} ({pct(p.digSuccess,p.digAttempt)})</td><td>{p.defenseSuccess}/{p.defenseAttempt} ({pct(p.defenseSuccess,p.defenseAttempt)})</td><td>{p.errors}</td><td><b>{p.score}</b></td></tr>)}</tbody></table></div><p className="stats-footnote">Format angka: berhasil/percobaan. Attack % = attack point ÷ seluruh percobaan attack; Block % = block point ÷ seluruh event block; Receive % = receive positif/perfect ÷ seluruh receive. Set menunjukkan set tempat pemain tercatat.</p></>:<div className="empty-state team-stat-empty"><div className="empty-icon">▧</div><h3>Belum ada data {side.toUpperCase()}</h3><p>Catat event pemain {side.toUpperCase()} melalui Live Scouting atau Video Analysis untuk menampilkan statistik pertandingan.</p><button className="outline-btn" onClick={()=>setPage("Live Scouting")}>Buka Live Scouting</button></div>}</section>})}
        </div>}
        {page === "Analisis Rotasi & Posisi" && (() => {
          const sideEvents = scoutEvents.filter(e => (e.source||"live") === rotationSource && (rotationTeam === "All" || e.side === rotationTeam));
          const rotations = [1,2,3,4,5,6].map(rotation => {
            const rows=sideEvents.filter(e=>e.rotation===rotation);
            const attacks=rows.filter(e=>e.action==="Attack");
            const receives=rows.filter(e=>e.action==="Receive");
            const kills=attacks.filter(e=>e.result==="Kill").length;
            const goodReceives=receives.filter(e=>e.result==="Perfect"||e.result==="Positive").length;
            const errors=rows.filter(e=>e.result==="Error"||e.result==="Blocked"||e.result==="Gagal").length;
            return {rotation,rows:rows.length,attacks:attacks.length,kills,attackRate:attacks.length?Math.round(kills/attacks.length*100):0,receives:receives.length,goodReceives,receiveRate:receives.length?Math.round(goodReceives/receives.length*100):0,errors};
          });
          const attackRows=["OH","OP","MD","S","L"].map(pos=>{const a=sideEvents.filter(e=>e.action==="Attack"&&e.playerPosition===pos);const k=a.filter(e=>e.result==="Kill").length;return {pos,total:a.length,kills:k,rate:a.length?Math.round(k/a.length*100):0};});
          const receiveAreas=[1,2,3,4,5,6].map(area=>{const a=sideEvents.filter(e=>e.action==="Receive"&&e.courtArea===area);return {area,total:a.length,good:a.filter(e=>e.result==="Perfect"||e.result==="Positive").length,errors:a.filter(e=>e.result==="Error").length};});
          const targetEvents=scoutEvents.filter(e=>(e.source||"live")===rotationSource&&e.action==="Attack"&&(rotationTeam==="All"||e.side!==(rotationTeam)));
          const targetAreas=[1,2,3,4,5,6].map(area=>({area,total:targetEvents.filter(e=>e.targetArea===area).length}));
          const maxTarget=Math.max(1,...targetAreas.map(a=>a.total));
          return <div className="rotation-analysis-page">
            <section className="rotation-analysis-hero"><div><span className="eyebrow">TACTICAL INSIGHT · MATCHMETRIC VB 2</span><h2>Analisis Rotasi dan Posisi</h2><p>Evaluasi performa enam rotasi, efektivitas serangan, kualitas receive, dan sasaran serangan berdasarkan event yang dicatat.</p></div><div className="rotation-analysis-controls"><label>SUMBER DATA<select value={rotationSource} onChange={e=>setRotationSource(e.target.value as "live"|"video") }><option value="live">Live Scouting</option><option value="video">Video Analysis</option></select></label><label>TIM<select value={rotationTeam} onChange={e=>setRotationTeam(e.target.value as "Home"|"Away"|"All")}><option value="All">Semua Tim</option><option value="Home">Home</option><option value="Away">Away</option></select></label></div></section>
            <div className="rotation-current-grid"><div className="panel"><small>ROTASI SAAT INI · HOME</small><strong>{rotationNumbers[rotationSource].Home}</strong><span>{homeName||"Home"}</span></div><div className="panel"><small>ROTASI SAAT INI · AWAY</small><strong>{rotationNumbers[rotationSource].Away}</strong><span>{awayName||"Away"}</span></div><div className="panel"><small>TOTAL EVENT TERANALISIS</small><strong>{sideEvents.length}</strong><span>Event dengan metadata rotasi</span></div></div>
            <section className="panel rotation-table-panel"><div className="panel-head"><div><h3>Performa berdasarkan rotasi 1–6</h3><p>Data rotasi dicatat saat event terjadi.</p></div></div><div className="rotation-table-wrap"><table><thead><tr><th>Rotasi</th><th>Event</th><th>Attack</th><th>Kill</th><th>Attack %</th><th>Receive</th><th>Receive baik</th><th>Receive %</th><th>Error</th></tr></thead><tbody>{rotations.map(r=><tr key={r.rotation}><td><b>R{r.rotation}</b></td><td>{r.rows}</td><td>{r.attacks}</td><td>{r.kills}</td><td>{r.attacks?r.attackRate+"%":"—"}</td><td>{r.receives}</td><td>{r.goodReceives}</td><td>{r.receives?r.receiveRate+"%":"—"}</td><td>{r.errors}</td></tr>)}</tbody></table></div></section>
            <div className="rotation-analysis-columns"><section className="panel"><div className="panel-head"><div><h3>Efektivitas serangan berdasarkan posisi</h3><p>Kill dibanding total attack yang dicatat.</p></div></div>{attackRows.map(r=><div className="rotation-bar-row" key={r.pos}><b>{r.pos}</b><div><i style={{width:`${r.rate}%`}}/></div><span>{r.total?`${r.kills}/${r.total} · ${r.rate}%`:"—"}</span></div>)}</section><section className="panel"><div className="panel-head"><div><h3>Receive berdasarkan area</h3><p>Pilih area saat mencatat teknik Receive.</p></div></div><div className="rotation-area-grid">{receiveAreas.map(a=><div key={a.area}><b>Zona {a.area}</b><strong>{a.total}</strong><small>Baik {a.good} · Error {a.errors}</small></div>)}</div></section></div>
            <section className="panel rotation-heatmap-panel"><div className="panel-head"><div><h3>Peta sasaran serangan lawan</h3><p>Jumlah attack dari lawan yang diarahkan ke setiap area tim yang dipilih.</p></div></div><div className="rotation-heatmap-court">{[4,3,2,5,6,1].map(area=>{const count=targetAreas.find(a=>a.area===area)?.total||0;return <div key={area} style={{opacity:.35+.65*(count/maxTarget)}}><b>{area}</b><strong>{count}</strong><small>serangan</small></div>})}</div><small className="rotation-data-note">Area tanpa pencatatan sasaran tidak dihitung. Data lama yang belum memiliki metadata rotasi/area tidak dimasukkan ke pemetaan ini.</small></section>
          </div>;
        })()}
        {page === "Heatmap Lapangan" && (() => {
          const rows = scoutEvents.filter(e => (e.source||"live") === heatmapSource && e.set > 0 && (heatmapSet === "all" || e.set === heatmapSet));
          const relevant = rows.filter(e => heatmapMode === "attack" ? e.action === "Attack" && e.side === heatmapTeam && e.targetArea != null : heatmapMode === "serve" ? e.action === "Servis" && e.side === heatmapTeam && e.serveTargetArea != null : heatmapMode === "receive" ? e.action === "Receive" && e.side === heatmapTeam && e.courtArea != null : e.action === "Attack" && e.side !== heatmapTeam && e.targetArea != null);
          const zoneOf = (e: typeof rows[number]) => heatmapMode === "receive" ? e.courtArea : heatmapMode === "serve" ? e.serveTargetArea : e.targetArea;
          const zones = [4,3,2,5,6,1].map(area => { const events = relevant.filter(e => zoneOf(e) === area); const good = heatmapMode === "attack" ? events.filter(e=>e.result==="Kill").length : heatmapMode === "serve" ? events.filter(e=>e.result==="Ace"||e.result==="Berhasil").length : heatmapMode === "receive" ? events.filter(e=>e.result==="Error"||e.result==="Negative").length : events.filter(e=>e.result==="Kill").length; return {area,total:events.length,good,rate:events.length?Math.round(good/events.length*100):0}; });
          const max = Math.max(1,...zones.map(z=>z.total));
          const selected = zones.find(z=>z.area===heatmapSelectedZone);
          const title = ({attack:"Sasaran serangan tim",serve:"Sasaran servis tim",receive:"Kegagalan receive",defense:"Area pertahanan yang ditembus"} as const)[heatmapMode];
          return <div className="rotation-analysis-page heatmap-page">
            <section className="rotation-analysis-hero"><div><span className="eyebrow">COURT INSIGHT · MATCHMETRIC VB 2</span><h2>Heatmap Lapangan</h2><p>Pemetaan distribusi sasaran serangan, servis, kegagalan receive, dan area pertahanan yang ditembus berdasarkan area yang dicatat.</p></div><div className="rotation-analysis-controls"><label>SUMBER DATA<select value={heatmapSource} onChange={e=>setHeatmapSource(e.target.value as "live"|"video")}><option value="live">Live Scouting</option><option value="video">Video Analysis</option></select></label><label>TIM YANG DIANALISIS<select value={heatmapTeam} onChange={e=>setHeatmapTeam(e.target.value as "Home"|"Away")}><option value="Home">Home</option><option value="Away">Away</option></select></label><label>SET<select value={heatmapSet} onChange={e=>setHeatmapSet(e.target.value==="all"?"all":Number(e.target.value))}><option value="all">Semua Set</option>{[1,2,3,4,5].map(n=><option value={n} key={n}>Set {n}</option>)}</select></label></div></section>
            <section className="panel heatmap-filter-panel"><div className="panel-head"><div><h3>Kategori pemetaan</h3><p>Pilih jenis kejadian yang ingin ditampilkan pada lapangan.</p></div></div><div className="heatmap-mode-tabs">{([{id:"attack",label:"🎯 Sasaran Attack"},{id:"serve",label:"🏐 Sasaran Servis"},{id:"receive",label:"⚠️ Kegagalan Receive"},{id:"defense",label:"🛡️ Pertahanan Ditembus"}] as const).map(m=><button type="button" key={m.id} className={heatmapMode===m.id?"active":""} onClick={()=>{setHeatmapMode(m.id);setHeatmapSelectedZone(null);}}>{m.label}</button>)}</div></section>
            <section className="panel heatmap-main-panel"><div className="panel-head"><div><h3>{title}</h3><p>{heatmapMode==="attack"?"Zona pada lapangan lawan yang menjadi sasaran attack tim terpilih.":heatmapMode==="serve"?"Zona pada lapangan lawan yang menjadi sasaran servis tim terpilih.":heatmapMode==="receive"?"Zona lapangan tim terpilih saat receive tercatat Negative atau Error.":"Zona lapangan tim terpilih yang menjadi sasaran attack lawan."}</p></div><span className="count">{relevant.length} EVENT AREA</span></div>
              <div className="heatmap-court-wrap"><div className="heatmap-court-label">AREA DEPAN NET</div><div className="rotation-heatmap-court heatmap-interactive-court">{zones.map(z=><button type="button" key={z.area} className={heatmapSelectedZone===z.area?"chosen":""} onClick={()=>setHeatmapSelectedZone(heatmapSelectedZone===z.area?null:z.area)} style={{opacity:z.total?(.35+.65*z.total/max):.22}} aria-pressed={heatmapSelectedZone===z.area}><b>ZONA {z.area}</b><strong>{z.total}</strong><small>{heatmapMode==="receive"?"gagal/poor":"event"}</small></button>)}</div><div className="heatmap-court-label">AREA BELAKANG</div></div>
              <div className="heatmap-detail-grid"><div className="heatmap-detail-card"><small>TOTAL EVENT TERPETAKAN</small><strong>{relevant.length}</strong><span>{heatmapTeam} · {heatmapSet==="all"?"Semua set":`Set ${heatmapSet}`}</span></div><div className="heatmap-detail-card"><small>AREA PALING SERING</small><strong>{relevant.length?`Zona ${zones.slice().sort((a,b)=>b.total-a.total)[0].area}`:"—"}</strong><span>{relevant.length?`${Math.max(...zones.map(z=>z.total))} event`:"Belum ada data area"}</span></div><div className="heatmap-detail-card"><small>{heatmapMode==="receive"?"RECEIVE NEGATIVE / ERROR":"PROPORSI EVENT DI AREA TERPILIH"}</small><strong>{selected?`${selected.rate}%`:"—"}</strong><span>{selected?`${selected.good} dari ${selected.total} event pada Zona ${selected.area}`:"Pilih salah satu zona"}</span></div></div>
              {selected&&<div className="heatmap-selected-note"><b>Zona {selected.area}</b><span>{selected.total} event tercatat · {selected.good} event kategori {heatmapMode==="receive"?"Negative/Error":"attack menghasilkan poin (Kill)"} · {selected.rate}%.</span></div>}
              <div className="heatmap-zone-table"><table><thead><tr><th>ZONA</th><th>JUMLAH EVENT</th><th>PROPORSI / INDIKATOR</th></tr></thead><tbody>{zones.map(z=><tr key={z.area} className={heatmapSelectedZone===z.area?"selected-row":""} onClick={()=>setHeatmapSelectedZone(z.area)}><td><b>Zona {z.area}</b></td><td>{z.total}</td><td>{z.total?`${z.rate}% (${z.good})`:"—"}</td></tr>)}</tbody></table></div>
              <small className="rotation-data-note">Heatmap hanya menghitung event yang memiliki data area. Untuk kategori receive, indikator kegagalan mencakup hasil Negative dan Error. Untuk pertahanan ditembus, yang dihitung adalah sasaran attack lawan pada lapangan tim terpilih. Data lama tanpa area sasaran tidak dapat dipetakan dan tidak dianggap sebagai nol.</small>
            </section>
          </div>;
        })()}
        {page === "Reports" && (() => {
          const events = analysisEvents;
          const teamLabel = (side:"Home"|"Away") => side === "Home" ? (homeName || teamNames[0] || "HOME") : (awayName || teamNames[1] || "AWAY");
          const count = (side:"Home"|"Away", action:string, results?:string[]) => events.filter(e=>e.side===side && e.action===action && (!results || results.includes(e.result))).length;
          const pct = (n:number,d:number) => d ? Math.round(n/d*100) : null;
          const homePts = events.filter(e=>e.pointSide==="Home").length;
          const awayPts = events.filter(e=>e.pointSide==="Away").length;
          const sideStats = (["Home","Away"] as const).map(side=>{
            const attacks=count(side,"Attack"), kills=count(side,"Attack",["Kill"]), serves=count(side,"Servis"), aces=count(side,"Servis",["Ace"]), serveErrors=count(side,"Servis",["Error"]), receives=count(side,"Receive"), positive=count(side,"Receive",["Perfect","Positive"]), receiveErrors=count(side,"Receive",["Negative","Error"]), blocks=count(side,"Block"), blockPoints=count(side,"Block",["Point"]), errors=events.filter(e=>e.side===side && ((e.action==="Unforced Error"&&e.result==="Error") || ["Error","Gagal"].includes(e.result))).length;
            return {side,name:teamLabel(side),attacks,kills,attackPct:pct(kills,attacks),serves,aces,serveErrors,receives,positive,receiveErrors,receivePct:pct(positive,receives),blocks,blockPoints,errors,points:side==="Home"?homePts:awayPts};
          });
          const setNumbers=[...new Set([...events.map(e=>e.set),...completedSets.map(x=>x.set)])].sort((a,b)=>a-b);
          const setStats=setNumbers.map(set=>{const ev=events.filter(e=>e.set===set);const done=completedSets.find(x=>x.set===set);const h=ev.filter(e=>e.pointSide==="Home").length;const a=ev.filter(e=>e.pointSide==="Away").length;const atk=ev.filter(e=>e.action==="Attack");const kills=atk.filter(e=>e.result==="Kill").length;return {set,score:done?`${done.home}–${done.away}`:`${h}–${a}*`,events:ev.length,attack:pct(kills,atk.length),winner:done?teamLabel(done.winner):"Belum selesai"};});
          const strengths:string[]=[]; const focus:string[]=[];
          sideStats.forEach(st=>{
            if(st.attackPct!==null && st.attackPct>=45) strengths.push(`${st.name}: efektivitas attack ${st.attackPct}% (${st.kills}/${st.attacks} percobaan).`);
            if(st.receivePct!==null && st.receivePct>=65) strengths.push(`${st.name}: receive positif/perfect ${st.receivePct}% (${st.positive}/${st.receives}).`);
            if(st.aces>0) strengths.push(`${st.name}: menghasilkan ${st.aces} ace dari ${st.serves} servis tercatat.`);
            if(st.attackPct!==null && st.attackPct<35) focus.push(`${st.name}: evaluasi kualitas penyelesaian attack; keberhasilan ${st.attackPct}% (${st.kills}/${st.attacks}).`);
            if(st.receivePct!==null && st.receivePct<55) focus.push(`${st.name}: tingkatkan kualitas receive; positif/perfect ${st.receivePct}% (${st.positive}/${st.receives}), dengan ${st.receiveErrors} hasil Negative/Error.`);
            if(st.serveErrors>0) focus.push(`${st.name}: evaluasi konsistensi servis; terdapat ${st.serveErrors} error dari ${st.serves} servis.`);
            if(st.errors>0) focus.push(`${st.name}: tinjau pengendalian kesalahan; ${st.errors} event berlabel Error/Gagal tercatat pada data.`);
          });
          const reportPlayers=teamMatchStats.filter(p=>p.events>0).sort((a,b)=>a.side.localeCompare(b.side)||b.score-a.score);
          const noData=events.length===0;
          return <div className="reports-workspace report-evaluation-workspace">
            <section className="report-hero"><div className="report-hero-copy"><span className="report-kicker">MATCH REVIEW · DATA-BASED EVALUATION</span><h2>Laporan Evaluasi Otomatis</h2><p>Laporan disusun dari event pertandingan yang benar-benar tercatat pada metode terpilih.</p></div><div className="report-hero-actions"><div className="report-source-box"><label htmlFor="report-source">SUMBER DATA</label><select id="report-source" value={analysisSource} onChange={e=>setAnalysisSource(e.target.value as "live"|"video")}><option value="live">Live Scouting</option><option value="video">Video Analysis</option></select><small>Aktif: {analysisSource==="live"?"Live Scouting":"Video Analysis"}</small></div><div className="report-hero-export"><button className="outline-btn" onClick={exportMatchExcel}>📊 EXPORT EXCEL</button><button className="primary-btn" onClick={exportMatchPdf}>📄 EXPORT PDF</button></div></div></section>
            <section className="report-summary-grid"><div className="report-summary-card"><small>TOTAL EVENT</small><strong>{events.length}</strong><span>Catatan pada metode terpilih</span></div><div className="report-summary-card"><small>POIN TERCATAT</small><strong>{homePts+awayPts}</strong><span>{teamLabel("Home")} {homePts} · {teamLabel("Away")} {awayPts}</span></div><div className="report-summary-card"><small>SET TEREKAM</small><strong>{setNumbers.length}</strong><span>{completedSets.length} set selesai</span></div><div className="report-summary-card"><small>PEMAIN AKTIF</small><strong>{reportPlayers.length}</strong><span>Pemain dengan minimal satu event</span></div></section>
            {noData?<section className="panel report-empty"><div>▤</div><h3>Belum ada data untuk dibuatkan laporan</h3><p>Belum ditemukan event pada metode <b>{analysisSource==="live"?"Live Scouting":"Video Analysis"}</b>. Pilih metode yang memiliki catatan atau lakukan pencatatan pertandingan terlebih dahulu.</p></section>:<>
              <section className="panel report-section"><div className="report-section-head"><div><span>01 · TEAM OVERVIEW</span><h3>Statistik Keseluruhan Tim</h3></div><small>{events.length} event dianalisis</small></div><div className="table-wrap"><table><thead><tr><th>TIM</th><th>POIN EVENT</th><th>ATTACK</th><th>ATTACK %</th><th>ACE</th><th>SERVIS ERROR</th><th>RECEIVE POSITIF</th><th>RECEIVE %</th><th>BLOCK POINT</th><th>ERROR/GAGAL</th></tr></thead><tbody>{sideStats.map(st=><tr key={st.side}><td><b>{st.name}</b></td><td>{st.points}</td><td>{st.kills}/{st.attacks}</td><td>{st.attackPct===null?"—":`${st.attackPct}%`}</td><td>{st.aces}</td><td>{st.serveErrors}</td><td>{st.positive}/{st.receives}</td><td>{st.receivePct===null?"—":`${st.receivePct}%`}</td><td>{st.blockPoints}/{st.blocks}</td><td>{st.errors}</td></tr>)}</tbody></table></div><p className="report-footnote">Persentase hanya dihitung jika terdapat percobaan tercatat. Poin event dihitung dari event dengan pointSide; bukan pengganti skor resmi set.</p></section>
              <section className="panel report-section"><div className="report-section-head"><div><span>02 · PLAYER REVIEW</span><h3>Statistik Setiap Pemain</h3></div><small>{reportPlayers.length} pemain memiliki data</small></div><div className="table-wrap"><table><thead><tr><th>PEMAIN</th><th>TIM</th><th>EVENT</th><th>ATTACK</th><th>BLOCK</th><th>RECEIVE</th><th>SET</th><th>DIG</th><th>DEFENSE</th><th>ERROR</th><th>SKOR</th></tr></thead><tbody>{reportPlayers.map(p=><tr key={`${p.side}-${p.player}`}><td><b>{p.player}</b></td><td>{teamLabel(p.side)}</td><td>{p.events}</td><td>{p.attackPoint}/{p.attackAttempt}</td><td>{p.blockPoint}/{p.blockAttempt}</td><td>{p.receiveSuccess}/{p.receiveAttempt}</td><td>{p.setSuccess}/{p.setAttempt}</td><td>{p.digSuccess}/{p.digAttempt}</td><td>{p.defenseSuccess}/{p.defenseAttempt}</td><td>{p.errors}</td><td><b>{p.score}</b></td></tr>)}</tbody></table></div><p className="report-footnote">Skor performa mengikuti bobot kontribusi event yang digunakan pada statistik pemain aplikasi. Pemain tanpa event tidak ditampilkan agar tidak disalahartikan sebagai performa nol.</p></section>
              <section className="panel report-section"><div className="report-section-head"><div><span>03 · SET-BY-SET</span><h3>Performa Set</h3></div><small>Skor bertanda * merupakan hitungan poin dari event, bukan skor resmi set</small></div><div className="report-set-grid">{setStats.map(st=><div className="report-set-card" key={st.set}><span>SET {st.set}</span><strong>{st.score}</strong><small>{st.winner}</small><div>{st.events} event · Attack {st.attack===null?"—":`${st.attack}%`}</div></div>)}</div></section>
              <section className="report-insight-grid"><div className="panel report-insight-card"><div className="report-section-head"><div><span>04 · POSITIVE FINDINGS</span><h3>Kelebihan yang Terlihat</h3></div></div>{strengths.length?<ul>{strengths.map((x,i)=><li key={i}>{x}</li>)}</ul>:<p className="report-muted">Belum ada indikator kelebihan yang memenuhi ambang evaluasi. Data tetap ditampilkan tanpa membuat kesimpulan.</p>}</div><div className="panel report-insight-card"><div className="report-section-head"><div><span>05 · REVIEW POINTS</span><h3>Aspek yang Perlu Dievaluasi</h3></div></div>{focus.length?<ul>{focus.map((x,i)=><li key={i}>{x}</li>)}</ul>:<p className="report-muted">Belum ada indikator evaluasi yang memenuhi ambang. Periksa jumlah event dan kelengkapan pencatatan.</p>}</div></section>
              <section className="panel report-section"><div className="report-section-head"><div><span>06 · NEXT TRAINING FOCUS</span><h3>Rekomendasi Fokus Latihan Berikutnya</h3></div><small>Berbasis ambang statistik yang tercatat</small></div>{focus.length?<ol className="report-recommendations">{focus.map((x,i)=><li key={i}><b>{i+1}. Fokus latihan</b><span>{x}</span><small>Dasar rekomendasi: angka percobaan dan hasil event yang tercantum di atas.</small></li>)}</ol>:<p className="report-muted">Belum ada rekomendasi spesifik yang dapat diberikan dari data ini. Tambahkan pencatatan yang cukup sebelum menetapkan fokus latihan.</p>}<p className="report-footnote">Aturan ringkas: attack di bawah 35% dan receive di bawah 55% ditandai untuk evaluasi; attack minimal 45% dan receive minimal 65% ditandai sebagai indikator positif. Ini merupakan ambang bantu aplikasi, bukan standar universal. Rekomendasi tidak dibuat untuk kategori yang tidak memiliki percobaan tercatat.</p></section>
            </>}
          </div>;
        })()}
        {comingSoon && <div className="panel empty-state"><div className="empty-icon">{nav.find(n => n.label === page)?.icon}</div><h2>{page} Workspace</h2><p>Modul ini sudah disiapkan di navigasi MATCHMETRIC VB 2. Fungsinya akan ditambahkan bertahap pada versi berikutnya.</p><button className="outline-btn" onClick={() => setPage("Dashboard")}>Back to Dashboard</button></div>}
        <footer>MATCHMETRIC VB 2 <span>·</span> Volleyball Performance & Analysis System <span className="footer-right">BUILD 0.1.0</span></footer>
      </section>
    </main>
  </div>;
}

function Stat({label, value, change, icon}: {label:string; value:string; change:string; icon:string}) {
  return <div className="stat-card"><div className="stat-top"><span>{label}</span><i>{icon}</i></div><div className="stat-value">{value}</div><div className="stat-change">{change}</div></div>;
}

const css = `
@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Manrope:wght@400;500;600;700;800&display=swap');
:root{font-family:'DM Sans',sans-serif;color:#172033;background:#f5f7fb;font-synthesis:none;text-rendering:optimizeLegibility}*{box-sizing:border-box}body{margin:0;min-width:320px}.app{min-height:100vh;display:flex}.sidebar{width:250px;background:#101a2c;color:#c2ccdc;display:flex;flex-direction:column;padding:27px 17px 20px;position:fixed;inset:0 auto 0 0}.brand{display:flex;align-items:center;gap:11px;padding:0 9px 39px}.brand-mark{width:38px;height:38px;border-radius:11px;background:#2768e8;color:white;display:grid;place-items:center;font:800 15px Manrope;box-shadow:0 5px 16px #1e5bcb55}.brand b{font:800 11px Manrope;letter-spacing:.45px;color:#fff;line-height:1.35;font-weight:800}.brand b span{color:#fff;font-weight:800}.brand small{display:block;font-size:8px;letter-spacing:1.2px;color:#7f91ad;margin-top:3px}.side-label,.eyebrow{font-size:9px;font-weight:700;letter-spacing:1.5px;color:#8494ad}.side-label{padding:0 12px 12px}.sidebar nav{display:grid;gap:5px}.nav-item{height:43px;border:0;background:transparent;color:#aab7ca;text-align:left;border-radius:8px;padding:0 12px;display:flex;align-items:center;gap:12px;font:500 12px 'DM Sans';cursor:pointer}.nav-item:hover{background:#1b2a43;color:white}.nav-item.active{background:#245ed0;color:white;box-shadow:0 5px 14px #0a122455}.nav-icon{width:22px;height:22px;flex:0 0 22px;display:grid;place-items:center;color:#bcd6fb}.nav-svg{width:21px;height:21px;display:block;transition:transform .18s ease}.nav-item:hover .nav-svg{transform:translateY(-1px)}.nav-item.active .nav-icon{color:#174d86}.live-dot{width:6px;height:6px;border-radius:50%;background:#36d69a;margin-left:auto}.sidebar-bottom{margin-top:auto;padding:14px 10px 0;border-top:1px solid #26344a}.status{font-size:9px;letter-spacing:1px;color:#91a3bc;margin-bottom:9px}.status span{display:inline-block;width:6px;height:6px;background:#34d399;border-radius:50%;margin-right:7px}.sidebar-bottom small{font-size:8px;letter-spacing:.8px;color:#657791}.main{margin-left:250px;width:calc(100% - 250px)}.topbar{height:66px;background:#fff;border-bottom:1px solid #e9edf4;display:flex;align-items:center;justify-content:space-between;padding:0 38px}.crumb{font-size:11px;color:#8995a8;letter-spacing:.5px}.crumb span{padding:0 10px;color:#c5ccd7}.crumb b{color:#344056;font-weight:600}.top-right{display:flex;align-items:center;gap:18px}.date{font-size:9px;color:#8a96a8;letter-spacing:1px}.avatar{width:31px;height:31px;border-radius:50%;background:#eaf1ff;color:#2768df;display:grid;place-items:center;font-size:10px;font-weight:700}.content{max-width:1450px;margin:auto;padding:36px 39px 22px}.heading-row{display:flex;align-items:flex-end;justify-content:space-between;margin-bottom:26px}.eyebrow{color:#477be0;margin-bottom:8px}h1,h2,p{margin-top:0}h1{font:800 27px Manrope;margin-bottom:6px;letter-spacing:-.8px;color:#17243a}.subheading{font-size:12px;color:#8792a4;margin:0}.heading-actions{display:flex;gap:9px}.primary-btn,.outline-btn{border-radius:7px;padding:10px 14px;font:600 11px 'DM Sans';cursor:pointer}.primary-btn{border:1px solid #2865dc;background:#2865dc;color:#fff;box-shadow:0 4px 10px #2865dc25}.primary-btn:hover{background:#1d55c2}.outline-btn{border:1px solid #dce3ed;background:#fff;color:#536176}.stats-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:15px;margin-bottom:18px}.stat-card,.panel{background:white;border:1px solid #e9edf3;border-radius:10px;box-shadow:0 2px 8px #172b4d05}.stat-card{padding:18px 19px}.stat-top{display:flex;justify-content:space-between;align-items:center;color:#8792a3;font-size:9px;font-weight:700;letter-spacing:.8px}.stat-top i{font-style:normal;width:30px;height:30px;background:#edf3ff;color:#3974e5;border-radius:8px;display:grid;place-items:center;font-size:16px}.stat-value{font:800 27px Manrope;color:#1a2940;margin:11px 0 2px}.stat-change{font-size:10px;color:#8c98aa}.section-grid{display:grid;grid-template-columns:1.25fr 1fr;gap:16px;margin-bottom:17px}.panel{padding:20px}.panel-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:17px}.panel-head h2{font:700 14px Manrope;color:#1d2a40;margin:0 0 4px}.panel-head p{font-size:10px;color:#929cad;margin:0}.text-btn{border:0;background:none;color:#3973df;font:600 10px 'DM Sans';cursor:pointer}.team-row{display:flex;align-items:center;padding:13px 0;border-top:1px solid #f0f2f6;gap:12px}.team-badge{width:37px;height:37px;border-radius:9px;display:grid;place-items:center;font-weight:700;font-size:11px}.blue{background:#eaf1ff;color:#3470dc}.purple{background:#f1edff;color:#8162d6}.team-info{flex:1}.team-info b{display:block;font-size:11px;color:#27344a}.team-info small{display:block;color:#9aa4b3;font-size:9px;margin-top:3px}.team-row strong{font:700 14px Manrope;color:#29364b;text-align:right}.team-row strong small{display:block;font:600 7px 'DM Sans';color:#9aa4b3;letter-spacing:.7px}.tag{font-size:8px;font-weight:700;letter-spacing:.5px;color:#16966a;background:#e8f8f1;padding:5px 7px;border-radius:4px}.quick-panel{padding-bottom:10px}.quick-link{width:100%;display:flex;align-items:center;gap:11px;padding:10px 0;border:0;border-top:1px solid #f0f2f6;background:white;text-align:left;cursor:pointer}.quick-icon{width:32px;height:32px;background:#eff4ff;color:#3973df;border-radius:8px;display:grid;place-items:center;font-size:16px}.quick-link span:nth-child(2){flex:1}.quick-link b{display:block;font-size:10px;color:#344056}.quick-link small{display:block;font-size:9px;color:#98a2b1;margin-top:3px}.quick-link i{font-style:normal;color:#8b9ab0}.activity{margin-bottom:15px}.muted,.count{font-size:8px;color:#9aa5b5;letter-spacing:.9px;font-weight:700}.activity-row{display:flex;align-items:center;gap:11px;padding:11px 0;border-top:1px solid #f0f2f6}.activity-icon{width:30px;height:30px;display:grid;place-items:center;background:#f0f4fb;border-radius:8px;color:#5478b9}.activity-row div{flex:1}.activity-row b{display:block;font-size:10px;color:#344056}.activity-row small{display:block;font-size:9px;color:#98a2b1;margin-top:3px}.activity-row time{font-size:9px;color:#a2abba}.notice{background:#edf5ff;border:1px solid #d8e7ff;color:#3567b7;padding:10px 13px;border-radius:7px;font-size:11px;margin:-10px 0 17px;cursor:pointer}.notice b{float:right}.filters{display:flex;gap:9px;margin:5px 0 15px}.filters input,.filters select{height:35px;border:1px solid #e1e6ef;border-radius:6px;padding:0 11px;font:11px 'DM Sans';color:#536176;background:white}.filters input{width:260px}.table-wrap{overflow:auto}table{width:100%;border-collapse:collapse;text-align:left}th{font-size:8px;letter-spacing:.8px;color:#98a3b2;background:#f8f9fc;padding:12px}td{font-size:10px;color:#647187;padding:13px 12px;border-bottom:1px solid #f0f2f6}td b{color:#29364b}.scout-placeholder,.empty-state{text-align:center;padding:65px 20px}.scout-symbol,.empty-icon{font-size:34px;color:#3973df;margin-bottom:13px}.scout-placeholder h2,.empty-state h2{font:800 19px Manrope;margin:7px 0}.scout-placeholder p,.empty-state p{font-size:11px;color:#8995a6;margin:0 auto 20px;max-width:440px;line-height:1.7}.empty-state{margin-top:5px}footer{font-size:9px;color:#9aa4b3;padding:15px 2px;border-top:1px solid #e8edf3;margin-top:24px}footer span{padding:0 4px}.footer-right{float:right;letter-spacing:1px;font-size:8px}@media(max-width:1000px){.sidebar{width:210px}.main{margin-left:210px;width:calc(100% - 210px)}.stats-grid{grid-template-columns:repeat(2,1fr)}.section-grid{grid-template-columns:1fr}.content{padding:28px 22px}}
.scouting-workspace .manual-court-layout .home-libero-card,.scouting-workspace .manual-court-layout .away-libero-card{visibility:hidden!important;pointer-events:none!important}
.scouting-workspace{display:grid;gap:16px}.scout-score-panel{padding:20px 22px}.scout-topline{display:flex;justify-content:space-between;align-items:center}.scout-topline h2{font:800 17px Manrope;margin:0;color:#1d2a40}.live-pill{font-size:8px;letter-spacing:1px;color:#15966a;background:#e8f8f1;border-radius:20px;padding:7px 10px;font-weight:700}.live-pill i{display:inline-block;width:6px;height:6px;border-radius:50%;background:#20bd83;margin-right:6px}.scoreboard{display:grid;grid-template-columns:1fr 70px 1fr;align-items:center;gap:18px;margin:18px 0}.score-team{display:grid;justify-items:center;gap:7px;padding:13px;border-radius:10px;background:#f2f6ff}.away-score{background:#f6f2ff}.score-team input{width:100%;max-width:240px;text-align:center;border:0;background:transparent;color:#2c4775;font:700 11px Manrope;outline:none}.score-team strong{font:800 48px Manrope;color:#1e3e78}.away-score strong{color:#684ca5}.score-add{border:0;border-radius:6px;background:#2865dc;color:white;padding:8px 13px;font:700 9px 'DM Sans';cursor:pointer}.away-add{background:#7656c6}.score-middle{text-align:center;color:#8995a6}.score-middle span,.score-middle small{display:block;font-size:8px;letter-spacing:1px}.score-middle b{font:800 22px Manrope;color:#344056;display:block}.score-middle small{margin-top:5px}.scout-toolbar{display:flex;gap:8px;align-items:center;flex-wrap:wrap;border-top:1px solid #eef1f5;padding-top:13px}.scout-toolbar label{font-size:9px;color:#8995a6;font-weight:700;display:flex;align-items:center;gap:7px}.scout-toolbar select,.action-controls select{height:34px;border:1px solid #e1e6ef;border-radius:6px;padding:0 10px;background:white;color:#536176;font:10px 'DM Sans'}.scout-toolbar .outline-btn{padding:8px 11px}.court-panel{overflow:hidden}.court-layout{display:grid;grid-template-columns:110px minmax(0,1fr) 110px;gap:12px;align-items:center}.libero-column{display:grid;gap:8px;align-content:center}.libero-caption{text-align:center;font-size:8px;font-weight:700;letter-spacing:.8px;color:#8995a6}.libero-box{min-height:74px;border:1px dashed #3973df;background:#edf4ff;border-radius:8px;color:#2d63bd;font:700 9px 'DM Sans';display:flex;flex-direction:column;align-items:center;justify-content:center;gap:7px;cursor:pointer;overflow-wrap:anywhere}.libero-box span{font-size:19px}.away-libero{border-color:#8065cb;background:#f3efff;color:#7255b7}.volleyball-court{min-height:270px;display:grid;grid-template-columns:1fr 12px 1fr;border:3px solid #d79a58;border-radius:4px;background:#f6d9b3;position:relative;overflow:hidden}.court-half{padding:12px 10px;display:flex;flex-direction:column;gap:10px;background:repeating-linear-gradient(0deg,transparent,transparent 49%,#fff5 50%,transparent 51%)}.away-half{background-color:#f2d1ad}.court-team-label{text-align:center;font-size:8px;font-weight:800;letter-spacing:.7px;color:#77502e;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.player-grid{flex:1;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-template-rows:repeat(2,minmax(75px,1fr));gap:8px}.player-box{border:1px solid #7fa4e8;border-radius:7px;background:#eaf2ff;color:#2859a6;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:5px;cursor:pointer;min-width:0;padding:5px}.player-box b{font:800 16px Manrope;max-width:100%;overflow:hidden;text-overflow:ellipsis}.player-box small{font-size:7px;letter-spacing:.4px}.player-box span{font-size:7px;opacity:.65}.away-player{border-color:#aa94dc;background:#f1edff;color:#694ca9}.court-net{background:repeating-linear-gradient(0deg,#39465a 0,#39465a 3px,#e9edf2 3px,#e9edf2 6px);display:grid;place-items:center;z-index:1}.court-net span{writing-mode:vertical-rl;transform:rotate(180deg);font-size:7px;font-weight:800;letter-spacing:1px;background:#fff;padding:4px 2px;color:#39465a}.court-legend{display:flex;justify-content:center;gap:18px;flex-wrap:wrap;margin-top:14px;font-size:8px;color:#8995a6}.court-legend i{display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:5px}.legend-home{background:#3973df}.legend-away{background:#8065cb}.scout-bottom-grid{display:grid;grid-template-columns:.8fr 1.2fr;gap:16px}.action-controls{display:flex;gap:8px;flex-wrap:wrap}.action-controls select{flex:1;min-width:130px}.log-empty{font-size:10px;color:#9aa4b3}.log-list{max-height:190px;overflow:auto}.log-item{display:flex;gap:12px;padding:8px 0;border-top:1px solid #f0f2f6;font-size:9px;color:#56647a}.log-item span{color:#9aa5b5;font-weight:700}
@media(max-width:650px){.court-layout{grid-template-columns:1fr 1fr;}.volleyball-court{grid-column:1 / -1;grid-row:1;}.libero-column{grid-row:2}.scout-bottom-grid{grid-template-columns:1fr}.scoreboard{gap:6px;grid-template-columns:1fr 45px 1fr}.score-team strong{font-size:36px}.court-panel{padding:12px}.player-grid{gap:4px}.player-box b{font-size:12px}.sidebar{width:60px;padding:18px 8px}.brand{padding:0 3px 30px}.brand>div:last-child,.side-label,.nav-item:not(.active){font-size:0}.brand-mark{width:38px;flex:none}.nav-item{font-size:0;padding:0;justify-content:center}.nav-icon{width:22px;height:22px}.nav-item.active{font-size:0}.sidebar-bottom{display:none}.main{margin-left:60px;width:calc(100% - 60px)}.topbar{padding:0 15px}.date{display:none}.content{padding:25px 14px}.heading-row{align-items:flex-start;gap:15px;flex-direction:column}.stats-grid{gap:9px}.stat-card{padding:13px}.stat-value{font-size:23px}.filters{flex-direction:column}.filters input{width:100%}}
`;

const style = document.createElement("style");
style.textContent = css + "\n.dashboard-workspace{display:grid;gap:16px}.dashboard-data-note{display:flex;align-items:center;gap:8px;padding:10px 13px;background:#f1f6ff;border:1px solid #dce8fb;border-radius:7px;color:#627895;font-size:10px}.dashboard-data-note span{font-size:14px;color:#3973df}.dashboard-kpis{margin-bottom:0}.dashboard-main-grid{display:grid;grid-template-columns:1fr 1fr;gap:16px}.schedule-badge,.chart-period{font-size:8px;letter-spacing:.8px;font-weight:800;color:#16865f;background:#eaf8f1;padding:6px 8px;border-radius:5px}.next-match-date{display:flex;align-items:center;gap:12px;padding:12px 0 15px;border-bottom:1px solid #f0f2f6}.next-match-date>b{font:800 29px Manrope;color:#2d66cf}.next-match-date span strong,.next-match-date span small{display:block}.next-match-date span strong{font-size:11px;color:#344056}.next-match-date span small{font-size:9px;color:#9aa4b3;margin-top:3px}.match-versus{display:flex;justify-content:space-around;align-items:center;padding:18px 5px 14px}.match-side{display:grid;justify-items:center;gap:5px;min-width:95px}.match-emblem{width:38px;height:38px;border-radius:10px;display:grid;place-items:center;font:800 12px Manrope}.home-emblem{background:#eaf1ff;color:#3973df}.away-emblem{background:#f1edff;color:#8065cb}.match-side>b{font-size:10px;color:#344056}.match-side>small{font-size:7px;letter-spacing:1px;color:#9aa4b3}.versus-mark{font:800 10px Manrope;color:#a0a9b7}.match-meta{display:flex;gap:16px;flex-wrap:wrap;border-top:1px solid #f0f2f6;padding:11px 0;color:#8995a6;font-size:9px}.dashboard-action{display:flex;justify-content:space-between;align-items:center;width:100%;padding:11px 0 0;border:0;border-top:1px solid #f0f2f6;background:none;color:#3973df;font:600 9px 'DM Sans';cursor:pointer;text-align:left}.dashboard-action b{font-size:14px}.result-item{display:flex;align-items:center;gap:11px;padding:12px 0;border-top:1px solid #f0f2f6}.result-date{width:43px;flex:none;text-align:center;color:#52647e;font-size:8px;font-weight:800}.result-date small{display:block;color:#a0aaba;font-size:7px;margin-top:3px}.result-detail{flex:1;min-width:0}.result-detail>b{display:block;font-size:9px;color:#344056;white-space:nowrap}.result-detail>b span{color:#a0aaba;font-weight:500;padding:0 3px}.result-detail>small{display:block;font-size:8px;color:#9aa4b3;margin-top:4px}.result-score{text-align:right;min-width:48px}.result-score>b{font:800 14px Manrope;color:#344056}.result-score>small{display:block;font-size:7px;font-weight:800;letter-spacing:.5px;margin-top:3px}.win-label{color:#15966a}.loss-label{color:#d17b45}.dashboard-lower-grid{grid-template-columns:1.25fr .75fr}.chart-period{color:#7f8ca0;background:#f2f5f9}.performance-chart{display:grid;grid-template-columns:34px 1fr;gap:7px;height:190px;margin-top:8px}.chart-y-labels{display:flex;flex-direction:column;justify-content:space-between;text-align:right;padding-bottom:23px;color:#a0aaba;font-size:8px}.chart-plot{position:relative;min-width:0}.chart-gridlines{position:absolute;inset:0 0 23px;display:flex;flex-direction:column;justify-content:space-between}.chart-gridlines i{display:block;border-top:1px dashed #e8edf4}.chart-plot svg{position:absolute;inset:0 0 23px;width:100%;height:calc(100% - 23px);overflow:visible}.chart-x-labels{position:absolute;bottom:0;left:0;right:0;display:flex;justify-content:space-between;color:#9aa4b3;font-size:7px}.chart-insight{display:flex;align-items:center;gap:7px;margin-top:10px;padding:9px;background:#f5f8fd;border-radius:6px;color:#8491a4;font-size:8px;line-height:1.5}.insight-dot{width:7px;height:7px;border-radius:50%;background:#3973df;flex:none}.summary-stat{display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-top:1px solid #f0f2f6}.summary-stat>div{display:flex;align-items:center;gap:9px}.summary-icon{width:29px;height:29px;display:grid;place-items:center;border-radius:8px;font-size:13px;font-weight:800}.attack-icon{background:#eaf1ff;color:#3973df}.serve-icon{background:#eaf8f1;color:#16966a}.block-icon{background:#f1edff;color:#8065cb}.error-icon{background:#fff2e9;color:#d17b45}.summary-stat>div span:last-child b,.summary-stat>div span:last-child small{display:block}.summary-stat>div span:last-child b{font-size:9px;color:#344056}.summary-stat>div span:last-child small{font-size:8px;color:#9aa4b3;margin-top:3px}.summary-stat>strong{font:800 15px Manrope;color:#344056}.match-summary-panel .dashboard-action{margin-top:7px}.dashboard-quick-links{display:grid;grid-template-columns:repeat(4,1fr);gap:9px}.dashboard-quick-links button{display:flex;align-items:center;gap:8px;padding:11px;border:1px solid #edf0f5;border-radius:7px;background:#fff;color:#344056;text-align:left;cursor:pointer}.dashboard-quick-links button>span{color:#3973df;font-size:15px}.dashboard-quick-links button>b{flex:1;font-size:9px}.dashboard-quick-links button>i{font-style:normal;color:#9aa4b3;font-size:12px}@media(max-width:850px){.dashboard-main-grid,.dashboard-lower-grid{grid-template-columns:1fr}.dashboard-quick-links{grid-template-columns:repeat(2,1fr)}}@media(max-width:520px){.dashboard-quick-links{grid-template-columns:1fr}.result-detail>b{white-space:normal}.match-meta{gap:9px}}\n";
style.textContent += `
.players-workspace{display:grid;gap:16px}.player-kpis{margin:0}.filters{display:flex;gap:10px;margin-bottom:15px}.filters input{flex:1;min-width:180px;height:36px;border:1px solid #e1e6ef;border-radius:6px;padding:0 11px;font:10px 'DM Sans';outline:none}.filters select{height:36px;border:1px solid #e1e6ef;border-radius:6px;padding:0 11px;background:white;color:#536176;font:10px 'DM Sans'}.table-wrap{overflow-x:auto}.table-wrap table{width:100%;border-collapse:collapse;white-space:nowrap}.table-wrap th{text-align:left;padding:11px 10px;background:#f7f9fc;color:#8995a6;font-size:8px;letter-spacing:.7px}.table-wrap td{padding:13px 10px;border-bottom:1px solid #f0f2f6;color:#5b687d;font-size:10px}.table-wrap td b{color:#29364b}.empty-table{padding:25px;text-align:center;color:#929cad;font-size:11px}.modal-backdrop{position:fixed;inset:0;background:#101a2c88;z-index:20;display:flex;align-items:center;justify-content:center;padding:20px;overflow-y:auto}.player-modal{width:min(680px,100%);max-height:90vh;overflow:auto;background:white;border-radius:13px;padding:23px;box-shadow:0 20px 70px #101a2c55}.modal-head{display:flex;justify-content:space-between;gap:15px;align-items:flex-start;margin-bottom:20px}.modal-head h2{font:800 20px Manrope;color:#1d2a40;margin:0 0 5px}.modal-head p{font-size:10px;color:#8995a6;margin:0}.modal-close{border:0;background:#f1f4f8;color:#65738a;border-radius:7px;width:30px;height:30px;font-size:20px;cursor:pointer}.profile-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:9px}.profile-grid>div{background:#f6f8fc;border:1px solid #edf0f5;border-radius:7px;padding:12px}.profile-grid small,.profile-grid b{display:block}.profile-grid small{font-size:8px;color:#929cad;letter-spacing:.5px;margin-bottom:6px}.profile-grid b{font-size:11px;color:#344056}.profile-section-title,.form-section-label{font-size:9px;font-weight:800;letter-spacing:1px;color:#52647e;margin:22px 0 11px}.profile-section-title small{font-weight:400;letter-spacing:0;color:#9aa4b3;margin-left:7px}.individual-stats{display:grid;grid-template-columns:repeat(4,1fr);gap:9px}.individual-stats>div{border:1px solid #edf0f5;border-radius:8px;padding:13px;text-align:center}.individual-stats b,.individual-stats small{display:block}.individual-stats b{font:800 20px Manrope;color:#2865dc}.individual-stats small{font-size:8px;color:#8995a6;margin-top:4px}.modal-foot{display:flex;justify-content:space-between;align-items:center;gap:12px;border-top:1px solid #edf0f5;padding-top:15px;margin-top:20px}.modal-foot span{font-size:9px;color:#929cad}.add-player-modal{width:min(760px,100%)}.player-form-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}.player-form-grid label{display:grid;gap:6px;font-size:9px;font-weight:700;color:#66748a}.player-form-grid input,.player-form-grid select{width:100%;height:36px;border:1px solid #dfe5ee;border-radius:6px;padding:0 9px;background:white;color:#344056;font:10px 'DM Sans';outline:none}.stats-form-grid{grid-template-columns:repeat(4,1fr)}.form-section-label{margin-top:18px}.modal-foot .primary-btn{white-space:nowrap}@media(max-width:600px){.profile-grid{grid-template-columns:repeat(2,1fr)}.individual-stats{grid-template-columns:repeat(2,1fr)}.player-form-grid,.stats-form-grid{grid-template-columns:repeat(2,1fr)}.player-modal{padding:17px}.modal-foot{align-items:flex-start;flex-direction:column}}
.scout-roster-overview{margin-top:18px;border-top:1px solid #edf0f5;padding-top:16px}.roster-overview-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:12px}.roster-overview-head h3{font:800 12px Manrope;color:#29364b;margin:0 0 4px}.roster-overview-head p{font-size:9px;color:#8995a6;margin:0}.roster-overview-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}.roster-side{border:1px solid #e8edf4;border-radius:9px;padding:11px;min-width:0}.roster-home{background:#f8fbff}.roster-away{background:#fbf9ff}.roster-side-title{display:flex;justify-content:space-between;gap:8px;align-items:center;margin-bottom:9px}.roster-side-title b{font:800 10px Manrope;color:#344056}.roster-side-title span{font-size:8px;color:#8995a6;white-space:nowrap}.roster-player-list{display:grid;gap:6px;max-height:245px;overflow:auto}.roster-player-row{display:grid;grid-template-columns:minmax(0,1fr) auto auto;align-items:center;gap:8px;padding:7px 8px;border:1px solid #edf0f5;border-radius:7px;background:#fff}.roster-player-id{min-width:0}.roster-player-id b,.roster-player-id small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.roster-player-id b{font-size:9px;color:#344056}.roster-player-id small{font-size:8px;color:#8995a6;margin-top:2px}.roster-role{font-size:8px;font-weight:700;border-radius:20px;padding:4px 7px;white-space:nowrap}.roster-role.assigned{background:#e8f7ef;color:#168354}.roster-role.unassigned{background:#f0f3f8;color:#75839a}.roster-quick-btn{border:1px solid #dce5f2;border-radius:5px;background:#f7faff;color:#3564a7;font-size:8px;font-weight:700;padding:5px 7px;white-space:nowrap;cursor:pointer}.roster-quick-btn:disabled{opacity:.55;cursor:default}.roster-empty{padding:14px;text-align:center;color:#8995a6;font-size:9px}.theme-dark .scout-roster-overview{border-color:#293a52}.theme-dark .roster-side{background:#17263a;border-color:#30435d}.theme-dark .roster-side-title b,.theme-dark .roster-player-id b{color:#e1eaf7}.theme-dark .roster-player-row{background:#1b2b41;border-color:#30435d}.theme-dark .roster-role.unassigned{background:#293a52;color:#bdcbe0}.theme-dark .roster-quick-btn{background:#203653;border-color:#3a587e;color:#d7e6fb}.theme-dark .roster-empty,.theme-dark .roster-player-id small,.theme-dark .roster-side-title span{color:#a4b3c8}@media(max-width:700px){.roster-overview-grid{grid-template-columns:1fr}.roster-overview-head{flex-direction:column}.roster-player-row{grid-template-columns:minmax(0,1fr) auto}.roster-quick-btn{grid-column:1/-1;width:100%}}`;
style.textContent += `
/* VOLLEYDATA THEME SYSTEM */
.app{transition:background .25s ease,color .25s ease}.theme-toggle{display:flex;align-items:center;gap:8px;border:1px solid #e1e7f0;background:#f7f9fd;color:#52627a;border-radius:999px;padding:6px 10px;font:600 10px 'DM Sans';cursor:pointer;transition:all .2s}.theme-toggle:hover{border-color:#8eaff0;transform:translateY(-1px)}.theme-toggle-icon{font-size:15px;line-height:1;color:#3973df}.theme-switch{width:25px;height:14px;border-radius:20px;background:#dce4f0;padding:2px;display:flex;align-items:center}.theme-switch b{width:10px;height:10px;border-radius:50%;background:#fff;box-shadow:0 1px 3px #0002;transition:transform .2s}.theme-dark{background:#0b1220;color:#e6edf8}.theme-dark .main{background:#0b1220}.theme-dark .topbar{background:#111c2e;border-color:#23324a}.theme-dark .crumb,.theme-dark .date{color:#94a4bb}.theme-dark .crumb b{color:#e1e9f5}.theme-dark .crumb span{color:#53647d}.theme-dark .avatar{background:#20365b;color:#8db4ff}.theme-dark .theme-toggle{background:#1a2940;border-color:#30435f;color:#d5e0ef}.theme-dark .theme-toggle-icon{color:#f5c66a}.theme-dark .theme-switch{background:#3973df}.theme-dark .theme-switch b{transform:translateX(11px)}.theme-dark .sidebar{background:#080f1c;border-right:1px solid #1b2a40}.theme-dark .nav-item:hover{background:#1b2a43}.theme-dark .content{color:#e6edf8}.theme-dark h1{color:#f0f5fc}.theme-dark .subheading{color:#94a4bb}.theme-dark .eyebrow{color:#80aaff}.theme-dark .stat-card,.theme-dark .panel{background:#131f32;border-color:#26364f;box-shadow:0 4px 18px #0002}.theme-dark .stat-top,.theme-dark .stat-change,.theme-dark .panel-head p,.theme-dark .muted,.theme-dark .count{color:#91a2ba}.theme-dark .stat-value,.theme-dark .panel-head h2{color:#e8effa}.theme-dark .stat-top i{background:#20365b;color:#8eb4ff}.theme-dark .team-info b,.theme-dark .team-row strong,.theme-dark .quick-link b,.theme-dark .activity-row b,.theme-dark .result-detail>b,.theme-dark .result-score>b,.theme-dark .match-side>b,.theme-dark .summary-stat>div span:last-child b,.theme-dark .summary-stat>strong{color:#e1eafa}.theme-dark .team-info small,.theme-dark .team-row strong small,.theme-dark .quick-link small,.theme-dark .activity-row small,.theme-dark .activity-row time,.theme-dark .result-detail>small,.theme-dark .result-date,.theme-dark .result-date small,.theme-dark .summary-stat>div span:last-child small{color:#91a2ba}.theme-dark .team-row,.theme-dark .quick-link,.theme-dark .activity-row,.theme-dark .result-item,.theme-dark .next-match-date,.theme-dark .match-meta,.theme-dark .summary-stat,.theme-dark .dashboard-action,.theme-dark footer{border-color:#26364f}.theme-dark .quick-link{background:transparent}.theme-dark .quick-icon,.theme-dark .team-badge.blue{background:#20365b;color:#8eb4ff}.theme-dark .team-badge.purple{background:#30274e;color:#b9a3ff}.theme-dark .tag,.theme-dark .schedule-badge{background:#173b35;color:#6fe0b5}.theme-dark .notice{background:#172b49;border-color:#294b7c;color:#a9caff}.theme-dark .dashboard-data-note{background:#172740;border-color:#2b4262;color:#a7b9d2}.theme-dark .dashboard-data-note span{color:#8eb4ff}.theme-dark .next-match-date>b{color:#8eb4ff}.theme-dark .home-emblem{background:#20365b;color:#8eb4ff}.theme-dark .away-emblem{background:#30274e;color:#b9a3ff}.theme-dark .match-side>small,.theme-dark .versus-mark,.theme-dark .match-meta{color:#91a2ba}.theme-dark .result-date{color:#b8c6d9}.theme-dark .win-label{color:#61d9aa}.theme-dark .loss-label{color:#f0a16f}.theme-dark .chart-period{background:#202e43;color:#aabbd2}.theme-dark .chart-gridlines i{border-color:#2b3a50}.theme-dark .chart-y-labels,.theme-dark .chart-x-labels{color:#8496b0}.theme-dark .chart-insight{background:#1a2a40;color:#a5b5ca}.theme-dark .summary-icon{filter:brightness(.8) saturate(.9)}.theme-dark .dashboard-quick-links button{background:#17253a;border-color:#2a3b55;color:#e1eafa}.theme-dark .dashboard-quick-links button>i{color:#91a2ba}.theme-dark .filters input,.theme-dark .filters select,.theme-dark .player-form-grid input,.theme-dark .player-form-grid select{background:#101c2e;border-color:#344660;color:#e0e9f6}.theme-dark .table-wrap th,.theme-dark th{background:#1a2940;color:#9eafc6}.theme-dark .table-wrap td,.theme-dark td{border-color:#26364f;color:#aebdd1}.theme-dark .table-wrap td b,.theme-dark td b{color:#e2ebf8}.theme-dark .empty-state h2,.theme-dark .scout-placeholder h2{color:#e7effa}.theme-dark .empty-state p,.theme-dark .scout-placeholder p{color:#9aabc2}.theme-dark footer{color:#8496b0}.theme-dark .player-modal{background:#131f32;border:1px solid #30435e}.theme-dark .modal-head h2{color:#edf3fc}.theme-dark .modal-head p,.theme-dark .profile-grid small,.theme-dark .modal-foot span{color:#9aabc2}.theme-dark .modal-close{background:#24344c;color:#d2deef}.theme-dark .profile-grid>div,.theme-dark .individual-stats>div{background:#1a2940;border-color:#2b3d58}.theme-dark .profile-grid b{color:#e2ebf8}.theme-dark .profile-section-title,.theme-dark .form-section-label{color:#a9c0e2}.theme-dark .profile-section-title small{color:#8fa2bd}.theme-dark .individual-stats b{color:#8eb4ff}.theme-dark .individual-stats small{color:#9aabc2}.theme-dark .modal-foot{border-color:#2b3d58}.theme-dark .outline-btn{background:#1a2940;border-color:#344963;color:#d5e0ef}.theme-dark .outline-btn:hover{background:#243752}.theme-dark .scout-placeholder,.theme-dark .empty-state{color:#e5edf8}.theme-dark .log-item{border-color:#2a3b55;color:#bdc9da}.theme-dark .log-item span,.theme-dark .log-empty{color:#8fa2bd}.theme-dark .court-panel,.theme-dark .scoreboard,.theme-dark .action-panel,.theme-dark .log-panel{background:#131f32;border-color:#26364f}.theme-dark .player-box{background:#20365b;border-color:#3c5b87;color:#dce9ff}.theme-dark .volleyball-court{border-color:#47658b}.theme-dark .notice b{color:#d7e7ff}
@media(max-width:650px){.theme-toggle{padding:6px 8px;gap:5px}.theme-toggle>span:nth-child(2){display:none}.top-right{gap:9px}}
`;

style.textContent += `
.dashboard-analytics-v2{gap:18px}.dashboard-match-hero{padding:22px 24px;border-radius:16px;background:linear-gradient(120deg,#102d54 0%,#17477c 62%,#1769a8 100%);color:#fff;box-shadow:0 10px 26px #0c31521c}.dashboard-hero-top{display:flex;justify-content:space-between;align-items:flex-start;gap:16px}.dashboard-kicker,.dashboard-section-heading>div>span{font-size:9px;letter-spacing:1.5px;font-weight:900;color:#91c9ff}.dashboard-hero-top h2{margin:7px 0 5px;font:800 21px Manrope, sans-serif;color:#fff}.dashboard-hero-top p{margin:0;color:#d0e3f7;font-size:11px}.dashboard-live-state{display:flex;align-items:center;gap:7px;border:1px solid #ffffff38;border-radius:30px;padding:7px 10px;color:#dff1ff;font-size:8px;font-weight:800;letter-spacing:.8px;white-space:nowrap}.dashboard-live-state i{width:7px;height:7px;border-radius:50%;background:#62e6b2;box-shadow:0 0 0 4px #62e6b226}.dashboard-match-identity{margin-top:20px;padding:15px;border:1px solid #ffffff30;border-radius:12px;background:#ffffff12}.dashboard-identity-label{display:flex;align-items:center;gap:10px;margin-bottom:11px}.dashboard-identity-label .match-identity-icon{background:#ffffff1c;color:#fff}.dashboard-identity-label b,.dashboard-identity-label small{display:block}.dashboard-identity-label b{font-size:10px;letter-spacing:.8px;color:#fff}.dashboard-identity-label small{margin-top:3px;color:#c5dcf3;font-size:9px}.dashboard-match-identity .match-identity-controls input{background:#fff;color:#26364d;border-color:#ffffff70}.dashboard-match-identity .match-identity-controls button{background:#68baff;color:#09294b}.dashboard-match-identity .match-identity-saved{display:block;color:#b9ffdf;margin-top:9px}.dashboard-score-strip{display:flex;align-items:center;gap:18px;margin-top:17px;padding:13px 3px 0;border-top:1px solid #ffffff30}.dashboard-score-strip>div{display:grid;gap:3px;min-width:0}.dashboard-score-strip small{font-size:8px;letter-spacing:1px;color:#b8d4ee}.dashboard-score-strip b{font-size:11px;color:#fff;overflow-wrap:anywhere}.dashboard-score-strip>strong{font:900 24px Manrope;color:#fff;white-space:nowrap}.dashboard-score-strip>strong span{color:#8bcaff;padding:0 8px}.dashboard-away-label{text-align:right}.dashboard-set-chip{margin-left:auto;border:1px solid #ffffff35;border-radius:7px;padding:7px 9px;color:#e0f1ff;font-size:8px;font-weight:800;white-space:nowrap}.dashboard-section-heading{display:flex;justify-content:space-between;align-items:end;gap:12px}.dashboard-section-heading>div>span{color:#5287c5}.dashboard-section-heading h3{margin:4px 0 0;color:var(--text,#25364c);font:800 16px Manrope}.dashboard-section-heading>small{color:var(--muted,#8b98a9);font-size:9px;text-align:right}.dashboard-section-spaced{margin-top:2px}.dashboard-analytics-kpis{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:11px}.dashboard-metric-card{min-width:0;padding:14px 13px;border:1px solid var(--border,#e3eaf3);border-radius:12px;background:var(--panel-bg,#fff);box-shadow:0 4px 14px #183b5b08}.metric-card-top{display:flex;align-items:center;gap:7px}.metric-card-top small{font-size:8px;letter-spacing:.35px;font-weight:800;color:var(--muted,#8794a6);line-height:1.35}.metric-symbol{width:27px;height:27px;flex:none;display:grid;place-items:center;border-radius:8px;background:#eaf3ff;color:#2874cf;font-size:14px;font-weight:900}.dashboard-metric-card>strong{display:block;margin-top:12px;font:900 27px Manrope;color:var(--text,#263950)}.dashboard-metric-card>p{min-height:25px;margin:3px 0 0;color:var(--muted,#8a97a8);font-size:8px;line-height:1.45}.metric-progress{height:6px;overflow:hidden;border-radius:10px;background:#eaf0f7}.metric-progress i{display:block;height:100%;border-radius:10px;background:linear-gradient(90deg,#2c78d0,#59b9f4)}.dashboard-metric-card .metric-progress{margin-top:10px}.metric-points{background:linear-gradient(145deg,#f2f8ff,#fff);border-color:#d9e9fb}.metric-points .metric-symbol{background:#dceeff}.metric-errors .metric-symbol{background:#fff0e9;color:#d77b4a}.metric-errors>strong{color:#d77b4a}.dashboard-analysis-grid{display:grid;grid-template-columns:1.15fr .85fr;gap:14px}.dashboard-set-panel,.dashboard-trend-panel{padding:17px;min-width:0}.dashboard-data-pill{padding:6px 8px;border-radius:6px;background:#edf5ff;color:#3975b9;font-size:8px;font-weight:900;letter-spacing:.5px;white-space:nowrap}.dashboard-set-list{display:grid;gap:14px;margin:18px 0 12px}.dashboard-set-row{display:grid;grid-template-columns:48px minmax(0,1fr) 64px;gap:12px;align-items:center}.dashboard-set-row> b{font-size:9px;color:var(--text,#3a4b62)}.dashboard-set-bars{display:grid;gap:5px}.dashboard-team-bar{height:7px;border-radius:8px;background:#eef2f7;overflow:hidden}.dashboard-team-bar i{display:block;height:100%;border-radius:8px}.dashboard-team-bar.home i{background:#3785df}.dashboard-team-bar.away i{background:#8b7bd3}.dashboard-set-score{display:flex;justify-content:flex-end;gap:7px;align-items:center;font:800 12px Manrope;color:var(--text,#34445c)}.dashboard-set-score span{color:#a4afbd}.dashboard-chart-legend{display:flex;gap:14px;flex-wrap:wrap;border-top:1px solid var(--border,#edf0f5);padding-top:11px}.dashboard-chart-legend span{display:flex;align-items:center;gap:6px;color:var(--muted,#8492a5);font-size:8px}.dashboard-chart-legend i{width:8px;height:8px;border-radius:3px}.legend-home{background:#3785df}.legend-away{background:#8b7bd3}.dashboard-empty-inline{min-height:142px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;text-align:center;color:var(--muted,#8794a6)}.dashboard-empty-inline>span{font-size:24px;color:#80a9d5}.dashboard-empty-inline b{font-size:10px;color:var(--text,#42536a)}.dashboard-empty-inline small{font-size:8px}.dashboard-trend-list{display:grid;gap:17px;margin-top:22px}.dashboard-trend-row{display:grid;grid-template-columns:44px minmax(0,1fr) 36px;align-items:center;gap:9px}.dashboard-trend-row>span{font-size:8px;font-weight:800;color:var(--muted,#8794a6)}.dashboard-trend-row>b{text-align:right;font-size:9px;color:var(--text,#34445c)}.dashboard-bottom-actions{display:flex;justify-content:space-between;align-items:center;gap:15px;padding:15px 17px;border:1px solid var(--border,#e3eaf3);border-radius:12px;background:var(--panel-bg,#fff)}.dashboard-bottom-actions>div:first-child b,.dashboard-bottom-actions>div:first-child small{display:block}.dashboard-bottom-actions>div:first-child b{font-size:11px;color:var(--text,#34445c)}.dashboard-bottom-actions>div:first-child small{margin-top:4px;font-size:8px;color:var(--muted,#8794a6)}.dashboard-bottom-actions>div:last-child{display:flex;gap:8px}.theme-dark .dashboard-section-heading h3,.theme-dark .dashboard-metric-card>strong,.theme-dark .dashboard-set-row>b,.theme-dark .dashboard-set-score,.theme-dark .dashboard-trend-row>b,.theme-dark .dashboard-bottom-actions>div:first-child b{color:#e5eef9}.theme-dark .dashboard-metric-card,.theme-dark .dashboard-bottom-actions{background:#131f32;border-color:#26364f}.theme-dark .metric-points{background:#172a42;border-color:#294b70}.theme-dark .metric-progress,.theme-dark .dashboard-team-bar{background:#293a52}.theme-dark .dashboard-data-pill{background:#20365b;color:#a9ceff}.theme-dark .dashboard-chart-legend{border-color:#26364f}@media(max-width:1000px){.dashboard-analytics-kpis{grid-template-columns:repeat(3,minmax(0,1fr))}}@media(max-width:700px){.dashboard-analysis-grid{grid-template-columns:1fr}.dashboard-analytics-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.dashboard-section-heading{align-items:flex-start;flex-direction:column}.dashboard-section-heading>small{text-align:left}.dashboard-bottom-actions{align-items:stretch;flex-direction:column}.dashboard-bottom-actions>div:last-child{flex-wrap:wrap}.dashboard-score-strip{gap:10px}.dashboard-score-strip>strong{font-size:20px}.dashboard-set-chip{font-size:7px;padding:6px}}@media(max-width:420px){.dashboard-match-hero{padding:17px 14px}.dashboard-hero-top{flex-direction:column}.dashboard-analytics-kpis{gap:8px}.dashboard-metric-card{padding:11px 9px}.dashboard-metric-card>strong{font-size:23px}.dashboard-set-row{grid-template-columns:42px minmax(0,1fr) 56px;gap:7px}}
`;

style.textContent += `
.teams-workspace,.analysis-workspace{display:grid;gap:16px}.team-create-form{display:flex;gap:10px}.team-create-form input{flex:1;min-width:0;height:42px;border:1px solid #dfe5ee;border-radius:8px;padding:0 13px;background:var(--input-bg,#fff);color:inherit;font:600 11px 'DM Sans'}.empty-team-state{text-align:center;padding:38px 20px}.empty-team-state>div{font-size:30px;color:#3475e8}.empty-team-state h3{margin:10px 0 5px}.empty-team-state p{font-size:11px;color:#929cad}.roster-edit-wrap{max-height:340px}.roster-edit-wrap td{padding:6px 5px}.roster-input{width:100%;min-width:0;height:34px;border:1px solid #e1e7ef;border-radius:6px;padding:0 8px;background:var(--input-bg,#fff);color:inherit;font:600 10px 'DM Sans'}.roster-number{min-width:60px}.roster-position{min-width:65px}.row-save-btn{border:0;border-radius:6px;background:#e9f1ff;color:#2865dc;padding:8px 9px;font:800 9px 'DM Sans';cursor:pointer}.team-roster-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
/* v1.4: integrated team name + wide roster table */
.team-roster-grid{grid-template-columns:minmax(0,1fr)}
.team-roster-card{width:100%;min-width:0}
.roster-edit-wrap{max-height:none;overflow-x:auto;overflow-y:visible}
.roster-edit-wrap table{min-width:760px;table-layout:fixed}
.roster-edit-wrap th:nth-child(1),.roster-edit-wrap td:nth-child(1){width:18%}
.roster-edit-wrap th:nth-child(2),.roster-edit-wrap td:nth-child(2){width:48%}
.roster-edit-wrap th:nth-child(3),.roster-edit-wrap td:nth-child(3){width:18%}
.roster-edit-wrap th:nth-child(4),.roster-edit-wrap td:nth-child(4){width:16%}
.team-name-field{display:grid;gap:5px;max-width:460px}
.team-name-field span{font:800 8px 'DM Sans';letter-spacing:1px;color:#8793a5}
.team-name-field input{width:100%;height:38px;border:1px solid #dfe5ee;border-radius:7px;padding:0 11px;background:var(--input-bg,#fff);color:inherit;font:800 15px Manrope}
.theme-dark .team-name-field span{color:#9aabc2}
.theme-dark .team-name-field input{background:#101c2e;border-color:#344660;color:#e8effa}
.team-roster-card{display:flex;flex-direction:column;min-height:360px}.team-card-top{display:flex;align-items:center;gap:11px}.team-card-mark{width:42px;height:42px;border-radius:11px;display:grid;place-items:center;font:800 13px Manrope}.team-card-title{flex:1;min-width:0}.team-card-title h2,.analysis-team-heading h2{font:800 15px Manrope;color:#1d2a40;margin:0 0 4px}.team-card-title p{font-size:9px;color:#929cad;margin:0}.roster-warning{font-size:8px;font-weight:800;letter-spacing:.4px;color:#b7791f;background:#fff5df;padding:6px 8px;border-radius:5px}.roster-progress{margin:18px 0 12px}.roster-progress>div{display:flex;justify-content:space-between;gap:10px;margin-bottom:7px}.roster-progress b{font:800 11px Manrope;color:#344056}.roster-progress span{font-size:9px;color:#929cad}.roster-progress>i{display:block;height:6px;border-radius:10px;background:#edf1f6;overflow:hidden}.roster-progress>i>b{display:block;height:100%;background:linear-gradient(90deg,#3475e8,#63a2ff);border-radius:10px}.roster-table-wrap{flex:1;overflow:auto;max-height:245px}.roster-table-wrap table{width:100%;border-collapse:collapse}.roster-table-wrap th{padding:9px 8px}.roster-table-wrap td{padding:10px 8px}.position-chip{display:inline-block;border-radius:5px;padding:4px 7px;background:#edf3ff;color:#3268c3;font-size:9px;font-weight:800}.team-card-footer{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:14px;padding-top:13px;border-top:1px solid #edf0f5}.team-card-footer>span{font-size:9px;color:#929cad}.team-card-footer .primary-btn{padding:9px 12px}.team-footer-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.roster-save-all{padding:9px 12px}.theme-dark .roster-save-all{background:#20365b;color:#a9c6ff}.primary-btn:disabled{opacity:.45;cursor:not-allowed}.team-add-modal{width:min(650px,100%)}.analysis-mode-tabs{display:flex;gap:8px;margin-bottom:20px}.analysis-mode-tabs button{border:1px solid #dfe6f0;background:#f7f9fc;color:#637189;border-radius:8px;padding:11px 16px;font:700 10px 'DM Sans';cursor:pointer}.analysis-mode-tabs button.active{background:#2865dc;border-color:#2865dc;color:white;box-shadow:0 5px 14px #2865dc30}.analysis-team-selects{display:flex;align-items:end;gap:15px;max-width:680px}.analysis-team-selects label{display:grid;gap:7px;flex:1;font-size:8px;font-weight:800;letter-spacing:.8px;color:#8793a5}.analysis-team-selects select{height:42px;border:1px solid #dfe5ee;border-radius:7px;padding:0 12px;background:white;color:#344056;font:600 11px 'DM Sans'}.analysis-vs{font:800 11px Manrope;color:#98a5b7;padding-bottom:13px}.analysis-readiness{padding:12px 14px;border-radius:8px;background:#edf5ff;border:1px solid #d9e8ff;color:#416baf;font-size:10px;line-height:1.6}.analysis-readiness span{font-size:14px;margin-right:8px}.analysis-results{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.analysis-results.single-analysis{grid-template-columns:1fr}.analysis-team-panel{min-width:0}.analysis-team-heading{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:17px}.analysis-metric-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}.analysis-metric{padding:13px;border:1px solid #edf0f5;border-radius:8px;background:#fbfcfe}.analysis-metric small,.analysis-metric b,.analysis-metric span{display:block}.analysis-metric small{font-size:8px;color:#8995a6}.analysis-metric b{font:800 23px Manrope;color:#2865dc;margin:5px 0 2px}.analysis-metric span{font-size:8px;color:#a0a9b7}.analysis-comparison .panel-head{margin-bottom:15px}.compare-row{display:grid;grid-template-columns:150px 1fr;gap:15px;align-items:center;margin:13px 0}.compare-row>div:first-child{display:flex;justify-content:space-between;gap:8px}.compare-row span{font-size:9px;color:#7d8ba0}.compare-row b{font-size:10px;color:#344056}.compare-bars{height:10px;display:flex;gap:3px;background:#f0f3f8;border-radius:10px;overflow:hidden}.compare-bars i{display:block;height:100%;background:#3475e8;border-radius:10px}.compare-bars i+i{background:#8b6bd6}.compare-legend{display:flex;gap:18px;justify-content:flex-end;font-size:9px;color:#8491a4;margin-top:16px}.compare-legend span:first-child{color:#3475e8}.compare-legend span:last-child{color:#8b6bd6}
.theme-dark .team-card-title h2,.theme-dark .analysis-team-heading h2{color:#e8effa}.theme-dark .roster-progress b,.theme-dark .compare-row b{color:#e1eafa}.theme-dark .roster-progress span,.theme-dark .team-card-footer>span,.theme-dark .team-card-title p{color:#91a2ba}.theme-dark .roster-progress>i{background:#2a3b55}.theme-dark .roster-warning{background:#49391f;color:#f2c66e}.theme-dark .position-chip{background:#20365b;color:#9abaff}.theme-dark .team-card-footer{border-color:#2b3d58}.theme-dark .analysis-mode-tabs button{background:#1a2940;border-color:#344963;color:#c0cde0}.theme-dark .analysis-mode-tabs button.active{background:#2865dc;color:white}.theme-dark .analysis-team-selects label{color:#9aabc2}.theme-dark .analysis-team-selects select{background:#101c2e;border-color:#344660;color:#e0e9f6}.theme-dark .analysis-vs{color:#9aabc2}.theme-dark .analysis-readiness{background:#172740;border-color:#2b4262;color:#a7b9d2}.theme-dark .analysis-metric{background:#1a2940;border-color:#2b3d58}.theme-dark .analysis-metric small,.theme-dark .analysis-metric span{color:#9aabc2}.theme-dark .analysis-metric b{color:#8eb4ff}.theme-dark .compare-bars{background:#26364f}.theme-dark .compare-row span{color:#9aabc2}
@media(max-width:760px){.team-roster-grid,.analysis-results{grid-template-columns:1fr}.analysis-team-selects{align-items:stretch;flex-direction:column;gap:10px}.analysis-vs{text-align:center;padding:0}.analysis-metric-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.compare-row{grid-template-columns:1fr;gap:7px}}
`;

style.textContent += `
.scout-helper{font-size:10px;color:#929cad;margin:5px 0 0}.scout-entry-grid{display:grid;grid-template-columns:1fr 1.4fr;gap:10px}.scout-entry-grid label,.match-notes label{display:grid;gap:6px;font-size:8px;font-weight:800;letter-spacing:.7px;color:#8793a5}.scout-entry-grid select,.substitution-controls select{height:37px;min-width:0;border:1px solid #dfe5ee;border-radius:7px;padding:0 9px;background:white;color:#344056;font:600 10px 'DM Sans'}.scout-record-btn{width:100%;margin-top:12px}.substitution-box{margin-top:18px;padding-top:15px;border-top:1px solid #edf0f5}.substitution-box h3{font:800 11px Manrope;color:#344056;margin:0 0 10px}.substitution-controls{display:grid;grid-template-columns:.7fr 1fr 1.3fr auto;gap:7px}.substitution-box>small{display:block;font-size:8px;color:#929cad;margin-top:8px;line-height:1.5}.match-notes{margin-top:16px;padding-top:14px;border-top:1px solid #edf0f5}.match-notes textarea{width:100%;min-height:90px;resize:vertical;border:1px solid #dfe5ee;border-radius:7px;padding:10px;background:white;color:#344056;font:10px 'DM Sans';margin-top:8px}.scout-record-btn:disabled{opacity:.45;cursor:not-allowed}
.theme-dark .scout-helper,.theme-dark .substitution-box>small{color:#9aabc2}.theme-dark .scout-entry-grid label,.theme-dark .match-notes label{color:#9aabc2}.theme-dark .scout-entry-grid select,.theme-dark .substitution-controls select,.theme-dark .match-notes textarea{background:#101c2e;border-color:#344660;color:#e0e9f6}.theme-dark .substitution-box,.theme-dark .match-notes{border-color:#2b3d58}.theme-dark .substitution-box h3{color:#e1eafa}
@media(max-width:760px){.scout-entry-grid{grid-template-columns:1fr}.substitution-controls{grid-template-columns:1fr 1fr}.scout-bottom-grid{grid-template-columns:1fr}}
`;
style.textContent += `
.match-identity-panel{display:flex;flex-direction:column;gap:14px;padding:17px 18px;margin-bottom:16px}.match-identity-copy{display:flex;align-items:center;gap:12px}.match-identity-icon{width:38px;height:38px;display:grid;place-items:center;border-radius:10px;background:#eaf1ff;color:#2868d8;font-size:20px;flex:0 0 38px}.match-identity-copy h2{margin:0 0 4px;font:800 13px Manrope;color:#29364b}.match-identity-copy p{margin:0;color:#8995a6;font-size:10px}.match-identity-controls{display:flex;gap:9px;align-items:center}.match-identity-controls input{height:40px;flex:1;min-width:0;border:1px solid var(--border,#dbe3ef);border-radius:8px;padding:0 12px;background:var(--panel-bg,#fff);color:var(--text,#34445c);font:11px 'DM Sans'}.match-identity-controls input:focus{outline:2px solid #9bc2ff;border-color:#3973df}.match-identity-controls button{white-space:nowrap;min-height:40px}.match-identity-saved{color:#168653;font-size:9px;font-weight:700}.theme-dark .match-identity-icon{background:#20365b;color:#8eb4ff}.theme-dark .match-identity-copy h2{color:#e8effa}@media(max-width:620px){.match-identity-controls{align-items:stretch;flex-direction:column}.match-identity-controls button{width:100%}}
.match-export-panel{display:flex;align-items:center;justify-content:center;gap:14px;flex-wrap:wrap;padding:24px 18px}.match-export-panel h2{margin:0 0 5px;font:800 12px Manrope;color:#29364b}.match-export-panel p,.match-export-panel small{margin:0;color:#8995a6;font-size:9px}.match-export-panel small{flex-basis:100%;padding-top:9px;border-top:1px solid #edf0f5}.match-export-actions{display:flex;justify-content:center;align-items:center;gap:12px;flex-wrap:wrap;width:100%}.match-export-actions button{white-space:nowrap;padding:12px 20px;font-size:12px;min-height:42px}.theme-dark .match-export-panel h2{color:#e8effa}.theme-dark .match-export-panel small{border-color:#30435d}
.team-match-workspace{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;align-items:start}.team-match-workspace>.dashboard-data-note,.team-match-workspace>.match-mvp-panel,.team-match-workspace>.match-export-panel{grid-column:1/-1}.team-match-panel{min-width:0;margin:0}.team-match-panel .team-match-table{min-width:0;max-width:100%}@media(max-width:900px){.team-match-workspace{grid-template-columns:1fr}}.team-match-table{overflow-x:auto}.team-match-table table{min-width:1180px}.team-match-table th,.team-match-table td{white-space:nowrap}.team-stat-legend{display:flex;gap:18px;flex-wrap:wrap;margin:-5px 0 12px;font-size:9px;font-weight:700}.best-mark{color:#168653}.worst-mark{color:#d64c4c}.team-best-row{background:#effaf3!important}.team-worst-row{background:#fff1f1!important}.team-best-row td{color:#176b43!important}.team-worst-row td{color:#a83d3d!important}.team-status-tag{display:inline-block;margin-left:6px;padding:3px 5px;border-radius:4px;font-size:8px;font-weight:900}.best-tag{background:#d6f4e1;color:#147346}.worst-tag{background:#ffe0e0;color:#b52d2d}.team-stat-empty{padding:24px 12px}.theme-dark .team-best-row{background:#15382d!important}.theme-dark .team-worst-row{background:#3b2429!important}.theme-dark .team-best-row td{color:#9be0bd!important}.theme-dark .team-worst-row td{color:#ffaaaa!important}.theme-dark .best-tag{background:#1e523c;color:#a5ebc5}.theme-dark .worst-tag{background:#63333a;color:#ffc0c0}
`;

style.textContent += `
.current-set-indicator{display:inline-flex!important;align-items:center;gap:6px;padding:0 4px}.current-set-indicator b{display:inline-grid;place-items:center;min-width:22px;height:22px;border-radius:6px;background:#eaf1ff;color:#245fc4;font-size:11px}.set-wins-indicator{font-size:8px!important;font-weight:900;color:#3475e8!important;white-space:nowrap}.match-finished-indicator{font-size:7px!important;font-weight:900;color:#168653!important;white-space:nowrap}.match-set-summary-panel{grid-column:1/-1;padding:16px}.match-set-result-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:9px}.match-set-result{display:grid;gap:5px;padding:11px;border:1px solid var(--border,#e3eaf3);border-radius:9px;background:var(--panel-bg,#fff)}.match-set-result b{font-size:9px;color:var(--muted,#7b899d)}.match-set-result strong{font-size:22px;color:var(--text,#26364c);font-variant-numeric:tabular-nums}.match-set-result span{font-size:9px;font-weight:800;color:#168653}.theme-dark .current-set-indicator b{background:#20365b;color:#a9c6ff}.theme-dark .set-wins-indicator{color:#9dbdff!important}.theme-dark .match-set-result{background:#172235;border-color:#344660}.theme-dark .match-set-result strong{color:#e4edfa}.theme-dark .match-set-result b{color:#9aabc2}
`;
style.textContent += `
.player-set-heading{align-items:center!important;gap:14px;flex-wrap:wrap}.player-set-tools{display:flex;align-items:center;justify-content:flex-end;gap:10px;flex-wrap:wrap}.player-set-select-wrap{display:flex;align-items:center;gap:6px;font-size:8px;font-weight:900;letter-spacing:.6px;color:#8290a4}.player-set-select-wrap select{height:32px;min-width:105px;border:1px solid #dce4ef;border-radius:7px;padding:0 9px;background:#f8faff;color:#34445c;font:700 10px 'DM Sans';cursor:pointer}.player-set-date{display:grid;gap:2px;padding:0 9px;border-left:1px solid #e3e9f1}.player-set-date small{font-size:7px;letter-spacing:.7px;font-weight:900;color:#93a0b1}.player-set-date b{font-size:10px;color:#52627a;white-space:nowrap}.selected-set-result-list{grid-template-columns:minmax(180px,260px)}.selected-set-result{min-width:0}.selected-set-result small{font-size:8px;color:#8995a6}.theme-dark .player-set-select-wrap{color:#9aabc2}.theme-dark .player-set-select-wrap select{background:#101c2e;border-color:#344660;color:#e0e9f6}.theme-dark .player-set-date{border-color:#344660}.theme-dark .player-set-date b{color:#dce7f6}.theme-dark .selected-set-result small{color:#9aabc2}
@media(max-width:600px){.player-set-tools{width:100%;justify-content:flex-start}.player-set-heading{align-items:flex-start!important}.player-set-date{padding-left:8px}}
`;
document.head.appendChild(style);

/* React is mounted after all runtime styles are registered. */

const autoScoreStyle = document.createElement("style");
autoScoreStyle.textContent = `.auto-score-hint{font-size:9px;color:#7d8ba0;font-weight:600}.reserve-box{border-color:#8aa2c4;background:#f4f7fb;color:#536b8d}.theme-dark .reserve-box{background:#1d2c43;color:#d0def0;border-color:#506786}.libero-column{align-items:stretch}.libero-box small{font-size:7px;letter-spacing:1px;opacity:.75}.score-team{min-height:145px}.score-add{display:none!important}@media(max-width:650px){.libero-box{min-height:65px}}
.compact-score-panel{padding:13px 17px}.compact-score-panel .scout-topline h2{font-size:14px}.compact-score-panel .scout-helper{font-size:9px;margin:3px 0 0}.compact-scoreboard{grid-template-columns:1fr 48px 1fr;gap:10px;margin:9px 0}.compact-scoreboard .score-team{padding:7px 10px;gap:3px}.compact-scoreboard .score-team strong{font-size:32px;line-height:1.1}.compact-scoreboard .score-team select{width:100%;max-width:230px;text-align:center;border:0;background:transparent;color:#2c4775;font:700 10px Manrope;outline:none}.compact-scoreboard .away-score select{color:#684ca5}.compact-scoreboard .auto-score-hint{font-size:7px}.compact-scoreboard .score-middle b{font-size:17px}.lineup-select{width:100%;min-width:0;height:39px;border:1px solid #a8bee8;border-radius:7px;padding:5px;background:#edf4ff;color:#2859a6;font:600 8px 'DM Sans'}.away-libero-select{border-color:#b8a7df;background:#f3efff;color:#694ca9}.lineup-player{cursor:default}.lineup-player select{width:100%;min-width:0;border:0;background:transparent;color:inherit;font:700 8px 'DM Sans';text-align:center;outline:none}.lineup-player select option{color:#24334a}.lineup-player small{font-size:7px}.libero-column{min-width:0}.court-layout{grid-template-columns:145px minmax(0,1fr) 145px}.theme-dark .compact-scoreboard .score-team select{color:#dce8fb}.theme-dark .lineup-select{background:#20365b;border-color:#3c5b87;color:#dce9ff}.theme-dark .away-libero-select{background:#30274e;border-color:#68578e;color:#e2d9ff}.theme-dark .lineup-player select{color:#e3edfc}
/* v1.2: keep live scoreboard visible while the scouting workspace scrolls */
.scouting-workspace{position:relative;align-items:start}
.compact-score-panel{position:sticky;top:10px;z-index:50;isolation:isolate;background:var(--panel-bg,#fff);box-shadow:0 8px 24px rgba(5,15,35,.22);border:1px solid rgba(110,135,175,.28)}
.theme-dark .compact-score-panel{background:#111d30;box-shadow:0 8px 26px rgba(0,0,0,.42);border-color:#31435d}
/* v1.2.1: reduce sticky scoreboard height while keeping scores readable */
.compact-score-panel{padding:7px 11px!important;border-radius:10px}
.compact-score-panel .scout-topline h2{font-size:12px!important;line-height:1.15}
.compact-score-panel .scout-topline{min-height:18px}
.compact-score-panel .scout-helper{font-size:8px!important;margin:1px 0 0!important}
.compact-score-panel .live-pill{font-size:7px;padding:4px 7px}
.compact-score-panel .compact-scoreboard{margin:4px 0!important;gap:6px!important;grid-template-columns:minmax(0,1fr) 38px minmax(0,1fr)!important}
.compact-score-panel .score-team{min-height:0!important;padding:4px 7px!important;gap:2px!important;border-radius:7px}
.compact-score-panel .score-team strong{font-size:25px!important;line-height:1!important}
.compact-score-panel .score-team select{font-size:9px!important;line-height:1.2;padding:0}
.compact-score-panel .score-middle b{font-size:14px!important;line-height:1.1}
.compact-score-panel .score-middle span,.compact-score-panel .score-middle small{font-size:7px}
.compact-score-panel .score-middle small{margin-top:2px}
.compact-score-panel .compact-scoreboard .auto-score-hint{font-size:6px!important;line-height:1.1}
.compact-score-panel .scout-toolbar{padding-top:5px!important;gap:5px}
.compact-score-panel .scout-toolbar label{font-size:8px}
.compact-score-panel .scout-toolbar select{height:27px;font-size:9px}
.compact-score-panel .scout-toolbar .outline-btn{padding:5px 7px!important;font-size:8px;line-height:1.1}
@media(max-width:760px){.compact-score-panel{top:4px;padding:6px 8px!important}.compact-score-panel .compact-scoreboard{grid-template-columns:minmax(0,1fr) 32px minmax(0,1fr)!important}.compact-score-panel .score-team strong{font-size:22px!important}.compact-score-panel .scout-toolbar{gap:4px}.compact-score-panel .scout-toolbar .outline-btn{padding:5px 6px!important}}
.compact-score-panel .scout-toolbar{padding-top:8px}
@media(max-width:760px){.compact-score-panel{top:6px;padding:9px 10px}.compact-score-panel .scout-toolbar{gap:5px;flex-wrap:wrap}.compact-score-panel .scout-toolbar .outline-btn{padding:7px 8px;font-size:9px}}
.score-add{display:inline-flex!important;align-items:center;justify-content:center;margin-top:3px;padding:7px 10px;font-size:8px}.rotation-animating .manual-player-box{animation:volleyRotateMove .68s ease both}.rotation-animating .manual-player-box:nth-child(2){animation-delay:.04s}.rotation-animating .manual-player-box:nth-child(3){animation-delay:.08s}.rotation-animating .manual-player-box:nth-child(4){animation-delay:.12s}.rotation-animating .manual-player-box:nth-child(5){animation-delay:.16s}.rotation-animating .manual-player-box:nth-child(6){animation-delay:.20s}@keyframes volleyRotateMove{0%{transform:translateY(0) scale(1);filter:brightness(1)}35%{transform:translateY(-9px) scale(1.035);filter:brightness(1.08)}70%{transform:translateY(2px) scale(.985)}100%{transform:translateY(0) scale(1);filter:brightness(1)}}`;
const liveTechniqueFloatStyle=document.createElement("style");liveTechniqueFloatStyle.textContent=`
.live-tech-float{z-index:10050;width:190px;max-width:calc(100vw - 16px);padding:7px;border:1px solid rgba(120,145,180,.48);border-radius:9px;background:var(--panel-bg,#fff);box-shadow:0 8px 22px rgba(10,25,50,.24);color:var(--text-primary,#20304a)}
.live-tech-float-head,.live-code-float-head{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:5px;font-size:10px}
.live-tech-float-head button,.live-code-float-head button{width:22px;height:22px;flex:0 0 22px;border:0;border-radius:5px;background:rgba(120,140,170,.14);color:inherit;font-size:15px;cursor:pointer}
.live-technique-buttons{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px}
.live-technique-buttons>button{min-height:28px;padding:4px;border:1px solid var(--border-color,#d6dfeb);border-radius:6px;background:var(--panel-bg,#fff);color:inherit;font-size:8px;font-weight:800;cursor:pointer}
.live-technique-buttons>button.active{border-color:#e28b35;background:rgba(226,139,53,.13)}
.live-code-float{position:absolute;z-index:3;left:0;bottom:calc(100% + 5px);width:100%;max-height:190px;overflow:auto;padding:6px;border:1px solid rgba(120,145,180,.5);border-radius:8px;background:var(--panel-bg,#fff);box-shadow:0 7px 18px rgba(10,25,50,.22)}
.live-code-table{display:grid;gap:3px}.live-code-row{display:grid;grid-template-columns:1fr;align-items:center;gap:6px;width:100%;padding:4px;border:1px solid rgba(130,150,175,.18);border-radius:5px;background:transparent;color:inherit;text-align:left;cursor:pointer}
.live-code-row:hover{background:rgba(120,145,170,.12)}.live-code-row>strong{display:grid;place-items:center;min-height:25px;width:100%;border-radius:4px;background:rgba(40,105,180,.12);font:800 11px monospace}.live-code-row span{display:grid;gap:1px;min-width:0}.live-code-row span b{font-size:9px}.live-code-row span small{font-size:7px;line-height:1.2;color:var(--text-secondary,#718096)}
.theme-dark .live-tech-float,.theme-dark .live-code-float{background:#142238;color:#e4edfa;border-color:#405572}
`;document.head.appendChild(liveTechniqueFloatStyle);
const analysisKeyboardStyle=document.createElement("style");analysisKeyboardStyle.textContent=`.analysis-code-entry{display:flex;gap:10px;align-items:end;margin:14px 0}.analysis-code-entry label{display:grid;gap:6px;flex:1;font-size:10px;font-weight:800;color:#718096}.analysis-code-entry input{height:46px;width:100%;border:1px solid #cbd5e1;border-radius:8px;padding:0 14px;font:700 16px monospace;letter-spacing:1px;text-transform:uppercase}.theme-dark .analysis-code-entry label{color:#9aabc2}.theme-dark .analysis-code-entry input{background:#101c2e;color:#e4edfa;border-color:#344660}`;
document.head.appendChild(analysisKeyboardStyle);

const videoAnalysisScoreStyle=document.createElement("style");

videoAnalysisScoreStyle.textContent=`/* v1.25.2: scoreboard Video Analysis sticky seperti Live Scouting; konten lapangan di bawahnya tetap dapat discroll */.video-analysis-scoreboard{position:sticky!important;top:10px!important;z-index:60!important;isolation:isolate;background:var(--panel-bg,#fff)!important;margin:0 0 12px!important;box-shadow:0 8px 24px rgba(5,15,35,.22)!important;border:1px solid rgba(110,135,175,.28)!important}.theme-dark .video-analysis-scoreboard{background:#111d30!important;box-shadow:0 8px 26px rgba(0,0,0,.42)!important;border-color:#31435d!important}.video-analysis-scoreboard .video-score-team-name{display:block;text-align:center;font:700 10px 'DM Sans';color:#2c4775;overflow-wrap:anywhere}.video-analysis-scoreboard .away-score .video-score-team-name{color:#684ca5}.theme-dark .video-analysis-scoreboard .video-score-team-name{color:#dce8fb}.video-analysis-score-toolbar{margin:12px 0 0!important;padding-top:10px;border-top:1px solid var(--border-color,#dbe3ef);display:flex;align-items:center;justify-content:center;gap:8px;flex-wrap:wrap}.video-analysis-score-toolbar label{display:flex;align-items:center;gap:7px;font-size:11px;font-weight:800}.video-analysis-score-toolbar select{min-height:36px;border:1px solid var(--border-color,#ccd6e5);border-radius:8px;padding:0 10px;background:var(--panel-bg,#fff);color:var(--text-primary,#20304a)}.video-analysis-score-toolbar .outline-btn{min-height:36px;padding:7px 11px;font-size:11px}.video-score-team-select{max-width:100%;min-width:0;border:1px solid var(--border-color,#ccd6e5);border-radius:7px;padding:5px 7px;background:var(--panel-bg,#fff);color:var(--text-primary,#20304a);font:700 10px 'DM Sans';text-align:center}.theme-dark .video-score-team-select{background:#1b2b43;color:#e4edfa;border-color:#465d7a}`;
document.head.appendChild(videoAnalysisScoreStyle);
const videoAnalysisLayoutStyle=document.createElement("style");
videoAnalysisLayoutStyle.textContent=`.video-analysis-two-column{display:grid!important;grid-template-columns:minmax(0,1fr) minmax(0,1fr)!important;gap:14px!important;align-items:start!important}.video-analysis-source-panel{min-width:0;padding:14px}.video-analysis-source-panel .panel-head{align-items:flex-start;gap:10px;margin-bottom:12px}.video-analysis-source-panel .panel-head h2{font-size:15px}.video-analysis-source-panel .panel-head p{font-size:10px;line-height:1.45}.video-analysis-url-label{display:grid;gap:6px;margin:0 0 9px;font-size:9px;font-weight:900;letter-spacing:.06em;color:var(--muted,#718096)}.video-analysis-url-input{box-sizing:border-box;width:100%;min-width:0;height:40px;padding:0 11px;border:1px solid var(--border-color,#dbe3ef);border-radius:8px;background:var(--panel-bg,#fff);color:var(--text-primary,#20304a);font:11px 'DM Sans'}.video-analysis-url-row{position:relative;display:block;min-width:0}.video-analysis-url-row .video-analysis-url-input{display:block;width:100%;padding-right:46px}.video-analysis-confirm-url{position:absolute;right:7px;top:50%;transform:translateY(-50%);width:28px;height:28px;min-width:28px;padding:0;border:1px solid #b8d8f7;border-radius:50%;background:#eaf4ff;color:#347fbd;font:800 16px/1 'DM Sans';cursor:pointer;display:inline-flex;align-items:center;justify-content:center;transition:background .16s ease,border-color .16s ease,color .16s ease,box-shadow .16s ease}.video-analysis-confirm-url:hover{background:#d9ecff;border-color:#82b9eb;color:#1769aa;box-shadow:0 0 0 2px rgba(88,160,225,.12)}.theme-dark .video-analysis-confirm-url{background:#203b59;border-color:#496f98;color:#c5e2ff}.theme-dark .video-analysis-confirm-url:hover{background:#2b4d70;border-color:#75a9dc;color:#fff}.video-analysis-source-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px}.video-analysis-source-actions .primary-btn{min-height:36px;padding:0 11px;font-size:10px}.video-analysis-screen{width:100%;aspect-ratio:16/9;min-height:190px;overflow:hidden;border-radius:9px;background:#101827;display:flex;align-items:center;justify-content:center}.video-analysis-screen .analysis-video-player,.video-analysis-frame{display:block;width:100%;height:100%;min-height:190px;max-height:none;aspect-ratio:16/9;object-fit:contain;border:0;background:#101827}.video-analysis-screen .video-empty{width:100%;height:100%;min-height:190px;border:1px dashed #53647c;border-radius:0;color:#c2ccda}.video-analysis-screen .video-empty b{color:#fff}.video-analysis-source-hint{margin:9px 0 0;font-size:9px;line-height:1.5;color:var(--muted,#718096)}.video-analysis-two-column .video-court-mirror{min-width:0}.video-analysis-two-column .video-analysis-scoreboard{top:10px!important}@media(max-width:900px){.video-analysis-two-column{grid-template-columns:1fr!important}.video-analysis-source-panel{order:1}.video-analysis-two-column .video-court-mirror{order:2}}@media(max-width:520px){.video-analysis-source-panel{padding:10px}.video-analysis-screen{min-height:170px}.video-analysis-screen .analysis-video-player,.video-analysis-frame{min-height:170px}}`;
videoAnalysisLayoutStyle.textContent+=`/* v1.27.3: hanya scoreboard yang sticky; form pemain mengikuti scroll halaman */.video-analysis-workspace{position:relative;align-items:start}.video-analysis-fixed-top{display:flex;flex-direction:column;gap:10px;position:static!important;top:auto!important;z-index:auto!important;min-width:0;padding:6px 0 8px;background:transparent}.theme-dark .video-analysis-fixed-top{background:transparent}.video-analysis-fixed-top .video-analysis-scoreboard{position:sticky!important;top:0!important;z-index:101!important;align-self:stretch}`;
videoAnalysisLayoutStyle.textContent+=`/* v1.26.7: Video Analysis court mirrors the complete Live Scouting court design, kept portrait and fluid inside its column */.video-analysis-two-column .video-court-mirror{min-width:0;overflow:hidden;padding:14px}.video-analysis-two-column .video-manual-court-layout{display:block!important;width:100%;padding:0!important}.video-analysis-two-column .video-manual-court-layout .volleyball-court{width:100%!important;height:auto!important;min-height:470px!important;max-height:660px!important;aspect-ratio:.72/1!important;grid-template-columns:minmax(0,1fr)!important;grid-template-rows:minmax(0,1fr) 14px minmax(0,1fr)!important;padding:10px!important;box-sizing:border-box!important;overflow:hidden!important}.video-analysis-two-column .video-manual-court-layout .court-half{min-width:0!important;min-height:0!important;padding:8px 9px!important;gap:6px!important}.video-analysis-two-column .video-manual-court-layout .player-grid{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;grid-template-rows:repeat(2,minmax(0,1fr))!important;gap:6px!important;min-height:0!important;flex:1 1 auto!important}.video-analysis-two-column .video-manual-court-layout .manual-player-box{min-width:0!important;min-height:0!important;height:auto!important;padding:5px 3px!important;gap:4px!important;border-radius:7px!important}.video-analysis-two-column .video-manual-court-layout .manual-player-box small{font-size:clamp(6px,1.1vw,8px)!important;line-height:1.15!important}.video-analysis-two-column .video-manual-court-layout .manual-player-box b{font-size:clamp(14px,2vw,19px)!important}.video-analysis-two-column .video-manual-court-layout .manual-player-box span{font-size:clamp(6px,.95vw,8px)!important;line-height:1.1!important}.video-analysis-two-column .video-manual-court-layout .court-team-label{font-size:9px!important;padding:4px 8px!important}.video-analysis-two-column .video-manual-court-layout .court-net{margin:-10px 0!important;border-left:0!important;border-right:0!important;border-top:3px solid #f7fbff!important;border-bottom:3px solid #f7fbff!important;background:repeating-linear-gradient(90deg,rgba(255,255,255,.95) 0 2px,rgba(22,39,60,.55) 2px 5px),repeating-linear-gradient(0deg,transparent 0 5px,rgba(255,255,255,.75) 5px 7px)!important}.video-analysis-two-column .video-manual-court-layout .court-net span{transform:translate(-50%,-50%)!important;padding:4px 8px!important;font-size:7px!important}.video-analysis-two-column .video-court-fill-count{font-size:9px;gap:6px;flex-wrap:wrap}@media(max-width:900px){.video-analysis-two-column .video-manual-court-layout .volleyball-court{max-width:620px;margin:0 auto;aspect-ratio:.82/1!important;min-height:500px!important}}@media(max-width:520px){.video-analysis-two-column .video-court-mirror{padding:10px}.video-analysis-two-column .video-manual-court-layout .volleyball-court{min-height:460px!important;max-height:600px!important;aspect-ratio:.76/1!important;padding:7px!important;grid-template-rows:minmax(0,1fr) 12px minmax(0,1fr)!important}.video-analysis-two-column .video-manual-court-layout .court-half{padding:6px 5px!important}.video-analysis-two-column .video-manual-court-layout .player-grid{gap:4px!important}.video-analysis-two-column .video-manual-court-layout .manual-player-box b{font-size:14px!important}}`;
document.head.appendChild(videoAnalysisLayoutStyle);
/* VOLLEYDATA v1.26.9 — Match Live Scouting court orientation and exact 16:9 footprint of the adjacent video. */
const videoCourtLiveScoutingMatch = document.createElement("style");
videoCourtLiveScoutingMatch.textContent = `
.video-analysis-two-column .video-analysis-source-panel,
.video-analysis-two-column .video-court-mirror{box-sizing:border-box!important;min-width:0!important;width:100%!important;padding:14px!important}
.video-analysis-two-column .video-analysis-screen,
.video-analysis-two-column .video-manual-court-layout .volleyball-court{width:100%!important;max-width:none!important;min-width:0!important;height:auto!important;min-height:0!important;max-height:none!important;aspect-ratio:16/9!important;box-sizing:border-box!important}
.video-analysis-two-column .video-manual-court-layout{display:block!important;width:100%!important;min-width:0!important;padding:0!important}
.video-analysis-two-column .video-manual-court-layout .volleyball-court{display:grid!important;grid-template-columns:minmax(0,1fr) 14px minmax(0,1fr)!important;grid-template-rows:minmax(0,1fr)!important;gap:0!important;padding:10px!important;overflow:hidden!important;border-radius:13px!important}
.video-analysis-two-column .video-manual-court-layout .court-half{display:flex!important;flex-direction:column!important;min-width:0!important;min-height:0!important;padding:8px 7px!important;gap:5px!important}
.video-analysis-two-column .video-manual-court-layout .court-half:before{inset:7px!important;border-width:1px!important}
.video-analysis-two-column .video-manual-court-layout .court-half:after{top:7px!important;bottom:7px!important;left:auto!important;right:33.333%!important;width:1px!important;height:auto!important}
.video-analysis-two-column .video-manual-court-layout .away-half:after{left:33.333%!important;right:auto!important}
.video-analysis-two-column .video-manual-court-layout .player-grid{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;grid-template-rows:repeat(2,minmax(0,1fr))!important;gap:5px!important;padding:2px 0!important;min-width:0!important;min-height:0!important;flex:1 1 auto!important}
.video-analysis-two-column .video-manual-court-layout .manual-player-box{display:flex!important;min-width:0!important;min-height:0!important;width:auto!important;height:auto!important;max-width:none!important;max-height:none!important;aspect-ratio:auto!important;gap:3px!important;padding:4px 2px!important;overflow:hidden!important;border-radius:7px!important}
.video-analysis-two-column .video-manual-court-layout .manual-player-box small{font-size:clamp(5px,.65vw,8px)!important;line-height:1.1!important;padding:2px 3px!important}
.video-analysis-two-column .video-manual-court-layout .manual-player-box b{font-size:clamp(12px,1.45vw,20px)!important;line-height:1.05!important}
.video-analysis-two-column .video-manual-court-layout .manual-player-box span{font-size:clamp(5px,.62vw,8px)!important;line-height:1.1!important}
.video-analysis-two-column .video-manual-court-layout .court-team-label{font-size:clamp(7px,.75vw,9px)!important;padding:4px 7px!important}
.video-analysis-two-column .video-manual-court-layout .court-net{align-self:stretch!important;margin:-10px 0!important;border:0!important;border-left:3px solid #f7fbff!important;border-right:3px solid #f7fbff!important;background:repeating-linear-gradient(0deg,rgba(255,255,255,.95) 0 2px,rgba(22,39,60,.55) 2px 5px),repeating-linear-gradient(90deg,transparent 0 5px,rgba(255,255,255,.75) 5px 7px)!important}
.video-analysis-two-column .video-manual-court-layout .court-net span{transform:translate(-50%,-50%)!important;padding:4px 6px!important;font-size:7px!important;white-space:nowrap!important}
.video-analysis-two-column .video-analysis-screen .analysis-video-frame,
.video-analysis-two-column .video-analysis-screen .analysis-video-player{width:100%!important;height:100%!important;min-height:0!important;max-height:none!important;aspect-ratio:16/9!important;object-fit:contain!important}
@media(max-width:900px){.video-analysis-two-column{grid-template-columns:minmax(0,1fr)!important}.video-analysis-two-column .video-manual-court-layout .volleyball-court{aspect-ratio:16/9!important}}
@media(max-width:520px){.video-analysis-two-column .video-analysis-source-panel,.video-analysis-two-column .video-court-mirror{padding:10px!important}.video-analysis-two-column .video-manual-court-layout .volleyball-court{padding:6px!important;grid-template-columns:minmax(0,1fr) 10px minmax(0,1fr)!important}.video-analysis-two-column .video-manual-court-layout .court-half{padding:5px 3px!important;gap:3px!important}.video-analysis-two-column .video-manual-court-layout .player-grid{gap:3px!important}.video-analysis-two-column .video-manual-court-layout .manual-player-box b{font-size:clamp(10px,3vw,15px)!important}}
`;
document.head.appendChild(videoCourtLiveScoutingMatch);
const videoCourtFrontRowFacesNet = document.createElement("style");
videoCourtFrontRowFacesNet.textContent = `
/* v1.27.1: front-row players are placed directly beside the net on both court halves */
.video-analysis-two-column .video-manual-court-layout .player-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important;grid-template-rows:repeat(3,minmax(0,1fr))!important}
.video-analysis-two-column .video-manual-court-layout .home-half .video-lineup-player:nth-child(1){grid-row:1!important;grid-column:2!important}
.video-analysis-two-column .video-manual-court-layout .home-half .video-lineup-player:nth-child(2){grid-row:2!important;grid-column:2!important}
.video-analysis-two-column .video-manual-court-layout .home-half .video-lineup-player:nth-child(3){grid-row:3!important;grid-column:2!important}
.video-analysis-two-column .video-manual-court-layout .home-half .video-lineup-player:nth-child(4){grid-row:1!important;grid-column:1!important}
.video-analysis-two-column .video-manual-court-layout .home-half .video-lineup-player:nth-child(5){grid-row:2!important;grid-column:1!important}
.video-analysis-two-column .video-manual-court-layout .home-half .video-lineup-player:nth-child(6){grid-row:3!important;grid-column:1!important}
.video-analysis-two-column .video-manual-court-layout .away-half .video-lineup-player:nth-child(1){grid-row:1!important;grid-column:1!important}
.video-analysis-two-column .video-manual-court-layout .away-half .video-lineup-player:nth-child(2){grid-row:2!important;grid-column:1!important}
.video-analysis-two-column .video-manual-court-layout .away-half .video-lineup-player:nth-child(3){grid-row:3!important;grid-column:1!important}
.video-analysis-two-column .video-manual-court-layout .away-half .video-lineup-player:nth-child(4){grid-row:1!important;grid-column:2!important}
.video-analysis-two-column .video-manual-court-layout .away-half .video-lineup-player:nth-child(5){grid-row:2!important;grid-column:2!important}
.video-analysis-two-column .video-manual-court-layout .away-half .video-lineup-player:nth-child(6){grid-row:3!important;grid-column:2!important}
`;
document.head.appendChild(videoCourtFrontRowFacesNet);
/* v1.27.10: Away lineup order is mirrored to match the view from the opposite side of the net. */
const videoCourtPlayerTiles = document.createElement("style");
videoCourtPlayerTiles.textContent = `
/* v1.27.2: compact position tags and evenly spaced square player tiles in Video Analysis only */
.video-analysis-two-column .video-manual-court-layout .player-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important;grid-template-rows:repeat(3,minmax(0,1fr))!important;align-content:center!important;justify-items:center!important;align-items:stretch!important;gap:6px!important;padding:3px 0!important}
.video-analysis-two-column .video-manual-court-layout .manual-player-box.video-lineup-player{display:flex!important;flex-direction:column!important;justify-content:center!important;align-items:center!important;width:auto!important;height:100%!important;max-width:100%!important;max-height:100%!important;min-width:0!important;min-height:0!important;aspect-ratio:1/1!important;justify-self:center!important;align-self:center!important;gap:3px!important;padding:3px!important;margin:0!important;border-radius:7px!important;box-sizing:border-box!important;overflow:hidden!important}
.video-analysis-two-column .video-manual-court-layout .manual-player-box.video-lineup-player small{display:block!important;max-width:100%!important;padding:2px 3px!important;margin:0!important;font-size:clamp(6px,.7vw,8px)!important;line-height:1!important;letter-spacing:0!important;white-space:nowrap!important;text-align:center!important}
.video-analysis-two-column .video-manual-court-layout .manual-player-box.video-lineup-player b{font-size:clamp(11px,1.25vw,17px)!important;line-height:1!important}
.video-analysis-two-column .video-manual-court-layout .manual-player-box.video-lineup-player span{max-width:100%!important;font-size:clamp(5px,.55vw,7px)!important;line-height:1!important;text-align:center!important;overflow-wrap:anywhere!important}
@media(max-width:900px){.video-analysis-two-column .video-manual-court-layout .manual-player-box.video-lineup-player small{font-size:clamp(6px,1.05vw,8px)!important}.video-analysis-two-column .video-manual-court-layout .manual-player-box.video-lineup-player b{font-size:clamp(11px,1.8vw,17px)!important}}
@media(max-width:520px){.video-analysis-two-column .video-manual-court-layout .player-grid{gap:4px!important}.video-analysis-two-column .video-manual-court-layout .manual-player-box.video-lineup-player{padding:2px!important;gap:2px!important}.video-analysis-two-column .video-manual-court-layout .manual-player-box.video-lineup-player small{font-size:6px!important}.video-analysis-two-column .video-manual-court-layout .manual-player-box.video-lineup-player span{font-size:5px!important}}
`;
document.head.appendChild(videoCourtPlayerTiles);

/* v1.27.11: explicitly mirror Away court slots so opposite positions face each other across the net. */
const videoCourtFacingPositionsStyle = document.createElement("style");
videoCourtFacingPositionsStyle.textContent = `
/* Home: front P4-P3-P2, back P5-P6-P1; the net is to Home's right. */
.video-analysis-two-column .video-manual-court-layout .home-half .video-lineup-player[data-position="4"]{grid-row:1!important;grid-column:2!important}
.video-analysis-two-column .video-manual-court-layout .home-half .video-lineup-player[data-position="3"]{grid-row:2!important;grid-column:2!important}
.video-analysis-two-column .video-manual-court-layout .home-half .video-lineup-player[data-position="2"]{grid-row:3!important;grid-column:2!important}
.video-analysis-two-column .video-manual-court-layout .home-half .video-lineup-player[data-position="5"]{grid-row:1!important;grid-column:1!important}
.video-analysis-two-column .video-manual-court-layout .home-half .video-lineup-player[data-position="6"]{grid-row:2!important;grid-column:1!important}
.video-analysis-two-column .video-manual-court-layout .home-half .video-lineup-player[data-position="1"]{grid-row:3!important;grid-column:1!important}
/* Away: front P2-P3-P4, back P1-P6-P5; the net is to Away's left. */
.video-analysis-two-column .video-manual-court-layout .away-half .video-lineup-player[data-position="2"]{grid-row:1!important;grid-column:1!important}
.video-analysis-two-column .video-manual-court-layout .away-half .video-lineup-player[data-position="3"]{grid-row:2!important;grid-column:1!important}
.video-analysis-two-column .video-manual-court-layout .away-half .video-lineup-player[data-position="4"]{grid-row:3!important;grid-column:1!important}
.video-analysis-two-column .video-manual-court-layout .away-half .video-lineup-player[data-position="1"]{grid-row:1!important;grid-column:2!important}
.video-analysis-two-column .video-manual-court-layout .away-half .video-lineup-player[data-position="6"]{grid-row:2!important;grid-column:2!important}
.video-analysis-two-column .video-manual-court-layout .away-half .video-lineup-player[data-position="5"]{grid-row:3!important;grid-column:2!important}
`;
document.head.appendChild(videoCourtFacingPositionsStyle);


document.head.appendChild(autoScoreStyle);


/* VOLLEYDATA v1.24.3 — clear selected state for statistics workspace tabs */
/* VOLLEYDATA v1.4.1 — side-by-side team rosters with six visible starter rows */
style.textContent += `
.team-roster-grid{
  display:grid;
  grid-template-columns:repeat(2,minmax(0,1fr));
  gap:14px;
  align-items:start;
}
.team-roster-card{min-width:0;padding:14px;}
.team-card-top{align-items:flex-start;gap:8px;}
.team-card-mark{flex:0 0 34px;width:34px;height:34px;font-size:11px;}
.team-card-title{min-width:0;}
.team-name-field{max-width:none;}
.team-name-field input{height:34px;font-size:13px;}
.roster-progress{margin:12px 0 8px;}
.roster-edit-wrap{max-height:none;overflow:visible;}
.roster-edit-wrap table{width:100%;min-width:0;table-layout:fixed;}
.roster-edit-wrap th{padding:7px 4px;font-size:7px;letter-spacing:.2px;white-space:normal;}
.roster-edit-wrap td{padding:5px 3px;}
.roster-edit-wrap th:nth-child(1),.roster-edit-wrap td:nth-child(1){width:19%;}
.roster-edit-wrap th:nth-child(2),.roster-edit-wrap td:nth-child(2){width:39%;}
.roster-edit-wrap th:nth-child(3),.roster-edit-wrap td:nth-child(3){width:18%;}
.roster-edit-wrap th:nth-child(4),.roster-edit-wrap td:nth-child(4){width:24%;}
.roster-input{height:31px;padding:0 5px;font-size:9px;}
.roster-number,.roster-position{min-width:0;}
.roster-edit-wrap .row-save-btn{padding:7px 5px;font-size:8px;width:100%;}
.team-card-footer{align-items:flex-start;flex-direction:column;margin-top:10px;padding-top:10px;}
.team-footer-actions{width:100%;}
.team-footer-actions button{flex:1;white-space:normal;padding:8px 6px;font-size:8px;}
@media(max-width:760px){
  .team-roster-grid{grid-template-columns:minmax(0,1fr);}
  .roster-edit-wrap table{min-width:0;}
}
/* v1.27.24 — Workspace sidebar can be manually hidden/shown from the top-right ☰ control. */
.sidebar{transition:transform .24s ease,width .24s ease,opacity .2s ease}.main{transition:margin-left .24s ease,width .24s ease}.workspace-sidebar-toggle{width:36px;height:34px;display:inline-grid;place-items:center;border:1px solid #dce3ed;border-radius:8px;background:#f7f9fd;color:#40516b;font:700 17px 'DM Sans';cursor:pointer;transition:background .18s,border-color .18s,transform .18s}.workspace-sidebar-toggle:hover{background:#eaf1ff;border-color:#9bb8ed;transform:translateY(-1px)}.workspace-sidebar-toggle:focus-visible{outline:3px solid #9bc2ff;outline-offset:2px}.theme-dark .workspace-sidebar-toggle{background:#1a2940;border-color:#344963;color:#d5e0ef}.theme-dark .workspace-sidebar-toggle:hover{background:#243752;border-color:#5479b2}.app.sidebar-collapsed .sidebar{transform:translateX(-100%);opacity:0;pointer-events:none}.app.sidebar-collapsed .main{margin-left:0;width:100%}.app.sidebar-collapsed .content{max-width:1600px}@media(max-width:650px){.app.sidebar-collapsed .sidebar{width:60px;transform:translateX(-100%)}.app.sidebar-collapsed .main{margin-left:0;width:100%}.topbar{gap:10px}.top-right{gap:10px}}

`;


const lineupEntryStyle = document.createElement("style");
lineupEntryStyle.textContent = `.lineup-entry-section{margin-top:18px;padding-top:16px;border-top:1px solid var(--border,#e8edf4)}.lineup-entry-grid{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:12px}.lineup-entry-card{min-width:0;border:1px solid #dce6f5;border-radius:10px;overflow:hidden;background:#fbfdff}.away-entry{border-color:#e4ddf4;background:#fdfcff}.lineup-entry-title{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:10px 12px;background:#edf4ff;color:#315b9a}.away-entry .lineup-entry-title{background:#f2edff;color:#6951a1}.lineup-entry-title b{font-size:11px}.lineup-entry-title small{font-size:8px;opacity:.75}.lineup-entry-table-wrap{width:100%;overflow-x:auto}.lineup-entry-table{width:100%;border-collapse:collapse;font-size:9px}.lineup-entry-table th,.lineup-entry-table td{padding:8px 7px;text-align:left;border-bottom:1px solid #e9eef5;white-space:nowrap}.lineup-entry-table th{font-size:8px;color:#8491a4;background:#f7f9fc}.lineup-entry-table td:first-child{font-weight:700;color:#596b83}.lineup-entry-table select{width:100%;min-width:105px;border:1px solid #dce4ef;border-radius:5px;padding:6px;background:white;color:#33445c;font:9px 'DM Sans'}.lineup-entry-table td:nth-child(3),.lineup-entry-table td:nth-child(4){font-weight:700;color:#405b83}.theme-dark .lineup-entry-card{background:#17253a;border-color:#344965}.theme-dark .away-entry{background:#201d35;border-color:#51446f}.theme-dark .lineup-entry-title{background:#20365b;color:#dce9ff}.theme-dark .away-entry .lineup-entry-title{background:#30274e;color:#e2d9ff}.theme-dark .lineup-entry-table th{background:#1d2c43;color:#a9bad0}.theme-dark .lineup-entry-table td{border-color:#34445b;color:#d6e1ef}.theme-dark .lineup-entry-table select{background:#203047;color:#e3edfc;border-color:#465d7a}@media(max-width:760px){.lineup-entry-grid{grid-template-columns:1fr}}`;
document.head.appendChild(lineupEntryStyle);


const lineupCollapseStyle = document.createElement("style");
lineupCollapseStyle.textContent = `.lineup-entry-section{margin:0 0 18px;padding:0;border:1px solid var(--border,#e8edf4);border-radius:10px;overflow:hidden}.lineup-collapse-toggle{width:100%;display:flex;justify-content:space-between;align-items:center;gap:12px;padding:13px 16px;border:0;background:var(--panel,#fff);color:var(--text,#243247);text-align:left;cursor:pointer}.lineup-collapse-toggle>span:first-child{display:flex;flex-direction:column;gap:3px}.lineup-collapse-toggle b{font-size:13px}.lineup-collapse-toggle small{font-size:10px;color:var(--muted,#8491a4)}.lineup-chevron{width:27px;height:27px;display:grid;place-items:center;border-radius:50%;background:#edf4ff;color:#315b9a;font-size:20px;transition:transform .2s}.lineup-chevron.open{transform:rotate(180deg)}.lineup-entry-content{padding:0 14px 14px}.lineup-entry-content .lineup-entry-grid{margin-top:4px}.theme-dark .lineup-collapse-toggle{background:#17253a;color:#e3edfc}.theme-dark .lineup-collapse-toggle small{color:#a9bad0}`;
document.head.appendChild(lineupCollapseStyle);
const rosterNumberEntryStyle = document.createElement("style");
rosterNumberEntryStyle.textContent = `.roster-number-entry{display:flex;align-items:center;gap:5px;flex:0 0 auto}.roster-number-entry span{font-size:8px;color:var(--muted,#8491a4);white-space:nowrap}.roster-number-entry input{width:54px;height:30px;border:1px solid #cbd8eb;border-radius:6px;padding:0 5px;text-align:center;background:#fff;color:#263b59;font:700 11px 'DM Sans';outline:none}.roster-number-entry input:focus{border-color:#3978df;box-shadow:0 0 0 2px #3978df22}.theme-dark .roster-number-entry input{background:#203047;border-color:#465d7a;color:#e3edfc}.roster-player-row{gap:8px}.roster-player-id{min-width:0;flex:1}.roster-player-id b{overflow-wrap:anywhere}@media(max-width:520px){.roster-number-entry{flex-direction:column;align-items:flex-end;gap:2px}.roster-number-entry span{font-size:7px}.roster-number-entry input{width:50px}}`;
document.head.appendChild(rosterNumberEntryStyle);

const rosterFinalStyle = document.createElement("style");
rosterFinalStyle.textContent = `
.team-roster-grid{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:14px!important;align-items:start}
.team-roster-card{min-width:0;padding:12px!important}
.roster-edit-wrap{max-height:none!important;height:auto!important;overflow:visible!important}
.roster-edit-wrap table{width:100%;table-layout:fixed}
.roster-edit-wrap th{font-size:8px;padding:6px 4px}
.roster-edit-wrap td{padding:3px 3px}
.roster-input{height:27px;font-size:9px}
.roster-edit-wrap th:nth-child(1),.roster-edit-wrap td:nth-child(1){width:24%}.roster-edit-wrap th:nth-child(2),.roster-edit-wrap td:nth-child(2){width:51%}.roster-edit-wrap th:nth-child(3),.roster-edit-wrap td:nth-child(3){width:25%}
.team-card-footer{display:flex!important;flex-direction:row!important;align-items:center!important;justify-content:space-between!important}
.roster-save-all{padding:9px 16px!important}
@media(max-width:760px){.team-roster-grid{grid-template-columns:1fr!important}.roster-edit-wrap{overflow:visible!important}}
`;
document.head.appendChild(rosterFinalStyle);

const rosterAddStyle = document.createElement("style");
rosterAddStyle.id = "volleydata-v1-9-roster-add";
rosterAddStyle.textContent = `.team-roster-card,.team-roster-card *{pointer-events:auto}.team-roster-card{position:relative;isolation:isolate}.roster-add-btn,.roster-save-all{position:relative;z-index:5;pointer-events:auto;cursor:pointer}.roster-card-actions{display:flex;align-items:center;gap:8px;margin-left:auto}.roster-add-btn{border:1px solid #d9e5f7;background:#f3f7ff;color:#2865dc;border-radius:7px;padding:8px 10px;font:800 9px 'DM Sans';white-space:nowrap;cursor:pointer}.roster-add-btn:disabled{opacity:.45;cursor:not-allowed}.theme-dark .roster-add-btn{background:#20365b;border-color:#3a587e;color:#c2d7ff}@media(max-width:700px){.roster-card-actions{flex-direction:column;align-items:flex-end}.team-card-top{flex-wrap:wrap}}`;
document.head.appendChild(rosterAddStyle);


const rosterManagementStyle = document.createElement("style");
rosterManagementStyle.textContent = `.roster-edit-wrap{overflow:visible!important}.roster-edit-wrap table{min-width:0!important;table-layout:fixed}.roster-edit-wrap th:nth-child(1),.roster-edit-wrap td:nth-child(1){width:20%}.roster-edit-wrap th:nth-child(2),.roster-edit-wrap td:nth-child(2){width:38%}.roster-edit-wrap th:nth-child(3),.roster-edit-wrap td:nth-child(3){width:27%}.roster-edit-wrap th:nth-child(4),.roster-edit-wrap td:nth-child(4){width:15%;text-align:center}.roster-delete-btn{width:25px;height:25px;display:inline-grid;place-items:center;border:1px solid #f0caca;background:#fff4f4;color:#bd3d3d;border-radius:6px;padding:0;font:700 17px/1 'DM Sans';cursor:pointer}.roster-delete-btn:disabled{opacity:.35;cursor:not-allowed}.theme-dark .roster-delete-btn{background:#43272b;border-color:#714047;color:#ffb7bd}`;
document.head.appendChild(rosterManagementStyle);



const liveScoutingUpgradeStyle = document.createElement("style");
liveScoutingUpgradeStyle.textContent = `.serve-indicator{display:block!important;font-size:7px!important;font-weight:800;color:#15966a!important;white-space:nowrap}.serve-control{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:12px;padding:10px;border:1px solid #e2eaf5;border-radius:8px;background:#f7faff}.serve-control>span{font-size:8px;font-weight:800;letter-spacing:.6px;color:#8491a4}.serve-control>b{font-size:10px;color:#2d5eaa}.serve-control>small{flex:1 1 100%;font-size:8px;color:#8995a6}.serve-control .outline-btn{margin-left:auto;padding:7px 9px;font-size:8px}.scout-event-summary{margin-top:13px;padding-top:11px;border-top:1px solid #edf0f5}.scout-event-summary>b{font:800 10px Manrope;color:#344056}.scout-event-summary>div{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-top:8px}.scout-event-summary span{display:flex;justify-content:space-between;gap:5px;padding:7px;border:1px solid #edf0f5;border-radius:6px;background:#fbfcfe;font-size:8px;color:#77859a}.scout-event-summary strong{color:#2f5fa9;font-size:10px}.theme-dark .serve-control{background:#172740;border-color:#30435d}.theme-dark .serve-control>b,.theme-dark .scout-event-summary>b{color:#dce9ff}.theme-dark .serve-control>small{color:#9aabc2}.theme-dark .scout-event-summary{border-color:#30435d}.theme-dark .scout-event-summary span{background:#1b2b41;border-color:#30435d;color:#b7c6da}.theme-dark .scout-event-summary strong{color:#8eb4ff}@media(max-width:600px){.scout-event-summary>div{grid-template-columns:repeat(2,minmax(0,1fr))}.serve-control .outline-btn{margin-left:0}}`;
document.head.appendChild(liveScoutingUpgradeStyle);

const lineupNumberInputStyle = document.createElement("style");
lineupNumberInputStyle.textContent = `.lineup-number-input{width:58px;max-width:100%;height:30px;border:1px solid #a8bee8;border-radius:6px;padding:4px 6px;text-align:center;background:#fff;color:#263b59;font:700 11px 'DM Sans'}.lineup-empty-hint{color:#9aa6b6;font-size:8px}.lineup-apply-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px}.lineup-apply-row small{font-size:8px;color:#7d8ba0}.lineup-apply-btn{white-space:nowrap;padding:9px 12px;font-size:9px}.theme-dark .lineup-number-input{background:#203047;color:#e3edfc;border-color:#465d7a}@media(max-width:760px){.lineup-apply-row{align-items:stretch;flex-direction:column}.lineup-apply-btn{width:100%}}`;
document.head.appendChild(lineupNumberInputStyle);

/* Safe interaction layer: avoid assigning z-index/position to every form control.
   This prevents controls from creating overlapping stacking contexts. */
const globalClickabilityPatch = document.createElement("style");
globalClickabilityPatch.textContent = `
  #root { min-height:100vh; }
  #root .app { min-height:100vh; }
  #root button, #root input, #root select, #root textarea { pointer-events:auto; }
  #root button { cursor:pointer; touch-action:manipulation; }
  #root .sidebar { z-index:30; }
  #root .modal-backdrop { z-index:1000; }
  #root .modal-backdrop > .player-modal { position:relative; z-index:1001; }
  #root .chart-gridlines, #root .chart-plot svg { pointer-events:none; }
  #root .content, #root main, #root .workspace, #root .teams-workspace, #root .team-roster-grid { position:relative; z-index:1; }
  #root .team-roster-card button, #root .team-roster-card input, #root .team-roster-card select { position:relative; z-index:2; }
  #root .modal-backdrop { pointer-events:auto; }
  #root .modal-backdrop form, #root .modal-backdrop button, #root .modal-backdrop input, #root .modal-backdrop select { pointer-events:auto; }
`;
document.head.appendChild(globalClickabilityPatch);

const manualCourtStyle = document.createElement("style");
manualCourtStyle.textContent = `.manual-court-layout{display:block}.manual-court-layout .volleyball-court{width:100%}.manual-player-box{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;cursor:pointer;padding:9px 4px;border:1px dashed #9bb5dc;background:#f4f8ff;color:#315b91;min-height:76px}.manual-player-box b{font-size:14px}.manual-player-box span{font-size:9px;font-weight:700}.manual-player-box:disabled{opacity:.45;cursor:not-allowed}.away-half .manual-player-box{border-color:#b8a7df;background:#f7f3ff;color:#6951a1}.theme-dark .manual-player-box{background:#20365b;color:#e3edfc;border-color:#5274a4}.theme-dark .away-half .manual-player-box{background:#30274e;color:#e2d9ff;border-color:#7866a7}.court-player-backdrop{z-index:10000}.court-player-modal{max-width:480px}.court-player-modal .player-form-grid{grid-template-columns:1fr 1fr;gap:12px;padding:18px 0}.court-player-modal label{display:flex;flex-direction:column;gap:6px;font-size:11px;font-weight:700}.court-player-modal input,.court-player-modal select{height:40px;border:1px solid #d6e0ed;border-radius:7px;padding:8px;background:#fff;color:#263b59}.court-player-modal .modal-foot{display:flex;align-items:center;justify-content:space-between;gap:12px}@media(max-width:600px){.court-player-modal .player-form-grid{grid-template-columns:1fr}}`;
document.head.appendChild(manualCourtStyle);


/* VOLLEYDATA v1.15 — refreshed professional court visual */
const courtVisualRefresh = document.createElement("style");
courtVisualRefresh.textContent = `
/* Realistic indoor volleyball court: 18 x 9 m, two 9 x 9 m sides */
.court-panel{background:linear-gradient(145deg,#fff 0%,#f4f7fb 100%);border:1px solid #dce5f0;border-radius:18px;box-shadow:0 12px 32px rgba(24,45,78,.08)}
.court-panel .panel-head{padding-bottom:15px;border-bottom:1px solid #e8edf5;margin-bottom:18px}
.manual-court-layout{padding:6px 2px 2px}
.manual-court-layout .court-layout{display:block}
.manual-court-layout .volleyball-court{position:relative;isolation:isolate;display:grid;grid-template-columns:minmax(0,1fr) 18px minmax(0,1fr);gap:0;width:100%;min-height:390px;padding:15px;border:0;border-radius:13px;overflow:hidden;background:linear-gradient(135deg,#10243e,#1b3554 52%,#10243e);box-shadow:0 16px 28px rgba(14,32,56,.2),inset 0 0 0 1px rgba(255,255,255,.16)}
.manual-court-layout .court-half{position:relative;z-index:1;min-width:0;display:flex;flex-direction:column;padding:20px 15px 16px;gap:12px;overflow:hidden;background-color:#c98b4e;background-image:repeating-linear-gradient(0deg,rgba(104,59,25,.10) 0 1px,transparent 1px 15px),linear-gradient(135deg,#e7b979,#c98a4c)}
.manual-court-layout .away-half{background-color:#b87554;background-image:repeating-linear-gradient(0deg,rgba(104,45,31,.10) 0 1px,transparent 1px 15px),linear-gradient(135deg,#d99b76,#b96f50)}
/* Sidelines/end lines and attack line (3 m from the net) */
.manual-court-layout .court-half:before{content:"";position:absolute;inset:10px;border:2px solid rgba(255,255,255,.94);pointer-events:none;z-index:1}
.manual-court-layout .court-half:after{content:"";position:absolute;top:10px;bottom:10px;width:2px;left:auto;right:33.333%;background:rgba(255,255,255,.95);box-shadow:0 0 0 1px rgba(90,55,25,.12);pointer-events:none;z-index:1}
.manual-court-layout .away-half:after{left:33.333%;right:auto}
.manual-court-layout .court-team-label{position:relative;z-index:2;align-self:center;max-width:90%;padding:6px 14px;border-radius:30px;background:rgba(20,43,68,.82);border:1px solid rgba(255,255,255,.35);color:#fff;font-size:9px;font-weight:900;letter-spacing:1px}
.manual-court-layout .player-grid{position:relative;z-index:2;flex:1;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-template-rows:repeat(2,minmax(105px,1fr));gap:10px;padding:5px 0}
.manual-court-layout .manual-player-box{position:relative;z-index:2;min-width:0;min-height:88px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:7px;padding:9px 4px;border:1px solid rgba(255,255,255,.9);border-radius:10px;background:linear-gradient(155deg,rgba(250,253,255,.97),rgba(220,237,249,.95));color:#17456a;box-shadow:0 5px 12px rgba(68,47,24,.17),inset 0 1px 0 #fff;cursor:pointer;transition:transform .18s,box-shadow .18s}
.manual-court-layout .manual-player-box:hover{transform:translateY(-2px);box-shadow:0 9px 17px rgba(37,48,65,.24)}
.manual-court-layout .manual-player-box small{display:inline-flex;padding:4px 8px;border-radius:20px;background:#dcebf6;color:#54738e;font-size:7px;font-weight:900;letter-spacing:.7px}
.manual-court-layout .manual-player-box b{font:900 22px Manrope,sans-serif;line-height:1;color:#17456a;max-width:100%;overflow-wrap:anywhere}
.manual-court-layout .manual-player-box span{font-size:9px;font-weight:800;color:#52718a}
.manual-court-layout .away-half .manual-player-box{background:linear-gradient(155deg,#fffaf7,#f7dfd7);color:#843f3b}
.manual-court-layout .away-half .manual-player-box small{background:#f5dcd5;color:#9b5c53}
.manual-court-layout .away-half .manual-player-box b{color:#843f3b}
.manual-court-layout .away-half .manual-player-box span{color:#a36b61}
.manual-court-layout .court-net{position:relative;z-index:4;margin:-15px 0;background:repeating-linear-gradient(0deg,rgba(255,255,255,.95) 0 2px,rgba(22,39,60,.55) 2px 5px),repeating-linear-gradient(90deg,transparent 0 5px,rgba(255,255,255,.75) 5px 7px);border-left:3px solid #f7fbff;border-right:3px solid #f7fbff;box-shadow:0 0 10px rgba(0,0,0,.28);display:flex;align-items:center;justify-content:center}
.manual-court-layout .court-net span{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%) rotate(-90deg);padding:6px 10px;border-radius:4px;background:#142b46;color:#fff;font-size:8px;font-weight:900;letter-spacing:2px;white-space:nowrap}
.manual-court-layout .court-legend{display:flex;justify-content:center;gap:18px;flex-wrap:wrap;margin-top:13px;padding:10px 13px;border-radius:10px;background:#eef3f9;color:#64758b;font-size:9px}
.theme-dark .court-panel{background:linear-gradient(145deg,#142238,#101c2e);border-color:#2c405b}
.theme-dark .court-panel .panel-head{border-color:#2c405b}
.theme-dark .manual-court-layout .volleyball-court{background:linear-gradient(135deg,#09182b,#183653 55%,#09182b)}
.theme-dark .manual-court-layout .court-legend{background:#1b2b42;color:#b4c3d7}
@media(max-width:760px){.manual-court-layout .volleyball-court{min-height:300px;grid-template-columns:minmax(0,1fr) 14px minmax(0,1fr);padding:9px}.manual-court-layout .court-half{padding:14px 8px 10px}.manual-court-layout .court-half:before{inset:7px}.manual-court-layout .court-half:after{top:7px;bottom:7px}.manual-court-layout .player-grid{gap:6px;grid-template-rows:repeat(2,minmax(75px,1fr))}.manual-court-layout .manual-player-box{min-height:70px;padding:6px 2px}.manual-court-layout .manual-player-box b{font-size:17px}.manual-court-layout .manual-player-box span{font-size:8px}.manual-court-layout .court-team-label{font-size:7px;padding:5px 8px}}
`;
document.head.appendChild(courtVisualRefresh);


/* VOLLEYDATA v1.17 — flat top-down court with two external libero slots */
const courtTopDownLiberoStyle = document.createElement("style");
courtTopDownLiberoStyle.textContent = `
.manual-court-layout{display:grid!important;grid-template-columns:104px minmax(0,1fr) 104px;gap:12px;align-items:stretch}
.manual-court-layout .volleyball-court{min-height:410px;grid-template-columns:minmax(0,1fr) 12px minmax(0,1fr);padding:12px;border:3px solid #f8fafc;border-radius:5px;background:#eeb66f;box-shadow:0 10px 26px rgba(15,35,65,.16)}
.manual-court-layout .court-half{padding:13px 10px;gap:8px;background-color:#e7ad67;background-image:repeating-linear-gradient(0deg,rgba(111,68,31,.08) 0 1px,transparent 1px 14px),linear-gradient(135deg,#f3c681,#dfa15a)}
.manual-court-layout .away-half{background-color:#e7ad67;background-image:repeating-linear-gradient(0deg,rgba(111,68,31,.08) 0 1px,transparent 1px 14px),linear-gradient(135deg,#f3c681,#dfa15a)}
.manual-court-layout .court-half:before{inset:4px;border:2px solid #fff}
.manual-court-layout .court-half:after{top:4px;bottom:4px;width:2px;right:33.333%;background:#fff;box-shadow:none}
.manual-court-layout .away-half:after{left:33.333%;right:auto}
.manual-court-layout .player-grid{grid-template-columns:repeat(3,minmax(0,1fr));grid-template-rows:repeat(2,minmax(105px,1fr));gap:9px;align-content:stretch}
.manual-court-layout .manual-player-box{min-height:80px;border:1.5px solid #1763bd;border-radius:9px;background:#f8fbff;color:#123d70;box-shadow:0 3px 7px rgba(25,55,90,.14)}
.manual-court-layout .manual-player-box small{background:#dcecff;color:#245b9b;font-size:7px}
.manual-court-layout .manual-player-box b{font-size:21px;color:#123d70}
.manual-court-layout .manual-player-box span{color:#3e6288}
.manual-court-layout .away-half .manual-player-box{border-color:#b52f3c;background:#fff9f8;color:#7f1e2b}
.manual-court-layout .away-half .manual-player-box small{background:#ffe3e4;color:#9b303b}
.manual-court-layout .away-half .manual-player-box b{color:#7f1e2b}
.manual-court-layout .away-half .manual-player-box span{color:#98515a}
.manual-court-layout .court-net{margin:-12px 0;background:repeating-linear-gradient(0deg,#fff 0 2px,#263d5c 2px 5px),repeating-linear-gradient(90deg,transparent 0 5px,#fff 5px 7px);border-left:2px solid #fff;border-right:2px solid #fff}
.court-libero-box{align-self:center;min-width:0;min-height:94px;padding:9px 6px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:7px;border:2px solid #1681e7;border-radius:10px;background:linear-gradient(160deg,#f5faff,#dcecff);color:#174e88;cursor:pointer;box-shadow:0 5px 12px rgba(20,50,90,.12);text-align:center}
.court-libero-box small{font-size:8px;font-weight:900;letter-spacing:.4px}.court-libero-box b{font:900 23px Manrope}.court-libero-box span{font-size:8px;font-weight:800}
.away-libero-card{border-color:#d34a52;background:linear-gradient(160deg,#fff8f7,#ffe3e0);color:#96313a}
.theme-dark .court-libero-box{background:#20365b;color:#dce9ff;border-color:#5274a4}.theme-dark .away-libero-card{background:#39232d;color:#ffe1e2;border-color:#a85c68}
@media(max-width:760px){.manual-court-layout{grid-template-columns:70px minmax(0,1fr) 70px;gap:5px}.manual-court-layout .volleyball-court{min-height:310px;padding:6px;grid-template-columns:minmax(0,1fr) 8px minmax(0,1fr)}.manual-court-layout .court-half{padding:9px 5px}.manual-court-layout .player-grid{gap:5px;grid-template-rows:repeat(2,minmax(70px,1fr))}.manual-court-layout .manual-player-box{min-height:64px;padding:4px 2px}.manual-court-layout .manual-player-box b{font-size:15px}.manual-court-layout .manual-player-box small{font-size:6px}.manual-court-layout .manual-player-box span{font-size:7px}.court-libero-box{min-height:76px;padding:5px 2px}.court-libero-box small{font-size:6px}.court-libero-box b{font-size:18px}.court-libero-box span{font-size:7px}}
`;
document.head.appendChild(courtTopDownLiberoStyle);

/* MATCHMETRIC VB 2 — adaptive contrast: remove the previous global black-on-everything override.
   Text color now follows the actual surface: light text on dark surfaces, dark text on light surfaces. */
const adaptiveContrastStyle = document.createElement("style");
adaptiveContrastStyle.textContent = `
/* Default/light surfaces */
#root .panel, #root .stat-card, #root .card, #root .report-section,
#root .report-summary-card, #root .report-set-card, #root .report-insight-card,
#root .report-recommendations li, #root .report-empty {
  color:#172b45;
}
#root .panel :is(h1,h2,h3,h4,h5,strong,b,th),
#root .report-section :is(h1,h2,h3,h4,strong,b),
#root .report-summary-card strong, #root .report-set-card strong,
#root .report-insight-card li, #root .report-recommendations b,
#root .report-recommendations span { color:#172b45; }
#root .panel :is(p,small,label,td,li), #root .report-section :is(p,small,label),
#root .report-summary-card :is(small,span), #root .report-set-card :is(span,small,div),
#root .report-footnote, #root .report-muted, #root .report-recommendations small,
#root .report-empty p { color:#52657d; }
#root :is(input,textarea,select) { color:#172b45; }
#root :is(input,textarea,select)::placeholder { color:#687b91; opacity:1; }

/* Dark surfaces: every text element receives a readable light foreground. */
#root .theme-dark { color:#e8f0fb; }
#root .theme-dark :is(.panel,.stat-card,.card,.report-section,.report-summary-card,
.report-set-card,.report-insight-card,.report-recommendations li,.report-empty) {
  color:#e8f0fb;
}
#root .theme-dark .panel :is(h1,h2,h3,h4,h5,strong,b,th,td,p,span,small,label,li),
#root .theme-dark .stat-card :is(h1,h2,h3,h4,strong,b,p,span,small,label),
#root .theme-dark .report-section :is(h1,h2,h3,h4,strong,b,p,span,small,label,li),
#root .theme-dark .report-summary-card :is(strong,small,span),
#root .theme-dark .report-set-card :is(strong,span,small,div),
#root .theme-dark .report-insight-card :is(li,p,span,strong,b),
#root .theme-dark .report-recommendations li :is(b,span),
#root .theme-dark .report-empty :is(h3,p) { color:#e5eef9; }
#root .theme-dark .panel :is(.muted,.count,.eyebrow,.hint,.helper-text),
#root .theme-dark .report-footnote, #root .theme-dark .report-muted,
#root .theme-dark .report-recommendations small,
#root .theme-dark .report-section-head>small,
#root .theme-dark .report-summary-card small,
#root .theme-dark .report-set-card small,
#root .theme-dark .report-empty p { color:#afc1d8; }
#root .theme-dark :is(input,textarea,select) {
  background:#14243a; color:#f0f5fc; border-color:#3a526f;
}
#root .theme-dark :is(input,textarea)::placeholder { color:#a8bad0; opacity:1; }
#root .theme-dark .report-hero :is(h1,h2,h3,h4,p,span,small,label,b,strong) { color:#f3f8ff; }
#root .theme-dark .report-source-box select { background:#fff; color:#172b45; }
#root .theme-dark .report-summary-card, #root .theme-dark .report-section,
#root .theme-dark .report-insight-card, #root .theme-dark .report-export-bar,
#root .theme-dark .report-empty { background:#131f32; border-color:#30445f; }
#root .theme-dark .report-set-card, #root .theme-dark .report-recommendations li {
  background:#17243a; border-color:#354b68;
}
/* Preserve intentional semantic colors and button labels. */
#root .theme-dark .best-mark { color:#8fe0b4!important; }
#root .theme-dark .worst-mark { color:#ffaaaa!important; }
#root .theme-dark .primary-btn, #root .theme-dark .active-nav,
#root .theme-dark .nav-item.active { color:#fff; }
`;
document.head.appendChild(adaptiveContrastStyle);


const reportEvaluationStyle = document.createElement("style");
reportEvaluationStyle.textContent = `
.report-evaluation-workspace{display:grid;gap:16px}.report-hero{display:flex;justify-content:space-between;align-items:center;gap:20px;padding:23px 25px;border-radius:15px;background:linear-gradient(120deg,#102d54,#17477c 65%,#1769a8);color:#fff}.report-hero-copy{min-width:0}.report-hero-actions{display:flex;align-items:center;justify-content:flex-end;gap:12px;flex-wrap:wrap}.report-hero-export{display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap}.report-hero-export button{white-space:nowrap;min-height:37px;padding:9px 12px;font-size:9px}.report-kicker{font-size:9px;letter-spacing:1.5px;font-weight:900;color:#a8d5ff}.report-hero h2{margin:7px 0 5px;color:#fff;font:800 22px Manrope}.report-hero p{margin:0;color:#d3e6f8;font-size:11px}.report-source-box{min-width:190px;display:grid;gap:6px;padding:12px;border:1px solid #ffffff42;border-radius:10px;background:#ffffff12}.report-source-box label{font-size:8px;letter-spacing:1px;font-weight:900;color:#d8ebff}.report-source-box select{height:37px;padding:0 10px;border:1px solid #ffffff70;border-radius:7px;background:#fff;color:#263b55;font:700 11px 'DM Sans'}.report-source-box small{font-size:9px;color:#c7e2fb}.report-summary-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:11px}.report-summary-card{padding:15px;border:1px solid var(--border,#e3eaf3);border-radius:11px;background:var(--panel-bg,#fff)}.report-summary-card small,.report-summary-card span{display:block;color:var(--muted,#8190a4);font-size:9px}.report-summary-card small{font-weight:900;letter-spacing:.8px}.report-summary-card strong{display:block;margin:8px 0 3px;color:var(--text,#263950);font:900 25px Manrope}.report-section{padding:18px 19px}.report-section-head{display:flex;justify-content:space-between;align-items:flex-end;gap:12px;margin-bottom:14px}.report-section-head>div>span{font-size:8px;letter-spacing:1.2px;font-weight:900;color:#4c83c1}.report-section-head h3{margin:4px 0 0;color:var(--text,#263950);font:800 15px Manrope}.report-section-head>small{font-size:9px;color:var(--muted,#8795a8);text-align:right}.report-footnote{margin:10px 0 0;color:var(--muted,#8492a5);font-size:9px;line-height:1.6}.report-set-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:10px}.report-set-card{padding:13px;border:1px solid var(--border,#e3eaf3);border-radius:9px;background:var(--panel-bg,#fff)}.report-set-card span,.report-set-card small,.report-set-card div{display:block;color:var(--muted,#8190a4);font-size:9px}.report-set-card span{font-weight:900;letter-spacing:.8px}.report-set-card strong{display:block;margin:8px 0 3px;color:var(--text,#263950);font:900 22px Manrope}.report-set-card small{font-weight:700}.report-set-card div{margin-top:9px;padding-top:8px;border-top:1px solid var(--border,#e6edf5)}.report-insight-grid{display:grid;grid-template-columns:1fr 1fr;gap:14px}.report-insight-card{padding:18px}.report-insight-card ul{display:grid;gap:10px;margin:0;padding-left:18px}.report-insight-card li{color:var(--text,#394b62);font-size:10px;line-height:1.55}.report-muted{margin:0;color:var(--muted,#8290a3);font-size:10px;line-height:1.6}.report-recommendations{display:grid;gap:11px;margin:0;padding-left:20px}.report-recommendations li{padding:11px 13px;border:1px solid var(--border,#e3eaf3);border-radius:9px;background:var(--panel-bg,#fff)}.report-recommendations b,.report-recommendations span,.report-recommendations small{display:block}.report-recommendations b{font-size:10px;color:var(--text,#2b405a)}.report-recommendations span{margin-top:4px;font-size:10px;color:var(--text,#46566b);line-height:1.5}.report-recommendations small{margin-top:5px;font-size:8px;color:var(--muted,#8492a5)}.report-export-bar{display:flex;justify-content:space-between;align-items:center;gap:12px}.report-export-bar>div:first-child b,.report-export-bar>div:first-child small{display:block}.report-export-bar>div:first-child b{font-size:11px;color:var(--text,#2b405a)}.report-export-bar>div:first-child small{margin-top:4px;color:var(--muted,#8492a5);font-size:9px}.report-export-bar>div:last-child{display:flex;gap:8px}.report-empty{text-align:center;padding:38px 20px}.report-empty>div{font-size:30px;color:#6b9bcf}.report-empty h3{margin:9px 0 5px;color:var(--text,#2b405a);font:800 15px Manrope}.report-empty p{max-width:560px;margin:0 auto;color:var(--muted,#8492a5);font-size:10px;line-height:1.6}.theme-dark .report-summary-card,.theme-dark .report-section,.theme-dark .report-insight-card,.theme-dark .report-export-bar,.theme-dark .report-empty{background:#131f32;border-color:#26364f}.theme-dark .report-summary-card strong,.theme-dark .report-section-head h3,.theme-dark .report-set-card strong,.theme-dark .report-insight-card li,.theme-dark .report-recommendations b,.theme-dark .report-recommendations span,.theme-dark .report-export-bar>div:first-child b{color:#e5eef9}.theme-dark .report-set-card,.theme-dark .report-recommendations li{background:#17243a;border-color:#2b3d58}
@media(max-width:850px){.report-summary-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.report-insight-grid{grid-template-columns:1fr}.report-hero{align-items:flex-start;flex-direction:column}.report-hero-actions{width:100%;justify-content:space-between}}@media(max-width:600px){.report-hero{align-items:stretch;flex-direction:column;padding:18px}.report-source-box{min-width:0}.report-hero-actions{align-items:stretch;flex-direction:column}.report-hero-export{justify-content:flex-start}.report-section-head{align-items:flex-start;flex-direction:column}.report-section-head>small{text-align:left}}
`;
document.head.appendChild(reportEvaluationStyle);

createRoot(document.getElementById("root")!).render(<React.StrictMode><App /></React.StrictMode>);

/* VOLLEYDATA v1.20.1 — correct volleyball front/back court positions */
const courtPositionLayoutFix = document.createElement("style");
courtPositionLayoutFix.textContent = `
.manual-court-layout .player-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important;grid-template-rows:repeat(3,minmax(72px,1fr))!important;gap:8px!important}
.manual-court-layout .court-half{min-width:0}
.manual-court-layout .manual-player-box{min-height:72px}
@media(max-width:760px){.manual-court-layout .player-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important;grid-template-rows:repeat(3,minmax(62px,1fr))!important;gap:5px!important}.manual-court-layout .manual-player-box{min-height:62px}}
`;
document.head.appendChild(courtPositionLayoutFix);


/* VOLLEYDATA v1.20.6 — square player boxes with readable labels */
const readableSquareCourtPlayerBoxes = document.createElement("style");
readableSquareCourtPlayerBoxes.textContent = `
.manual-court-layout .player-grid{gap:6px!important;align-items:center!important;justify-items:center!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;grid-template-rows:repeat(3,minmax(100px,1fr))!important}
.manual-court-layout .manual-player-box{box-sizing:border-box!important;width:100px!important;height:100px!important;min-width:100px!important;min-height:100px!important;max-width:100px!important;max-height:100px!important;aspect-ratio:1/1!important;justify-self:center!important;flex:none!important;padding:6px 4px!important;gap:6px!important;border-radius:8px!important;overflow:visible!important}
.manual-court-layout .manual-player-box small{display:block!important;max-width:100%!important;padding:4px 5px!important;font-size:7px!important;line-height:1.25!important;letter-spacing:.25px!important;white-space:normal!important;text-align:center!important}
.manual-court-layout .manual-player-box b{font-size:20px!important;line-height:1.05!important}
.manual-court-layout .manual-player-box span{display:block!important;max-width:100%!important;font-size:8px!important;line-height:1.2!important;white-space:normal!important;text-align:center!important;overflow-wrap:anywhere!important}
@media(max-width:760px){.manual-court-layout .player-grid{gap:4px!important;grid-template-rows:repeat(3,minmax(86px,1fr))!important}.manual-court-layout .manual-player-box{width:84px!important;height:84px!important;min-width:84px!important;min-height:84px!important;max-width:84px!important;max-height:84px!important;padding:4px 3px!important;gap:4px!important}.manual-court-layout .manual-player-box small{font-size:6px!important;padding:3px 4px!important}.manual-court-layout .manual-player-box b{font-size:17px!important}.manual-court-layout .manual-player-box span{font-size:7px!important}}
`;
document.head.appendChild(readableSquareCourtPlayerBoxes);


/* VOLLEYDATA v1.20.7 — per-slot player substitution */
const slotSubstitutionStyle = document.createElement("style");
slotSubstitutionStyle.textContent = `
.manual-court-layout .manual-player-box{position:relative!important;display:flex!important;align-items:stretch!important;justify-content:stretch!important;padding:0!important;overflow:hidden!important}
.manual-court-layout .manual-player-content{position:relative;z-index:1;pointer-events:auto!important;width:100%;height:100%;min-width:0;min-height:0;display:flex;flex:1;flex-direction:column;align-items:center;justify-content:center;gap:5px;padding:7px 5px 17px;border:0;background:transparent;color:inherit;cursor:pointer}
.manual-court-layout .slot-substitute-btn{position:absolute;right:4px;bottom:3px;width:23px;height:21px;padding:0;border:1px solid #b8c8dc;border-radius:6px;background:#fff;color:#245b9b;font-size:12px;line-height:1;cursor:pointer;display:flex;align-items:center;justify-content:center}
.manual-court-layout .away-half .slot-substitute-btn{border-color:#e0b8b8;color:#9b303b}
.manual-court-layout .slot-substitute-btn:hover{transform:scale(1.06);background:#eaf2ff}
.slot-substitution-label{display:flex;flex-direction:column;gap:7px;margin:18px 0;font-size:11px;font-weight:800;color:#34445b}
.slot-substitution-label select{height:42px;border:1px solid #d6e0ed;border-radius:7px;padding:8px;background:#fff;color:#263b59;font:12px 'DM Sans',sans-serif}
@media(max-width:760px){.manual-court-layout .manual-player-content{gap:3px;padding:5px 3px 16px}.manual-court-layout .slot-substitute-btn{width:21px;height:19px;right:3px;bottom:3px;font-size:11px}}
`;
slotSubstitutionStyle.textContent += `
.manual-court-layout .slot-libero-btn{position:absolute;left:4px;bottom:3px;z-index:60!important;pointer-events:auto!important;touch-action:manipulation!important;width:19px;height:18px;padding:0;border:1px solid #b8c8dc;border-radius:6px;background:#fff;color:#16845f;font-size:10px;line-height:1;cursor:pointer;display:flex;align-items:center;justify-content:center}
.manual-court-layout .away-half .slot-libero-btn{border-color:#cbbbe8;color:#7653b5}
.manual-court-layout .slot-libero-btn:hover{background:#e9f7f1}
.live-libero-options{margin:14px 0 2px}
@media(max-width:760px){.manual-court-layout .slot-libero-btn{width:17px;height:16px;left:3px;bottom:3px;font-size:9px}}
`;
document.head.appendChild(slotSubstitutionStyle);

/* v1.27.59 — keep regular substitution button above the player-content layer.
   This fixes the right-side 🔁 control becoming covered/un-clickable; 🔄 is untouched. */
const regularSubstitutionButtonHitAreaFix = document.createElement("style");
regularSubstitutionButtonHitAreaFix.textContent = `
.manual-court-layout .manual-player-box>.slot-substitute-btn{
  z-index:61!important;pointer-events:auto!important;touch-action:manipulation!important;
}
.video-analysis-two-column .video-lineup-player>.video-substitute-btn{
  z-index:61!important;pointer-events:auto!important;touch-action:manipulation!important;
}
`;
document.head.appendChild(regularSubstitutionButtonHitAreaFix);

const compactCourtPlayerIdentityStyle = document.createElement("style");
compactCourtPlayerIdentityStyle.textContent = `
.manual-court-layout .manual-player-content>b{font-size:14px!important;line-height:1!important;margin:0!important}.manual-court-layout .manual-player-content>.court-player-jersey-number{display:block!important;visibility:visible!important;opacity:1!important;font-size:16px!important;font-weight:1000!important;line-height:1!important;color:inherit!important;min-height:16px}
.manual-court-layout .manual-player-content>span{display:block!important;font-size:7px!important;line-height:1!important;font-weight:900!important;letter-spacing:.15px!important;margin:0!important}
.video-analysis-two-column .video-lineup-player>b{font-size:14px!important;line-height:1!important;margin:0!important}
.video-analysis-two-column .video-lineup-player>span{display:block!important;font-size:7px!important;line-height:1!important;font-weight:900!important;letter-spacing:.15px!important;margin:0!important}
`;
document.head.appendChild(compactCourtPlayerIdentityStyle);


const playerStatsStyle = document.createElement("style");
playerStatsStyle.textContent = `.match-mvp-panel{border:1px solid #dbe7fb;background:linear-gradient(135deg,#f5f8ff,#fff);position:relative;overflow:hidden}.mvp-badge{display:inline-block;background:#fff2cf;color:#94620a;border-radius:20px;padding:6px 11px;font:800 9px 'DM Sans';letter-spacing:.7px}.mvp-main{display:flex;justify-content:space-between;align-items:center;gap:16px;margin:14px 0}.mvp-main h2{font:800 23px Manrope;color:#1d2a40;margin:5px 0}.mvp-main p{font-size:11px;color:#718096;margin:0}.mvp-main>strong{min-width:76px;text-align:center;border-radius:12px;background:#fff;padding:12px;color:#2865dc;font:800 27px Manrope}.mvp-main>strong small{display:block;font:800 8px 'DM Sans';letter-spacing:.6px;color:#8190a5}.mvp-explain,.stats-footnote{font-size:9px;line-height:1.65;color:#77869b;margin:8px 0 0}.player-match-table{max-height:none;overflow-x:auto}.player-match-table table{min-width:1050px}.mini-mvp{display:inline-block;margin-left:6px;padding:3px 6px;border-radius:5px;background:#fff2cf;color:#94620a;font-size:8px;font-weight:900;white-space:nowrap}.analysis-mvp-panel{grid-column:1/-1}.theme-dark .match-mvp-panel{background:#17263c;border-color:#304663}.theme-dark .mvp-main h2{color:#e6eefb}.theme-dark .mvp-main>strong{background:#20365b;color:#a9c6ff}.theme-dark .mvp-explain,.theme-dark .stats-footnote{color:#9aabc2}.player-match-stats-workspace{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;align-items:start}.player-match-stats-workspace>.dashboard-data-note,.player-match-stats-workspace>.stats-footnote,.player-match-stats-workspace>.empty-state{grid-column:1/-1}.player-side-panel{min-width:0;margin:0;padding:14px}.player-side-panel .panel-head{gap:8px;align-items:flex-start}.player-side-panel .panel-head h2{font-size:13px}.player-side-panel .player-match-table{min-width:0;max-width:100%}.player-side-panel .player-match-table table{min-width:900px}.player-side-panel .empty-table{min-height:130px;display:grid;place-items:center;text-align:center}@media(max-width:900px){.player-match-stats-workspace{grid-template-columns:1fr}}@media(max-width:700px){.mvp-main{align-items:flex-start}.mvp-main h2{font-size:18px}}`;
document.head.appendChild(playerStatsStyle);


/* Automatic libero replacement: preserve existing court geometry; only clarify the active player card. */
const autoLiberoVisualStyle = document.createElement("style");
autoLiberoVisualStyle.textContent = `.auto-libero-on-court{border-style:solid;border-width:2px;box-shadow:inset 0 0 0 1px rgba(36,166,126,.12)}.auto-libero-on-court .manual-player-content small{color:#16845f;font-weight:800}.theme-dark .auto-libero-on-court .manual-player-content small{color:#65d6ad}`;
document.head.appendChild(autoLiberoVisualStyle);

/* v1.25.8 — input nomor pemain tersembunyi di atas scoreboard, terbuka melalui disclosure. */
const videoLineupDisclosureStyle = document.createElement("style");
videoLineupDisclosureStyle.textContent = `.video-lineup-disclosure{margin:0 0 10px}.video-lineup-toggle{width:100%;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 13px;border:1px solid var(--border-color,#dbe3ef);border-radius:10px;background:var(--panel-bg,#fff);color:var(--text-primary,#20304a);text-align:left;cursor:pointer}.video-lineup-toggle span{display:flex;flex-direction:column;gap:3px;min-width:0}.video-lineup-toggle b{font-size:12px}.video-lineup-toggle small{font-size:9px;color:var(--muted,#718096)}.video-lineup-toggle>strong{font-size:10px;white-space:nowrap;color:#2468e8}.theme-dark .video-lineup-toggle{background:#111d30;color:#e4edfa;border-color:#31435d}.video-lineup-number-panel{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:8px;padding:12px;border:1px solid var(--border-color,#dbe3ef);border-radius:10px;background:var(--panel-bg,#fff)}.theme-dark .video-lineup-number-panel{background:#111d30;border-color:#31435d}.video-lineup-number-team{min-width:0}.video-lineup-number-team h3{margin:0 0 8px;text-align:center;font-size:10px;font-weight:900;color:#2468e8}.video-lineup-number-team.away h3{color:#8056c7}.video-lineup-number-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;max-width:220px;margin:0 auto}.video-lineup-number-grid label{display:flex;align-items:center;justify-content:center;gap:3px;min-width:0}.video-lineup-number-grid label span{font-size:8px;color:var(--muted,#718096);font-weight:800}.video-lineup-number-grid input,.video-lineup-reserve input{box-sizing:border-box;width:48px;max-width:100%;height:29px;padding:3px 4px;border:1px solid var(--border-color,#ccd6e5);border-radius:6px;background:var(--panel-bg,#fff);color:var(--text-primary,#20304a);font:700 11px 'DM Sans';text-align:center}.video-lineup-reserve{display:flex;align-items:center;justify-content:center;gap:9px;margin-top:9px}.video-lineup-reserve span{font-size:9px;font-weight:800;color:var(--muted,#718096)}.video-lineup-draft-actions{grid-column:1/-1;display:flex;justify-content:flex-end;gap:8px;padding-top:4px}.video-lineup-draft-actions button{min-height:34px;font-size:10px}@media(max-width:560px){.video-lineup-number-panel{grid-template-columns:1fr}.video-lineup-draft-actions{grid-column:1}.video-lineup-toggle{align-items:flex-start}.video-lineup-number-grid{max-width:250px}}`;
document.head.appendChild(videoLineupDisclosureStyle);

/* VOLLEYDATA v1.27.4 — show roster playing position only in lineup court slots. */
const videoLineupRosterStyle = document.createElement("style");
videoLineupRosterStyle.textContent = `.video-lineup-player>.video-libero-btn,.video-lineup-player>.video-substitute-btn{pointer-events:auto!important;touch-action:manipulation!important}.video-lineup-player>.video-libero-btn{position:absolute!important;left:3px!important;bottom:3px!important;z-index:60!important;pointer-events:auto!important;touch-action:manipulation!important;width:17px!important;height:17px!important;min-width:17px!important;padding:0!important;border:1px solid rgba(255,255,255,.85)!important;border-radius:50%!important;background:#fff!important;color:#16845f!important;font:700 9px/1 'DM Sans'!important;display:flex!important;align-items:center!important;justify-content:center!important;cursor:pointer!important;box-shadow:0 1px 4px rgba(0,0,0,.18)!important}.video-lineup-player>.video-substitute-btn{position:absolute!important;right:3px!important;bottom:3px!important;z-index:20!important;width:18px!important;height:18px!important;min-width:18px!important;padding:0!important;border:1px solid rgba(255,255,255,.85)!important;border-radius:50%!important;background:#fff!important;color:#24415f!important;font:700 12px/1 'DM Sans'!important;display:flex!important;align-items:center!important;justify-content:center!important;cursor:pointer!important;box-shadow:0 1px 4px rgba(0,0,0,.18)!important}.video-lineup-player{position:relative!important;padding-bottom:20px!important}.video-substitution-picker{margin-top:12px;padding:11px;border:1px solid var(--border,#dbe3ef);border-radius:9px;background:var(--panel-bg,#fff);color:var(--text,#34445c)}.video-substitution-picker-head{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:9px;font-size:10px}.video-substitution-options{display:grid;grid-template-columns:repeat(auto-fill,minmax(105px,1fr));gap:7px}.video-substitution-option{display:grid;grid-template-columns:auto auto;align-items:center;justify-content:center;gap:3px 6px;min-width:0;padding:8px 5px;border:1px solid var(--border,#dbe3ef);border-radius:7px;background:var(--panel-bg,#fff);color:var(--text,#34445c);cursor:pointer}.video-substitution-option b{font-size:13px}.video-substitution-option span{font-size:9px;font-weight:900}.video-substitution-option small{grid-column:1/-1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:8px;color:var(--muted,#718096)}.video-substitution-option.selected{border-color:var(--accent,#3478e5);background:var(--accent-bg,#eaf1ff)}.video-substitution-picker-actions{display:flex;justify-content:flex-end;gap:7px;margin-top:9px}.video-substitution-picker-actions button{min-height:32px;font-size:9px}.theme-dark .video-substitution-option{background:#172235;border-color:#344660;color:#e0e9f6}.theme-dark .video-substitution-picker{background:#172235;border-color:#344660;color:#e0e9f6}.video-lineup-number-grid{grid-template-columns:repeat(3,minmax(0,1fr))!important;grid-template-rows:repeat(2,auto)!important;gap:9px 7px!important;max-width:310px!important}.video-lineup-number-grid label{display:flex;flex-direction:column;gap:4px!important}.video-lineup-number-grid label span{font-size:8px!important;font-weight:900;white-space:nowrap}.video-lineup-number-grid input{width:100%!important;max-width:58px!important;height:32px!important}.video-lineup-player span{overflow-wrap:anywhere;word-break:break-word}.video-lineup-player b{font-variant-numeric:tabular-nums}.video-analysis-fixed-top .video-analysis-scoreboard{position:sticky!important;top:0!important;z-index:120!important}.video-analysis-fixed-top{position:static!important}@media(max-width:560px){.video-lineup-number-grid{max-width:260px!important}}`;
document.head.appendChild(videoLineupRosterStyle);


/* VOLLEYDATA v1.27.8 — automatic clockwise Video Analysis rotation on rally side-out. */
const videoCourtRotationStyle = document.createElement("style");
videoCourtRotationStyle.textContent = `.video-court-rotation-controls{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 0 12px;padding:10px 12px;border:1px solid var(--border-color,#dbe3ef);border-radius:10px;background:var(--panel-bg,#fff)}.video-court-rotation-controls>div:first-child{display:flex;flex-direction:column;gap:3px;min-width:0}.video-court-rotation-controls>div:first-child b{font-size:9px;letter-spacing:.8px;color:var(--text-primary,#26364d)}.video-court-rotation-controls>div:first-child small{font-size:8px;color:var(--muted,#718096)}.video-court-rotation-status{flex:0 0 auto;padding:7px 10px;border:1px solid #b8cbed;border-radius:7px;background:#edf4ff;color:#245db6;font:800 9px 'DM Sans';white-space:nowrap}.theme-dark .video-court-rotation-controls{background:#111d30;border-color:#31435d}.theme-dark .video-court-rotation-controls>div:first-child b{color:#e4edfa}.theme-dark .video-court-rotation-status{background:#1b3152;border-color:#3b5d91;color:#b9d1ff}@media(max-width:560px){.video-court-rotation-controls{align-items:stretch;flex-direction:column}.video-court-rotation-status{align-self:flex-start}}`;
document.head.appendChild(videoCourtRotationStyle);


/* VOLLEYDATA v1.27.9 — make the embedded YouTube player occupy the entire video display box. */
const videoAnalysisIframeFillStyle = document.createElement("style");
videoAnalysisIframeFillStyle.textContent = `
.video-analysis-two-column .video-analysis-screen{
  position:relative!important;display:block!important;width:100%!important;
  aspect-ratio:16/9!important;height:auto!important;min-height:0!important;
  padding:0!important;overflow:hidden!important;box-sizing:border-box!important;
  background:#000!important;border-radius:9px!important;
}
.video-analysis-two-column .video-analysis-screen iframe.analysis-video-frame{
  position:absolute!important;inset:0!important;display:block!important;
  width:100%!important;height:100%!important;min-width:0!important;min-height:0!important;
  max-width:none!important;max-height:none!important;margin:0!important;padding:0!important;
  border:0!important;aspect-ratio:auto!important;
}
@media(max-width:520px){
  .video-analysis-two-column .video-analysis-screen{min-height:0!important}
  .video-analysis-two-column .video-analysis-screen iframe.analysis-video-frame{min-height:0!important}
}
`;
document.head.appendChild(videoAnalysisIframeFillStyle);


/* VOLLEYDATA v1.27.13 — keep only the Video Analysis scoreboard sticky while lineup and page content scroll normally. */
const videoAnalysisScoreboardStickyFix = document.createElement("style");
videoAnalysisScoreboardStickyFix.textContent = `
.video-analysis-workspace{position:relative!important;overflow:visible!important}
.video-analysis-fixed-top{display:contents!important;position:static!important;overflow:visible!important}
.video-analysis-workspace .video-analysis-scoreboard{position:sticky!important;top:8px!important;z-index:220!important;align-self:stretch!important}
.video-analysis-stage,.video-analysis-source-panel,.video-court-mirror{overflow:visible}
`;
document.head.appendChild(videoAnalysisScoreboardStickyFix);


/* VOLLEYDATA v1.27.15 — compact substitution control so player position labels remain clear. */
const videoSubstitutionButtonCompactStyle = document.createElement("style");
videoSubstitutionButtonCompactStyle.textContent = `
.video-analysis-two-column .video-lineup-player{
  position:relative!important;box-sizing:border-box!important;
  padding:8px 4px 5px!important;gap:5px!important;
}
.video-analysis-two-column .video-lineup-player>small{
  display:block!important;max-width:calc(100% - 12px)!important;
  margin:0 auto!important;font-size:8px!important;line-height:1.2!important;
  font-weight:900!important;letter-spacing:.2px!important;white-space:nowrap!important;
  text-align:center!important;
}
.video-analysis-two-column .video-lineup-player>b{
  display:block!important;font-size:19px!important;line-height:1.05!important;
  margin:0!important;
}
.video-analysis-two-column .video-lineup-player>span{
  display:block!important;font-size:9px!important;line-height:1.2!important;
  font-weight:900!important;letter-spacing:.3px!important;opacity:1!important;
}
.video-analysis-two-column .video-lineup-player .video-substitute-btn{
  position:absolute!important;top:3px!important;right:3px!important;bottom:auto!important;
  z-index:5!important;width:15px!important;height:15px!important;min-width:15px!important;
  max-width:15px!important;padding:0!important;margin:0!important;
  border:1px solid rgba(255,255,255,.95)!important;border-radius:50%!important;
  background:rgba(255,255,255,.96)!important;color:#24415f!important;
  font:700 9px/13px 'DM Sans',sans-serif!important;
  display:flex!important;align-items:center!important;justify-content:center!important;
  box-shadow:0 1px 2px rgba(0,0,0,.14)!important;
}
.video-analysis-two-column .video-lineup-player .video-substitute-btn:hover{
  transform:scale(1.08)!important;background:#eaf2ff!important;
}
@media(max-width:760px){
  .video-analysis-two-column .video-lineup-player{padding:8px 3px 4px!important;gap:4px!important}
  .video-analysis-two-column .video-lineup-player>small{font-size:7px!important}
  .video-analysis-two-column .video-lineup-player>b{font-size:16px!important}
  .video-analysis-two-column .video-lineup-player>span{font-size:8px!important}
  .video-analysis-two-column .video-lineup-player .video-substitute-btn{width:14px!important;height:14px!important;min-width:14px!important;max-width:14px!important;font-size:8px!important;line-height:12px!important}
}
`;
document.head.appendChild(videoSubstitutionButtonCompactStyle);

/* VOLLEYDATA v1.27.16 — show substitution roster as an overlay above the court, never as extra page content. */
const videoSubstitutionOverlayStyle = document.createElement("style");
videoSubstitutionOverlayStyle.textContent = `
.video-analysis-two-column .video-court-mirror{position:relative!important;isolation:isolate!important}
.video-analysis-two-column .video-substitution-picker-overlay{position:absolute!important;top:10px!important;left:50%!important;transform:translateX(-50%)!important;z-index:80!important;width:min(94%,560px)!important;max-height:min(48%,260px)!important;overflow:auto!important;margin:0!important;padding:9px!important;border:1px solid var(--border-color,#cbd7e7)!important;border-radius:10px!important;background:var(--panel-bg,#fff)!important;box-shadow:0 8px 24px rgba(15,30,55,.24)!important;box-sizing:border-box!important}
.video-analysis-two-column .video-substitution-picker-overlay .video-substitution-picker-head{position:sticky!important;top:0!important;z-index:2!important;padding:2px 0 7px!important;background:var(--panel-bg,#fff)!important}
.video-analysis-two-column .video-substitution-picker-overlay .video-substitution-options{grid-template-columns:repeat(auto-fill,minmax(82px,1fr))!important;gap:5px!important}
.video-analysis-two-column .video-substitution-picker-overlay .video-substitution-option{grid-template-columns:auto auto!important;gap:2px 5px!important;padding:6px 4px!important;min-height:42px!important}
.video-analysis-two-column .video-substitution-picker-overlay .video-substitution-option b{font-size:12px!important}
.video-analysis-two-column .video-substitution-picker-overlay .video-substitution-option span{font-size:9px!important}
.video-analysis-two-column .video-substitution-picker-overlay .video-substitution-option small{font-size:7px!important}
.video-analysis-two-column .video-substitution-picker-overlay .video-substitution-picker-actions{margin-top:7px!important}
.video-analysis-two-column .video-substitution-picker-overlay .video-substitution-picker-actions button{min-height:28px!important;padding:5px 9px!important;font-size:8px!important}
.theme-dark .video-analysis-two-column .video-substitution-picker-overlay,.theme-dark .video-analysis-two-column .video-substitution-picker-overlay .video-substitution-picker-head{background:#172235!important;border-color:#344660!important}
@media(max-width:560px){.video-analysis-two-column .video-substitution-picker-overlay{top:5px!important;width:96%!important;max-height:55%!important;padding:7px!important}.video-analysis-two-column .video-substitution-picker-overlay .video-substitution-options{grid-template-columns:repeat(3,minmax(0,1fr))!important}}
`;
document.head.appendChild(videoSubstitutionOverlayStyle);



/* VOLLEYDATA v1.27.17 — restore substitution button to bottom-right and show reserves as a vertical numbered list. */
const videoSubstitutionListAndButtonFix = document.createElement("style");
videoSubstitutionListAndButtonFix.textContent = `
.video-analysis-two-column .video-lineup-player .video-substitute-btn{
  top:auto!important;right:3px!important;bottom:3px!important;left:auto!important;
  width:15px!important;height:15px!important;min-width:15px!important;max-width:15px!important;
  border-radius:50%!important;
}
.video-analysis-two-column .video-substitution-picker-overlay .video-substitution-options{
  display:flex!important;flex-direction:column!important;align-items:stretch!important;
  gap:5px!important;grid-template-columns:none!important;
}
.video-analysis-two-column .video-substitution-picker-overlay .video-substitution-option{
  display:grid!important;grid-template-columns:24px 58px 42px minmax(0,1fr)!important;
  align-items:center!important;justify-content:stretch!important;gap:8px!important;
  width:100%!important;min-height:34px!important;padding:6px 9px!important;
  text-align:left!important;border-radius:7px!important;box-sizing:border-box!important;
}
.video-analysis-two-column .video-substitution-picker-overlay .video-substitution-option em{
  display:block!important;font-size:10px!important;font-style:normal!important;
  font-weight:800!important;color:var(--muted,#718096)!important;text-align:center!important;
}
.video-analysis-two-column .video-substitution-picker-overlay .video-substitution-option b{
  font-size:12px!important;text-align:left!important;
}
.video-analysis-two-column .video-substitution-picker-overlay .video-substitution-option span{
  font-size:9px!important;text-align:left!important;
}
.video-analysis-two-column .video-substitution-picker-overlay .video-substitution-option small{
  grid-column:auto!important;min-width:0!important;font-size:9px!important;
  text-align:left!important;white-space:nowrap!important;overflow:hidden!important;
  text-overflow:ellipsis!important;
}
@media(max-width:560px){
  .video-analysis-two-column .video-substitution-picker-overlay .video-substitution-option{
    grid-template-columns:20px 48px 34px minmax(0,1fr)!important;gap:5px!important;
  }
}
`;
document.head.appendChild(videoSubstitutionListAndButtonFix);


/* VOLLEYDATA v1.27.18 — Video Analysis: separate Technique Logging (left) and Rally/Event History (right). */
const videoAnalysisBottomPanelsLayout = document.createElement("style");
videoAnalysisBottomPanelsLayout.textContent = `
.video-analysis-workspace .scout-bottom-grid{
  display:grid!important;
  grid-template-columns:minmax(0,1fr) minmax(0,1fr)!important;
  gap:14px!important;
  align-items:start!important;
  width:100%!important;
}
.video-analysis-workspace .scout-bottom-grid > .action-panel,
.video-analysis-workspace .scout-bottom-grid > .log-panel{
  display:block!important;
  width:100%!important;
  min-width:0!important;
  max-width:none!important;
  box-sizing:border-box!important;
  align-self:stretch!important;
}
.video-analysis-workspace .scout-bottom-grid > .action-panel{grid-column:1!important;grid-row:1!important}
.video-analysis-workspace .scout-bottom-grid > .log-panel{grid-column:2!important;grid-row:1!important}
.video-analysis-workspace .scout-bottom-grid > .panel .panel-head{
  display:flex;align-items:flex-start;justify-content:space-between;gap:10px;
}
.video-analysis-workspace .scout-bottom-grid .log-list{max-height:320px;overflow:auto}
@media(max-width:620px){
  .video-analysis-workspace .scout-bottom-grid{grid-template-columns:minmax(0,1fr)!important}
  .video-analysis-workspace .scout-bottom-grid > .action-panel,
  .video-analysis-workspace .scout-bottom-grid > .log-panel{grid-column:1!important;grid-row:auto!important}
}
`;
document.head.appendChild(videoAnalysisBottomPanelsLayout);
/* VOLLEYDATA v1.27.26 — Video Analysis: technique entry and rally/event history displayed side-by-side beneath the video and court. */
const videoAnalysisHistoryPanelStyle = document.createElement("style");
videoAnalysisHistoryPanelStyle.textContent = `
.video-analysis-workspace .video-analysis-bottom-grid{margin-top:14px!important;gap:14px!important;align-items:stretch!important}
.video-analysis-workspace .video-analysis-technique-panel,.video-analysis-workspace .video-analysis-log-panel{min-width:0!important}
.video-analysis-workspace .video-analysis-log-panel{display:flex!important;flex-direction:column!important}
.video-analysis-workspace .video-analysis-log-panel .log-list{max-height:360px!important;overflow-y:auto!important;overscroll-behavior:contain}
.video-analysis-workspace .video-analysis-log-panel .match-notes{margin-top:auto!important;padding-top:14px}
.video-analysis-workspace .video-analysis-log-panel .match-notes textarea{width:100%;min-height:86px;box-sizing:border-box}
@media(max-width:620px){.video-analysis-workspace .video-analysis-bottom-grid{grid-template-columns:minmax(0,1fr)!important}.video-analysis-workspace .video-analysis-log-panel{grid-column:1!important}}
`;
document.head.appendChild(videoAnalysisHistoryPanelStyle);

/* VOLLEYDATA v1.27.27 — separate Live Scouting and Video Analysis logs/entry summaries while aggregating both sources in match statistics and reports. */

/* VOLLEYDATA v1.27.28 — statistics tabs use the light-blue selected state shown in the reference image. */
const statisticsTabVisualStyle = document.createElement("style");
statisticsTabVisualStyle.textContent = `
.statistics-workspace-tabs{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:8px 10px;margin:0 0 16px;background:linear-gradient(180deg,#f7f9fd 0%,#f1f4fa 100%);border:1px solid #e6ebf3;border-radius:12px}
.statistics-workspace-tabs button{position:relative;min-height:42px;padding:0 17px 2px;border:1px solid #e0e7f1;border-radius:10px;background:#fff;color:#657187;font:700 11px 'DM Sans';cursor:pointer;transition:background .18s ease,border-color .18s ease,color .18s ease,box-shadow .18s ease}
.statistics-workspace-tabs button:hover{border-color:#b9d1f7;background:#f8fbff;color:#2868c8}
.statistics-workspace-tabs button.active{background:linear-gradient(180deg,#f5f9ff 0%,#eaf3ff 100%);border-color:#c9dcfa;color:#1764c7;box-shadow:0 2px 5px #2468e812,inset 0 -2px 0 #2d7bea}
.statistics-workspace-tabs button.active::after{content:"";position:absolute;left:10px;right:10px;bottom:-1px;height:3px;border-radius:4px 4px 0 0;background:#2879ed}
.statistics-workspace-tabs button:focus-visible{outline:3px solid #9bc2ff;outline-offset:2px}
.theme-dark .statistics-workspace-tabs{background:linear-gradient(180deg,#17243a 0%,#142036 100%);border-color:#2b3d58}
.theme-dark .statistics-workspace-tabs button{background:#1a2940;border-color:#344660;color:#aebdd1}
.theme-dark .statistics-workspace-tabs button:hover{background:#203653;border-color:#477bc4;color:#c4dcff}
.theme-dark .statistics-workspace-tabs button.active{background:linear-gradient(180deg,#203b61 0%,#1b3151 100%);border-color:#477bc4;color:#b9d5ff;box-shadow:0 2px 6px #0003,inset 0 -2px 0 #68a5ff}
.theme-dark .statistics-workspace-tabs button.active::after{background:#68a5ff}
`;
document.head.appendChild(statisticsTabVisualStyle);

/* VOLLEYDATA v1.27.29 — pemutar video dan lapangan Video Analysis berdampingan. */
const videoAnalysisSideBySideFinalStyle = document.createElement("style");
videoAnalysisSideBySideFinalStyle.textContent = `
.video-analysis-workspace .video-analysis-stage.video-analysis-two-column{
  display:grid!important;
  grid-template-columns:minmax(0,1.12fr) minmax(320px,.88fr)!important;
  gap:14px!important;
  align-items:start!important;
  width:100%!important;
}
.video-analysis-workspace .video-analysis-source-panel,
.video-analysis-workspace .video-court-mirror{
  min-width:0!important;
  width:100%!important;
  align-self:start!important;
}
.video-analysis-workspace .video-analysis-screen{width:100%!important;}
@media(max-width:760px){
  .video-analysis-workspace .video-analysis-stage.video-analysis-two-column{
    grid-template-columns:minmax(0,1fr)!important;
  }
}
`;
document.head.appendChild(videoAnalysisSideBySideFinalStyle);

/* VOLLEYDATA v1.27.31 — beri judul Visualisasi Lapangan di atas lapangan Video Analysis. */
const videoCourtSectionTitleStyle = document.createElement("style");
videoCourtSectionTitleStyle.textContent = `.video-analysis-workspace .video-court-section-title{display:block;margin:0 0 12px;padding:0;color:var(--text-primary,#20304a);font:800 13px 'DM Sans',sans-serif;letter-spacing:.02em;line-height:1.35}.theme-dark .video-analysis-workspace .video-court-section-title{color:#e5edf8}`;
document.head.appendChild(videoCourtSectionTitleStyle);


const workspaceIconCollapseStyle = document.createElement("style");
workspaceIconCollapseStyle.textContent = `.app.sidebar-collapsed .sidebar{width:72px!important;transform:none!important;opacity:1!important;pointer-events:auto!important;padding:20px 9px 16px!important;align-items:stretch!important}
.app.sidebar-collapsed .main{margin-left:72px!important;width:calc(100% - 72px)!important}
.app.sidebar-collapsed .brand{justify-content:center!important;padding:0 0 30px!important}
.app.sidebar-collapsed .brand>div:nth-child(2),.app.sidebar-collapsed .side-label,.app.sidebar-collapsed .sidebar-bottom small{display:none!important}
.app.sidebar-collapsed .sidebar nav{gap:8px!important}
.app.sidebar-collapsed .nav-item{width:52px!important;height:46px!important;justify-content:center!important;padding:0!important;gap:0!important;font-size:0!important;margin:0 auto!important;position:relative}
.app.sidebar-collapsed .nav-icon{width:24px!important;height:24px!important;flex:0 0 24px!important}.app.sidebar-collapsed .nav-svg{width:22px;height:22px}
.app.sidebar-collapsed .nav-item .live-dot{position:absolute;right:7px;top:7px;margin:0!important}
.app.sidebar-collapsed .sidebar-bottom{display:flex!important;justify-content:center!important;padding:15px 0 0!important}
.app.sidebar-collapsed .sidebar-bottom .status{font-size:0!important;margin:0!important}
.app.sidebar-collapsed .sidebar-bottom .status span{width:8px!important;height:8px!important;margin:0!important}
@media(max-width:650px){.app.sidebar-collapsed .sidebar{width:64px!important;transform:none!important}.app.sidebar-collapsed .main{margin-left:64px!important;width:calc(100% - 64px)!important}}`;
document.head.appendChild(workspaceIconCollapseStyle);

/* v1.27.36 — adaptive, no-scroll instant player substitution picker. */
const videoSubstitutionAdaptiveStyle = document.createElement("style");
videoSubstitutionAdaptiveStyle.textContent = `
.video-analysis-two-column .video-substitution-picker-overlay{top:var(--unused)!important;left:50%!important;right:auto!important;transform:translateX(-50%)!important;width:min(94%,560px)!important;max-height:none!important;height:auto!important;overflow:visible!important;padding:9px!important;box-sizing:border-box!important}
.video-analysis-two-column .video-substitution-picker-overlay .video-substitution-picker-head{position:static!important;display:flex!important;align-items:center!important;justify-content:space-between!important;gap:8px!important;padding:2px 0 7px!important;margin:0 0 7px!important}
.video-analysis-two-column .video-substitution-picker-overlay .video-substitution-options{display:flex!important;flex-direction:column!important;align-items:stretch!important;gap:4px!important;max-height:none!important;overflow:visible!important}
.video-analysis-two-column .video-substitution-picker-overlay .video-substitution-option{display:grid!important;grid-template-columns:22px 48px 34px minmax(0,1fr)!important;align-items:center!important;gap:6px!important;width:100%!important;min-height:32px!important;padding:5px 8px!important;text-align:left!important}
.video-analysis-two-column .video-substitution-picker-overlay .video-substitution-picker-actions{display:none!important}
`;
document.head.appendChild(videoSubstitutionAdaptiveStyle);

/* Brand typography and logo sizing use the original compact dimensions. */
/* MATCHMETRIC VB 2 v1.27.44 — light-blue visual refresh for app surfaces, buttons and data tables. Court visuals intentionally excluded. */
const nvBlueSurfaceRefresh = document.createElement("style");
nvBlueSurfaceRefresh.textContent = `
/* App canvas and navigation */
#root .app:not(.theme-dark){background:linear-gradient(145deg,#f5f9ff 0%,#edf4ff 48%,#f8fbff 100%)}
#root .sidebar{background:linear-gradient(180deg,#102e55 0%,#174779 55%,#12365f 100%)!important;border-right:1px solid #214d7b!important;box-shadow:5px 0 24px rgba(28,74,126,.10)}
#root .sidebar .nav-item{border:1px solid transparent;border-radius:10px;transition:all .18s ease}
#root .sidebar .nav-item:hover{background:rgba(166,207,255,.13)!important;border-color:rgba(190,220,255,.18)!important}
#root .sidebar .nav-item.active{background:linear-gradient(110deg,#d9ebff,#b9d9ff)!important;border-color:#a9cefa!important;color:#174d86!important;box-shadow:0 4px 12px rgba(4,25,53,.18)}
#root .sidebar .nav-item.active *{color:#174d86!important}
/* Strong contrast for the dark-blue Workspace navigation */
#root .sidebar .side-label{color:#d8e9ff!important;font-weight:800!important;text-shadow:0 1px 2px rgba(0,0,0,.22)}
#root .sidebar .nav-item{color:#edf5ff!important;font-weight:600!important}
#root .sidebar .nav-item .nav-icon{color:#c6ddfb!important}
#root .sidebar .nav-item:hover{color:#fff!important}
#root .sidebar .nav-item.active{color:#123d6b!important}
#root .sidebar .nav-item.active .nav-icon{color:#174d86!important}
#root .sidebar .brand b{color:#fff!important}
#root .sidebar .brand small,#root .sidebar .sidebar-bottom .status,#root .sidebar .sidebar-bottom small{color:#c1d5ee!important}
#root .topbar{background:linear-gradient(100deg,#fff 0%,#f3f8ff 100%)!important;border-bottom:1px solid #dce9f8!important}
#root .content{background:transparent!important}
/* Panels and cards — deliberately exclude the volleyball court */
#root .panel:not(.court-panel),#root .card:not(.court-panel),#root .stat-card,#root .workspace-card,#root .team-roster-card{background:linear-gradient(145deg,#ffffff 0%,#f5f9ff 100%)!important;border:1px solid #d9e7f8!important;box-shadow:0 7px 22px rgba(43,91,150,.07)!important;border-radius:14px!important}
#root .panel:not(.court-panel) .panel-head{border-bottom-color:#e2edf9!important}
#root .stat-card{position:relative;overflow:hidden}
#root .stat-card:before{content:"";position:absolute;inset:0 0 auto;height:4px;background:linear-gradient(90deg,#2f80d8,#9bcaff)}
#root .content h1,#root .content h2,#root .content h3{color:#1d3c62}
#root .content p{color:#637995}
/* Buttons */
#root button:not(.manual-player-box):not(.slot-substitute-btn):not(.video-substitute-btn){transition:background .18s ease,border-color .18s ease,box-shadow .18s ease,transform .18s ease}
#root .primary-btn,#root button.primary-btn{background:linear-gradient(135deg,#3989e3 0%,#2168bd 100%)!important;border:1px solid #2c75c8!important;color:#fff!important;box-shadow:0 4px 11px rgba(39,112,192,.20)!important}
#root .primary-btn:hover,#root button.primary-btn:hover{background:linear-gradient(135deg,#55a0f0,#2875ca)!important;box-shadow:0 6px 15px rgba(39,112,192,.27)!important;transform:translateY(-1px)}
#root button:not(.primary-btn):not(.manual-player-box):not(.slot-substitute-btn):not(.video-substitute-btn){border-color:#c9dcf3}
#root .content button:not(.primary-btn):not(.manual-player-box):not(.slot-substitute-btn):not(.video-substitute-btn):hover{background:#eaf4ff;border-color:#9fc5f1;color:#205f9f}
/* Inputs */
#root input:not([type=checkbox]):not([type=radio]),#root select,#root textarea{border-color:#cbdcf0!important;background:linear-gradient(180deg,#fff,#f8fbff)!important;border-radius:8px!important}
#root input:focus,#root select:focus,#root textarea:focus{outline:none!important;border-color:#6da8e8!important;box-shadow:0 0 0 3px rgba(76,145,220,.14)!important}
/* Data tables, excluding the court and player boxes */
#root table:not(.manual-court-layout table){border-collapse:separate!important;border-spacing:0!important;overflow:hidden;border:1px solid #d9e7f6;border-radius:11px;background:#fff}
#root table:not(.manual-court-layout table) thead th{background:linear-gradient(180deg,#e6f2ff 0%,#d6e9ff 100%)!important;color:#245987!important;border-bottom:1px solid #c7ddf5!important;font-weight:800}
#root table:not(.manual-court-layout table) tbody tr:nth-child(even){background:#f4f8fe!important}
#root table:not(.manual-court-layout table) tbody tr:nth-child(odd){background:#fff!important}
#root table:not(.manual-court-layout table) tbody tr:hover{background:#eaf4ff!important}
#root table:not(.manual-court-layout table) td{border-bottom:1px solid #e8f0fa!important}
/* Dashboard metric accents and active tabs */
#root .statistics-workspace-tabs{background:linear-gradient(110deg,#edf5ff,#e4f0ff)!important;border-color:#d3e5fa!important}
#root .statistics-workspace-tabs button{background:linear-gradient(180deg,#fff,#f2f8ff)!important;border-color:#d0e2f6!important;color:#4b6d91!important}
#root .statistics-workspace-tabs button.active{background:linear-gradient(135deg,#dceeff,#bcdcff)!important;border-color:#9bc5f2!important;color:#185a9d!important}
/* Court styles are intentionally untouched: preserve the original Live Scouting and Video Analysis court CSS. */
.theme-dark #root .sidebar{background:linear-gradient(180deg,#0b1c32,#102b4b 60%,#0b2039)!important}
.theme-dark #root .topbar{background:linear-gradient(100deg,#14243a,#172d49)!important}
.theme-dark #root .panel:not(.court-panel),.theme-dark #root .card:not(.court-panel),.theme-dark #root .stat-card,.theme-dark #root .workspace-card,.theme-dark #root .team-roster-card{background:linear-gradient(145deg,#192b43,#17263b)!important;border-color:#304966!important}
.theme-dark #root .content h1,.theme-dark #root .content h2,.theme-dark #root .content h3{color:#dcecff}
.theme-dark #root table:not(.manual-court-layout table){background:#17283e;border-color:#304966}
.theme-dark #root table:not(.manual-court-layout table) thead th{background:linear-gradient(180deg,#25466a,#1d3a5b)!important;color:#d8eaff!important;border-color:#34577e!important}
.theme-dark #root table:not(.manual-court-layout table) tbody tr:nth-child(even){background:#1b304a!important}
.theme-dark #root table:not(.manual-court-layout table) tbody tr:nth-child(odd){background:#17283e!important}
.theme-dark #root table:not(.manual-court-layout table) tbody tr:hover{background:#254365!important}
.theme-dark #root table:not(.manual-court-layout table) td{border-color:#2b405b!important}
`;
document.head.appendChild(nvBlueSurfaceRefresh);

/* MATCHMETRIC VB 2 v1.27.47 — force the complete brand name, including the nested ANALYTICS span, to bold white. */
const nvBrandFullWhiteStyle = document.createElement("style");
nvBrandFullWhiteStyle.textContent = `#root .sidebar .brand > div:last-child > b,#root .sidebar .brand > div:last-child > b span{color:#fff!important;font-weight:900!important;-webkit-text-fill-color:#fff!important;}`;
document.head.appendChild(nvBrandFullWhiteStyle);


/* v1.27.55 — visible update confirmation; no court styles touched. */
const nvUpdateNoticeStyle = document.createElement("style");
nvUpdateNoticeStyle.textContent = `
.nv-update-backdrop{position:fixed;inset:0;z-index:99999;background:rgba(8,22,42,.62);backdrop-filter:blur(4px);display:grid;place-items:center;padding:20px}
.nv-update-card{width:min(100%,440px);background:#fff;border:1px solid #d7e7f8;border-radius:18px;padding:28px;box-shadow:0 24px 80px rgba(4,22,48,.28);text-align:center;color:#1d3554}
.nv-update-badge{width:48px;height:48px;border-radius:50%;margin:0 auto 14px;display:grid;place-items:center;background:#e5f6ed;color:#16834c;font-size:25px;font-weight:900}
.nv-update-eyebrow{font-size:9px;letter-spacing:1.4px;font-weight:900;color:#347fc5;margin-bottom:9px}
.nv-update-card h2{font:800 22px Manrope,sans-serif;margin:0 0 10px;color:#17395f}
.nv-update-card p{font-size:12px;line-height:1.7;color:#60758f;margin:0 0 16px}
.nv-update-preserved{display:grid;gap:7px;text-align:left;background:#f1f7ff;border:1px solid #dceafa;border-radius:10px;padding:12px 14px;margin-bottom:18px;font-size:11px;color:#2f608f}
.nv-update-preserved b{color:#1b3e66;margin-bottom:2px}
.nv-update-card>.primary-btn{width:100%;min-height:40px}
.theme-dark .nv-update-card{background:#17283e;border-color:#385575;color:#e3efff}
.theme-dark .nv-update-card h2{color:#e6f1ff}
.theme-dark .nv-update-card p{color:#b2c4da}
.theme-dark .nv-update-preserved{background:#203650;border-color:#385575;color:#c5ddf7}
.theme-dark .nv-update-preserved b{color:#e5f2ff}
`;
document.head.appendChild(nvUpdateNoticeStyle);

const playerAnalysisPageStyle = document.createElement("style");
playerAnalysisPageStyle.textContent = `
.player-analysis-page{display:grid;gap:15px}.player-analysis-hero{display:flex;justify-content:space-between;align-items:center;gap:18px;padding:22px 24px;border-radius:13px;background:linear-gradient(115deg,#102b50,#1c4c7d);color:#fff}.player-analysis-kicker{font-size:9px;font-weight:900;letter-spacing:1.3px;color:#9dcaff}.player-analysis-hero h2{font:800 22px Manrope;margin:7px 0 5px;color:#fff}.player-analysis-hero p{font-size:11px;color:#d0e0f2;margin:0}.player-analysis-count{min-width:95px;text-align:center;border-left:1px solid #ffffff35;padding-left:20px}.player-analysis-count b,.player-analysis-count span{display:block}.player-analysis-count b{font:800 27px Manrope;color:#fff}.player-analysis-count span{font-size:8px;letter-spacing:.8px;color:#b9d3ef}.player-analysis-filter{display:flex;justify-content:space-between;align-items:center;gap:16px;padding:14px 16px}.player-analysis-filter-copy b,.player-analysis-filter-copy small{display:block}.player-analysis-filter-copy b{font-size:12px;color:var(--text,#24344b)}.player-analysis-filter-copy small{font-size:9px;color:#8492a6;margin-top:4px}.player-analysis-controls{display:flex;gap:9px;min-width:min(460px,60%)}.player-analysis-controls select{min-width:0;flex:1;padding:10px 12px;border:1px solid #dce4ef;border-radius:7px;background:#fff;color:#34445a;font:600 10px 'DM Sans'}.player-analysis-profile{display:flex;align-items:center;gap:13px;padding:15px 18px;border:1px solid #dce7f6;border-radius:11px;background:#f5f9ff}.player-analysis-avatar{width:45px;height:45px;display:grid;place-items:center;border-radius:12px;background:#dceaff;color:#2766bf;font:800 18px Manrope}.player-analysis-avatar.away{background:#eee8ff;color:#7456bd}.player-analysis-profile-copy{flex:1;min-width:0}.player-analysis-profile-copy span{font-size:8px;font-weight:800;letter-spacing:.7px;color:#6b87a9}.player-analysis-profile-copy h3{font:800 16px Manrope;color:#1f3048;margin:3px 0}.player-analysis-profile-copy small{font-size:9px;color:#8492a6}.player-analysis-score{text-align:center;padding-left:16px;border-left:1px solid #d9e4f2}.player-analysis-score b,.player-analysis-score small{display:block}.player-analysis-score b{font:800 22px Manrope;color:#2868c8}.player-analysis-score small{font-size:7px;letter-spacing:.7px;color:#8092aa}.player-analysis-metrics{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px}.player-analysis-metric{padding:13px;min-width:0}.player-analysis-metric .metric-symbol{display:inline-grid;place-items:center;width:27px;height:27px;border-radius:8px;background:#eaf2ff;color:#3673d1;font-size:14px}.player-analysis-metric>small{display:block;margin-top:10px;font-size:8px;font-weight:900;letter-spacing:.55px;color:#8291a6}.player-analysis-metric>strong{display:block;margin-top:4px;font:800 23px Manrope;color:#20334d}.player-analysis-metric>p{font-size:8px;color:#98a4b4;margin:4px 0 0}.player-analysis-metric.metric-errors .metric-symbol{background:#fff0e9;color:#d17b45}.player-analysis-history{padding:15px}.player-analysis-history .panel-head{margin-bottom:10px}.player-analysis-history .panel-head h3{font:800 13px Manrope;color:#253750;margin:0}.player-analysis-history .panel-head p{font-size:9px;color:#8795a8;margin:4px 0 0}.player-analysis-history table{width:100%;border-collapse:collapse;min-width:680px}.player-analysis-history th,.player-analysis-history td{padding:10px 9px;border-bottom:1px solid #edf1f6;text-align:left;font-size:9px;color:#596a80}.player-analysis-history th{font-size:8px;letter-spacing:.5px;color:#8795a8;background:#f7f9fc}.player-analysis-history td b{color:#293c56}.player-history-teams{display:block;margin-top:3px;font-size:8px;color:#99a5b4}.player-analysis-empty{display:grid;justify-items:center;text-align:center;padding:32px 20px}.player-analysis-empty>span{font-size:25px;color:#4380d5;margin-bottom:9px}.player-analysis-empty>b{font:800 13px Manrope;color:#30435d}.player-analysis-empty p{max-width:480px;font-size:10px;line-height:1.6;color:#8795a8;margin:7px 0 14px}.player-analysis-footnote{font-size:8px;line-height:1.6;color:#8c9aad;padding:0 3px}.theme-dark .player-analysis-filter select{background:#17263c;color:#e4edf9;border-color:#344963}.theme-dark .player-analysis-profile{background:#17263c;border-color:#344963}.theme-dark .player-analysis-profile-copy h3,.theme-dark .player-analysis-metric>strong,.theme-dark .player-analysis-history .panel-head h3{color:#e4edf9}.theme-dark .player-analysis-history th{background:#1b2c43}.theme-dark .player-analysis-history td,.theme-dark .player-analysis-history th{border-color:#344963;color:#a9b8cb}.theme-dark .player-analysis-empty>b{color:#e4edf9}.theme-dark .player-analysis-metric{background:#17263c}.theme-dark .player-analysis-metric .metric-symbol{background:#203a60}.theme-dark .player-analysis-metric.metric-errors .metric-symbol{background:#493329}@media(max-width:900px){.player-analysis-metrics{grid-template-columns:repeat(3,minmax(0,1fr))}}@media(max-width:650px){.player-analysis-hero{padding:17px;align-items:flex-start}.player-analysis-hero h2{font-size:18px}.player-analysis-filter{align-items:stretch;flex-direction:column}.player-analysis-controls{min-width:0;width:100%;flex-direction:column}.player-analysis-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.player-analysis-count{min-width:70px;padding-left:10px}.player-analysis-profile{gap:9px;padding:12px}.player-analysis-score{padding-left:9px}}`;
document.head.appendChild(playerAnalysisPageStyle);


/* MATCHMETRIC VB 2 — Rotation analytics visual refresh; navy/blue brand palette only. */
const rotationAnalyticsBrandStyle = document.createElement("style");
rotationAnalyticsBrandStyle.textContent = `
.rotation-analysis-page{display:grid;gap:16px;color:var(--text,#24344b)}
.rotation-analysis-hero{display:flex;justify-content:space-between;align-items:center;gap:20px;padding:22px 24px;border-radius:14px;background:linear-gradient(115deg,#0d2342 0%,#12365f 55%,#1c5485 100%);color:#fff;border:1px solid #285783;box-shadow:0 10px 26px rgba(8,28,54,.16)}
.rotation-analysis-hero .eyebrow{font-size:9px;font-weight:900;letter-spacing:1.25px;color:#9bc9f3}.rotation-analysis-hero h2{font:800 22px Manrope;margin:7px 0 5px;color:#fff}.rotation-analysis-hero p{font-size:11px;line-height:1.6;color:#d2e4f6;margin:0;max-width:610px}
.rotation-analysis-controls{display:flex;gap:9px;min-width:min(360px,45%)}.rotation-analysis-controls label{display:grid;gap:6px;flex:1;font-size:8px;font-weight:900;letter-spacing:.7px;color:#b8d5ef}.rotation-analysis-controls select{min-width:0;width:100%;padding:10px 11px;border:1px solid #52789e;border-radius:8px;background:#102b4c;color:#fff;font:600 10px 'DM Sans'}
.rotation-current-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:11px}.rotation-current-grid>.panel{position:relative;overflow:hidden;padding:15px 17px;border:1px solid #d9e6f4;border-radius:12px;background:linear-gradient(145deg,#fff,#f3f8fe)}.rotation-current-grid>.panel:after{content:'';position:absolute;right:-18px;top:-25px;width:78px;height:78px;border-radius:50%;background:rgba(57,132,201,.09)}.rotation-current-grid small{display:block;font-size:8px;font-weight:900;letter-spacing:.7px;color:#6f86a2}.rotation-current-grid strong{display:block;font:800 26px Manrope;color:#174a7b;margin:5px 0 2px}.rotation-current-grid span{font-size:9px;color:#7d8fa5}
.rotation-analysis-page .panel{border:1px solid #dce7f3;border-radius:12px;background:#fff;box-shadow:0 4px 14px rgba(20,53,88,.045);padding:16px}.rotation-analysis-page .panel-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:13px}.rotation-analysis-page .panel-head h3{font:800 13px Manrope;color:#183b60;margin:0}.rotation-analysis-page .panel-head p{font-size:9px;color:#8294aa;margin:4px 0 0;line-height:1.5}
.rotation-table-wrap{overflow-x:auto}.rotation-table-wrap table{width:100%;min-width:680px;border-collapse:separate;border-spacing:0}.rotation-table-wrap th{padding:10px 9px;background:#edf4fb;color:#56718f;font-size:8px;letter-spacing:.5px;text-align:left;border-bottom:1px solid #dce7f3}.rotation-table-wrap th:first-child{border-radius:7px 0 0 0}.rotation-table-wrap th:last-child{border-radius:0 7px 0 0}.rotation-table-wrap td{padding:11px 9px;border-bottom:1px solid #edf2f7;color:#53677f;font-size:9px}.rotation-table-wrap td:first-child b{display:inline-grid;place-items:center;min-width:31px;height:27px;border-radius:7px;background:#e6f1fc;color:#17548a;font-size:10px}.rotation-table-wrap tbody tr:hover{background:#f7fbff}
.rotation-analysis-columns{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px}.rotation-bar-row{display:grid;grid-template-columns:38px minmax(60px,1fr) 100px;align-items:center;gap:10px;margin:13px 0}.rotation-bar-row>b{font:800 10px Manrope;color:#244d76}.rotation-bar-row>div{height:10px;border-radius:10px;background:#eaf1f8;overflow:hidden}.rotation-bar-row>div>i{display:block;height:100%;border-radius:10px;background:linear-gradient(90deg,#2875b8,#55b6df)}.rotation-bar-row>span{text-align:right;font-size:9px;font-weight:700;color:#627c98}
.rotation-area-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}.rotation-area-grid>div{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;min-height:78px;border:1px solid #d6e6f5;border-radius:9px;background:linear-gradient(145deg,#f2f8fe,#e3f0fb)}.rotation-area-grid b{font-size:9px;color:#52708e}.rotation-area-grid strong{font:800 19px Manrope;color:#14548a}.rotation-area-grid small{font-size:8px;color:#6f89a3;text-align:center}
.rotation-heatmap-court{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;max-width:390px;margin:4px auto 14px;padding:6px;border:2px solid #d5e3f0;border-radius:8px;background:#174f83}.rotation-heatmap-court>div{min-height:73px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;border:1px solid rgba(255,255,255,.8);border-radius:4px;background:linear-gradient(145deg,#5eb4e4,#2873ad);color:#fff}.rotation-heatmap-court>div:nth-child(3n+2){background:linear-gradient(145deg,#367fb8,#205c94)}.rotation-heatmap-court>div:nth-child(3n){background:linear-gradient(145deg,#225f99,#174875)}.rotation-heatmap-court b{font:800 14px Manrope}.rotation-heatmap-court strong{font:800 19px Manrope}.rotation-heatmap-court small{font-size:8px;color:#e3f2ff}.rotation-data-note{display:block;font-size:8px;line-height:1.6;color:#8496aa}
.theme-dark .rotation-analysis-page .panel,.theme-dark .rotation-current-grid>.panel{background:#14263d;border-color:#2b4563;box-shadow:none}.theme-dark .rotation-analysis-page .panel-head h3,.theme-dark .rotation-bar-row>b{color:#e0edfb}.theme-dark .rotation-analysis-page .panel-head p,.theme-dark .rotation-data-note{color:#9eb2ca}.theme-dark .rotation-current-grid small,.theme-dark .rotation-current-grid span{color:#a5bad2}.theme-dark .rotation-current-grid strong{color:#8dc8f6}.theme-dark .rotation-table-wrap th{background:#1d3552;color:#b4cbe3;border-color:#314b69}.theme-dark .rotation-table-wrap td{color:#c0d0e2;border-color:#2b4059}.theme-dark .rotation-table-wrap tbody tr:hover{background:#1a304b}.theme-dark .rotation-table-wrap td:first-child b{background:#24486d;color:#bde0ff}.theme-dark .rotation-bar-row>div{background:#263d58}.theme-dark .rotation-bar-row>span{color:#a9bfd7}.theme-dark .rotation-area-grid>div{background:linear-gradient(145deg,#1b3654,#203f62);border-color:#355575}.theme-dark .rotation-area-grid b,.theme-dark .rotation-area-grid small{color:#b1c7df}.theme-dark .rotation-area-grid strong{color:#8bc9fa}
@media(max-width:850px){.rotation-analysis-hero{align-items:flex-start;flex-direction:column}.rotation-analysis-controls{min-width:0;width:100%}.rotation-analysis-columns{grid-template-columns:1fr}}
@media(max-width:560px){.rotation-current-grid{grid-template-columns:1fr}.rotation-analysis-hero{padding:17px}.rotation-analysis-hero h2{font-size:18px}.rotation-analysis-controls{flex-direction:column}.rotation-bar-row{grid-template-columns:34px minmax(40px,1fr) 82px;gap:7px}.rotation-area-grid>div{min-height:66px}}
`;
document.head.appendChild(rotationAnalyticsBrandStyle);

/* MATCHMETRIC VB 2 — court color zoning only: orange inside boundary, blue outside boundary. */
const courtWoodFloorOnly = document.createElement("style");
courtWoodFloorOnly.textContent = `
/* Preserve court geometry, line positions, player boxes, net, rotation and controls. */
.manual-court-layout .volleyball-court{
  background:#174f83!important;
  background-image:linear-gradient(135deg,#1c5c91 0%,#123f70 100%)!important;
}
.manual-court-layout .court-half,
.manual-court-layout .away-half{
  background:#174f83!important;
  background-image:linear-gradient(135deg,#1c5c91 0%,#123f70 100%)!important;
}
/* The existing inner-boundary pseudo-element becomes the orange playing surface. */
.manual-court-layout .court-half:before{
  background:linear-gradient(145deg,#f28a32 0%,#e8751f 100%)!important;
  border:2px solid rgba(255,255,255,.96)!important;
}
.theme-dark .manual-court-layout .volleyball-court,
.theme-dark .manual-court-layout .court-half,
.theme-dark .manual-court-layout .away-half{
  background:#174f83!important;
  background-image:linear-gradient(135deg,#1c5c91 0%,#123f70 100%)!important;
}
.theme-dark .manual-court-layout .court-half:before{
  background:linear-gradient(145deg,#f28a32 0%,#e8751f 100%)!important;
  border:2px solid rgba(255,255,255,.96)!important;
}
`;
document.head.appendChild(courtWoodFloorOnly);

const heatmapPageStyle = document.createElement("style");
heatmapPageStyle.textContent = "\n.heatmap-mode-tabs{display:flex;gap:8px;flex-wrap:wrap}.heatmap-mode-tabs button{border:1px solid #d6e4f2;background:#f4f8fd;color:#42617f;border-radius:8px;padding:10px 13px;font:800 9px 'DM Sans';cursor:pointer}.heatmap-mode-tabs button.active{background:#174f83;border-color:#174f83;color:#fff}.heatmap-court-wrap{max-width:430px;margin:12px auto 18px;padding:12px;border-radius:12px;background:#174f83;border:2px solid #d7e5f2}.heatmap-court-label{text-align:center;color:#d8eaff;font-size:8px;font-weight:900;letter-spacing:1px;padding:3px}.heatmap-interactive-court{max-width:none;margin:6px auto;padding:6px;background:#174f83;border:1px solid rgba(255,255,255,.6)}.heatmap-interactive-court>button{cursor:pointer;color:#fff;min-width:0}.heatmap-interactive-court>button.chosen{outline:3px solid #ffb45c;outline-offset:-3px;opacity:1!important;filter:brightness(1.2)}.heatmap-detail-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px;margin:10px 0}.heatmap-detail-card{padding:13px;border:1px solid #dce8f4;border-radius:9px;background:#f7faff}.heatmap-detail-card small,.heatmap-detail-card strong,.heatmap-detail-card span{display:block}.heatmap-detail-card small{font-size:8px;font-weight:900;color:#8296ad}.heatmap-detail-card strong{font:800 21px Manrope;color:#1a578c;margin:5px 0}.heatmap-detail-card span{font-size:8px;color:#7c90a7}.heatmap-selected-note{display:flex;gap:12px;align-items:center;padding:10px 12px;margin:10px 0;background:#edf5ff;border:1px solid #d3e5f8;border-radius:8px;color:#355c82;font-size:9px}.heatmap-zone-table{overflow-x:auto}.heatmap-zone-table table{width:100%;border-collapse:collapse}.heatmap-zone-table th,.heatmap-zone-table td{padding:9px;text-align:left;border-bottom:1px solid #e8eef5;font-size:9px;color:#5b7189}.heatmap-zone-table th{font-size:8px;color:#8193a8;background:#f3f7fc}.heatmap-zone-table tbody tr{cursor:pointer}.heatmap-zone-table tbody tr.selected-row{background:#eaf3ff}.heatmap-zone-table td b{color:#1d5485}.theme-dark .heatmap-mode-tabs button{background:#1b304a;border-color:#36516f;color:#c2d5ea}.theme-dark .heatmap-mode-tabs button.active{background:#2865a0;color:#fff}.theme-dark .heatmap-detail-card{background:#1b304a;border-color:#36516f}.theme-dark .heatmap-detail-card small,.theme-dark .heatmap-detail-card span{color:#a8bdd4}.theme-dark .heatmap-detail-card strong{color:#91caff}.theme-dark .heatmap-selected-note{background:#1a304a;border-color:#36516f;color:#c2d5ea}.theme-dark .heatmap-zone-table th{background:#1b304a;color:#b3c7dd}.theme-dark .heatmap-zone-table td{color:#c0d0e2;border-color:#30445e}.theme-dark .heatmap-zone-table td b{color:#9bcaff}.theme-dark .heatmap-zone-table tbody tr.selected-row{background:#203b5c}\n@media(max-width:650px){.heatmap-detail-grid{grid-template-columns:1fr}.heatmap-mode-tabs button{flex:1 1 46%}.heatmap-court-wrap{padding:7px}}\n";
document.head.appendChild(heatmapPageStyle);
const analysisSourceIsolationStyle = document.createElement("style");
analysisSourceIsolationStyle.textContent = "\n.analysis-source-toolbar{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;padding:13px 16px;margin:0 0 14px;border:1px solid var(--border,#e3eaf3);border-radius:12px;background:var(--panel-bg,#fff)}\n.analysis-source-toolbar>div{display:flex;flex-direction:column;gap:4px}.analysis-source-toolbar b,.analysis-source-select{font-size:10px;font-weight:800;letter-spacing:.08em;color:var(--muted,#718096)}.analysis-source-toolbar small{font-size:11px;color:var(--muted,#718096)}\n.analysis-source-toolbar select,.analysis-source-select select{min-height:38px;padding:0 34px 0 12px;border:1px solid #cbd8e8;border-radius:8px;background:var(--panel-bg,#fff);color:var(--text,#24334b);font:700 12px 'DM Sans',sans-serif}\n.analysis-source-select{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.analysis-source-select select{margin-left:4px}\n.theme-dark .analysis-source-toolbar{background:#17243a;border-color:#2b3d58}.theme-dark .analysis-source-toolbar select,.theme-dark .analysis-source-select select{background:#1a2940;color:#e6edf7;border-color:#344660}\n";
document.head.appendChild(analysisSourceIsolationStyle);


/* MATCHMETRIC VB 2 — contrast/accessibility pass: readable text on dark surfaces. */
const readableContrastStyle = document.createElement("style");
readableContrastStyle.textContent = `
.theme-dark { color-scheme: dark; }
.theme-dark .panel, .theme-dark .stat-card, .theme-dark .modal, .theme-dark .dropdown-menu { color:#e6eef9; }
.theme-dark .panel :is(h1,h2,h3,h4,h5,p,span,small,label,strong,b,li,td,th,dt,dd),
.theme-dark .stat-card :is(h1,h2,h3,h4,p,span,small,label,strong,b),
.theme-dark .modal :is(h1,h2,h3,h4,p,span,small,label,strong,b,li) { color:#dce7f5; }
.theme-dark .panel :is(.muted,.count,.eyebrow,.hint,.helper-text),
.theme-dark .stat-card :is(.muted,.count,.hint,.helper-text) { color:#a8bad0; }
.theme-dark :is(input,textarea,select) { background:#14243a; color:#e8f0fb; border-color:#3a526f; }
.theme-dark input::placeholder, .theme-dark textarea::placeholder { color:#91a5bf; opacity:1; }
.theme-dark :is(.panel,.stat-card) :is(th) { background:#203650; color:#c4d5e8; }
.theme-dark :is(.panel,.stat-card) :is(td) { color:#d0ddec; }
.theme-dark :is(.tag,.best-tag,.worst-tag,.best-mark,.worst-mark,.status,.nav-item,.primary-btn,.outline-btn,.text-btn,.analysis-mode-tabs button.active,.statistics-workspace-tabs button.active) { color:inherit; }
.theme-dark .tag { color:#9be4c2; }
.theme-dark .best-mark { color:#8fe0b4; }
.theme-dark .worst-mark { color:#ffaaaa; }
.theme-dark .panel a { color:#91c5ff; }
.theme-dark :is(.panel,.stat-card) :is(button:not(.primary-btn):not(.active)) { color:#dce7f5; }
`;
document.head.appendChild(readableContrastStyle);


/* MATCHMETRIC VB 2 — restore original compact logo size and frame it beside the brand name. */
const nvBrandLogoFrameRestore = document.createElement("style");
nvBrandLogoFrameRestore.textContent = `
#root .sidebar .brand{display:flex!important;align-items:center!important;gap:10px!important;padding:0 9px 39px!important;min-width:0!important}
#root .sidebar .brand-mark{width:38px!important;height:38px!important;min-width:38px!important;flex:0 0 38px!important;box-sizing:border-box!important;border-radius:10px!important;background:#2768e8!important;border:1px solid rgba(255,255,255,.22)!important;box-shadow:0 5px 16px rgba(30,91,203,.34)!important;overflow:hidden!important;display:grid!important;place-items:center!important;padding:2px!important}
#root .sidebar .brand-mark img{display:block!important;width:34px!important;height:34px!important;max-width:34px!important;max-height:34px!important;object-fit:contain!important;object-position:center!important;border-radius:7px!important}
#root .sidebar .brand>div:last-child{min-width:0!important}
#root .sidebar .brand b{display:block!important;font:800 11px Manrope,sans-serif!important;letter-spacing:.45px!important;line-height:1.35!important;white-space:nowrap!important;color:#fff!important}
#root .sidebar .brand small{display:block!important;font-size:8px!important;letter-spacing:1.1px!important;line-height:1.3!important;margin-top:3px!important;color:#c1d5ee!important;white-space:nowrap!important}
#root .app.sidebar-collapsed .sidebar .brand{justify-content:center!important;padding:0 0 30px!important}
#root .app.sidebar-collapsed .sidebar .brand-mark{width:38px!important;height:38px!important;min-width:38px!important;flex:0 0 38px!important}
@media(max-width:650px){#root .sidebar .brand{padding:0 3px 30px!important;gap:0!important}#root .sidebar .brand-mark{width:38px!important;height:38px!important;min-width:38px!important;flex:0 0 38px!important}}
`;
document.head.appendChild(nvBrandLogoFrameRestore);

/* MATCHMETRIC VB 2 — keep the five requested analysis page titles white. */
const requestedWhitePageTitles = document.createElement("style");
requestedWhitePageTitles.textContent = `
#root .dashboard-hero-top h2,
#root .player-analysis-hero h2,
#root .rotation-analysis-hero h2,
#root .report-hero h2 { color:#ffffff !important; }
`;
document.head.appendChild(requestedWhitePageTitles);


/* MATCHMETRIC VB 2 — blue scoreboard panels with high-contrast text (Live Scouting + Video Analysis). */
const mmvb2BlueScoreboardStyle = document.createElement("style");
mmvb2BlueScoreboardStyle.textContent = `
#root .scout-score-panel{background:#174a85!important;border:1px solid #0e3768!important;color:#ffffff!important;box-shadow:0 6px 18px rgba(8,35,72,.20)!important}
#root .scout-score-panel .scout-topline h2{color:#ffffff!important}
#root .scout-score-panel .scout-topline .scout-helper{color:#dcecff!important}
#root .scout-score-panel .score-team{background:#0f3768!important;border:1px solid rgba(255,255,255,.24)!important}
#root .scout-score-panel .score-team strong{color:#ffffff!important}
#root .scout-score-panel .score-team input{color:#ffffff!important}
#root .scout-score-panel .score-team select{background:#ffffff!important;color:#173b68!important;border:1px solid #c7d9ef!important;border-radius:6px!important}
#root .scout-score-panel .score-middle{color:#dcecff!important}
#root .scout-score-panel .score-middle b{color:#ffffff!important}
#root .scout-score-panel .score-middle span,#root .scout-score-panel .score-middle small{color:#dcecff!important}
#root .scout-score-panel .scout-toolbar{border-top-color:rgba(255,255,255,.28)!important}
#root .scout-score-panel .scout-toolbar label{color:#ffffff!important}
#root .scout-score-panel .scout-toolbar select{background:#ffffff!important;color:#173b68!important;border-color:#c7d9ef!important}
#root .scout-score-panel .scout-toolbar .outline-btn{background:#ffffff!important;color:#173b68!important;border-color:#d7e5f5!important}
#root .scout-score-panel .auto-score-hint{color:#e1efff!important}
#root .scout-score-panel .video-score-team-name{color:#ffffff!important}
#root .scout-score-panel .video-score-team-select{background:#ffffff!important;color:#173b68!important;border-color:#c7d9ef!important}
#root .theme-dark .scout-score-panel{background:#174a85!important;color:#ffffff!important;border-color:#4d83bb!important}
`;
document.head.appendChild(mmvb2BlueScoreboardStyle);
