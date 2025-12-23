/**
 * Dashboard Page
 * Corporate Blue Aesthetic
 * Refined Layout: Emphasizing System Key Info, Reducing Activity Feed
 */

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer
} from "recharts";
import {
  Activity, AlertTriangle, Clock, Code,
  FileText, TrendingUp,
  BarChart3, Target, ArrowUpRight, Calendar,
  GitPullRequest, Bot, Zap, CheckCircle2,
  Terminal, Shield, Database, MessageSquare,
  Server
} from "lucide-react";
import { api, dbMode, isDemoMode } from "@/shared/config/database";
import type { Project, AuditTask, ProjectStats } from "@/shared/types";
import { getRuleSets } from "@/shared/api/rules";
import { getPromptTemplates } from "@/shared/api/prompts";
import { Link } from "react-router-dom";
import { toast } from "sonner";

interface MergeRequest {
  id: string;
  iid: number;
  title: string;
  project: string;
  risk_score: number;
  status: string;
  audit_status: string;
  updated_at: string;
}

// Unified Task Item for Display
interface AuditActivity {
  id: string;
  type: 'mr' | 'agent' | 'regular';
  title: string;
  project: string;
  status: string;
  date: string;
  score?: number;
  icon: any;
  iconColor: string;
  bgHelper: string;
}

