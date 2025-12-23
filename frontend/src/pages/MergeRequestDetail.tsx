import { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import {
    ArrowLeft,
    GitPullRequest,
    ShieldAlert,
    Clock,
    User,
    ExternalLink
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";

export default function MergeRequestDetail() {
    const { id } = useParams();
    const [mr, setMr] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        if (id) {
            fetchMR(id);
        }
    }, [id]);

    const fetchMR = async (mrId: string) => {
        try {
            setLoading(true);
            const res = await fetch(`/api/v1/merge-requests/${mrId}`);
            if (!res.ok) throw new Error("Failed to fetch MR details");
            const data = await res.json();
            setMr(data);
        } catch (err: any) {
            setError(err.message || "Failed to load MR");
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    if (loading) return <div className="p-8 text-center text-slate-500">加载中...</div>;
    if (error) return <div className="p-8 text-center text-rose-500">错误: {error}</div>;
    if (!mr) return <div className="p-8 text-center text-slate-500">未找到 MR 信息</div>;

    const getAuditStatusBadge = (status: string) => {
        switch (status) {
            case 'completed': return <Badge className="bg-emerald-50 text-emerald-600 border-emerald-100 hover:bg-emerald-100">审计完成</Badge>;
            case 'processing': return <Badge className="bg-sky-50 text-sky-600 border-sky-100 hover:bg-sky-100 animate-pulse">正在审计</Badge>;
            case 'failed': return <Badge className="bg-rose-50 text-rose-600 border-rose-100 hover:bg-rose-100">审计失败</Badge>;
            default: return <Badge variant="outline" className="text-slate-500">等待开始</Badge>;
        }
    };

    return (
        <div className="space-y-6 max-w-5xl mx-auto">
            <div className="flex items-center gap-4">
                <Link to="/code-reviews">
                    <Button variant="ghost" size="icon" className="h-8 w-8">
                        <ArrowLeft className="w-4 h-4" />
                    </Button>
                </Link>
                <div>
                    <h1 className="text-xl font-bold flex items-center gap-2">
                        {mr.web_url ? (
                            <a href={mr.web_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 hover:underline hover:text-blue-600 transition-colors">
                                MR !{mr.iid}: {mr.title}
                                <ExternalLink className="w-4 h-4 text-slate-400" />
                            </a>
                        ) : (
                            <span>MR !{mr.iid}: {mr.title}</span>
                        )}
                        {getAuditStatusBadge(mr.audit_status)}
                    </h1>
                    <div className="text-sm text-slate-500 flex items-center gap-3 mt-1">
                        <span className="flex items-center gap-1"><GitPullRequest className="w-3 h-3" /> {mr.project}</span>
                        <span>•</span>
                        <span className="flex items-center gap-1"><User className="w-3 h-3" /> {mr.author}</span>
                        <span>•</span>
                        <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {new Date(mr.updated_at).toLocaleString('zh-CN')}</span>
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {/* Stats Card */}
                <Card className="md:col-span-3 bg-gradient-to-r from-slate-50 to-white shadow-sm border-slate-200">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-slate-500">风险概览</CardTitle>
                    </CardHeader>
                    <CardContent className="flex items-center justify-between">
                        <div className="flex flex-col">
                            <span className="text-3xl font-bold text-slate-900">{(mr.risk_score || 0).toFixed(1)}</span>
                            <span className="text-xs text-slate-500">风险评分 (0-10)</span>
                        </div>
                        <Separator orientation="vertical" className="h-10 mx-4" />
                        <div className="flex gap-8 text-center flex-1">
                            <div>
                                <div className="text-xl font-bold text-rose-600">{mr.findings_stats?.critical || 0}</div>
                                <div className="text-xs text-slate-500 uppercase">Critical</div>
                            </div>
                            <div>
                                <div className="text-xl font-bold text-orange-600">{mr.findings_stats?.high || 0}</div>
                                <div className="text-xs text-slate-500 uppercase">High</div>
                            </div>
                            <div>
                                <div className="text-xl font-bold text-amber-500">{mr.findings_stats?.medium || 0}</div>
                                <div className="text-xs text-slate-500 uppercase">Medium</div>
                            </div>
                            <div>
                                <div className="text-xl font-bold text-blue-500">{mr.findings_stats?.low || 0}</div>
                                <div className="text-xs text-slate-500 uppercase">Low</div>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                {/* Branches Info */}
                <Card>
                    <CardHeader>
                        <CardTitle className="text-base flex items-center gap-2"><GitPullRequest className="w-4 h-4" /> 分支信息</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        <div>
                            <div className="text-xs text-slate-500 mb-1">源分支</div>
                            <code className="bg-slate-100 px-2 py-1 rounded text-sm block truncate" title={mr.source_branch}>{mr.source_branch}</code>
                        </div>
                        <div className="flex justify-center">
                            <ArrowLeft className="w-4 h-4 rotate-90 text-slate-300" />
                        </div>
                        <div>
                            <div className="text-xs text-slate-500 mb-1">目标分支</div>
                            <code className="bg-slate-100 px-2 py-1 rounded text-sm block truncate" title={mr.target_branch}>{mr.target_branch}</code>
                        </div>
                    </CardContent>
                </Card>

                {/* Audit Tasks */}
                <Card className="md:col-span-2">
                    <CardHeader>
                        <CardTitle className="text-base flex items-center gap-2"><ShieldAlert className="w-4 h-4" /> 审计任务详情</CardTitle>
                    </CardHeader>
                    <CardContent>
                        {mr.task_id ? (
                            <div className="flex items-center justify-between p-4 border rounded-lg bg-slate-50">
                                <div>
                                    <div className="font-medium text-slate-900">Task ID: {mr.task_id}</div>
                                    <div className="text-sm text-slate-500">点击查看完整的 Agent 审计日志和发现。</div>
                                </div>
                                <Link to={`/tasks/${mr.task_id}`}>
                                    <Button variant="outline" size="sm">查看任务报告</Button>
                                </Link>
                            </div>
                        ) : (
                            <div className="text-center py-8 text-slate-500">
                                尚无关连的审计任务
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
