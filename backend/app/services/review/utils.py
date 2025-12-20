import ast
import os
import re
import logging
from collections import defaultdict
from dataclasses import dataclass
from typing import Dict, List, Tuple, Optional, Set

logger = logging.getLogger(__name__)


# ============ Diff 函数提取 ============

@dataclass
class ChangedLine:
    """变更行信息"""
    path: str  # repo-relative path of the *new* file
    lineno: int  # 1-based line number in the new file
    content: str  # line content without leading diff marker
    func_hint: Optional[str] = None  # optional function name hint from hunk header (for C/C++)


DiffMap = Dict[str, List[ChangedLine]]


def parse_unified_diff(diff_text: str, include_deletions: bool = True) -> DiffMap:
    """
    Parse a unified diff (git diff style) and return, for each file,
    the list of changed lines with their line numbers.

    Args:
        diff_text: The unified diff text
        include_deletions: If True, also record '-' lines (deleted lines).
                          Default is True to capture all changes.
    
    Returns:
        DiffMap with changed lines for each file
    """
    file_changes: DiffMap = {}
    current_file: Optional[str] = None
    current_old_file: Optional[str] = None
    new_line: Optional[int] = None
    old_line: Optional[int] = None
    current_hunk_func: Optional[str] = None

    # Updated regex to capture both old and new line numbers
    hunk_header_re = re.compile(r"@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@")

    lines = diff_text.splitlines()
    i = 0
    while i < len(lines):
        line = lines[i]

        # Old file header (--- a/path)
        if line.startswith("--- "):
            path = line[4:]
            if path == "/dev/null":
                current_old_file = None
            else:
                # Strip leading a/ or b/ if present
                if path.startswith("a/") or path.startswith("b/"):
                    path = path[2:]
                current_old_file = path
            i += 1
            continue

        # New file header (+++ b/path)
        if line.startswith("+++ "):
            path = line[4:]
            if path == "/dev/null":
                current_file = None
            else:
                # Strip leading a/ or b/ if present
                if path.startswith("a/") or path.startswith("b/"):
                    path = path[2:]
                current_file = path
            new_line = None
            old_line = None
            i += 1
            continue

        # Hunk header
        if line.startswith("@@ "):
            m = hunk_header_re.match(line)
            if not m:
                i += 1
                continue
            start_old = int(m.group(1))
            start_new = int(m.group(3))
            old_line = start_old
            new_line = start_new
            # Try to extract function name hint from the trailing part of the hunk header
            trailing = line.split("@@")[-1].strip()
            func_hint = None
            if trailing:
                # Find all identifier-ish tokens followed by '(' and take the last one
                candidates = re.findall(r"([~\w:]+)\s*\(", trailing)
                if candidates:
                    func_hint = candidates[-1]
            current_hunk_func = func_hint
            i += 1

            # Consume hunk body
            while i < len(lines):
                body_line = lines[i]
                if body_line.startswith("@@ "):
                    break
                if body_line.startswith("+++ ") or body_line.startswith("--- "):
                    break
                if body_line.startswith("\\ "):
                    i += 1
                    continue

                # Determine which file to use for this line
                effective_file = current_file if current_file else current_old_file
                
                if effective_file is not None:
                    marker = body_line[:1]
                    text = body_line[1:]
                    if marker == "+":
                        if new_line is not None:
                            file_changes.setdefault(effective_file, []).append(
                                ChangedLine(
                                    path=effective_file,
                                    lineno=new_line,
                                    content=text,
                                    func_hint=current_hunk_func,
                                )
                            )
                            new_line += 1
                    elif marker == " ":
                        if new_line is not None:
                            new_line += 1
                        if old_line is not None:
                            old_line += 1
                    elif marker == "-":
                        # Record deleted lines as well (for function extraction)
                        if include_deletions and old_line is not None:
                            file_changes.setdefault(effective_file, []).append(
                                ChangedLine(
                                    path=effective_file,
                                    lineno=old_line,
                                    content=text,
                                    func_hint=current_hunk_func,
                                )
                            )
                            old_line += 1

                i += 1
            continue

        i += 1

    return file_changes


