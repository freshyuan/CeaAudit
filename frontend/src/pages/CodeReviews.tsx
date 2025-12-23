/**
 * Code Reviews (MR/PR) Page
 * Design consistent with Audit Rules page
 */

import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
    GitPullRequest,
    Bug,
    Zap,
    MoreHorizontal,
    Pencil,
    Search,
    Filter,
    CheckCircle2,
    Clock,
    AlertTriangle,
    Shield,
    Activity,
    GitMerge,
    AlertOctagon,
    Terminal
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export default function CodeReviews() {
    const [searchTerm, setSearchTerm] = useState("");
    const [reviews, setReviews] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetchReviews();
    }, []);

    const fetchReviews = async () => {
        try {
            setLoading(true);
            const res = await fetch('/api/v1/merge-requests/');
            const data = await res.json();
            setReviews(data);
        } catch (error) {
            console.error("Failed to fetch merge requests", error);
        } finally {
            setLoading(false);
        }
    };

    // Derived Stats
    const totalReviews = reviews.length;
    const highRiskCount = reviews.filter(r => (r.risk_score || 0) >= 7).length;
    const avgScore = totalReviews > 0
        ? (reviews.reduce((acc, r) => acc + (r.risk_score || 0), 0) / totalReviews).toFixed(1)
        : "0.0";
    const pendingCount = reviews.filter(r => r.audit_status !== 'completed').length;

    const getStatusBadge = (status: string) => {
        switch (status) {
            case 'merged':
            case 'approved':
                return <Badge className="bg-emerald-50 text-emerald-600 border-emerald-100 hover:bg-emerald-100 font-medium px-3 py-1 rounded-full">已合并/通过</Badge>;
            case 'closed':
            case 'rejected':
                return <Badge className="bg-rose-50 text-rose-600 border-rose-100 hover:bg-rose-100 font-medium px-3 py-1 rounded-full">已拒绝/关闭</Badge>;
            case 'opened':
            case 'pending':
                return <Badge className="bg-amber-50 text-amber-600 border-amber-100 hover:bg-amber-100 font-medium px-3 py-1 rounded-full">待审核</Badge>;
            default:
                return <Badge variant="outline" className="text-slate-500 border-slate-200">{status}</Badge>;
        }
    };

    const getAuditStatusBadge = (status: string) => {
        switch (status) {
            case 'completed':
                return <span className="text-emerald-600 flex items-center gap-1"><CheckCircle2 className="w-3 h-3" /> 审计完成</span>;
            case 'processing':
                return <span className="text-sky-600 flex items-center gap-1"><Zap className="w-3 h-3 animate-pulse" /> 正在审计</span>;
            case 'failed':
                return <span className="text-rose-600 flex items-center gap-1"><AlertTriangle className="w-3 h-3" /> 审计失败</span>;
            default:
                return <span className="text-slate-400 flex items-center gap-1"><Clock className="w-3 h-3" /> 等待开始</span>;
        }
    }

    const getLanguageIcon = (lang: string) => {
        const l = lang?.toLowerCase() || '';
        if (l.includes('java')) return <span className="flex items-center gap-2 font-medium text-slate-700">☕ Java</span>;
        if (l.includes('python')) return <span className="flex items-center gap-2 font-medium text-slate-700">🐍 Python</span>;
        if (l.includes('go')) return <span className="flex items-center gap-2 font-medium text-slate-700">🔵 Go</span>;
        if (l.includes('js') || l.includes('ts')) return <span className="flex items-center gap-2 font-medium text-slate-700">📜 TS/JS</span>;
        return <span>{lang || 'Unknown'}</span>;
    };

    const getRiskScoreBadge = (score: number) => {
        const s = score || 0;
        let colorClass = "bg-slate-100 text-slate-600";
        if (s >= 7) colorClass = "bg-rose-100 text-rose-600";
        else if (s >= 4) colorClass = "bg-amber-100 text-amber-600";
        else colorClass = "bg-emerald-100 text-emerald-600";

        return (
            <span className={`px-2 py-1 rounded font-bold text-sm ${colorClass}`}>
                {s.toFixed(1)}
            </span>
        );
    };

    const formatDate = (dateString: string) => {
        if (!dateString) return "-";
        return new Date(dateString).toLocaleString('zh-CN');
    };

    return (
        <div className="space-y-6 p-6 min-h-screen font-sans relative">

            {/* Stats Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 relative z-10">
                <div className="cloud-card p-4">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-xs font-semibold text-slate-500 uppercase">审查总数</p>
                            <p className="text-2xl font-bold text-slate-900 mt-1">{totalReviews}</p>
                        </div>
                        <div className="p-2 bg-blue-50 rounded-lg">
                            <GitMerge className="w-6 h-6 text-primary" />
                        </div>
                    </div>
                </div>

                <div className="cloud-card p-4">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-xs font-semibold text-slate-500 uppercase">高风险 MR</p>
                            <p className="text-2xl font-bold text-rose-600 mt-1">{highRiskCount}</p>
                        </div>
                        <div className="p-2 bg-rose-50 rounded-lg">
                            <AlertOctagon className="w-6 h-6 text-rose-500" />
                        </div>
                    </div>
                </div>

                <div className="cloud-card p-4">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-xs font-semibold text-slate-500 uppercase">平均风险分</p>
                            <p className="text-2xl font-bold text-slate-900 mt-1">{avgScore}</p>
                        </div>
                        <div className="p-2 bg-amber-50 rounded-lg">
                            <Activity className="w-6 h-6 text-amber-500" />
                        </div>
                    </div>
                </div>

                <div className="cloud-card p-4">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-xs font-semibold text-slate-500 uppercase">待审核</p>
                            <p className="text-2xl font-bold text-slate-900 mt-1">{pendingCount}</p>
                        </div>
                        <div className="p-2 bg-sky-50 rounded-lg">
                            <Clock className="w-6 h-6 text-sky-500" />
                        </div>
                    </div>
                </div>
            </div>

            {/* Action Bar / Middle Header */}
            <div className="cloud-card p-0 relative z-10">
                <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                    <div className="flex items-center gap-2">
                        <Terminal className="w-5 h-5 text-primary" />
                        <h3 className="font-bold text-slate-800">近期代码审查任务 (CI/CD 集成)</h3>
                    </div>
                    <div className="ml-auto flex items-center gap-2">
                        <div className="relative w-64 mr-2">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                            <Input
                                placeholder="搜索 MR, 项目..."
                                className="pl-9 h-9 bg-white"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                            />
                        </div>
                        <Button className="bg-primary hover:bg-primary/90 h-9 shadow-sm">
                            <GitPullRequest className="w-4 h-4 mr-2" />
                            扫描新请求
                        </Button>
                    </div>
                </div>
            </div>

            {/* List Table */}
            <div className="cloud-card p-0 relative z-10 overflow-hidden">
                <Table>
                    <TableHeader>
                        <TableRow className="bg-slate-50/30 hover:bg-slate-50/50">
                            <TableHead className="font-semibold text-slate-900">MR/Commit ID</TableHead>
                            <TableHead className="font-semibold text-slate-900">项目</TableHead>
                            <TableHead className="font-semibold text-slate-900">语言</TableHead>
                            <TableHead className="font-semibold text-slate-900">风险评分</TableHead>
                            <TableHead className="font-semibold text-slate-900">AI 审计状态</TableHead>
                            <TableHead className="font-semibold text-slate-900"> MR 状态</TableHead>
                            <TableHead className="font-semibold text-slate-900"> 更新时间</TableHead>
                            <TableHead className="font-semibold text-slate-900 text-right">操作</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {loading ? (
                            <TableRow>
                                <TableCell colSpan={8} className="text-center py-12 text-slate-500">
                                    <div className="flex flex-col items-center gap-2">
                                        <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
                                        <span>加载数据中...</span>
                                    </div>
                                </TableCell>
                            </TableRow>
                        ) : reviews.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={8} className="text-center py-16 text-slate-500">
                                    <div className="flex flex-col items-center justify-center">
                                        <div className="w-12 h-12 bg-slate-50 rounded-full flex items-center justify-center mb-3">
                                            <GitPullRequest className="w-6 h-6 text-slate-300" />
                                        </div>
                                        <p className="font-medium text-slate-600">暂无代码审查记录</p>
                                    </div>
                                </TableCell>
                            </TableRow>
                        ) : (
                            reviews.map((review) => (
                                <TableRow key={review.id} className="hover:bg-slate-50/50">
                                    <TableCell className="font-medium">
                                        <Link to={`/merge-requests/${review.id}`} className="text-blue-600 hover:underline hover:text-blue-700 font-semibold group flex items-center gap-1">
                                            MR !{review.iid}
                                            <span className="text-slate-500 font-normal text-xs">{review.title}</span>
                                        </Link>
                                    </TableCell>
                                    <TableCell className="text-slate-600 text-sm">{review.project}</TableCell>
                                    <TableCell>{getLanguageIcon(review.language)}</TableCell>
                                    <TableCell>{getRiskScoreBadge(review.risk_score)}</TableCell>
                                    <TableCell>
                                        {getAuditStatusBadge(review.audit_status)}
                                    </TableCell>
                                    <TableCell>{getStatusBadge(review.status)}</TableCell>
                                    <TableCell className="text-xs text-slate-500 font-mono">{formatDate(review.updated_at)}</TableCell>
                                    <TableCell className="text-right">
                                        <div className="flex items-center justify-end gap-2">
                                            <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-400 hover:text-slate-700">
                                                <Pencil className="w-4 h-4" />
                                            </Button>
                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                    <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-400 hover:text-slate-700">
                                                        <MoreHorizontal className="w-4 h-4" />
                                                    </Button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent align="end">
                                                    <DropdownMenuItem>查看详情</DropdownMenuItem>
                                                    <DropdownMenuItem>重新扫描</DropdownMenuItem>
                                                    <DropdownMenuItem className="text-rose-600">删除</DropdownMenuItem>
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ))
                        )}
                    </TableBody>
                </Table>
            </div>
        </div>
    );
}
