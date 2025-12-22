/**
 * Code Reviews (MR/PR) Page
 * Replicates the design requested by the user
 */

import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
    GitPullRequest,
    Hash,
    Bug,
    Zap,
    MoreHorizontal,
    Pencil,
    Search,
    Filter,
    CheckCircle2,
    Clock,
    AlertTriangle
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

// Mock Data
const mockReviews = [
    {
        id: "341",
        project: "com/cea/project",
        language: "Java",
        riskScore: 7.5,
        findings: ["hash", "bug", "zap"],
        status: "rejected",
        statusText: "Rejected (High Risk)",
        updatedAt: "2h ago"
    },
    {
        id: "323",
        project: "com/cea/project",
        language: "Python",
        riskScore: 6.9,
        findings: [],
        status: "approved",
        statusText: "Approved (Auto-fixed)",
        updatedAt: "5h ago"
    },
    {
        id: "342",
        project: "com/cea/project",
        language: "Go",
        riskScore: 4.7,
        findings: [],
        status: "pending",
        statusText: "Pending Review",
        updatedAt: "1d ago"
    }
];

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
        // Simple mapping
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

    // Formatting Date
    const formatDate = (dateString: string) => {
        if (!dateString) return "-";
        return new Date(dateString).toLocaleString('zh-CN');
    };

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">代码审查 (MR/PR)</h1>
                <Button className="bg-primary hover:bg-primary/90">
                    <GitPullRequest className="w-4 h-4 mr-2" />
                    扫描新请求
                </Button>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="p-6 border-b border-slate-100 flex flex-col md:flex-row items-center justify-between gap-4">
                    <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                        近期代码审查任务 (CI/CD 集成)
                    </h2>
                    <div className="flex items-center gap-2 w-full md:w-auto">
                        <div className="relative flex-1 md:w-64">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                            <Input
                                placeholder="搜索 MR, 项目..."
                                className="pl-9 h-9"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                            />
                        </div>
                        <Button variant="outline" size="sm" className="h-9">
                            <Filter className="w-4 h-4 mr-2" />
                            筛选
                        </Button>
                    </div>
                </div>

                <Table>
                    <TableHeader>
                        <TableRow className="bg-slate-50/50 hover:bg-slate-50/50">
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
                                <TableCell colSpan={8} className="text-center py-8 text-slate-500">
                                    加载中...
                                </TableCell>
                            </TableRow>
                        ) : reviews.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={8} className="text-center py-8 text-slate-500">
                                    暂无代码审查记录
                                </TableCell>
                            </TableRow>
                        ) : (
                            reviews.map((review) => (
                                <TableRow key={review.id} className="hover:bg-slate-50/50">
                                    <TableCell className="font-medium">
                                        <Link to={`/merge-requests/${review.id}`} className="text-blue-600 hover:underline hover:text-blue-700 font-semibold">
                                            MR !{review.iid} <span className="text-slate-500 font-normal text-xs ml-1">{review.title}</span>
                                        </Link>
                                    </TableCell>
                                    <TableCell className="text-slate-600">{review.project}</TableCell>
                                    <TableCell>{getLanguageIcon(review.language)}</TableCell>
                                    <TableCell>{getRiskScoreBadge(review.risk_score)}</TableCell>
                                    <TableCell>
                                        {getAuditStatusBadge(review.audit_status)}
                                    </TableCell>
                                    <TableCell>{getStatusBadge(review.status)}</TableCell>
                                    <TableCell className="text-sm text-slate-500">{formatDate(review.updated_at)}</TableCell>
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