@dataclass
class FuncRange:
    """函数范围"""
    name: str
    start_lineno: int
    end_lineno: int


class PyFuncRangeVisitor(ast.NodeVisitor):
    """Python函数范围访问器"""
    
    def __init__(self) -> None:
        self.scope: List[str] = []  # class / function stack
        self.funcs: List[FuncRange] = []

    def _qualname(self, leaf: str) -> str:
        return ".".join(self.scope + [leaf]) if self.scope else leaf

    def visit_ClassDef(self, node: ast.ClassDef) -> None:  # noqa: N802
        self.scope.append(node.name)
        self.generic_visit(node)
        self.scope.pop()

    def _visit_func(self, node: ast.AST) -> None:
        name = getattr(node, "name", "<lambda>")
        qualname = self._qualname(name)
        start = getattr(node, "lineno", 1)
        end = getattr(node, "end_lineno", start)
        self.funcs.append(FuncRange(qualname, start, end))

        self.scope.append(name)
        self.generic_visit(node)
        self.scope.pop()

    def visit_FunctionDef(self, node: ast.FunctionDef) -> None:  # noqa: N802
        self._visit_func(node)

    def visit_AsyncFunctionDef(self, node: ast.AsyncFunctionDef) -> None:  # noqa: N802
        self._visit_func(node)


def collect_python_func_ranges(path: str) -> List[FuncRange]:
    """收集Python文件的函数范围"""
    try:
        with open(path, "r", encoding="utf-8") as f:
            src = f.read()
    except OSError:
        return []

    try:
        tree = ast.parse(src, filename=path)
    except SyntaxError:
        return []

    visitor = PyFuncRangeVisitor()
    visitor.visit(tree)
    return sorted(visitor.funcs, key=lambda fr: (fr.start_lineno, fr.end_lineno))


def find_enclosing_function(funcs: List[FuncRange], lineno: int) -> Optional[FuncRange]:
    """返回包含指定行号的最小函数范围"""
    candidates = [fr for fr in funcs if fr.start_lineno <= lineno <= fr.end_lineno]
    if not candidates:
        return None
    return min(candidates, key=lambda fr: (fr.end_lineno - fr.start_lineno, fr.start_lineno))


def classify_language_for_diff(path: str) -> Optional[str]:
    """根据文件路径分类语言（用于diff分析）"""
    lower = path.lower()
    if lower.endswith(".py"):
        return "python"
    if lower.endswith((".c", ".cc", ".cpp", ".cxx", ".h", ".hpp", ".hh")):
        return "c++"
    return None


def extract_functions_from_diff(repo_root: str, diff_text: str) -> List[Dict[str, str]]:
    """
    从diff中提取函数名
    
    Args:
        repo_root: 仓库根路径
        diff_text: unified diff文本
        
    Returns:
        函数信息列表，每个元素包含: file_path, func_name, line_no, language
    """
    diff = parse_unified_diff(diff_text)
    results: List[Dict[str, str]] = []

    for relpath, changes in sorted(diff.items()):
        lang = classify_language_for_diff(relpath)
        if not lang:
            continue

        abs_path = os.path.join(repo_root, relpath)
        if not os.path.isfile(abs_path):
            continue

        func_first_line: Dict[str, int] = {}

        if lang == "python":
            func_ranges = collect_python_func_ranges(abs_path)
            for ch in sorted(changes, key=lambda c: c.lineno):
                fr = find_enclosing_function(func_ranges, ch.lineno) if func_ranges else None
                func_name = fr.name if fr else None
                if func_name and func_name != "<global or outside function>":
                    func_first_line[func_name] = min(
                        func_first_line.get(func_name, ch.lineno), ch.lineno
                    )
        else:  # C/C++: rely purely on hunk header function hints
            for ch in sorted(changes, key=lambda c: c.lineno):
                if not ch.func_hint:
                    continue
                func_first_line[ch.func_hint] = min(
                    func_first_line.get(ch.func_hint, ch.lineno), ch.lineno
                )

        for func_name, line_no in sorted(
            func_first_line.items(), key=lambda item: (item[1], item[0])
        ):
            results.append({
                "file_path": relpath,
                "func_name": func_name,
                "line_no": str(line_no),
                "language": lang,
            })

    return results


