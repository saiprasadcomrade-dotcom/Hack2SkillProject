import { useCallback, useEffect, useState } from 'react'
import { BrowserRouter, Navigate, NavLink, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { Search, Plus, LayoutDashboard, Bell, ShieldCheck, Boxes, Bot, LogOut, Upload, MapPin, Calendar, ArrowRight, RefreshCw } from 'lucide-react'
import './App.css'

const API = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000'
const CATEGORIES = ['Electronics', 'Identification cards', 'Books', 'Bags', 'Wallets', 'Accessories', 'Keys', 'Stationery']

async function api(path, options = {}) {
  const token = localStorage.getItem('lfd_token')
  const response = await fetch(API + path, {
    ...options,
    headers: {
      ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  })
  if (!response.ok) {
    const data = await response.json().catch(() => ({ detail: response.statusText }))
    throw new Error(data.detail || `Request failed (${response.status})`)
  }
  return response.status === 204 ? null : response.json()
}

export default function App() {
  return <BrowserRouter><Application /></BrowserRouter>
}

function Application() {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('lfd_user') || 'null') } catch { return null }
  })
  const logout = () => {
    localStorage.removeItem('lfd_token')
    localStorage.removeItem('lfd_user')
    setUser(null)
  }
  return <Routes>
    <Route path="/" element={user ? <Navigate to="/dashboard" replace /> : <LandingPage />} />
    <Route path="/login" element={user ? <Navigate to="/dashboard" replace /> : <Auth onDone={setUser} />} />
    <Route element={user ? <AppLayout user={user} onLogout={logout} /> : <Navigate to="/login" replace />}>
      <Route path="/dashboard" element={<Dashboard />} />
      <Route path="/report-lost" element={<LostReportPage />} />
      <Route path="/report-found" element={<FoundReportPage />} />
      <Route path="/browse-items" element={<Browse />} />
      <Route path="/matches" element={<Matches />} />
      <Route path="/notifications" element={<Notifications />} />
      <Route path="/agent-activity" element={<Agents />} />
      <Route path="/admin" element={user?.role === 'admin' ? <Admin /> : <Navigate to="/dashboard" replace />} />
    </Route>
    <Route path="*" element={<Navigate to={user ? '/dashboard' : '/'} replace />} />
  </Routes>
}

function AppLayout({ user, onLogout }) {
  const location = useLocation()
  const links = [
    ['/dashboard', LayoutDashboard, 'Dashboard'],
    ['/report-lost', Plus, 'Report Lost'],
    ['/report-found', Upload, 'Report Found'],
    ['/browse-items', Search, 'Browse Items'],
    ['/matches', ShieldCheck, 'Matches'],
    ['/notifications', Bell, 'Notifications'],
    ['/agent-activity', Bot, 'Agent Activity'],
  ]
  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark">LF</div><span>Lost &amp; Found</span></div>
      <nav>{links.map(([to, Icon, label]) => <NavLink key={to} to={to} className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}><Icon size={19}/><span>{label}</span></NavLink>)}
        {user.role === 'admin' && <NavLink to="/admin" className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}><Boxes size={19}/><span>Admin</span></NavLink>}
      </nav>
      <button className="logout" onClick={onLogout}><LogOut size={18}/> Sign out</button>
    </aside>
    <main>
      <header className="topbar"><div><span className="eyebrow">CAMPUS NETWORK</span><h1>{pageTitle(location.pathname)}</h1></div><div className="profile"><div className="avatar">{user.name?.[0] || 'U'}</div><div><strong>{user.name}</strong><small>{user.role}</small></div></div></header>
      <section className="content"><Outlet /></section>
    </main>
  </div>
}

function pageTitle(path) {
  const titles = {
    '/dashboard': 'Dashboard', '/report-lost': 'Report a lost item', '/report-found': 'Report a found item',
    '/browse-items': 'Browse campus items', '/matches': 'AI Match Center', '/notifications': 'Notifications',
    '/agent-activity': 'Agent Activity', '/admin': 'Admin control center',
  }
  return titles[path] || 'Dashboard'
}

