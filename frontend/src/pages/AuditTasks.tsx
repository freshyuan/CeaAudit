/**
 * Audit Tasks Management Page
 * Updated:
 * - Linked "New Agent Audit" to CreateAgentTaskDialog
 */

import { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  Activity,
  AlertTriangle,
  CheckCircle,
  Clock,
  Search,
  FileText,
  Calendar,
  Plus,
  XCircle,
  Terminal,
  Bot,
  Zap,
  CheckCircle2,
  ListTodo,
  Filter,
  GitPullRequest,
  MoreHorizontal,
  Pencil,
  GitMerge
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { api } from "@/shared/config/database";
import { getAgentTasks, cancelAgentTask, type AgentTask } from "@/shared/api/agentTasks";
import type { AuditTask } from "@/shared/types";
import CreateTaskDialog from "@/components/audit/CreateTaskDialog";
import CreateAgentTaskDialog from "@/components/agent/CreateAgentTaskDialog";

// Zombie task detection config
const ZOMBIE_TIMEOUT = 180000;

type TaskTab = "mr" | "agent" | "regular";

export default function AuditTasks() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<TaskTab>("mr");

  // Regular Tasks State
  const [regularTasks, setRegularTasks] = useState<AuditTask[]>([]);
  const [regularLoading, setRegularLoading] = useState(true);

  // Agent Tasks State
  const [agentTasks, setAgentTasks] = useState<AgentTask[]>([]);
  const [agentLoading, setAgentLoading] = useState(true);

  // MR Reviews State
  const [mrReviews, setMrReviews] = useState<any[]>([]);
  const [mrLoading, setMrLoading] = useState(true);

  // Shared State
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [showAgentCreateDialog, setShowAgentCreateDialog] = useState(false);
  const [cancellingTaskId, setCancellingTaskId] = useState<string | null>(null);
  const [cancellingAgentTaskId, setCancellingAgentTaskId] = useState<string | null>(null);

  const taskProgressRef = useRef<Map<string, { progress: number; time: number }>>(new Map());

  useEffect(() => {
    loadAllData();
  }, []);

  const loadAllData = () => {
    loadRegularTasks();
    loadAgentTasks();
    loadMrReviews();
  }

  // --- Loaders ---
  const loadRegularTasks = async () => {
    try {
      setRegularLoading(true);
      const data = await api.getAuditTasks();
      setRegularTasks(data);
    } catch { toast.error("加载快速扫描任务失败"); }
    finally { setRegularLoading(false); }
  };

  const loadAgentTasks = async (silent = false) => {
    try {
      if (!silent) setAgentLoading(true);
      const data = await getAgentTasks();
      setAgentTasks(data);
    } catch { if (!silent) toast.error("加载Agent任务失败"); }
    finally { if (!silent) setAgentLoading(false); }
  };

  const loadMrReviews = async () => {
    try {
      setMrLoading(true);
      const res = await fetch('/api/v1/merge-requests/');
      const data = await res.json();
      setMrReviews(data);
    } catch { toast.error("加载MR任务失败"); }
    finally { setMrLoading(false); }
  };

  // --- Silent Updates ---
  // Regular
  useEffect(() => {
    const activeTasks = regularTasks.filter(t => t.status === 'running' || t.status === 'pending');
    if (activeTasks.length === 0) { taskProgressRef.current.clear(); return; }
    const intervalId = setInterval(async () => {
      try {
        const updatedData = await api.getAuditTasks();
        setRegularTasks(prev => prev.map(p => {
          const u = updatedData.find(t => t.id === p.id);
          if (!u) return p;
          // Simplified zombie check
          if (u.status === 'running') {
            const curr = u.scanned_files || 0;
            const last = taskProgressRef.current.get(u.id);
            if (!last || curr !== last.progress) taskProgressRef.current.set(u.id, { progress: curr, time: Date.now() });
          }
          if (u.status !== p.status || u.scanned_files !== p.scanned_files) return u;
          return p;
        }));
      } catch { }
    }, 3000);
    return () => clearInterval(intervalId);
  }, [regularTasks.map(t => t.id + t.status).join(',')]);

  // Agent
  useEffect(() => {
    const active = agentTasks.filter(t => t.status === 'running' || t.status === 'pending');
    if (active.length === 0) return;
    const intervalId = setInterval(() => loadAgentTasks(true), 5000);
    return () => clearInterval(intervalId);
  }, [agentTasks.map(t => t.id + t.status).join(',')]);


  // --- Actions ---
  const handleCancelTask = async (taskId: string) => {
    if (cancellingTaskId) return;
    try {
      setCancellingTaskId(taskId);
      await api.cancelAuditTask(taskId);
      toast.success("任务已取消");
      loadRegularTasks();
    } catch (e: any) { toast.error(e?.response?.data?.detail || "取消失败"); }
    finally { setCancellingTaskId(null); }
  };

  const handleCancelAgentTask = async (taskId: string) => {
    if (cancellingAgentTaskId) return;
    try {
      setCancellingAgentTaskId(taskId);
      await cancelAgentTask(taskId);
      toast.success("Agent任务已取消");
      loadAgentTasks(false);
    } catch (e: any) { toast.error(e?.response?.data?.detail || "取消失败"); }
    finally { setCancellingAgentTaskId(null); }
  };


  // --- Helpers ---
  const formatDate = (d: string) => d ? new Date(d).toLocaleDateString('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-';
  const calculateTaskProgress = (t: AuditTask) => (!t.total_files ? 0 : Math.min(Math.round((t.scanned_files / t.total_files) * 100), 100));

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'completed': case 'approved': case 'merged': return <Badge className="bg-emerald-50 text-emerald-600 border-emerald-100 hover:bg-emerald-100">完成</Badge>;
      case 'running': case 'processing': return <Badge className="bg-sky-50 text-sky-600 border-sky-100 hover:bg-sky-100 animate-pulse">运行中</Badge>;
      case 'failed': case 'rejected': case 'closed': return <Badge className="bg-rose-50 text-rose-600 border-rose-100 hover:bg-rose-100">失败/拒绝</Badge>;
      case 'cancelled': return <Badge variant="outline" className="text-slate-500 border-slate-200">已取消</Badge>;
      default: return <Badge variant="outline" className="text-slate-500 border-slate-200">等待中</Badge>;
    }
  };
  const getMrRiskBadge = (score: number) => {
    const s = score || 0;
    let colorClass = "bg-slate-100 text-slate-600";
    if (s >= 7) colorClass = "bg-rose-100 text-rose-600";
    else if (s >= 4) colorClass = "bg-amber-100 text-amber-600";
    else colorClass = "bg-emerald-100 text-emerald-600";
    return <span className={`px-2 py-1 rounded font-bold text-sm ${colorClass}`}>{s.toFixed(1)}</span>;
  };
  const getLanguageIcon = (lang: string) => {
    const l = lang?.toLowerCase() || '';
    if (l.includes('java')) return <span className="flex items-center gap-2 font-medium text-slate-700">☕ Java</span>;
    if (l.includes('python')) return <span className="flex items-center gap-2 font-medium text-slate-700">🐍 Python</span>;
    if (l.includes('go')) return <span className="flex items-center gap-2 font-medium text-slate-700">🔵 Go</span>;
    return <span>{lang || 'Unknown'}</span>;
  };


  // --- Filtering ---
  const filteredRegular = regularTasks.filter(t => {
    const matchS = (t.project?.name || '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchSt = statusFilter === 'all' || t.status === statusFilter;
    return matchS && matchSt;
  });
  const filteredAgent = agentTasks.filter(t => {
    const matchS = (t.name || '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchSt = statusFilter === 'all' || t.status === statusFilter;
    return matchS && matchSt;
  });
  const filteredMr = mrReviews.filter(t => {
    const matchS = (t.title || '').toLowerCase().includes(searchTerm.toLowerCase()) || (t.project || '').toLowerCase().includes(searchTerm.toLowerCase());
    // Map MR status loosely
    let st = t.status; // opened, closed, merged
    if (statusFilter === 'running' && (t.audit_status === 'processing')) return true;
    if (statusFilter === 'completed' && (t.audit_status === 'completed')) return true;
    if (statusFilter === 'failed' && (t.audit_status === 'failed')) return true;
    // For simple MR status
    if (statusFilter === 'completed' && (st === 'merged' || st === 'approved')) return true;
    if (statusFilter === 'failed' && (st === 'rejected' || st === 'closed')) return true;
    if (statusFilter === 'all') return true;
    return false;
  });


  // --- Stats ---
  const getCurrentStats = () => {
    if (activeTab === 'regular') return {
      total: regularTasks.length,
      completed: regularTasks.filter(t => t.status === 'completed').length,
      running: regularTasks.filter(t => t.status === 'running').length,
      failed: regularTasks.filter(t => t.status === 'failed').length,
    };
    if (activeTab === 'agent') return {
      total: agentTasks.length,
      completed: agentTasks.filter(t => t.status === 'completed').length,
      running: agentTasks.filter(t => t.status === 'running').length,
      failed: agentTasks.filter(t => t.status === 'failed').length,
    };
    // MR Stats
    return {
      total: mrReviews.length,
      completed: mrReviews.filter(t => t.audit_status === 'completed').length,
      running: mrReviews.filter(t => t.audit_status === 'processing').length,
      failed: mrReviews.filter(t => t.audit_status === 'failed' || t.risk_score >= 7).length, // Treat high risk as "attention needed"
    };
  };
  const stats = getCurrentStats();

  return (
    <div className="space-y-6 p-6 min-h-screen font-sans relative">
      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 relative z-10">
        <div className="cloud-card p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase">总任务数</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">{stats.total}</p>
            </div>
            <div className="p-2 bg-blue-50 rounded-lg"><ListTodo className="w-6 h-6 text-primary" /></div>
          </div>
        </div>
        <div className="cloud-card p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase">进行中</p>
              <p className="text-2xl font-bold text-sky-600 mt-1">{stats.running}</p>
            </div>
            <div className="p-2 bg-sky-50 rounded-lg"><Zap className="w-6 h-6 text-sky-500" /></div>
          </div>
        </div>
        <div className="cloud-card p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase">已完成</p>
              <p className="text-2xl font-bold text-emerald-600 mt-1">{stats.completed}</p>
            </div>
            <div className="p-2 bg-emerald-50 rounded-lg"><CheckCircle2 className="w-6 h-6 text-emerald-500" /></div>
          </div>
        </div>
        <div className="cloud-card p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase">{activeTab === 'mr' ? '高风险' : '失败'}</p>
              <p className="text-2xl font-bold text-rose-600 mt-1">{stats.failed}</p>
            </div>
            <div className="p-2 bg-rose-50 rounded-lg"><AlertTriangle className="w-6 h-6 text-rose-500" /></div>
          </div>
        </div>
      </div>

      {/* Action Bar & Tabs */}
      <div className="cloud-card p-0 relative z-10">
        <div className="px-6 py-4 border-b border-slate-100 flex flex-col md:flex-row items-center justify-between gap-4 bg-slate-50/50">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <Terminal className="w-5 h-5 text-primary" />
              <h3 className="font-bold text-slate-800 whitespace-nowrap">审计任务管理</h3>
            </div>
            <div className="h-6 w-px bg-slate-200 mx-2 hidden md:block"></div>

            {/* Tab Switcher */}
            <div className="flex bg-slate-200/50 p-1 rounded-lg">
              <button onClick={() => setActiveTab('mr')} className={`px-3 py-1.5 text-sm font-medium rounded-md transition-all ${activeTab === 'mr' ? 'bg-white text-primary shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
                MR 审计
              </button>
              <button onClick={() => setActiveTab('agent')} className={`px-3 py-1.5 text-sm font-medium rounded-md transition-all ${activeTab === 'agent' ? 'bg-white text-primary shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
                全量审计 (Agent)
              </button>
              <button onClick={() => setActiveTab('regular')} className={`px-3 py-1.5 text-sm font-medium rounded-md transition-all ${activeTab === 'regular' ? 'bg-white text-primary shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
                快速扫描
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full md:w-auto">
            <div className="relative flex-1 md:w-56">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <Input placeholder="搜索任务..." className="pl-9 h-9 bg-white" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
            </div>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="h-9 bg-white">
                  <Filter className="w-4 h-4 mr-2" />
                  {statusFilter === 'all' ? '全部状态' : statusFilter}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => setStatusFilter('all')}>全部状态</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setStatusFilter('running')}>运行中</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setStatusFilter('completed')}>已完成</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setStatusFilter('failed')}>失败</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            {/* New Buttons */}
            {activeTab === 'mr' && (
              <Button className="bg-primary hover:bg-primary/90 h-9 shadow-sm" onClick={() => toast.info("扫描MR")}>
                <GitPullRequest className="w-4 h-4 mr-2" /> 新 MR 扫描
              </Button>
            )}
            {activeTab === 'agent' && (
              <Button className="bg-primary hover:bg-primary/90 h-9 shadow-sm" onClick={() => setShowAgentCreateDialog(true)}>
                <Bot className="w-4 h-4 mr-2" /> 新 Agent 审计
              </Button>
            )}
            {activeTab === 'regular' && (
              <Button className="bg-primary hover:bg-primary/90 h-9 shadow-sm" onClick={() => setShowCreateDialog(true)}>
                <Plus className="w-4 h-4 mr-2" /> 新快速扫描
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* --- CONTENT --- */}
      <div className="space-y-4 relative z-10">

        {/* MR Reviews Tab */}
        {activeTab === 'mr' && (
          <div className="cloud-card p-0 overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50/40 hover:bg-slate-50/50">
                  <TableHead className="font-semibold text-slate-900 w-[240px]">MR Info</TableHead>
                  <TableHead className="font-semibold text-slate-900">Project</TableHead>
                  <TableHead className="font-semibold text-slate-900">Lang</TableHead>
                  <TableHead className="font-semibold text-slate-900">Risk</TableHead>
                  <TableHead className="font-semibold text-slate-900">Status</TableHead>
                  <TableHead className="font-semibold text-slate-900">Updated</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {mrLoading ? (
                  <TableRow><TableCell colSpan={7} className="text-center py-8">Loading...</TableCell></TableRow>
                ) : filteredMr.length === 0 ? (
                  <TableRow><TableCell colSpan={7} className="text-center py-8 text-slate-500">暂无 MR 任务</TableCell></TableRow>
                ) : (
                  filteredMr.map(mr => (
                    <TableRow key={mr.id} className="hover:bg-slate-50/50">
                      <TableCell>
                        <div className="flex flex-col">
                          <Link to={`/merge-requests/${mr.id}`} className="text-blue-600 font-bold hover:underline">!{mr.iid} {mr.title}</Link>
                          <span className="text-xs text-slate-500">{mr.source_branch} → {mr.target_branch}</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-slate-700 font-medium">{mr.project}</TableCell>
                      <TableCell>{getLanguageIcon(mr.language)}</TableCell>
                      <TableCell>{getMrRiskBadge(mr.risk_score)}</TableCell>
                      <TableCell>
                        <div className="flex flex-col gap-1">
                          {getStatusBadge(mr.status)}
                          {mr.audit_status === 'processing' && <span className="text-[10px] text-sky-500 animate-pulse">AI 正在审计...</span>}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-slate-500 font-mono">{formatDate(mr.updated_at)}</TableCell>
                      <TableCell className="text-right">
                        <Link to={`/merge-requests/${mr.id}`}><Button size="sm" variant="ghost">Details</Button></Link>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        )}

        {/* Agent Tasks Tab */}
        {activeTab === 'agent' && (
          <div className="grid gap-4">
            {filteredAgent.length > 0 ? filteredAgent.map(task => (
              <div key={task.id} className="cloud-card p-6 flex flex-col md:flex-row gap-6 hover:shadow-md transition-shadow">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-2">
                    <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center text-primary"><Bot className="w-5 h-5" /></div>
                    <div>
                      <h3 className="font-bold text-lg text-slate-800">{task.name || 'Agent Audit'}</h3>
                      <div className="text-xs text-slate-500 flex gap-2">
                        <span>{formatDate(task.created_at)}</span>
                        <span>•</span>
                        <span>{task.task_type}</span>
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-4 gap-4 mt-4">
                    <div className="bg-slate-50 p-2 rounded text-center"><div className="font-bold text-slate-700">{task.total_files}</div><div className="text-[10px] uppercase text-slate-400">Files</div></div>
                    <div className="bg-slate-50 p-2 rounded text-center"><div className="font-bold text-amber-500">{task.findings_count}</div><div className="text-[10px] uppercase text-slate-400">Issues</div></div>
                    <div className="bg-slate-50 p-2 rounded text-center"><div className="font-bold text-primary">{task.security_score?.toFixed(1) || '-'}</div><div className="text-[10px] uppercase text-slate-400">Score</div></div>
                    <div className="bg-slate-50 p-2 rounded text-center"><div className="font-bold text-sky-500">{task.tool_calls_count || 0}</div><div className="text-[10px] uppercase text-slate-400">Tools</div></div>
                  </div>
                </div>
                <div className="w-full md:w-48 flex flex-col justify-center items-end gap-2 border-l border-slate-100 pl-6">
                  {getStatusBadge(task.status)}
                  {task.status === 'running' && <Progress value={task.progress_percentage || 0} className="w-full h-2 mt-2" />}
                  <div className="flex gap-2 mt-2">
                    <Link to={`/agent-audit/${task.id}`}><Button size="sm" variant="outline">详情</Button></Link>
                    {(task.status === 'running' || task.status === 'pending') && (
                      <Button size="sm" variant="ghost" className="text-rose-500 hover:text-rose-600 hover:bg-rose-50" onClick={() => handleCancelAgentTask(task.id)}>取消</Button>
                    )}
                  </div>
                </div>
              </div>
            )) : (<div className="cloud-card p-12 text-center text-slate-500">暂无 Agent 任务</div>)}
          </div>
        )}

        {/* Regular Tasks Tab */}
        {activeTab === 'regular' && (
          <div className="grid gap-4">
            {filteredRegular.length > 0 ? filteredRegular.map(task => (
              <div key={task.id} className="cloud-card p-6 flex flex-col md:flex-row gap-6 hover:shadow-md transition-shadow">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-2">
                    <div className="w-10 h-10 rounded-lg bg-sky-50 flex items-center justify-center text-sky-500"><Zap className="w-5 h-5" /></div>
                    <div>
                      <h3 className="font-bold text-lg text-slate-800">{task.project?.name || 'Scan Task'}</h3>
                      <div className="text-xs text-slate-500 flex gap-2">
                        <span>{formatDate(task.created_at)}</span>
                        <span>•</span>
                        <span>{task.task_type}</span>
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-4 gap-4 mt-4">
                    <div className="bg-slate-50 p-2 rounded text-center"><div className="font-bold text-slate-700">{task.total_files}</div><div className="text-[10px] uppercase text-slate-400">Files</div></div>
                    <div className="bg-slate-50 p-2 rounded text-center"><div className="font-bold text-slate-700">{task.total_lines?.toLocaleString()}</div><div className="text-[10px] uppercase text-slate-400">Lines</div></div>
                    <div className="bg-slate-50 p-2 rounded text-center"><div className="font-bold text-amber-500">{task.issues_count}</div><div className="text-[10px] uppercase text-slate-400">Issues</div></div>
                    <div className="bg-slate-50 p-2 rounded text-center"><div className="font-bold text-primary">{task.quality_score?.toFixed(1) || '-'}</div><div className="text-[10px] uppercase text-slate-400">Quality</div></div>
                  </div>
                </div>
                <div className="w-full md:w-48 flex flex-col justify-center items-end gap-2 border-l border-slate-100 pl-6">
                  {getStatusBadge(task.status)}
                  {task.status === 'running' && <Progress value={calculateTaskProgress(task)} className="w-full h-2 mt-2" />}
                  <div className="flex gap-2 mt-2">
                    <Link to={`/tasks/${task.id}`}><Button size="sm" variant="outline">详情</Button></Link>
                    {(task.status === 'running' || task.status === 'pending') && (
                      <Button size="sm" variant="ghost" className="text-rose-500 hover:text-rose-600 hover:bg-rose-50" onClick={() => handleCancelTask(task.id)}>取消</Button>
                    )}
                  </div>
                </div>
              </div>
            )) : (<div className="cloud-card p-12 text-center text-slate-500">暂无扫描任务</div>)}
          </div>
        )}
      </div>

      <CreateTaskDialog
        open={showCreateDialog}
        onOpenChange={setShowCreateDialog}
        onSuccess={loadRegularTasks}
      />

      <CreateAgentTaskDialog
        open={showAgentCreateDialog}
        onOpenChange={setShowAgentCreateDialog}
      />
    </div>
  );
}