# ============ 仓库级调用链构建 ============


def _build_attr_name(node: ast.AST) -> Optional[str]:
    if isinstance(node, ast.Name):
        return node.id
    if isinstance(node, ast.Attribute):
        base = _build_attr_name(node.value)
        return f"{base}.{node.attr}" if base else node.attr
    return None


class _PythonCallGraphVisitor(ast.NodeVisitor):
    def __init__(self, filename: str):
        self.filename = filename
        self.scope: List[str] = []
        self.calls: Dict[str, List[Tuple[str, str, int]]] = defaultdict(list)

    def _visit_func(self, node: ast.AST):
        self.scope.append(getattr(node, "name", "<lambda>"))
        self.generic_visit(node)
        self.scope.pop()

    def visit_FunctionDef(self, node: ast.FunctionDef):  # noqa: N802
        self._visit_func(node)

    def visit_AsyncFunctionDef(self, node: ast.AsyncFunctionDef):  # noqa: N802
        self._visit_func(node)

    def visit_ClassDef(self, node: ast.ClassDef):  # noqa: N802
        self.scope.append(node.name)
        self.generic_visit(node)
        self.scope.pop()

    def visit_Call(self, node: ast.Call):  # noqa: N802
        callee = _build_attr_name(node.func)
        if callee:
            caller = self._qualname("<module>" if not self.scope else self.scope[-1])
            self.calls[callee].append((caller, self.filename, node.lineno))
        self.generic_visit(node)

    def _qualname(self, leaf: str) -> str:
        if not self.scope:
            return leaf
        return ".".join(self.scope[:-1] + [leaf])