function LandingPage() {
  const navigate = useNavigate()
  return <div className="landing">
    <nav className="landing-nav"><div className="brand"><div className="brand-mark">LF</div><span>Lost &amp; Found Detective</span></div><button className="primary" onClick={() => navigate('/login')}>Sign in / Get started</button></nav>
    <section className="hero"><div className="hero-copy"><span className="eyebrow">AI-POWERED CAMPUS RECOVERY</span><h2>Lost something?<br/><em>We’ll help find it.</em></h2><p>Report, match, verify and recover belongings through a secure platform built for campus communities.</p><div className="hero-actions"><button className="primary" onClick={() => navigate('/login')}>Report an item <ArrowRight size={18}/></button><button className="secondary" onClick={() => navigate('/login')}>Browse found items</button></div></div><div className="hero-card"><div className="scan"><Search size={44}/></div><div className="match-result"><b>Find it</b><small>Campus recovery</small></div></div></section>
    <section className="landing-features"><Feature n="01" title="Report securely" text="Submit item details and protected ownership clues."/><Feature n="02" title="Find a match" text="Compare details, locations and item categories."/><Feature n="03" title="Verify ownership" text="Answer private questions before recovery."/></section>
  </div>
}
function Feature({ n, title, text }) { return <div className="feature"><span>{n}</span><h3>{title}</h3><p>{text}</p></div> }

function Auth({ onDone }) {
  const [mode, setMode] = useState('login')
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  const submit = async event => {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      const data = await api(`/api/auth/${mode}`, { method: 'POST', body: JSON.stringify(form) })
      localStorage.setItem('lfd_token', data.token)
      localStorage.setItem('lfd_user', JSON.stringify(data.user))
      onDone(data.user)
      navigate('/dashboard', { replace: true })
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }
  return <div className="auth-page"><div className="auth-panel"><div className="brand"><div className="brand-mark">LF</div><span>Lost &amp; Found Detective</span></div><h2>{mode === 'login' ? 'Welcome back' : 'Create your account'}</h2><p>Sign in to manage your reports and matches.</p>{error && <div role="alert" className="error">{error}</div>}<form onSubmit={submit}>{mode === 'register' && <label>Full name<input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required/></label>}<label>Email address<input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} required/></label><label>Password<input type="password" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} minLength="6" required/></label><button className="primary full" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}</button></form><button className="switch" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>{mode === 'login' ? 'New here? Create an account' : 'Already registered? Sign in'}</button></div><div className="auth-art"><Search size={60}/><h3>Campus recovery,<br/>powered by AI</h3></div></div>
}

function Dashboard() {
  const [data, setData] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const refresh = useCallback(async () => {
    setBusy(true)
    setError('')
    try { setData(await api('/api/dashboard/overview')) } catch (err) { setError(err.message) } finally { setBusy(false) }
  }, [])
  useEffect(() => { refresh() }, [refresh])
  if (busy && !data) return <Loading text="Loading dashboard…"/>
  return <div>
    <div className="page-actions"><button className="secondary" onClick={refresh} disabled={busy}><RefreshCw size={16}/> Refresh</button></div>
    {error && <ErrorBanner message={error} retry={refresh}/>}
    {data && <>
      <div className="stats-grid">
        <Stat title="Total Lost Items" value={data.stats?.lost ?? 0}/><Stat title="Total Found Items" value={data.stats?.found ?? 0}/>
        <Stat title="Potential Matches" value={data.stats?.matches ?? 0}/><Stat title="Recovered Items" value={data.stats?.recovered ?? 0}/>
      </div>
      <div className="dashboard-grid">
        <DashboardSection title="Recent Lost Items" items={data.recent_lost} empty="No lost items have been reported yet." type="item"/>
        <DashboardSection title="Recent Found Items" items={data.recent_found} empty="No found items have been submitted yet." type="item"/>
        <DashboardSection title="Recent Matches" items={data.recent_matches} empty="No potential matches yet." type="match"/>
        <DashboardSection title="Recent Notifications" items={data.recent_notifications} empty="No notifications yet." type="notification"/>
        <div className="card activity-card"><div className="card-head"><span className="eyebrow">AGENT ACTIVITY</span><h3>Workflow summary</h3></div>{data.agent_summary?.length ? data.agent_summary.slice(0, 4).map(agent => <Activity key={agent.name} text={`${agent.name} · ${agent.tasks} tasks`} time={agent.last}/>) : <EmptyState text="No agent activity has been recorded yet."/ >}</div>
      </div>
    </>}
    {!data && !busy && !error && <EmptyState text="Dashboard data is not available yet."/>}
  </div>
}
function Stat({ title, value }) { return <div className="stat-card"><span>{title}</span><strong>{Number.isFinite(Number(value)) ? Number(value) : 0}</strong><small>Campus records</small></div> }
function DashboardSection({ title, items, empty, type }) {
  const rows = Array.isArray(items) ? items : []
  return <div className="card activity-card"><div className="card-head"><span className="eyebrow">OVERVIEW</span><h3>{title}</h3></div>{rows.length ? rows.slice(0, 4).map((item, index) => <Activity key={item.id || index} text={type === 'match' ? `${item.lost_name || 'Lost item'} ↔ ${item.found_name || 'Found item'} · ${Math.round((item.overall_score || 0) * 100)}%` : type === 'notification' ? item.title : item.name} time={item.created_at || item.date || ''}/>) : <EmptyState text={empty}/>}</div>
}
function Activity({ text, time }) { return <div className="activity"><div className="activity-dot"/><div><strong>{text || 'Activity'}</strong><small>{time || 'Recently'}</small></div></div> }
function Loading({ text = 'Loading…' }) { return <div className="card loading" role="status">{text}</div> }
function EmptyState({ text }) { return <div className="empty-state">{text}</div> }
function ErrorBanner({ message, retry }) { return <div className="error" role="alert">{message}{retry && <button className="text-btn" onClick={retry}>Retry</button>}</div> }

