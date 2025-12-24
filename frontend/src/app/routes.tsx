import Dashboard from "@/pages/Dashboard";
import Projects from "@/pages/Projects";
import ProjectDetail from "@/pages/ProjectDetail";
import RecycleBin from "@/pages/RecycleBin";
import InstantAnalysis from "@/pages/InstantAnalysis";
import AuditTasks from "@/pages/AuditTasks";
import TaskDetail from "@/pages/TaskDetail";
import AgentAudit from "@/pages/AgentAudit";
import AdminDashboard from "@/pages/AdminDashboard";
import Account from "@/pages/Account";
import AuditRules from "@/pages/AuditRules";
import PromptManager from "@/pages/PromptManager";
import CodeReviews from "@/pages/CodeReviews";
import MergeRequestDetail from "@/pages/MergeRequestDetail";
import type { ReactNode } from 'react';

export interface RouteConfig {
  name: string;
  path: string;
  element: ReactNode;
  visible?: boolean;
  group?: string;
}

const routes: RouteConfig[] = [
  // 1. 驾驶舱 (Command Center)
  {
    name: "审计概览",
    path: "/",
    element: <Dashboard />,
    visible: true,
    group: "驾驶舱",
  },

  // 2. 审计作业 (Audit Operations)
  {
    name: "代码审计", // Was "MR审计"
    path: "/code-reviews",
    element: <CodeReviews />,
    visible: false,
    group: "审计作业",
  },
  {
    name: "任务列表", // Was "任务历史"
    path: "/audit-tasks",
    element: <AuditTasks />,
    visible: true,
    group: "审计作业",
  },
  {
    name: "即时分析",
    path: "/instant-analysis",
    element: <InstantAnalysis />,
    visible: true,
    group: "审计作业",
  },

  // Hidden Routes (Accessed via actions)
  {
    name: "Agent控制台",
    path: "/agent-console",
    element: <AgentAudit />, // Keep root for now if needed, but hide from sidebar
    visible: false,
    group: "审计作业",
  },
  {
    name: "Agent审计任务",
    path: "/agent-audit/:taskId",
    element: <AgentAudit />,
    visible: false,
    group: "审计作业",
  },
  {
    name: "MR Detail",
    path: "/merge-requests/:id",
    element: <MergeRequestDetail />,
    visible: false,
    group: "审计作业",
  },
  {
    name: "任务详情",
    path: "/tasks/:id",
    element: <TaskDetail />,
    visible: false,
    group: "审计作业",
  },

  // 3. 策略资产 (Strategy & Compliance)
  {
    name: "项目管理",
    path: "/projects",
    element: <Projects />,
    visible: true,
    group: "策略资产",
  },
  {
    name: "审计规则",
    path: "/audit-rules",
    element: <AuditRules />,
    visible: true,
    group: "策略资产",
  },
  {
    name: "提示词库",
    path: "/prompts",
    element: <PromptManager />,
    visible: true,
    group: "策略资产",
  },
  {
    name: "项目详情",
    path: "/projects/:id",
    element: <ProjectDetail />,
    visible: false,
    group: "策略资产",
  },

  // 4. 系统管理 (System Admin)
  {
    name: "系统设置",
    path: "/admin",
    element: <AdminDashboard />,
    visible: true,
    group: "系统管理",
  },
  {
    name: "回收站",
    path: "/recycle-bin",
    element: <RecycleBin />,
    visible: true,
    group: "系统管理",
  },
  {
    name: "账号管理",
    path: "/account",
    element: <Account />,
    visible: false,
    group: "系统管理",
  },
];

export default routes;