class RepositoryCallGraph:
    """
    跨文件调用图分析（最佳努力）。
    支持语言: python, c, c++, cpp
    输出: calls[callee] = [(caller, file, lineno), ...]
    """

    _C_KEYWORDS = {
        "if", "for", "while", "switch", "return", "sizeof", "catch", "throw",
        "delete", "new", "case", "else"
    }

    _FUNC_DEF_RE = re.compile(r"\b([A-Za-z_]\w*(?:::\w+)*)\s*\([^;]*\)\s*\{")
    _CALL_RE = re.compile(r"\b([A-Za-z_]\w*(?:::\w+)*)\s*\(")

    def __init__(self, repo_path: str, language: str):
        self.repo_path = repo_path
        self.language = language.lower()
        self.calls: Dict[str, List[Tuple[str, str, int]]] = defaultdict(list)
        self._built = False

    def _ensure_built(self):
        if self._built:
            return
        if self.language == "python":
            self._build_python()
        elif self.language in {"c", "c++", "cpp", "c/c++"}:
            self._build_c_cpp()
        self._built = True

    def find_direct_callers(self, target_func: str) -> List[Tuple[str, str, int]]:
        self._ensure_built()
        result: Set[Tuple[str, str, int]] = set()
        for callee, callers in self.calls.items():
            if callee == target_func or callee.endswith(f".{target_func}") or callee.endswith(f"::{target_func}"):
                result.update(callers)
        return sorted(result)

    def find_reverse_tree(self, target_func: str, max_depth: int = 5) -> List[Dict]:
        """
        返回反向调用树结构。
        """
        self._ensure_built()
        
        def build_tree(func_name: str, visiting: Set[str], depth: int) -> List[Dict]:
            if depth >= max_depth or func_name in visiting:
                return []
            
            visiting.add(func_name)
            nodes = []
            
            # 查找所有调用了 func_name 的地方
            for callee, callers in self.calls.items():
                if callee == func_name or callee.endswith(f".{func_name}") or callee.endswith(f"::{func_name}"):
                    for caller_name, file_path, line_no in callers:
                        # 提取调用者的简单名称用于递归
                        simple_caller = caller_name.split(".")[-1].split("::")[-1]
                        
                        node = {
                            "caller": caller_name,
                            "file": file_path,
                            "line": line_no,
                            "children": build_tree(simple_caller, visiting.copy(), depth + 1)
                        }
                        nodes.append(node)
            
            return nodes

        return build_tree(target_func, set(), 0)

    # --- Python ---
    def _build_python(self):
        for root, _, files in os.walk(self.repo_path):
            for file in files:
                if not file.endswith(".py"):
                    continue
                full_path = os.path.join(root, file)
                try:
                    with open(full_path, "r", encoding="utf-8") as f:
                        tree = ast.parse(f.read(), filename=full_path)
                    visitor = _PythonCallGraphVisitor(full_path)
                    visitor.visit(tree)
                    for callee, callers in visitor.calls.items():
                        self.calls[callee].extend(callers)
                except Exception as exc:
                    logger.debug("Skipping %s: %s", full_path, exc)

    # --- C / C++ (heuristic) ---
    def _build_c_cpp(self):
        def strip_comments(line: str, in_block: bool) -> Tuple[str, bool]:
            if in_block:
                end = line.find("*/")
                if end == -1:
                    return "", True
                line = line[end + 2 :]
                in_block = False
            while "/*" in line:
                start = line.find("/*")
                end = line.find("*/", start + 2)
                if end == -1:
                    return line[:start], True
                line = line[:start] + line[end + 2 :]
            line = line.split("//", 1)[0]
            return line, in_block

        exts = {".c", ".cc", ".cpp", ".cxx", ".h", ".hpp", ".hh"}
        for root, _, files in os.walk(self.repo_path):
            for file in files:
                if not any(file.endswith(ext) for ext in exts):
                    continue
                full_path = os.path.join(root, file)
                in_block_comment = False
                func_stack: List[Tuple[str, int]] = []
                brace_depth = 0
                try:
                    with open(full_path, "r", encoding="utf-8", errors="ignore") as f:
                        for lineno, raw_line in enumerate(f, start=1):
                            line, in_block_comment = strip_comments(raw_line, in_block_comment)
                            if not line.strip():
                                continue
                            brace_depth += line.count("{") - line.count("}")

                            # function definition detection
                            def_match = self._FUNC_DEF_RE.search(line)
                            if def_match and not any(k in line for k in ["if", "for", "while", "switch"]):
                                func_name = def_match.group(1)
                                func_stack.append((func_name, brace_depth))

                            # call detection
                            for match in self._CALL_RE.finditer(line):
                                callee = match.group(1)
                                if callee in self._C_KEYWORDS:
                                    continue
                                caller = func_stack[-1][0] if func_stack else "<global>"
                                self.calls[callee].append((caller, full_path, lineno))

                            # pop stack when leaving function
                            while func_stack and brace_depth < func_stack[-1][1]:
                                func_stack.pop()
                except Exception as exc:
                    logger.debug("Skipping %s: %s", full_path, exc)