function ItemPhoto({ src, name, category, color, description }) {
  const [failedSrc, setFailedSrc] = useState('')
  if (!src || failedSrc === src) return <ItemArtwork name={name} category={category} color={color} description={description}/>
  return <img src={imageUrl(src)} alt={name || 'Reported item'} onError={() => setFailedSrc(src)}/>
}

function ItemArtwork({ name = '', category = '', color = '', description = '' }) {
  const nameText = typeof name === 'string' ? name.toLowerCase() : ''
  const categoryText = typeof category === 'string' ? category.toLowerCase() : ''
  const colorText = typeof color === 'string' ? color.toLowerCase() : ''
  const descriptionText = typeof description === 'string' ? description.toLowerCase() : ''
  const label = `${nameText} ${categoryText}`
  let item = 'generic'
  if (label.includes('laptop')) item = 'laptop'
  else if (label.includes('backpack') || label.includes('bag')) item = 'backpack'
  else if (label.includes('identification') || label.includes('id card') || label.includes('campus id')) item = 'id'
  else if (label.includes('textbook') || label.includes('book')) item = 'book'
  else if (label.includes('wallet')) item = 'wallet'
  else if (label.includes('earbud')) item = 'earbuds'
  else if (label.includes('key')) item = 'keys'
  else if (label.includes('notebook')) item = 'notebook'
  else if (label.includes('tablet')) item = 'tablet'
  else if (label.includes('bottle')) item = 'bottle'

  const colorNames = ['silver', 'black', 'brown', 'blue', 'green', 'white', 'red', 'orange', 'yellow', 'purple', 'pink', 'gray', 'grey', 'gold', 'beige']
  const explicitColor = colorNames.find(value => colorText.includes(value))
  const namedColor = colorNames.find(value => new RegExp(`\\b${value}\\b`).test(nameText))
  const defaultColors = { laptop: 'silver', backpack: 'black', id: 'blue', book: 'blue', wallet: 'brown', earbuds: 'white', keys: 'silver', notebook: 'blue', tablet: 'black', bottle: 'green', generic: 'blue' }
  const paletteNames = {
    silver: { main: '#b7c3ce', secondary: '#8291a3', light: '#e2e8f0', dark: '#64748b', accent: '#38bdf8' },
    black: { main: '#303b4b', secondary: '#202c3b', light: '#778494', dark: '#101721', accent: '#fb5364' },
    brown: { main: '#8b5a3c', secondary: '#603b2c', light: '#d6a177', dark: '#402618', accent: '#e8c99a' },
    blue: { main: '#3476b5', secondary: '#2563a6', light: '#bfdbfe', dark: '#1e3a8a', accent: '#38bdf8' },
    green: { main: '#49a878', secondary: '#32865c', light: '#b7f0cc', dark: '#174e37', accent: '#86efac' },
    white: { main: '#e6edf5', secondary: '#cbd5e1', light: '#f8fafc', dark: '#94a3b8', accent: '#dbeafe' },
    red: { main: '#c74747', secondary: '#962f38', light: '#ffd0d0', dark: '#60202a', accent: '#fb7185' },
    orange: { main: '#e9863b', secondary: '#b55a2b', light: '#ffd09a', dark: '#74360f', accent: '#fb923c' },
    yellow: { main: '#d6b83e', secondary: '#aa8c25', light: '#fff0a1', dark: '#6b5415', accent: '#facc15' },
    purple: { main: '#8055b5', secondary: '#5d3d8d', light: '#e9d5ff', dark: '#3b235e', accent: '#c084fc' },
    pink: { main: '#d66c9a', secondary: '#a64672', light: '#fbcfe8', dark: '#70294a', accent: '#f472b6' },
    gray: { main: '#8995a3', secondary: '#65717f', light: '#d7dee6', dark: '#48525e', accent: '#aab8c7' },
    grey: { main: '#8995a3', secondary: '#65717f', light: '#d7dee6', dark: '#48525e', accent: '#aab8c7' },
    gold: { main: '#c29b37', secondary: '#92702a', light: '#f3d37d', dark: '#604817', accent: '#facc15' },
    beige: { main: '#c5ad8a', secondary: '#9e896b', light: '#efe3cf', dark: '#6f5f49', accent: '#e5cda9' },
  }
  const describedColors = [...descriptionText.matchAll(/\b(silver|black|brown|blue|green|white|red|orange|yellow|purple|pink|gray|grey|gold|beige)\b/g)]
  const descriptionColor = describedColors.length ? describedColors[0][1] : ''
  const selectedColor = explicitColor || namedColor || (item === 'keys' ? defaultColors.keys : descriptionColor || defaultColors[item])
  const palette = paletteNames[selectedColor]
  const detailColor = describedColors.length ? describedColors[describedColors.length - 1][1] : item === 'tablet' ? 'green' : 'orange'
  const detailPalette = paletteNames[detailColor]

  return <svg className="item-artwork" width="100%" height="100%" viewBox="0 0 240 145" role="img" aria-label={`${name || category || 'Item'} illustration`}>
    <rect width="240" height="145" fill="#0c1424"/>
    <circle cx="120" cy="72" r="58" fill="#13243a"/>
    {item === 'laptop' && <g>
      <rect x="69" y="24" width="102" height="73" rx="7" fill={palette.main}/>
      <rect x="75" y="30" width="90" height="61" rx="3" fill="#17283c"/>
      <circle cx="95" cy="48" r="6" fill="#38bdf8"/>
      <path d="M47 103h146l18 13H29z" fill={palette.light}/>
      <path d="M102 105h38l5 5H96z" fill={palette.secondary}/>
    </g>}
    {item === 'backpack' && <g>
      <path d="M86 46c0-15 12-25 34-25s34 10 34 25v8h14c7 0 12 6 12 13v48H60V67c0-7 5-13 12-13h14z" fill={palette.main}/>
      <path d="M97 47c0-13 8-20 23-20s23 7 23 20" fill="none" stroke={palette.dark} strokeWidth="7"/>
      <rect x="77" y="70" width="86" height="39" rx="12" fill={palette.secondary}/>
      <path d="M77 81h86M120 72v32" stroke={palette.dark} strokeWidth="3"/>
      <circle cx="158" cy="75" r="5" fill={palette.accent}/>
      <path d="M72 66 64 111M168 66l8 45" stroke={palette.light} strokeWidth="5"/>
    </g>}
    {item === 'id' && <g>
      <rect x="57" y="31" width="126" height="83" rx="10" fill="#e2edf7"/>
      <rect x="57" y="31" width="126" height="20" rx="10" fill={palette.main}/>
      <circle cx="90" cy="74" r="15" fill="#7c94aa"/>
      <path d="M66 105c2-15 11-22 24-22s22 7 24 22" fill="#7c94aa"/>
      <rect x="125" y="64" width="43" height="6" rx="3" fill="#64748b"/>
      <rect x="125" y="77" width="34" height="5" rx="2.5" fill="#94a3b8"/>
      <rect x="125" y="89" width="40" height="5" rx="2.5" fill="#94a3b8"/>
    </g>}
    {item === 'book' && <g>
      <path d="M57 37h62c9 0 15 5 15 13v65H72c-9 0-15-6-15-15z" fill={palette.light}/>
      <path d="M134 50c0-8 6-13 15-13h34v63c0 9-6 15-15 15h-34z" fill={palette.secondary}/>
      <path d="M72 37h62v78H72c-9 0-15-6-15-15V52c0-9 6-15 15-15z" fill={palette.main}/>
      <path d="M134 50v65M77 54h40M77 64h34" stroke="#dbeafe" strokeWidth="3" opacity=".8"/>
      <path d="M120 40v75" stroke="#e2e8f0" strokeWidth="3"/>
    </g>}
    {item === 'wallet' && <g>
      <rect x="57" y="42" width="126" height="68" rx="13" fill={palette.dark}/>
      <path d="M64 59h112v39H64c-8 0-13-6-13-13V72c0-8 5-13 13-13z" fill={palette.main}/>
      <path d="M142 62h41v31h-41c-8 0-13-6-13-15s5-16 13-16z" fill={palette.secondary}/>
      <circle cx="154" cy="77" r="4" fill={palette.accent}/>
      <path d="M70 52h98M70 101h40" stroke={palette.light} strokeWidth="2" strokeDasharray="4 4"/>
    </g>}
    {item === 'earbuds' && <g>
      <rect x="73" y="77" width="94" height="45" rx="21" fill={palette.main}/>
      <path d="M73 98c0-12 9-21 21-21h52c12 0 21 9 21 21" fill={palette.light}/>
      <path d="M93 41c-9 0-15 7-15 16v17h12V56c0-3 2-5 5-5s5 2 5 5v21h12V56c0-9-8-15-19-15z" fill={palette.light}/>
      <path d="M147 41c9 0 15 7 15 16v17h-12V56c0-3-2-5-5-5s-5 2-5 5v21h-12V56c0-9 8-15 19-15z" fill={palette.light}/>
      <path d="M113 100h14" stroke={palette.dark} strokeWidth="3" strokeLinecap="round"/>
    </g>}
    {item === 'keys' && <g>
      <circle cx="82" cy="64" r="21" fill="none" stroke={palette.light} strokeWidth="8"/>
      <circle cx="82" cy="64" r="8" fill="#13243a"/>
      <path d="m99 78 52 43 9-11-8-7 8-9-11-9-8 9-30-25" fill={palette.main}/>
      <path d="m125 101 7-8M139 113l7-9" stroke={palette.dark} strokeWidth="4"/>
      <path d="m107 83 11 9-9 12-12-10z" fill={detailPalette.main}/>
      <circle cx="174" cy="57" r="13" fill="none" stroke={palette.secondary} strokeWidth="6"/>
      <path d="m184 67 18 18-8 8-5-5-6 6-8-8 6-6-7-7" fill={palette.secondary}/>
    </g>}
    {item === 'notebook' && <g>
      <rect x="70" y="23" width="102" height="99" rx="7" fill={palette.main}/>
      <rect x="81" y="31" width="83" height="83" rx="3" fill="#e5edf5"/>
      <path d="M92 47h61M92 60h61M92 73h61M92 86h61M92 99h42" stroke="#86a8c6" strokeWidth="3"/>
      <path d="M70 42h13M70 58h13M70 74h13M70 90h13M70 106h13" stroke="#c6d5e4" strokeWidth="4"/>
    </g>}
    {item === 'tablet' && <g>
      <rect x="76" y="18" width="88" height="109" rx="10" fill={palette.dark} stroke={palette.secondary} strokeWidth="3"/>
      <rect x="83" y="28" width="74" height="89" rx="4" fill={detailPalette.main}/>
      <path d="M89 98c19-25 38-25 62 0v19H89z" fill={detailPalette.secondary}/>
      <circle cx="120" cy="22" r="2" fill="#cbd5e1"/>
    </g>}
    {item === 'bottle' && <g>
      <rect x="105" y="24" width="30" height="15" rx="4" fill={palette.light}/>
      <path d="M103 39h34l7 14v56c0 8-7 14-15 14h-18c-8 0-15-6-15-14V53z" fill={palette.main}/>
      <path d="M101 61h38M101 96h38" stroke={palette.secondary} strokeWidth="5"/>
      <path d="M108 50h24v10h-24z" fill={palette.light} opacity=".65"/>
    </g>}
    {item === 'generic' && <g fill="none" stroke={palette.main} strokeWidth="4">
      <rect x="72" y="38" width="96" height="70" rx="10"/>
      <path d="m80 97 24-24 17 17 17-17 22 22"/>
      <circle cx="144" cy="59" r="8"/>
    </g>}
  </svg>
}