export default function Dashboard() {
  const [stats, setStats] = useState<ProjectStats | null>(null);
  const [recentActivities, setRecentActivities] = useState<AuditActivity[]>([]);
  const [recentProjects, setRecentProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [qualityTrendData, setQualityTrendData] = useState<Array<{ date: string; score: number }>>([]);
  const [issueTypeData, setIssueTypeData] = useState<Array<{ name: string; value: number; color: string }>>([]);
  const [assetStats, setAssetStats] = useState({
    rules: { total: 0, enabled: 0 },
    prompts: { total: 0, active: 0 }
  });

  useEffect(() => {
    loadDashboardData();
  }, []);

  const loadDashboardData = async () => {
    try {
      setLoading(true);

      const results = await Promise.allSettled([
        api.getProjectStats(),
        api.getAuditTasks(),
        fetch('/api/v1/merge-requests/?limit=10').then(res => res.json()),
        api.getProjects(),
        getRuleSets(),
        getPromptTemplates()
      ]);

      // 1. Stats
      if (results[0].status === 'fulfilled') setStats(results[0].value);

      // 2. Tasks (Agent & Regular)
      const auditTasksPromise = api.getAuditTasks();
      const agentTasksPromise = api.getAgentTasks();

      const [auditTasksRes, agentTasksRes] = await Promise.allSettled([auditTasksPromise, agentTasksPromise]);
      let tasks: AuditTask[] = [];

      // Regular Tasks
      if (auditTasksRes.status === 'fulfilled') {
        tasks = [...tasks, ...auditTasksRes.value];
      }

      // Agent Tasks (Manual Mapping)
      if (agentTasksRes.status === 'fulfilled' && Array.isArray(agentTasksRes.value)) {
        const agentTasks = agentTasksRes.value.map((t: any) => ({
          id: t.id,
          project_id: t.project_id,
          task_type: 'agent', // Mark as agent
          status: t.status,
          created_at: t.created_at,
          completed_at: t.completed_at,
          quality_score: t.security_score || 0, // Map security to quality for display
          security_score: t.security_score,
          issues_count: t.findings_count || 0,
          project: t.project,
          name: t.name,
          total_files: t.total_files || 0,
          scanned_files: t.analyzed_files || 0,
          total_lines: 0,
          created_by: t.created_by,
          exclude_patterns: t.exclude_patterns || [],
          scan_config: JSON.stringify(t.audit_scope || {})
        } as unknown as AuditTask));
        tasks = [...tasks, ...agentTasks];
      }

      // Sort all tasks by date
      tasks.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

      // 3. MRs
      let mrs: MergeRequest[] = [];
      if (results[2].status === 'fulfilled') mrs = Array.isArray(results[2].value) ? results[2].value : [];

      // 4. Projects
      if (results[3].status === 'fulfilled') setRecentProjects(Array.isArray(results[3].value) ? results[3].value.slice(0, 6) : []);

      // 5. Assets (Rules & Prompts)
      const rStats = { total: 0, enabled: 0 };
      if (results[4].status === 'fulfilled') {
        const rules = results[4].value.items || [];
        rStats.total = rules.reduce((acc: number, r: any) => acc + r.rules_count, 0);
        rStats.enabled = rules.reduce((acc: number, r: any) => acc + r.enabled_rules_count, 0);
      }
      const pStats = { total: 0, active: 0 };
      if (results[5].status === 'fulfilled') {
        const prompts = results[5].value.items || [];
        pStats.total = prompts.length;
        pStats.active = prompts.filter((p: any) => p.is_active).length;
      }
      setAssetStats({ rules: rStats, prompts: pStats });


      // Consolidate Activities
      const activities: AuditActivity[] = [];

      tasks.forEach(task => {
        activities.push({
          id: task.id,
          type: (task as any).task_type === 'regular' || task.task_type === 'repository' ? 'regular' : 'agent',
          title: (task as any).task_type === 'repository' ? '代码扫描' : ((task as any).name || 'Agent 审计'),
          project: task.project?.name || 'Unknown Project',
          status: task.status,
          date: task.created_at,
          score: (task as any).task_type === 'repository' ? task.quality_score : (task as any).security_score,
          icon: (task as any).task_type === 'repository' ? Zap : Bot,
          iconColor: (task as any).task_type === 'repository' ? 'text-sky-500' : 'text-primary',
          bgHelper: (task as any).task_type === 'repository' ? 'bg-sky-50' : 'bg-blue-50'
        });
      });

      mrs.forEach(mr => {
        activities.push({
          id: mr.id,
          type: 'mr',
          title: `MR !${mr.iid} ${mr.title}`,
          project: mr.project,
          status: mr.audit_status === 'completed' ? 'completed' : mr.audit_status === 'processing' ? 'running' : 'pending',
          date: mr.updated_at,
          score: mr.risk_score,
          icon: GitPullRequest,
          iconColor: 'text-violet-500',
          bgHelper: 'bg-violet-50'
        });
      });

      // Sort by Date Desc & Take Top 5 for Dashboard
      activities.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      setRecentActivities(activities.slice(0, 5));

      // Chart Data: Trend & Issues
      if (tasks.length > 0) {
        // Trend
        const tasksByDate = tasks
          .filter(t => t.completed_at && (t.quality_score > 0 || (t as any).security_score > 0))
          .sort((a, b) => new Date(a.completed_at!).getTime() - new Date(b.completed_at!).getTime())
          .slice(-10);

        setQualityTrendData(tasksByDate.map((task) => ({
          date: new Date(task.completed_at!).toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' }),
          score: task.quality_score || (task as any).security_score || 0
        })));

        // Issues
        // Get issues from the latest task (Agent or Regular)
        const latestTask = tasks[0];
        if (latestTask) {
          try {
            let issues = [];

            // Check if it's an Agent Task
            if ((latestTask as any).task_type === 'agent' || (latestTask as any).name) {
              // It's an Agent Task
              issues = await api.getAgentFindings(latestTask.id);
            } else {
              // It's a Regular Task
              issues = await api.getAuditIssues(latestTask.id);
            }

            const typeCount: Record<string, number> = {};
            const typeMap: Record<string, { name: string; color: string }> = {
              security: { name: '安全', color: '#f43f5e' },
              bug: { name: 'Bug', color: '#f97316' },
              performance: { name: '性能', color: '#eab308' },
              style: { name: '规范', color: '#3b82f6' },
              maintainability: { name: '维护', color: '#8b5cf6' },
              // Findings mappings
              sql_injection: { name: 'SQL注入', color: '#ef4444' },
              xss: { name: 'XSS', color: '#f97316' },
              command_injection: { name: '命令注入', color: '#dc2626' },
              path_traversal: { name: '路径遍历', color: '#ea580c' },
              ssrf: { name: 'SSRF', color: '#d97706' },
              hardcoded_secret: { name: '硬编码密钥', color: '#ca8a04' },
              deserialization: { name: '反序列化', color: '#7c3aed' },
              // C/C++ Specific
              buffer_overflow: { name: '缓冲区溢出', color: '#b91c1c' }, // Dark Red
              integer_overflow: { name: '整数溢出', color: '#c2410c' }, // Orange-Red
              memory_corruption: { name: '内存破坏', color: '#991b1b' }, // Darker Red
              format_string: { name: '格式化字符串', color: '#a855f7' }, // Purple
              use_after_free: { name: '释放后使用', color: '#be123c' }, // Rose
              other: { name: '其他', color: '#64748b' }
            };

            issues.forEach((i: any) => {
              const type = i.issue_type || i.vulnerability_type || 'other';
              typeCount[type] = (typeCount[type] || 0) + 1;
            });

            const iData = Object.entries(typeCount).map(([type, count]) => ({
              name: typeMap[type]?.name || type,
              value: count,
              color: typeMap[type]?.color || '#6b7280'
            }));
            iData.sort((a, b) => b.value - a.value);
            setIssueTypeData(iData);
          } catch (e) {
            console.error("Failed to load issues distribution", e);
          }
        }
      }

    } catch (error) {
      console.error('Dashboard data load failed', error);
      toast.error("数据加载失败");
    } finally {
      setLoading(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'completed': case 'approved': case 'merged': return <Badge className="bg-emerald-50 text-emerald-600 border-emerald-100 hover:bg-emerald-100">完成</Badge>;
      case 'running': case 'processing': return <Badge className="bg-sky-50 text-sky-600 border-sky-100 hover:bg-sky-100 animate-pulse">进行中</Badge>;
      case 'failed': case 'rejected': case 'closed': return <Badge className="bg-rose-50 text-rose-600 border-rose-100 hover:bg-rose-100">失败</Badge>;
      default: return <Badge variant="outline" className="text-slate-500 border-slate-200">待处理</Badge>;
    }
  };

  const formatDate = (d: string) => {
    const date = new Date(d);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 60) return `${diffMins}分钟前`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours}小时前`;
    return date.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="loading-spinner border-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6 bg-slate-50/30 min-h-screen font-sans">

      {/* 1. KEY METRICS ROW */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="cloud-card p-5 border-l-4 border-l-sky-500">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">总审计任务</p>
              <p className="text-3xl font-bold text-slate-800 mt-1">{stats?.total_tasks || 0}</p>
            </div>
            <div className="bg-sky-50 p-2 rounded-lg text-sky-500"><Activity className="w-5 h-5" /></div>
          </div>
        </div>
        <div className="cloud-card p-5 border-l-4 border-l-emerald-500">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">平均质量分</p>
              <p className="text-3xl font-bold text-slate-800 mt-1">{stats?.avg_quality_score?.toFixed(1) || '0.0'}</p>
            </div>
            <div className="bg-emerald-50 p-2 rounded-lg text-emerald-500"><Target className="w-5 h-5" /></div>
          </div>
        </div>
        <div className="cloud-card p-5 border-l-4 border-l-amber-500">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">待修复问题</p>
              <p className="text-3xl font-bold text-slate-800 mt-1">{stats ? stats.total_issues - stats.resolved_issues : 0}</p>
            </div>
            <div className="bg-amber-50 p-2 rounded-lg text-amber-500"><AlertTriangle className="w-5 h-5" /></div>
          </div>
        </div>
        <div className="cloud-card p-5 border-l-4 border-l-violet-500">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">活跃项目</p>
              <p className="text-3xl font-bold text-slate-800 mt-1">{stats?.active_projects || 0}</p>
            </div>
            <div className="bg-violet-50 p-2 rounded-lg text-violet-500"><Code className="w-5 h-5" /></div>
          </div>
        </div>
      </div>

      {/* 2. ANALYTICS & ASSET OVERVIEW ROW */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* Charts Area (2/3) */}
        <div className="lg:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-4">

          {/* Quality Trend */}
          <div className="cloud-card p-4">
            <div className="flex items-center gap-2 mb-4">
              <TrendingUp className="w-5 h-5 text-emerald-500" />
              <h3 className="font-bold text-slate-800">质量趋势 (近10次)</h3>
            </div>
            <div className="h-[200px] w-full">
              {qualityTrendData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={qualityTrendData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="date" fontSize={10} axisLine={false} tickLine={false} tick={{ fill: '#94a3b8' }} />
                    <YAxis hide domain={[0, 100]} />
                    <Tooltip contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)' }} />
                    <Line type="monotone" dataKey="score" stroke="#10b981" strokeWidth={3} dot={false} activeDot={{ r: 4 }} />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-slate-400 text-sm bg-slate-50 rounded-lg">
                  <BarChart3 className="w-8 h-8 mb-2 opacity-50" />
                  暂无数据
                </div>
              )}
            </div>
          </div>

          {/* Issue Distribution */}
          <div className="cloud-card p-4">
            <div className="flex items-center gap-2 mb-4">
              <BarChart3 className="w-5 h-5 text-violet-500" />
              <h3 className="font-bold text-slate-800">问题分布 (最新)</h3>
            </div>
            <div className="h-[200px] w-full flex items-center justify-center">
              {issueTypeData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={issueTypeData}
                      cx="50%"
                      cy="50%"
                      innerRadius={40}
                      outerRadius={70}
                      paddingAngle={5}
                      dataKey="value"
                    >
                      {issueTypeData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)' }} />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-slate-400 text-sm bg-slate-50 rounded-lg w-full">
                  <BarChart3 className="w-8 h-8 mb-2 opacity-50" />
                  暂无问题数据
                </div>
              )}
            </div>
            {/* Legend for Pie */}
            <div className="flex justify-center gap-3 mt-[-10px]">
              {issueTypeData.slice(0, 3).map(d => (
                <div key={d.name} className="flex items-center text-[10px] text-slate-500">
                  <div className="w-2 h-2 rounded-full mr-1" style={{ backgroundColor: d.color }} />
                  {d.name}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* System Assets & Health (1/3) */}
        <div className="space-y-4">
          {/* Assets Stats */}
          <div className="cloud-card p-5">
            <div className="flex items-center gap-2 mb-4 pb-2 border-b border-slate-50">
              <Database className="w-5 h-5 text-blue-500" />
              <h3 className="font-bold text-slate-800">核心资产</h3>
            </div>
            <div className="space-y-4">
              <div>
                <div className="flex justify-between text-sm mb-1">
                  <span className="text-slate-500 flex items-center gap-2"><Shield className="w-3 h-3" /> 审计规则</span>
                  <span className="font-bold text-slate-700">{assetStats.rules.enabled} / {assetStats.rules.total}</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-1.5">
                  <div className="bg-blue-500 h-1.5 rounded-full" style={{ width: `${assetStats.rules.total ? (assetStats.rules.enabled / assetStats.rules.total) * 100 : 0}%` }}></div>
                </div>
              </div>
              <div>
                <div className="flex justify-between text-sm mb-1">
                  <span className="text-slate-500 flex items-center gap-2"><MessageSquare className="w-3 h-3" /> 提示词模板</span>
                  <span className="font-bold text-slate-700">{assetStats.prompts.active} / {assetStats.prompts.total}</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-1.5">
                  <div className="bg-emerald-500 h-1.5 rounded-full" style={{ width: `${assetStats.prompts.total ? (assetStats.prompts.active / assetStats.prompts.total) * 100 : 0}%` }}></div>
                </div>
              </div>
            </div>
          </div>

          {/* System Health */}
          <div className="cloud-card p-5">
            <div className="flex items-center gap-2 mb-4 pb-2 border-b border-slate-50">
              <Server className="w-5 h-5 text-indigo-500" />
              <h3 className="font-bold text-slate-800">系统状态</h3>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-slate-50 p-2 rounded text-center">
                <div className="text-xs text-slate-500 mb-1">API 服务</div>
                <Badge variant="outline" className="text-emerald-600 bg-emerald-50 border-emerald-100 text-[10px]">运行正常</Badge>
              </div>
              <div className="bg-slate-50 p-2 rounded text-center">
                <div className="text-xs text-slate-500 mb-1">数据库</div>
                <Badge variant="outline" className="text-blue-600 bg-blue-50 border-blue-100 text-[10px]">{dbMode === 'api' ? '后端' : '本地'}</Badge>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 3. LISTS ROW: PROJECTS & RECENT ACTIVITY */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        {/* Recent Projects (Context) */}
        <div className="cloud-card p-0">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-slate-500" />
              <h3 className="font-bold text-slate-800 text-sm">活跃项目</h3>
            </div>
            <Link to="/projects" className="text-xs text-blue-500 hover:underline">查看全部</Link>
          </div>
          <div className="p-4 grid grid-cols-2 gap-3">
            {recentProjects.length > 0 ? recentProjects.slice(0, 4).map(p => (
              <Link key={p.id} to={`/projects/${p.id}`} className="block p-3 rounded border border-slate-100 bg-white hover:border-primary/30 hover:shadow-sm transition-all">
                <div className="flex items-center justify-between mb-2">
                  <div className="font-bold text-slate-700 text-sm truncate">{p.name}</div>
                  <div className={`w-2 h-2 rounded-full ${p.is_active ? 'bg-emerald-500' : 'bg-slate-300'}`}></div>
                </div>
                <div className="text-[10px] text-slate-500 truncate">{p.description || '无描述'}</div>
              </Link>
            )) : <div className="col-span-2 text-center text-slate-400 py-4 text-sm">暂无项目</div>}
          </div>
        </div>

        {/* Recent Activities (Condensed) */}
        <div className="cloud-card p-0">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-slate-500" />
              <h3 className="font-bold text-slate-800 text-sm">最新动态 (Top 5)</h3>
            </div>
            <Link to="/audit-tasks" className="text-xs text-blue-500 hover:underline">工作台</Link>
          </div>
          <div className="divide-y divide-slate-50">
            {recentActivities.length > 0 ? recentActivities.map(act => (
              <div key={act.id + act.type} className="px-4 py-3 flex items-center gap-3 hover:bg-slate-50/50 transition-colors">
                <div className={`w-2 h-2 rounded-full shrink-0 ${act.status === 'completed' ? 'bg-emerald-500' : act.status === 'running' ? 'bg-sky-500' : 'bg-rose-500'}`}></div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-700 truncate">{act.title}</span>
                    <span className="text-[10px] text-slate-400 px-1 border rounded">{act.type === 'mr' ? 'MR' : act.type === 'agent' ? 'AI' : 'Scan'}</span>
                  </div>
                  <div className="text-[10px] text-slate-500 truncate">{act.project} • {formatDate(act.date)}</div>
                </div>
                {act.score && <div className="text-xs font-mono font-bold text-slate-600">{act.score.toFixed(1)}</div>}
              </div>
            )) : <div className="text-center text-slate-400 py-4 text-sm">无动态</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