def analyze_call_chains_for_functions(
    repo_path: str,
    functions: List[Dict[str, str]],
    max_depth: Optional[int] = None
) -> Dict[str, Dict]:
    """
    分析多个函数的调用链
    
    Args:
        repo_path: 仓库根路径
        functions: 函数列表，每个元素包含 file_path, func_name, line_no, language
        max_depth: 最大深度
        
    Returns:
        调用链分析结果，key为函数名，value包含direct_callers和reverse_chains
    """
    results: Dict[str, Dict] = {}
    
    # 按语言分组
    by_language: Dict[str, List[Dict[str, str]]] = defaultdict(list)
    for func_info in functions:
        lang = func_info.get("language", "python")
        by_language[lang].append(func_info)
    
    # 对每种语言分别构建调用图
    for language, func_list in by_language.items():
        try:
            analyzer = RepositoryCallGraph(repo_path, language)
            
            for func_info in func_list:
                func_name = func_info["func_name"]
                
                # 提取简单函数名（去掉类名前缀）
                simple_name = func_name.split(".")[-1].split("::")[-1]
                
                direct_callers = analyzer.find_direct_callers(simple_name)
                reverse_tree = analyzer.find_reverse_tree(simple_name, max_depth=max_depth or 5)
                
                results[func_name] = {
                    "file_path": func_info["file_path"],
                    "line_no": func_info["line_no"],
                    "language": language,
                    "direct_callers": [
                        {
                            "caller": caller,
                            "file": file_path,
                            "line": line_no
                        }
                        for caller, file_path, line_no in direct_callers
                    ],
                    "call_tree": reverse_tree,
                }
        except Exception as e:
            logger.error("Failed to analyze call chains for language %s: %s", language, e)
            for func_info in func_list:
                func_name = func_info["func_name"]
                results[func_name] = {
                    "file_path": func_info["file_path"],
                    "line_no": func_info["line_no"],
                    "language": language,
                    "error": str(e),
                    "direct_callers": [],
                    "reverse_chains": [],
                }
    
    return results


def extract_functions_and_call_chains(
    diff_text: str,
    repo_path: str,
    max_depth: int = 5
) -> Dict[str, any]:
    """
    从diff文件中提取函数名，并分析调用链。
    
    对于支持的语言（Python, C/C++）进行调用链分析。
    对于不支持的语言，返回对应代码文件的全部内容（去重）。
    
    Args:
        diff_text: diff文件内容（unified diff格式）
        repo_path: 仓库根路径
        max_depth: 调用链分析的最大深度，默认为5
        
    Returns:
        字典，结构如下:
        {
            "supported_functions": {
                "函数名": [调用链1, 调用链2, ...],  # 每个调用链是一个列表
                ...
            },
            "unsupported_files": {
                "文件路径": "文件全部内容",
                ...
            },
            "summary": {
                "total_functions": int,
                "supported_count": int,
                "unsupported_count": int,
                "unsupported_files_count": int,
            }
        }
        
    调用链格式: 每个调用链是一个字典列表，每个字典包含:
        - caller: 调用者函数名
        - file: 调用者所在文件路径
        - line: 调用行号
    """
    result: Dict[str, any] = {
        "supported_functions": {},
        "unsupported_files": {},
        "summary": {
            "total_functions": 0,
            "supported_count": 0,
            "unsupported_count": 0,
            "unsupported_files_count": 0,
        }
    }
    
    if not diff_text or not diff_text.strip():
        return result
    
    # 解析diff获取变更的文件和行
    diff = parse_unified_diff(diff_text)
    
    if not diff:
        return result
    
    # 分离支持和不支持的文件
    supported_functions: List[Dict[str, str]] = []
    unsupported_files: Set[str] = set()
    
    for relpath, changes in sorted(diff.items()):
        lang = classify_language_for_diff(relpath)
        
        if lang:
            # 支持的语言：提取函数
            abs_path = os.path.join(repo_path, relpath)
            if not os.path.isfile(abs_path):
                continue
            
            func_first_line: Dict[str, int] = {}
            
            if lang == "python":
                func_ranges = collect_python_func_ranges(abs_path)
                for ch in sorted(changes, key=lambda c: c.lineno):
                    fr = find_enclosing_function(func_ranges, ch.lineno) if func_ranges else None
                    func_name = fr.name if fr else None
                    if func_name and func_name != "<global or outside function>":
                        func_first_line[func_name] = min(
                            func_first_line.get(func_name, ch.lineno), ch.lineno
                        )
            else:  # C/C++
                for ch in sorted(changes, key=lambda c: c.lineno):
                    if not ch.func_hint:
                        continue
                    func_first_line[ch.func_hint] = min(
                        func_first_line.get(ch.func_hint, ch.lineno), ch.lineno
                    )
            
            for func_name, line_no in sorted(
                func_first_line.items(), key=lambda item: (item[1], item[0])
            ):
                supported_functions.append({
                    "file_path": relpath,
                    "func_name": func_name,
                    "line_no": str(line_no),
                    "language": lang,
                })
        else:
            # 不支持的语言：记录文件路径（去重）
            unsupported_files.add(relpath)
    
    # 分析支持语言的调用链
    if supported_functions:
        call_chain_results = analyze_call_chains_for_functions(
            repo_path=repo_path,
            functions=supported_functions,
            max_depth=max_depth
        )
        
        # 转换为要求的格式: 函数名 -> 调用链列表
        # 转换为要求的格式: 函数名 -> 调用树
        for func_name, chain_info in call_chain_results.items():
            result["supported_functions"][func_name] = chain_info.get("call_tree", [])
    
    # 读取不支持语言的文件内容（去重）
    for relpath in unsupported_files:
        abs_path = os.path.join(repo_path, relpath)
        if os.path.isfile(abs_path):
            try:
                with open(abs_path, "r", encoding="utf-8", errors="ignore") as f:
                    content = f.read()
                result["unsupported_files"][relpath] = content
            except Exception as e:
                logger.warning(f"Failed to read file {abs_path}: {e}")
                result["unsupported_files"][relpath] = f"[Error reading file: {e}]"
    
    # 更新摘要信息
    result["summary"]["total_functions"] = len(supported_functions) + len(unsupported_files)
    result["summary"]["supported_count"] = len(supported_functions)
    result["summary"]["unsupported_count"] = len(unsupported_files)
    result["summary"]["unsupported_files_count"] = len(result["unsupported_files"])
    
    return result