function LostReportPage() { return <ReportForm type="lost"/> }
function FoundReportPage() { return <ReportForm type="found"/> }
function ReportForm({ type }) {
  const [form, setForm] = useState({ name: '', category: '', description: '', brand: '', color: '', location: '', date: '', extra: '', image: '' })
  const [preview, setPreview] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState(false)
  const navigate = useNavigate()
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])
  const set = event => setForm(current => ({ ...current, [event.target.name]: event.target.value }))
  const chooseImage = async event => {
    const file = event.target.files?.[0]
    setError('')
    setForm(current => ({ ...current, image: '' }))
    if (preview) URL.revokeObjectURL(preview)
    setPreview('')
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Choose a JPEG, PNG or WebP image.')
      event.target.value = ''
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Image must be 5 MB or smaller.')
      event.target.value = ''
      return
    }
    setPreview(URL.createObjectURL(file))
    setUploading(true)
    try {
      const uploaded = await api(`/api/${type}-items/upload`, { method: 'POST', body: (() => { const body = new FormData(); body.append('file', file); return body })() })
      setForm(current => ({ ...current, image: uploaded.image }))
    } catch (err) {
      setError(err.message)
      setPreview('')
    } finally { setUploading(false) }
  }
  const submit = async event => {
    event.preventDefault()
    setError('')
    setSuccess('')
    if (!form.name.trim() || !form.category || !form.description.trim() || !form.location.trim() || !form.date) {
      setError('Complete all required fields before submitting.')
      return
    }
    setBusy(true)
    try {
      await api(`/api/${type}-items`, { method: 'POST', body: JSON.stringify(form) })
      setSuccess(`${type === 'lost' ? 'Lost' : 'Found'} item reported successfully. Matching has started.`)
      setForm({ name: '', category: '', description: '', brand: '', color: '', location: '', date: '', extra: '', image: '' })
      if (preview) URL.revokeObjectURL(preview)
      setPreview('')
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }
  const lost = type === 'lost'
  return <form className="report-form" onSubmit={submit} noValidate>
    {error && <ErrorBanner message={error}/>}
    {success && <div className="success" role="status">{success} <button type="button" className="text-btn" onClick={() => navigate('/dashboard')}>View dashboard</button></div>}
    <div className="form-grid">
      <div className="card form-section"><h3>Item details</h3>
        <label>Item name *<input name="name" value={form.name} onChange={set} required/></label>
        <label>Category *<select name="category" value={form.category} onChange={set} required><option value="">Select a category</option>{CATEGORIES.map(category => <option key={category}>{category}</option>)}</select></label>
        <label>Description *<textarea name="description" value={form.description} onChange={set} required/></label>
        <div className="split"><label>Colour<input name="color" value={form.color} onChange={set}/></label><label>Brand<input name="brand" value={form.brand} onChange={set}/></label></div>
      </div>
      <div className="card form-section"><h3>Where and when</h3>
        <label>{lost ? 'Last seen date *' : 'Found date *'}<input name="date" type="datetime-local" value={form.date} onChange={set} required/></label>
        <label>{lost ? 'Last seen location *' : 'Found location *'}<input name="location" value={form.location} onChange={set} required/></label>
        <label>{lost ? 'Unique identifying characteristics' : 'Additional observations'}<textarea name="extra" value={form.extra} onChange={set}/></label>
      </div>
    </div>
    <div className="card upload-zone"><Upload size={24}/><strong>Upload item image</strong><small>JPEG, PNG or WebP — 5 MB maximum</small><input type="file" accept="image/jpeg,image/png,image/webp" onChange={chooseImage}/>{preview && <img className="image-preview" src={preview} alt="Selected item preview"/>}{form.image && <span className="upload-done">Image uploaded</span>}</div>
    <button className="primary" disabled={busy || uploading}>{uploading ? 'Uploading image…' : busy ? 'Submitting…' : 'Submit report'} <ArrowRight size={18}/></button>
  </form>
}

