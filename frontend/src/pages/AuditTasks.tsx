/**
 * Audit Tasks Management Page
 * Updated:
 * - Unified list view for all audit types (MR, Agent, Regular)
 * - Consistent columns with Linear ID (1, 2, 3...)
 * - MR Info first for MR tab.
 * - Strict filtering: Agent tab excludes MR related tasks.
 * - Consistent Details: MR details jump to Agent Audit view.
 * - Universal Project Links.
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
  GitMerge,
  Eye,
  ExternalLink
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
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

import { api } from "@/shared/config/database";
import { getAgentTasks, cancelAgentTask, type AgentTask } from "@/shared/api/agentTasks";
import type { AuditTask } from "@/shared/types";
import CreateTaskDialog from "@/components/audit/CreateTaskDialog";
import CreateAgentTaskDialog from "@/components/agent/CreateAgentTaskDialog";
import { AuditReportModal } from "@/components/common/AuditReportModal";

type TaskTab = "mr" | "agent" | "regular";

interface UnifiedTask {
  id: string; // Backend ID for actions
  type: TaskTab;
  project: string;
  projectId?: string;
  mrInfo?: {
    iid: string;
    title: string;
    sourceBranch: string;
    targetBranch: string;
    sourceBranch: string;
    targetBranch: string;
    url: string;
    webUrl?: string; // External Link
  };
  score: number | null;
  time: string;
  status: string;
  detailUrl: string;
  rawStatus: string;
  progress?: number;
  agentTaskId?: string;
}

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
  const [showReportModal, setShowReportModal] = useState(false);
  const [selectedReportTask, setSelectedReportTask] = useState<{ id: string, name: string } | null>(null);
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

  const getStatusBadge = (status: string, progress?: number) => {
    switch (status) {
      case 'completed': case 'approved': case 'merged': return <Badge className="bg-emerald-50 text-emerald-600 border-emerald-100 hover:bg-emerald-100">完成</Badge>;
      case 'running': case 'processing': return (
        <div className="flex flex-col gap-1 w-24">
          <Badge className="bg-sky-50 text-sky-600 border-sky-100 hover:bg-sky-100 animate-pulse justify-center">运行中</Badge>
          {progress !== undefined && <Progress value={progress} className="h-1 bg-sky-100" />}
        </div>
      );
      case 'failed': case 'rejected': case 'closed': return <Badge className="bg-rose-50 text-rose-600 border-rose-100 hover:bg-rose-100">失败/拒绝</Badge>;
      case 'cancelled': return <Badge variant="outline" className="text-slate-500 border-slate-200">已取消</Badge>;
      default: return <Badge variant="outline" className="text-slate-500 border-slate-200">等待中</Badge>;
    }
  };

  const getScoreBadge = (score: number | null) => {
    if (score === null || score === undefined) return <span className="text-slate-400">-</span>;
    let colorClass = "bg-slate-100 text-slate-600";
    if (score >= 80) colorClass = "bg-emerald-100 text-emerald-600";
    else if (score >= 60) colorClass = "bg-amber-100 text-amber-600";
    else colorClass = "bg-rose-100 text-rose-600";
    return <span className={`px-2 py-1 rounded font-bold text-sm ${colorClass}`}>{score.toFixed(1)}</span>;
  };

  const getMrRiskBadge = (score: number) => {
    const s = score || 0;
    let colorClass = "bg-slate-100 text-slate-600";
    if (s >= 7) colorClass = "bg-rose-100 text-rose-600";
    else if (s >= 4) colorClass = "bg-amber-100 text-amber-600";
    else colorClass = "bg-emerald-100 text-emerald-600";
    return <span className={`px-2 py-1 rounded font-bold text-sm ${colorClass}`}>{s.toFixed(1)}</span>;
  };

  // --- Normalization ---
  // 1. Regular
  const normalizeRegularTask = (t: AuditTask): UnifiedTask => ({
    id: t.id,
    type: 'regular',
    project: t.project?.name || '未知项目',
    projectId: t.project?.id,
    score: t.quality_score || null,
    // Note: Quality Score 0-100.
    time: t.created_at,
    status: t.status,
    rawStatus: t.status,
    detailUrl: `/tasks/${t.id}`,
    progress: t.status === 'running' ? calculateTaskProgress(t) : undefined,
    agentTaskId: t.id // Regular task ID is the audit ID
  });

  // 2. Agent
  const normalizeAgentTask = (t: AgentTask): UnifiedTask => ({
    id: t.id,
    type: 'agent',
    project: t.name || 'Agent Audit',
    // Note: AgentTask might not have projectId directly if not linked. 
    // We try to find it if available, or leave it. 
    // Usually Agent Tasks are Project-bound? No, they can be ad-hoc.
    // But if we have it we use it. Looking at API, AgentTask might have project_id.
    projectId: (t as any).project_id,
    score: t.security_score || null,
    time: t.created_at,
    status: t.status,
    rawStatus: t.status,
    detailUrl: `/agent-audit/${t.id}`,
    progress: t.status === 'running' ? t.progress_percentage : undefined,
    agentTaskId: t.id // Agent task ID is itself
  });

  // 3. MR - Updated to match Agent Task "exactly"
  const normalizeMrTask = (mr: any): UnifiedTask => ({
    id: mr.id,
    type: 'mr',
    project: mr.project,
    projectId: mr.project_id,
    mrInfo: {
      iid: mr.iid,
      title: mr.title,
      sourceBranch: mr.source_branch,
      targetBranch: mr.target_branch,
      url: `/merge-requests/${mr.id}`,
      webUrl: mr.web_url,
    },
    // Use security_score (0-100) if available, otherwise fallback or null.
    // User wants "Exactly" like Agent, so we prefer the Agent Score.
    score: mr.security_score !== undefined ? mr.security_score : null,
    time: mr.updated_at,
    // Use agent_status if available for better resolution (progress etc)
    status: mr.agent_status || (
      mr.audit_status === 'processing' ? 'running' : (
        mr.audit_status === 'completed' ? 'completed' :
          (mr.audit_status === 'failed' ? 'failed' : mr.status)
      )
    ),
    rawStatus: mr.agent_status || mr.audit_status || mr.status,
    detailUrl: mr.latest_task_id ? `/agent-audit/${mr.latest_task_id}` : `/merge-requests/${mr.id}`,
    // Use agent progress
    progress: mr.progress_percentage,
    agentTaskId: mr.latest_task_id // Use the linked Agent Task ID for reports
  });


  // --- Filtering ---
  const filteredRegular = regularTasks.filter(t => {
    const matchS = (t.project?.name || '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchSt = statusFilter === 'all' || t.status === statusFilter;
    return matchS && matchSt;
  }).map(normalizeRegularTask);

  const filteredAgent = agentTasks.filter(t => {
    const isMrRelated = (
      t.task_type === 'mr_review' ||
      (t.name || '').startsWith('Merge Request') ||
      (t.name || '').startsWith('MR #') ||
      (t.name || '').includes('MR!')
    );
    if (isMrRelated) return false;

    const matchS = (t.name || '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchSt = statusFilter === 'all' || t.status === statusFilter;
    return matchS && matchSt;
  }).map(normalizeAgentTask);

  const filteredMr = mrReviews.filter(t => {
    const matchS = (t.title || '').toLowerCase().includes(searchTerm.toLowerCase()) || (t.project || '').toLowerCase().includes(searchTerm.toLowerCase());
    // Filter on agent status if available, else MR status
    const effectiveStatus = t.agent_status || t.audit_status;

    if (statusFilter === 'running' && (effectiveStatus === 'running' || effectiveStatus === 'processing')) return true;
    if (statusFilter === 'completed' && (effectiveStatus === 'completed' || effectiveStatus === 'merged')) return true;
    if (statusFilter === 'failed' && (effectiveStatus === 'failed' || effectiveStatus === 'rejected')) return true;
    if (statusFilter === 'all') return true;
    return false;
  }).map(normalizeMrTask);

  // Get current list based on tab
  const getCurrentList = (): UnifiedTask[] => {
    if (activeTab === 'mr') return filteredMr;
    if (activeTab === 'agent') return filteredAgent;
    return filteredRegular;
  };
  const currentList = getCurrentList();
  const currentLoading = activeTab === 'mr' ? mrLoading : (activeTab === 'agent' ? agentLoading : regularLoading);


  // --- Stats ---
  // We use current filtered stats for the top cards to be context-aware, or distinct totals if preferred.
  // Let's use totals of the *Filtered* lists per tab to be accurate to "what's available in this view".
  // Actually, standard is usually "System Status". Let's stick to per-tab totals.
  const getCurrentStats = () => {
    if (activeTab === 'regular') return {
      total: filteredRegular.length,
      completed: filteredRegular.filter(t => t.status === 'completed').length,
      running: filteredRegular.filter(t => t.status === 'running').length,
      failed: filteredRegular.filter(t => t.status === 'failed').length,
    };
    if (activeTab === 'agent') return {
      total: filteredAgent.length,
      completed: filteredAgent.filter(t => t.status === 'completed').length,
      running: filteredAgent.filter(t => t.status === 'running').length,
      failed: filteredAgent.filter(t => t.status === 'failed').length,
    };
    // MR Stats consistent with Agent logic
    return {
      total: filteredMr.length,
      completed: filteredMr.filter(t => t.status === 'completed').length,
      running: filteredMr.filter(t => t.status === 'running').length,
      failed: filteredMr.filter(t => t.status === 'failed').length,
    };
  };
  const stats = getCurrentStats();

  return (
    <div className="space-y-6 p-6 min-h-screen font-sans relative">
      <TooltipProvider>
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
                <p className="text-xs font-semibold text-slate-500 uppercase">失败</p>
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

        {/* --- CONTENT: Unified Table --- */}
        <div className="space-y-4 relative z-10">
          <div className="cloud-card p-0 overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50/40 hover:bg-slate-50/50">
                  <TableHead className="font-semibold text-slate-900 w-[60px] pl-4">#</TableHead>
                  {/* Conditional Column Ordering */}
                  {activeTab === 'mr' ? (
                    <>
                      <TableHead className="font-semibold text-slate-900 w-[240px]">MR 信息</TableHead>
                      <TableHead className="font-semibold text-slate-900">项目</TableHead>
                    </>
                  ) : (
                    <>
                      <TableHead className="font-semibold text-slate-900">项目</TableHead>
                    </>
                  )}

                  <TableHead className="font-semibold text-slate-900 text-center w-[100px]">评分</TableHead>
                  <TableHead className="font-semibold text-slate-900 w-[180px]">时间</TableHead>
                  <TableHead className="font-semibold text-slate-900 w-[120px]">状态</TableHead>
                  <TableHead className="text-right w-[100px] pr-4">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {currentLoading ? (
                  <TableRow><TableCell colSpan={7} className="text-center py-8">Loading...</TableCell></TableRow>
                ) : currentList.length === 0 ? (
                  <TableRow><TableCell colSpan={7} className="text-center py-8 text-slate-500">暂无任务数据</TableCell></TableRow>
                ) : (
                  currentList.map((task, index) => (
                    <TableRow key={task.id} className="hover:bg-slate-50/50">
                      <TableCell className="font-mono text-sm text-slate-500 pl-4 w-[60px]">
                        {/* USER REQUEST: Linear ID from 1 */}
                        <span>{index + 1}</span>
                      </TableCell>

                      {activeTab === 'mr' ? (
                        <>
                          <TableCell className="w-[240px]">
                            {task.mrInfo ? (
                              <div className="flex flex-col">
                                {task.mrInfo.webUrl ? (
                                  <a href={task.mrInfo.webUrl} target="_blank" rel="noopener noreferrer" className="text-blue-600 font-bold hover:underline truncate flex items-center gap-1">
                                    !{task.mrInfo.iid} {task.mrInfo.title}
                                    <ExternalLink className="w-3 h-3 text-slate-400" />
                                  </a>
                                ) : (
                                  <Link to={task.mrInfo.url} className="text-blue-600 font-bold hover:underline truncate">
                                    !{task.mrInfo.iid} {task.mrInfo.title}
                                  </Link>
                                )}
                                <div className="flex items-center gap-2 text-xs text-slate-500 mt-1">
                                  <span className="bg-slate-100 px-1 rounded flex items-center gap-1"><GitMerge className="w-3 h-3" /> {task.mrInfo.sourceBranch}</span>
                                  <span className="text-slate-300">→</span>
                                  <span className="bg-slate-100 px-1 rounded">{task.mrInfo.targetBranch}</span>
                                </div>
                              </div>
                            ) : <span className="text-slate-400">-</span>}
                          </TableCell>
                          <TableCell>
                            {/* USER REQUEST: Universal Project Link */}
                            {task.projectId ? (
                              <Link to={`/projects/${task.projectId}`} className="font-bold text-slate-800 hover:text-primary transition-colors">
                                {task.project}
                              </Link>
                            ) : <span className="font-bold text-slate-800">{task.project}</span>}
                          </TableCell>
                        </>
                      ) : (
                        <>
                          <TableCell>
                            {/* USER REQUEST: Universal Project Link */}
                            {task.projectId ? (
                              <Link to={`/projects/${task.projectId}`} className="font-bold text-slate-800 hover:text-primary transition-colors">
                                {task.project}
                              </Link>
                            ) : <span className="font-bold text-slate-800">{task.project}</span>}
                            {/* Agent Name Subtitle if not MR info */}
                            {task.type === 'agent' && <div className="text-xs text-slate-400 mt-1">{task.project === 'Agent Audit' ? 'Full Scan' : ''}</div>}
                          </TableCell>
                        </>
                      )}

                      <TableCell className="text-center">
                        {getScoreBadge(task.score)}
                      </TableCell>

                      <TableCell>
                        <div className="flex flex-col text-sm text-slate-600">
                          <span className="font-mono">{formatDate(task.time)}</span>
                        </div>
                      </TableCell>

                      <TableCell>
                        {getStatusBadge(task.status, task.progress)}
                      </TableCell>

                      <TableCell className="text-right pr-4">
                        <div className="flex items-center justify-end gap-1">
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Link to={task.detailUrl}>
                                <Button size="icon" variant="ghost" className="h-8 w-8 text-slate-500 hover:text-primary hover:bg-primary/10">
                                  <Eye className="w-4 h-4" />
                                </Button>
                              </Link>
                            </TooltipTrigger>
                            <TooltipContent>查看详情</TooltipContent>
                          </Tooltip>

                          {/* View Report Button */}
                          {(task.status === 'completed' || task.status === 'merged') && (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-8 w-8 text-slate-500 hover:text-blue-600 hover:bg-blue-50"
                                  onClick={() => {
                                    setSelectedReportTask({ id: task.agentTaskId ?? task.id, name: task.project });
                                    setShowReportModal(true);
                                  }}
                                >
                                  <FileText className="w-4 h-4" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>查看报告</TooltipContent>
                            </Tooltip>
                          )}

                          {/* Cancel Button Conditional */}
                          {(task.rawStatus === 'running' || task.rawStatus === 'pending') && (
                            task.type !== 'mr' && (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    className="h-8 w-8 text-rose-400 hover:text-rose-600 hover:bg-rose-50"
                                    onClick={() => task.type === 'agent' ? handleCancelAgentTask(task.id) : handleCancelTask(task.id)}
                                  >
                                    <XCircle className="w-4 h-4" />
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent>取消任务</TooltipContent>
                              </Tooltip>
                            )
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      </TooltipProvider>

      <CreateTaskDialog
        open={showCreateDialog}
        onOpenChange={setShowCreateDialog}
        onSuccess={loadRegularTasks}
      />

      <CreateAgentTaskDialog
        open={showAgentCreateDialog}
        onOpenChange={setShowAgentCreateDialog}
      />

      <AuditReportModal
        open={showReportModal}
        onOpenChange={setShowReportModal}
        taskId={selectedReportTask?.id || null}
        taskName={selectedReportTask?.name}
      />
    </div>
  );
}