def render_tree_to_string(nodes: List[Dict], depth: int = 0, limit: Optional[int] = None) -> str:
    """
    将调用树渲染为字符串。
    
    Args:
        nodes: 树节点列表
        depth: 当前深度
        limit: 每层显示节点数量限制，None表示不限制
    """
    lines = []
    if depth > 20: return "" # 安全限制
    
    display_nodes = nodes[:limit] if limit is not None else nodes
    for node in display_nodes:
        indent = "  " * (depth + 1)
        lines.append(f"{indent}└─ {node['caller']} ({os.path.basename(node['file'])}:{node['line']})")
        if node.get("children"):
            lines.append(render_tree_to_string(node["children"], depth + 1, limit))
            
    if limit is not None and len(nodes) > limit:
        indent = "  " * (depth + 1)
        lines.append(f"{indent}... 还有 {len(nodes) - limit} 个调用者")
        
    return "\n".join(filter(None, lines))


def format_call_chain_summary(call_chain_results: Dict[str, Dict]) -> str:
    """格式化调用链分析结果为字符串摘要"""
    if not call_chain_results:
        return "未找到调用链信息"
    
    lines = []
    lines.append("=" * 80)
    lines.append("调用链分析结果")
    lines.append("=" * 80)
    
    for func_name, result in call_chain_results.items():
        lines.append(f"\n函数: {func_name}")
        lines.append(f"文件: {result.get('file_path', 'unknown')}:{result.get('line_no', 'unknown')}")
        lines.append(f"语言: {result.get('language', 'unknown')}")
        
        if "error" in result:
            lines.append(f"错误: {result['error']}")
            continue
        
        direct_callers = result.get("direct_callers", [])
        if direct_callers:
            lines.append(f"\n直接调用者 ({len(direct_callers)} 个):")
            for caller_info in direct_callers[:10]:  # 限制显示数量
                lines.append(f"  - {caller_info['caller']} @ {caller_info['file']}:{caller_info['line']}")
            if len(direct_callers) > 10:
                lines.append(f"  ... 还有 {len(direct_callers) - 10} 个调用者")
        else:
            lines.append("\n直接调用者: 无")
        
        call_tree = result.get("call_tree", [])
        if call_tree:
            lines.append("\n反向调用树 (已截断):")
            lines.append(render_tree_to_string(call_tree, limit=5))
        else:
            lines.append("\n反向调用树: 无")
        
        lines.append("-" * 80)
    
    return "\n".join(lines)