function Browse() {
  const [tab, setTab] = useState('lost')
  const [items, setItems] = useState([])
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [location, setLocation] = useState('')
  const [date, setDate] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const refresh = useCallback(async () => {
    setBusy(true); setError('')
    try { const result = await api(`/api/${tab}-items`); setItems(Array.isArray(result) ? result : []) }
    catch (err) { setItems([]); setError(err.message) } finally { setBusy(false) }
  }, [tab])
  useEffect(() => { refresh() }, [refresh])
  const filtered = items.filter(item =>
    (item.name || '').toLowerCase().includes(search.toLowerCase()) &&
    (!category || item.category === category) &&
    (!location || (item.location || '').toLowerCase().includes(location.toLowerCase())) &&
    (!date || (item.date || '').slice(0, 10) === date)
  )
  return <><div className="browse-toolbar"><div className="tabs"><button className={tab === 'lost' ? 'active' : ''} onClick={() => setTab('lost')}>Lost items</button><button className={tab === 'found' ? 'active' : ''} onClick={() => setTab('found')}>Found items</button></div><div className="search-box"><Search size={18}/><input aria-label="Search by item name" placeholder="Search items" value={search} onChange={e => setSearch(e.target.value)}/></div></div>
    <div className="browse-filters"><select aria-label="Filter by category" value={category} onChange={e => setCategory(e.target.value)}><option value="">All categories</option>{CATEGORIES.map(c => <option key={c}>{c}</option>)}</select><input aria-label="Filter by location" placeholder="Filter location" value={location} onChange={e => setLocation(e.target.value)}/><input aria-label="Filter by date" type="date" value={date} onChange={e => setDate(e.target.value)}/><button className="secondary" onClick={refresh} disabled={busy}><RefreshCw size={16}/> Refresh</button></div>
    {error && <ErrorBanner message={error} retry={refresh}/>}
    {busy ? <Loading text="Loading items…"/> : <div className="item-grid">{filtered.map(item => <div className="card item-card" key={item.id}><div className="item-preview"><ItemPhoto src={item.image} name={item.name} category={item.category} color={item.color} description={item.description}/></div><div className="item-info"><span className="category">{item.category}</span><span className={`status-chip ${item.status || 'active'}`}>{item.status || 'active'}</span><h3>{item.name}</h3><p>{item.description}</p><p><MapPin size={14}/> {item.location}</p><p><Calendar size={14}/> {item.date}</p>{item.color && <small>Colour: {item.color}</small>}{item.brand && <small> · Brand: {item.brand}</small>}</div></div>)}{!filtered.length && <div className="empty card">{error ? 'Items could not be loaded.' : 'No items match these filters.'}</div>}</div>}
  </>
}
function imageUrl(path) { return path?.startsWith('http') ? path : `${API}${path || ''}` }

