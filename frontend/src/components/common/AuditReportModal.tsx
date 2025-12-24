import { useState, useEffect, useMemo, useRef } from "react";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

import {
    Loader2, Download, FileText, Copy, Check,
    XCircle, Shield, Info, AlertTriangle, Bug,
    LayoutDashboard, ChevronRight, X, ChevronDown
} from "lucide-react";
import { marked } from "marked";
import { getAgentReportContent, downloadAgentReport } from "@/shared/api/agentTasks";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface AuditReportModalProps {
    taskId: string | null;
    taskName?: string;
    open: boolean;
    onOpenChange: (open: boolean) => void;
}

// Data Structures
interface ParsedFinding {
    title: string;
    tokens: any[];
}

interface ParsedSection {
    id: string;
    title: string;
    type: 'info' | 'vuln' | 'summary'; // Added 'summary' for the dashboard
    severity: 'critical' | 'high' | 'medium' | 'low' | 'other';
    findings: ParsedFinding[];
    contentTokens: any[];
    // Extracted metadata for Summary Dashboard
    stats?: {
        score?: number;
        counts?: Record<string, number>;
        meta?: Record<string, string>;
    };
}

export function AuditReportModal({
    taskId,
    taskName,
    open,
    onOpenChange,
}: AuditReportModalProps) {
    const [content, setContent] = useState<string>("");
    const [loading, setLoading] = useState(false);
    const [downloading, setDownloading] = useState(false);
    const [copied, setCopied] = useState(false);
    const scrollViewportRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (open && taskId) {
            loadReport();
        } else {
            setContent("");
        }
    }, [open, taskId]);

    const loadReport = async () => {
        if (!taskId) return;
        setLoading(true);
        try {
            const text = await getAgentReportContent(taskId);
            setContent(text);
        } catch (error) {
            console.error("Failed to load report:", error);
            toast.error("无法加载审计报告");
            setContent("# 加载失败\n请稍后重试。");
        } finally {
            setLoading(false);
        }
    };

    const handleDownload = async () => {
        if (!taskId) return;
        setDownloading(true);
        try {
            await downloadAgentReport(taskId, "markdown");
            toast.success("报告已开始下载");
        } catch (error) {
            toast.error("下载失败");
        } finally {
            setDownloading(false);
        }
    };

    const handleCopy = () => {
        if (!content) return;
        navigator.clipboard.writeText(content);
        setCopied(true);
        toast.success("内容已复制");
        setTimeout(() => setCopied(false), 2000);
    };

    // --- Advanced Structured Parser ---
    const parsedSections = useMemo(() => {
        if (!content) return [];

        const tokens = marked.lexer(content);
        const sections: ParsedSection[] = [];

        let currentSection: ParsedSection | null = null;
        let currentFinding: ParsedFinding | null = null;

        const getSeverity = (title: string): ParsedSection['severity'] => {
            const t = title.toLowerCase();
            if (t.includes('critical') || t.includes('严重')) return 'critical';
            if (t.includes('high') || t.includes('高危')) return 'high';
            if (t.includes('medium') || t.includes('中危')) return 'medium';
            if (t.includes('low') || t.includes('低危')) return 'low';
            return 'other';
        };

        // Extract Stats from Table Tokens (Helper)
        const extractTableData = (token: any): Record<string, string> => {
            const data: Record<string, string> = {};
            if (token.type === 'table') {
                token.rows.forEach((row: any[]) => {
                    // Try to map Key (Col 0) -> Value (Col 1)
                    if (row.length >= 2) {
                        const key = row[0].text.replace(/\*\*/g, '').replace(/:/g, '').trim();
                        const val = row[1].text.trim();
                        data[key] = val;
                    }
                });
            }
            return data;
        };

        tokens.forEach((token: any) => {
            if (token.type === 'heading') {
                if (token.depth === 1) {
                    // Skip H1 (Page Title)
                } else if (token.depth === 2) {
                    // New Section
                    const title = token.text;
                    const sev = getSeverity(title);
                    let type: ParsedSection['type'] = 'info';

                    if (sev !== 'other') type = 'vuln';
                    if (title.includes('报告信息') || title.includes('执行摘要') || title.includes('审计指标')) type = 'summary';

                    currentSection = {
                        id: `sec-${sections.length}`,
                        title,
                        type,
                        severity: sev,
                        findings: [],
                        contentTokens: [],
                        stats: { meta: {}, counts: {} }
                    };
                    sections.push(currentSection);
                    currentFinding = null;
                } else if (token.depth === 3) {
                    if (currentSection && currentSection.type === 'vuln') {
                        currentFinding = { title: token.text, tokens: [] };
                        currentSection.findings.push(currentFinding);
                    } else if (currentSection) {
                        currentSection.contentTokens.push(token);
                    }
                } else {
                    if (currentFinding) currentFinding.tokens.push(token);
                    else if (currentSection) currentSection.contentTokens.push(token);
                }
            } else {
                if (currentFinding) {
                    currentFinding.tokens.push(token);
                } else if (currentSection) {
                    // Extract Metadata from Tables in Summary Sections
                    if (currentSection.type === 'summary' && token.type === 'table') {
                        const data = extractTableData(token);
                        currentSection.stats = { ...currentSection.stats, meta: { ...currentSection.stats?.meta, ...data } };
                        // Also keep the token for fallback rendering
                        currentSection.contentTokens.push(token);
                    } else if (currentSection.type === 'summary' && token.type === 'paragraph') {
                        // Try to extract Score
                        const text = token.text;
                        const scoreMatch = text.match(/安全评分[:：]\s*(\d+)/);
                        if (scoreMatch) {
                            currentSection.stats = { ...currentSection.stats, score: parseInt(scoreMatch[1]) };
                        }
                        currentSection.contentTokens.push(token);
                    } else {
                        currentSection.contentTokens.push(token);
                    }
                }
            }
        });

        return sections;
    }, [content]);

    // Consolidate Dashboard Data
    const dashboardData = useMemo(() => {
        const data = {
            score: 0,
            meta: {} as Record<string, string>,
            counts: { critical: 0, high: 0, medium: 0, low: 0, total: 0 }
        };

        parsedSections.forEach(s => {
            if (s.type === 'summary' && s.stats) {
                if (s.stats.score) data.score = s.stats.score;
                if (s.stats.meta) Object.assign(data.meta, s.stats.meta);
            }

            // Calculate counts from actual findings if available
            if (s.type === 'vuln') {
                if (s.severity === 'critical') data.counts.critical += s.findings.length;
                if (s.severity === 'high') data.counts.high += s.findings.length;
                if (s.severity === 'medium') data.counts.medium += s.findings.length;
                if (s.severity === 'low') data.counts.low += s.findings.length;
            }
        });
        data.counts.total = data.counts.critical + data.counts.high + data.counts.medium + data.counts.low;
        return data;
    }, [parsedSections]);

    const renderTokens = (tokens: any[]) => {
        if (!tokens || tokens.length === 0) return { __html: "" };
        // @ts-ignore
        const html = marked.parser(tokens);
        return { __html: html };
    };

    const getSeverityColor = (severity: string) => {
        switch (severity) {
            case 'critical': return "text-rose-600 bg-rose-50 border-rose-100";
            case 'high': return "text-orange-600 bg-orange-50 border-orange-100";
            case 'medium': return "text-amber-600 bg-amber-50 border-amber-100";
            case 'low': return "text-blue-600 bg-blue-50 border-blue-100";
            default: return "text-slate-600 bg-slate-50 border-slate-100";
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-[90vw] w-[1200px] p-0 overflow-hidden bg-slate-50 h-[90vh] flex flex-col shadow-2xl">
                {/* Header */}
                <DialogHeader className="px-6 py-4 border-b border-slate-200 bg-white flex-shrink-0 z-20 flex flex-row items-center justify-between space-y-0">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-primary/10 rounded-lg">
                            <Bug className="w-5 h-5 text-primary" />
                        </div>
                        <div>
                            <DialogTitle className="text-lg font-bold text-slate-900">审计报告</DialogTitle>
                            {taskName && <p className="text-sm text-slate-500">{taskName}</p>}
                        </div>
                    </div>
                    <div className="flex items-center gap-4">
                        {taskId && (
                            <div className="hidden md:flex flex-col items-end text-xs text-slate-500 font-mono">
                                <span>ID: {taskId.slice(0, 8)}</span>
                                <span>{dashboardData.meta['生成时间']?.split(' ')[0]}</span>
                            </div>
                        )}
                        <div className="h-8 w-[1px] bg-slate-200 mx-2 hidden md:block" />
                        <Button variant="ghost" size="icon" onClick={() => onOpenChange(false)}>
                            <X className="w-5 h-5" />
                        </Button>
                    </div>
                </DialogHeader>

                {/* Body Layout: Main Content Only (Sidebar Removed) */}
                <div className="flex flex-1 min-h-0 overflow-hidden bg-slate-50/50">
                    <div className="flex-1 overflow-y-auto" ref={scrollViewportRef}>
                        <div className="p-8 max-w-5xl mx-auto space-y-10 pb-20">

                            {/* 1. Dashboard Section */}
                            <div id="report-section-dashboard" className="space-y-4">
                                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                                    {/* Stats Cards */}
                                    {[
                                        { label: '严重漏洞', count: dashboardData.counts.critical, color: 'text-rose-600', icon: XCircle },
                                        { label: '高危漏洞', count: dashboardData.counts.high, color: 'text-orange-600', icon: AlertTriangle },
                                        { label: '中危漏洞', count: dashboardData.counts.medium, color: 'text-amber-600', icon: Shield },
                                        { label: '低危漏洞', count: dashboardData.counts.low, color: 'text-blue-600', icon: Info },
                                    ].map((stat, i) => (
                                        <div key={i} className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between group hover:border-blue-200 transition-colors">
                                            <div className="flex flex-col justify-center gap-1">
                                                <div className="text-xs font-medium text-slate-500">{stat.label}</div>
                                                <div className={cn("text-3xl font-bold leading-none", stat.color)}>{stat.count}</div>
                                            </div>
                                            <stat.icon className={cn("w-8 h-8 opacity-80 group-hover:opacity-100 transition-opacity", stat.color)} strokeWidth={1.5} />
                                        </div>
                                    ))}
                                </div>

                                {/* Meta Grid (Header Removed) */}
                                {Object.keys(dashboardData.meta).length > 0 && (
                                    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                                        <div className="grid grid-cols-2 md:grid-cols-4 divide-x divide-slate-100">
                                            {Object.entries(dashboardData.meta).slice(0, 4).map(([k, v], i) => (
                                                <div key={i} className="p-4 flex flex-col justify-center">
                                                    <div className="text-xs text-slate-400 mb-1">{k}</div>
                                                    <div className="text-sm font-medium text-slate-700 truncate" title={v}>{v}</div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* 2. Vulnerability Sections */}
                            {parsedSections.filter(s => s.type === 'vuln').map(section => (
                                <div key={section.id} id={`report-section-${section.id}`} className="space-y-4 scroll-mt-6">
                                    <div className="flex items-center gap-3">
                                        <h2 className="text-xl font-bold text-slate-900">{section.title}</h2>
                                        <Badge variant="outline" className={cn("border", getSeverityColor(section.severity))}>
                                            {section.findings.length} 个发现
                                        </Badge>
                                    </div>

                                    {section.contentTokens.length > 0 && (
                                        <div className="prose prose-sm text-slate-500 max-w-none mb-4" dangerouslySetInnerHTML={renderTokens(section.contentTokens)} />
                                    )}

                                    <div className="space-y-3">
                                        {section.findings.map((finding, idx) => (
                                            <CollapsibleFinding key={idx} finding={finding} severity={section.severity} />
                                        ))}
                                    </div>
                                </div>
                            ))}

                            {/* 3. Other Sections */}
                            {parsedSections.filter(s => s.type !== 'vuln' && !['summary'].includes(s.type) && !s.title.includes('报告信息') && !s.title.includes('摘要')).map(section => (
                                <div key={section.id} id={`report-section-${section.id}`} className="bg-white rounded-xl p-6 border border-slate-200 shadow-sm scroll-mt-6">
                                    <h2 className="text-lg font-bold text-slate-900 mb-4">{section.title}</h2>
                                    <div
                                        className="prose prose-slate max-w-none prose-sm"
                                        dangerouslySetInnerHTML={renderTokens(section.contentTokens)}
                                    />
                                </div>
                            ))}

                            {parsedSections.length === 0 && !loading && (
                                <div className="text-center py-20 text-slate-500">
                                    <FileText className="w-12 h-12 mx-auto mb-4 opacity-20" />
                                    <p>暂无报告内容</p>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Footer */}
                <div className="p-4 bg-white border-t border-slate-200 flex justify-end items-center gap-4 flex-shrink-0 z-20">
                    <div className="flex gap-2">
                        <Button variant="outline" onClick={handleCopy}>
                            {copied ? <Check className="w-4 h-4 mr-2" /> : <Copy className="w-4 h-4 mr-2" />}
                            复制
                        </Button>
                        <Button
                            className="bg-primary hover:bg-blue-700 shadow-sm"
                            onClick={handleDownload}
                            disabled={downloading || loading}
                        >
                            {downloading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Download className="w-4 h-4 mr-2" />}
                            下载报告
                        </Button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}

// Sub-component: Collapsible Finding Card (Beautified Typography)
function CollapsibleFinding({ finding, severity }: { finding: ParsedFinding, severity: string }) {
    const [isOpen, setIsOpen] = useState(false);

    // Extract first paragraph for preview (if any text tokens exist)
    const previewText = finding.tokens.find(t => t.type === 'paragraph')?.text || "点击查看详情...";

    // Render
    const renderTokens = (tokens: any[]) => {
        // @ts-ignore
        return { __html: marked.parser(tokens) };
    };

    const borderColor = severity === 'critical' ? 'border-rose-200 hover:border-rose-300' :
        severity === 'high' ? 'border-orange-200 hover:border-orange-300' :
            severity === 'medium' ? 'border-amber-200 hover:border-amber-300' :
                'border-blue-200 hover:border-blue-300';

    const headerBg = severity === 'critical' ? 'bg-rose-50/50' :
        severity === 'high' ? 'bg-orange-50/50' :
            severity === 'medium' ? 'bg-amber-50/50' :
                'bg-blue-50/50';

    return (
        <div className={cn("rounded-lg border transition-all duration-200 bg-white shadow-sm overflow-hidden", borderColor)}>
            <button
                onClick={() => setIsOpen(!isOpen)}
                className={cn("w-full flex items-center justify-between p-4 text-left", headerBg)}
            >
                <div className="flex items-center gap-3 min-w-0">
                    {isOpen ? <ChevronDown className="w-5 h-5 text-slate-400 flex-shrink-0" /> : <ChevronRight className="w-5 h-5 text-slate-400 flex-shrink-0" />}
                    <span className="font-semibold text-slate-800 truncate">
                        {/* Clean title from markdown artifacts like **[未验证]** */}
                        {finding.title.replace(/\*\*\[.*?\]\*\*\s*\|?\s*/g, '')}
                    </span>
                </div>
                {!isOpen && (
                    <span className="text-xs text-slate-500 truncate max-w-[300px] hidden md:block">
                        {/* Clean preview text: remove unverified tag and Type/Metadata fields */}
                        {previewText
                            .replace(/\*\*\[.*?\]\*\*\s*\|?\s*/g, '')
                            .replace(/(类型|Type):\s*[`'"]?.*?[`'"]?\s*(\||\n|$)/gi, '')
                            .slice(0, 50)}...
                    </span>
                )}
            </button>

            {isOpen && (
                <div className="p-6 border-t border-slate-100 animate-in slide-in-from-top-2 duration-200">
                    <div
                        className="prose prose-slate max-w-none 
                        prose-headings:font-bold prose-headings:text-slate-900 prose-headings:tracking-tight prose-headings:mt-6 prose-headings:mb-3
                        prose-p:text-slate-600 prose-p:leading-8 prose-p:mb-4
                        prose-li:text-slate-600 prose-li:leading-7
                        prose-strong:text-slate-900 prose-strong:font-bold
                        prose-code:text-blue-600 prose-code:bg-blue-50 prose-code:px-1.5 prose-code:py-0.5 prose-code:rounded-md prose-code:font-mono prose-code:text-[0.9em] prose-code:before:content-none prose-code:after:content-none
                        prose-pre:bg-slate-900 prose-pre:text-slate-50 prose-pre:rounded-xl prose-pre:p-5 prose-pre:shadow-sm prose-pre:my-6
                        prose-blockquote:border-l-4 prose-blockquote:border-primary/20 prose-blockquote:bg-slate-50/50 prose-blockquote:py-1 prose-blockquote:px-4 prose-blockquote:rounded-r-lg prose-blockquote:italic prose-blockquote:text-slate-500
                        "
                        dangerouslySetInnerHTML={renderTokens(finding.tokens)}
                    />
                </div>
            )}
        </div>
    );
}