# ============ 测试脚本 ============
if __name__ == "__main__":
    import json
    
    # 测试配置
    DIFF_FILE_PATH = "/mnt/data/yexuming/workspace/CodeReviewer/leveldb/code.diff"
    REPO_PATH = "/mnt/data/yexuming/workspace/CodeReviewer/leveldb"
    
    print("=" * 80)
    print("测试 extract_functions_and_call_chains 函数")
    print("=" * 80)
    print(f"Diff文件: {DIFF_FILE_PATH}")
    print(f"仓库路径: {REPO_PATH}")
    print("=" * 80)
    
    # 读取diff文件
    try:
        with open(DIFF_FILE_PATH, "r", encoding="utf-8") as f:
            diff_text = f.read()
        print(f"✅ 成功读取diff文件，共 {len(diff_text)} 字符")
    except Exception as e:
        print(f"❌ 读取diff文件失败: {e}")
        exit(1)
    
    # 调用函数
    print("\n开始分析...")
    result = extract_functions_and_call_chains(
        diff_text=diff_text,
        repo_path=REPO_PATH,
        max_depth=5
    )
    
    # 打印摘要
    print("\n" + "=" * 80)
    print("分析结果摘要")
    print("=" * 80)
    summary = result.get("summary", {})
    print(f"总函数数: {summary.get('total_functions', 0)}")
    print(f"支持语言的函数数: {summary.get('supported_count', 0)}")
    print(f"不支持语言的文件数: {summary.get('unsupported_files_count', 0)}")
    
    # 打印支持语言的函数调用树
    supported_funcs = result.get("supported_functions", {})
    if supported_funcs:
        print("\n" + "-" * 80)
        print("支持语言的函数调用树 (控制台显示已截断):")
        print("-" * 80)
        for func_name, tree in supported_funcs.items():
            print(f"\n📌 函数: {func_name}")
            if tree:
                print(render_tree_to_string(tree, limit=5))
            else:
                print("   调用树: 无")
    
    # 保存完整调用树到文本文件
    tree_output_path = os.path.join(REPO_PATH, "call_chain_tree.txt")
    try:
        with open(tree_output_path, "w", encoding="utf-8") as f:
            f.write("=" * 80 + "\n")
            f.write("完整调用链分析结果 (无截断)\n")
            f.write("=" * 80 + "\n\n")
            for func_name, tree in supported_funcs.items():
                f.write(f"📌 函数: {func_name}\n")
                if tree:
                    f.write(render_tree_to_string(tree, limit=None) + "\n")
                else:
                    f.write("   调用树: 无\n")
                f.write("-" * 40 + "\n")
        print(f"\n✅ 完整调用树已保存到: {tree_output_path}")
    except Exception as e:
        print(f"\n❌ 保存调用树失败: {e}")
    
    # 打印不支持语言的文件
    unsupported_files = result.get("unsupported_files", {})
    if unsupported_files:
        print("\n" + "-" * 80)
        print("不支持语言的文件内容:")
        print("-" * 80)
        for file_path, content in unsupported_files.items():
            print(f"\n📄 文件: {file_path}")
            print(f"   内容长度: {len(content)} 字符")
            # 只显示前200字符
            preview = content[:200].replace('\n', '\n   ')
            print(f"   预览:\n   {preview}")
            if len(content) > 200:
                print("   ...")
    
    # 保存完整结果到JSON文件
    output_path = os.path.join(REPO_PATH, "call_chain_result.json")
    try:
        with open(output_path, "w", encoding="utf-8") as f:
            json.dump(result, f, ensure_ascii=False, indent=2)
        print(f"\n✅ 完整结果已保存到: {output_path}")
    except Exception as e:
        print(f"\n❌ 保存结果失败: {e}")
    
    print("\n" + "=" * 80)
    print("测试完成")
    print("=" * 80)