function Matches() {
  const [matches, setMatches] = useState([])
  const [status, setStatus] = useState('all')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [user] = useState(() => {
    try { return JSON.parse(localStorage.getItem('lfd_user') || 'null') } catch { return null }
  })
  const refresh = useCallback(async () => {
    setBusy(true); setError('')
    try { const result = await api('/api/matching/results'); setMatches(Array.isArray(result) ? result : []) }
    catch (err) { setMatches([]); setError(err.message) } finally { setBusy(false) }
  }, [])
  useEffect(() => { refresh() }, [refresh])
  const visible = matches.filter(match => status === 'all' || match.status === status)
  const updateStatus = async (id, nextStatus) => {
    setError(''); setMessage('')
    try {
      await api(`/api/matching/${id}/status`, { method: 'PUT', body: JSON.stringify({ status: nextStatus }) })
      setMessage(`Match ${nextStatus}.`)
      await refresh()
    } catch (err) { setError(err.message) }
  }
  return <><div className="browse-toolbar"><div className="tabs">{['all', 'pending', 'approved', 'rejected'].map(value => <button key={value} className={status === value ? 'active' : ''} onClick={() => setStatus(value)}>{value[0].toUpperCase() + value.slice(1)}</button>)}</div><button className="secondary" onClick={refresh} disabled={busy}><RefreshCw size={16}/> Refresh</button></div>
    {error && <ErrorBanner message={error} retry={refresh}/>}
    {message && <div className="success" role="status">{message}</div>}
    {busy ? <Loading text="Loading potential matches…"/> : <div className="match-list">{visible.map(match => <div className="card match-card" key={match.id}>
      <div className="match-images"><div><ItemPhoto src={match.lost_image} name={match.lost_name} category={match.lost_category} color={match.lost_color} description={match.lost_description}/><span>Lost</span></div><div><ItemPhoto src={match.found_image} name={match.found_name} category={match.found_category} color={match.found_color} description={match.found_description}/><span>Found</span></div></div>
      <div className="match-details"><span className="eyebrow">CONFIDENCE {Math.round((match.overall_score || 0) * 100)}%</span><h3>{match.lost_name || 'Lost item'} ↔ {match.found_name || 'Found item'}</h3><p>{match.explanation || 'Possible item match. Similarity is a ranking signal, not proof of ownership.'}</p><div className="match-item-details"><span>{match.lost_category} · {match.lost_location}</span><span>{match.found_category} · {match.found_location}</span></div><div className="score-row"><Score label="Overall" value={match.overall_score}/><Score label="Image" value={match.image_score}/><Score label="Text" value={match.text_score}/><Score label="Location" value={match.location_score}/></div></div>
      <div className="match-actions"><span className={`status-chip ${match.status || 'pending'}`}>{match.status || 'pending'}</span>{user?.role === 'admin' && match.status === 'pending' && <><button className="secondary" onClick={() => updateStatus(match.id, 'approved')}>Approve</button><button className="secondary" onClick={() => updateStatus(match.id, 'rejected')}>Reject</button></>}</div>
    </div>)}{!visible.length && <div className="empty card">{matches.length ? `No ${status} matches.` : 'No potential matches yet. New matching results will appear here.'}</div>}</div>}
  </>
}
function Score({ label, value }) { const score = Number(value); return <div className="score"><b>{Number.isFinite(score) ? `${Math.round(score * 100)}%` : '—'}</b><span>{label}</span></div> }

