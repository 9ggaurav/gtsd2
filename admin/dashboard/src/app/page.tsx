"use client"

import { useEffect, useState, useCallback } from "react"
import { Shield, ShieldAlert, MonitorCheck, MonitorX, Activity, Save, AlertTriangle, Clock } from "lucide-react"

const API_BASE = "http://localhost:5000"

type Client = {
  status: "online" | "offline"
  last_seen_seconds_ago: number | null
}

type Log = {
  timestamp: number
  pc_name: string
  action: string
  details: string
}

type Rules = {
  mode: string
  lab_allowed_apps: string[]
  lab_allowed_websites: string[]
  exam_allowed_apps: string[]
  exam_allowed_websites: string[]
}

export default function Dashboard() {
  const [clients, setClients] = useState<Record<string, Client>>({})
  const [logs, setLogs] = useState<Log[]>([])
  const [mode, setMode] = useState<string>("normal")
  const [rules, setRules] = useState<Rules | null>(null)

  // Editable rules state
  const [editRules, setEditRules] = useState<{
    lab_apps: string
    lab_sites: string
    exam_apps: string
    exam_sites: string
  }>({
    lab_apps: "", lab_sites: "", exam_apps: "", exam_sites: ""
  })

  const fetchData = useCallback(async () => {
    try {
      const [resClients, resLogs, resRules] = await Promise.all([
        fetch(`${API_BASE}/clients`).then(r => r.json()),
        fetch(`${API_BASE}/logs`).then(r => r.json()),
        fetch(`${API_BASE}/rules`).then(r => r.json())
      ])

      setClients(resClients)
      setLogs(resLogs)
      setMode(resRules.mode)

      // Update local rules from server without overwriting user's active edits
      if (!rules) {
        setRules(resRules)
        setEditRules({
          lab_apps: resRules.lab_allowed_apps.join(", "),
          lab_sites: resRules.lab_allowed_websites.join(", "),
          exam_apps: resRules.exam_allowed_apps.join(", "),
          exam_sites: resRules.exam_allowed_websites.join(", "),
        })
      } else {
        setRules(resRules)
      }
    } catch (e) {
      console.error("Failed to fetch data:", e)
    }
  }, [rules])

  // Polling
  useEffect(() => {
    fetchData()
    const interval = setInterval(fetchData, 3000)
    return () => clearInterval(interval)
  }, [fetchData])

  const handleModeChange = async (newMode: string) => {
    try {
      await fetch(`${API_BASE}/set-mode/${newMode}`)
      setMode(newMode)
    } catch (e) {
      console.error("Failed to set mode:", e)
    }
  }

  const handleSaveRules = async () => {
    const payload = {
      lab_allowed_apps: editRules.lab_apps.split(",").map(s => s.trim()).filter(Boolean),
      lab_allowed_websites: editRules.lab_sites.split(",").map(s => s.trim()).filter(Boolean),
      exam_allowed_apps: editRules.exam_apps.split(",").map(s => s.trim()).filter(Boolean),
      exam_allowed_websites: editRules.exam_sites.split(",").map(s => s.trim()).filter(Boolean)
    }
    try {
      await fetch(`${API_BASE}/set-rules`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      })
      alert("Rules saved successfully!")
    } catch (e) {
      console.error("Failed to save rules:", e)
      alert("Failed to save rules.")
    }
  }

  return (
    <div className="min-h-screen p-8 text-neutral-100 font-sans">
      <div className="max-w-7xl mx-auto space-y-8">

        {/* Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 glass-panel p-6 rounded-2xl">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight bg-gradient-to-br from-blue-400 to-indigo-600 bg-clip-text text-transparent flex items-center gap-3">
              <ShieldAlert className="w-8 h-8 text-indigo-500" />
              LabWall Admin
            </h1>
            <p className="text-sm text-neutral-400 mt-1">Orchestrating lab environments securely</p>
          </div>

          {/* Mode Selector */}
          <div className="flex bg-neutral-900/50 p-1.5 rounded-xl border border-white/10">
            {["normal", "lab", "exam"].map((m) => (
              <button
                key={m}
                onClick={() => handleModeChange(m)}
                className={`px-6 py-2 rounded-lg text-sm font-semibold capitalize transition-all duration-300 ${mode === m
                    ? "bg-indigo-600 text-white shadow-lg shadow-indigo-500/30"
                    : "text-neutral-400 hover:text-white hover:bg-white/5"
                  }`}
              >
                {m}
              </button>
            ))}
          </div>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">

          {/* Left Column: Clients and Rules */}
          <div className="lg:col-span-2 space-y-8">

            {/* Clients Panel */}
            <section className="glass-panel p-6 rounded-2xl flex flex-col h-80">
              <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
                <Activity className="w-5 h-5 text-emerald-400" />
                Active Clients
              </h2>
              <div className="flex-1 overflow-y-auto pr-2 space-y-3">
                {Object.entries(clients).length === 0 ? (
                  <div className="h-full flex items-center justify-center text-neutral-500 text-sm">
                    No clients discovered yet.
                  </div>
                ) : (
                  Object.entries(clients).map(([name, data]) => (
                    <div key={name} className="flex items-center justify-between p-4 rounded-xl bg-white/5 border border-white/5 hover:bg-white/10 transition-colors">
                      <div className="flex items-center gap-3">
                        <div className={`p-2 rounded-full ${data.status === 'online' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'}`}>
                          {data.status === 'online' ? <MonitorCheck className="w-5 h-5" /> : <MonitorX className="w-5 h-5" />}
                        </div>
                        <div>
                          <p className="font-medium text-white">{name}</p>
                          <p className="text-xs text-neutral-400">
                            {data.last_seen_seconds_ago !== null
                              ? `Last seen ${data.last_seen_seconds_ago}s ago`
                              : "Just registered"}
                          </p>
                        </div>
                      </div>
                      <span className={`px-3 py-1 text-xs font-medium rounded-full ${data.status === 'online' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'}`}>
                        {data.status}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </section>

            {/* Rules Editor */}
            <section className="glass-panel p-6 rounded-2xl relative overflow-hidden">
              <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-500/10 rounded-full blur-3xl -mr-20 -mt-20"></div>
              <div className="relative z-10">
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-xl font-semibold flex items-center gap-2">
                    <Shield className="w-5 h-5 text-indigo-400" />
                    Security Rules Definitions
                  </h2>
                  <button
                    onClick={handleSaveRules}
                    className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2 rounded-xl text-sm font-medium transition-colors shadow-lg shadow-indigo-600/20"
                  >
                    <Save className="w-4 h-4" />
                    Save Rules
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Lab Mode Edit */}
                  <div className="space-y-4">
                    <h3 className="text-sm font-medium text-neutral-400 uppercase tracking-wider">Lab Mode configuration</h3>
                    <div>
                      <label className="block text-xs text-neutral-500 mb-1 ml-1">Allowed Applications (comma separated)</label>
                      <input
                        className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50 transition-all font-mono"
                        value={editRules.lab_apps}
                        onChange={(e) => setEditRules({ ...editRules, lab_apps: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-neutral-500 mb-1 ml-1">Allowed Websites (comma separated)</label>
                      <input
                        className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50 transition-all font-mono"
                        value={editRules.lab_sites}
                        onChange={(e) => setEditRules({ ...editRules, lab_sites: e.target.value })}
                      />
                    </div>
                  </div>

                  {/* Exam Mode Edit */}
                  <div className="space-y-4">
                    <h3 className="text-sm font-medium text-neutral-400 uppercase tracking-wider">Exam Mode configuration</h3>
                    <div>
                      <label className="block text-xs text-neutral-500 mb-1 ml-1">Allowed Applications (comma separated)</label>
                      <input
                        className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50 transition-all font-mono"
                        value={editRules.exam_apps}
                        onChange={(e) => setEditRules({ ...editRules, exam_apps: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-neutral-500 mb-1 ml-1">Exam Websites (comma separated)</label>
                      <input
                        className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50 transition-all font-mono"
                        value={editRules.exam_sites}
                        onChange={(e) => setEditRules({ ...editRules, exam_sites: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </div>

          {/* Right Column: Logs */}
          <div className="lg:col-span-1">
            <section className="glass-panel p-6 rounded-2xl h-[46rem] flex flex-col">
              <h2 className="text-xl font-semibold mb-6 flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-amber-400" />
                Live Incident Logs
              </h2>

              <div className="flex-1 overflow-y-auto pr-2 space-y-4">
                {logs.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-neutral-500 text-sm text-center px-4">
                    No incidents recorded. It's quiet... for now.
                  </div>
                ) : (
                  logs.map((log, i) => (
                    <div key={i} className="bg-black/30 border border-white/5 rounded-xl p-4 relative group hover:border-white/10 transition-colors">
                      <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-8 bg-amber-500/50 rounded-r-md opacity-0 group-hover:opacity-100 transition-opacity"></div>
                      <div className="flex justify-between items-start mb-2">
                        <span className="text-xs font-semibold text-amber-400 uppercase tracking-wide">
                          {log.action}
                        </span>
                        <div className="flex items-center gap-1 text-xs text-neutral-500">
                          <Clock className="w-3 h-3" />
                          {new Date(log.timestamp * 1000).toLocaleTimeString()}
                        </div>
                      </div>
                      <p className="text-sm text-white mb-1"><span className="text-neutral-400 font-mono text-xs mr-2">{log.pc_name}</span></p>
                      <p className="text-xs text-neutral-400 leading-relaxed">{log.details}</p>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  )
}