function Notifications() {
  const [items, setItems] = useState([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const refresh = useCallback(async () => { setBusy(true); setError(''); try { const result = await api('/api/notifications'); setItems(Array.isArray(result) ? result : []) } catch (err) { setError(err.message) } finally { setBusy(false) } }, [])
  useEffect(() => { refresh() }, [refresh])
  const markRead = async id => { try { await api(`/api/notifications/${id}/read`, { method: 'PUT' }); setItems(current => current.map(item => item.id === id ? { ...item, read: 1 } : item)) } catch (err) { setError(err.message) } }
  return <>{error && <ErrorBanner message={error} retry={refresh}/>}<div className="page-actions"><button className="secondary" onClick={refresh} disabled={busy}><RefreshCw size={16}/> Refresh</button></div>{busy ? <Loading/> : <div className="notification-list">{items.map(item => <div className="card notification" key={item.id}><div className="notification-icon"><Bell size={18}/></div><div><strong>{item.title}</strong><p>{item.message}</p><small>{item.created_at}</small></div>{!item.read && <button className="text-btn" onClick={() => markRead(item.id)}>Mark read</button>}</div>)}{!items.length && <div className="empty card">You’re all caught up. New match and recovery updates will appear here.</div>}</div>}</>
}

function Agents() {
  const [agents, setAgents] = useState([])
  const [logs, setLogs] = useState([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const refresh = useCallback(async () => { setBusy(true); setError(''); try { const [a, l] = await Promise.all([api('/api/agents/status'), api('/api/agents/logs')]); setAgents(Array.isArray(a) ? a : []); setLogs(Array.isArray(l) ? l : []) } catch (err) { setError(err.message) } finally { setBusy(false) } }, [])
  useEffect(() => { refresh() }, [refresh])
  return <>{error && <ErrorBanner message={error} retry={refresh}/>}<div className="page-actions"><button className="secondary" onClick={refresh} disabled={busy}><RefreshCw size={16}/> Refresh</button></div>{busy && !agents.length ? <Loading/> : <><div className="agent-workflow">{['Lost/Found', 'Analyze', 'Match', 'Verify', 'Recover'].map((step, index) => <div key={step}><div className="workflow-node">{index + 1}</div><span>{step}</span></div>)}</div><div className="agent-grid">{agents.map(agent => <div className="card agent-card" key={agent.name}><Bot size={22}/><div><h3>{agent.name}</h3><p>{agent.status || 'idle'}</p><small>{agent.last || 'Not run yet'}</small></div><strong>{agent.tasks ?? 0}</strong></div>)}</div>{!agents.length && <div className="empty card">Agent status is not available yet.</div>}<div className="card log-card"><h3>Recent workflow log</h3>{logs.map(log => <div className="log-row" key={log.id}><span>{log.agent}</span><b>{log.action}</b><small>{log.created_at}</small></div>)}{!logs.length && <EmptyState text="No agent executions have been recorded yet."/ >}</div></>}</>
}
function Admin() { return <div className="card chart-card"><h3>Admin analytics</h3><p>Use the backend analytics endpoint to inspect campus totals.</p></div> }
