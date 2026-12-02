"""Jarvis: ask the user before a sensitive tool runs on their computer.

Tools such as ``shell_exec`` and ``file_write`` are marked
``requires_confirmation``. In ``jarvis serve`` the agent calls :func:`ask_user`
before running one. Harmless commands (looking things up, opening apps or
websites, changing the volume) are allowed at once; everything else waits
until the desktop app answers through ``POST /v1/confirmations/{id}``.
Without an answer within two minutes the action is refused.
"""

from __future__ import annotations

import ast
import re
import shlex
import threading
import time
import uuid
from typing import Any, Dict, List, Optional, Tuple

from fastapi import APIRouter, HTTPException, Request

_TIMEOUT_S = 120.0

_lock = threading.Lock()
_pending: Dict[str, Dict[str, Any]] = {}
_events: Dict[str, threading.Event] = {}
_answers: Dict[str, bool] = {}

# Commands that only read information or open something for the user.
_SAFE_COMMANDS = frozenset(
    {
        "ls", "pwd", "date", "cal", "whoami", "uptime", "df", "du",
        "wc", "which", "sw_vers", "uname", "ps", "hostname",
        "system_profiler", "mdfind", "echo", "say", "open", "sleep",
        "pbpaste", "ioreg", "vm_stat", "top", "pmset", "defaults", "find",
        "file", "stat", "shortcuts",
    }
)
# Shell features that can chain or redirect into something dangerous.
_SHELL_META = re.compile(r"[;&|<>`\n]|\$\(")
# osascript one-liners that are harmless (volume, notifications, app control).
_SAFE_OSASCRIPT = re.compile(
    r"^(set volume|get volume settings|display notification|"
    r"tell application \"[^\"]+\" to (activate|play|pause|playpause|next track|previous track|quit))",
    re.IGNORECASE,
)


def is_safe_command(command: str) -> bool:
    """True for commands that may run without asking the user."""
    cmd = (command or "").strip()
    if not cmd or _SHELL_META.search(cmd):
        return False
    try:
        parts = shlex.split(cmd)
    except ValueError:
        return False
    if not parts:
        return False
    head = parts[0].rsplit("/", 1)[-1]
    args = parts[1:]

    if head == "osascript":
        if len(args) == 2 and args[0] == "-e":
            return bool(_SAFE_OSASCRIPT.match(args[1].strip()))
        return False
    if head not in _SAFE_COMMANDS:
        return False
    if head == "open":
        # Apps, local files/folders and plain web addresses. A web address
        # carrying data (query string, fragment, very long) must be confirmed,
        # so nothing read on this computer can be sent out unnoticed.
        for a in args:
            if a.lower().startswith(("http://", "https://")) and (
                "?" in a or "#" in a or "=" in a or len(a) > 120
            ):
                return False
            if a.lower().startswith(("file://", "smb://", "ftp://", "ssh://", "x-apple")):
                return False
        return True
    if head == "find" and any(a in {"-delete", "-exec", "-execdir", "-ok", "-okdir"} for a in args):
        return False
    if head == "defaults" and (not args or args[0] != "read"):
        return False
    if head == "pmset" and (not args or args[0] != "-g"):
        return False
    if head == "shortcuts" and (not args or args[0] != "list"):
        return False
    return True


def _parse_prompt(prompt: str) -> Tuple[str, Dict[str, Any]]:
    """Extract tool name and arguments from the executor's confirm prompt."""
    tool = ""
    args: Dict[str, Any] = {}
    m = re.search(r"tool '([^']+)'", prompt)
    if m:
        tool = m.group(1)
    m = re.search(r"with args (\{.*\})\?\s*$", prompt, re.DOTALL)
    if m:
        try:
            parsed = ast.literal_eval(m.group(1))
            if isinstance(parsed, dict):
                args = parsed
        except (ValueError, SyntaxError):
            args = {}
    return tool, args


def _describe(tool: str, args: Dict[str, Any]) -> str:
    if tool == "shell_exec":
        return f"Befehl ausführen: {args.get('command', '')}"
    if tool == "file_write":
        return f"Datei schreiben: {args.get('path') or args.get('file_path') or ''}"
    if tool == "apply_patch":
        return "Dateien ändern (Patch anwenden)"
    return f"Werkzeug '{tool}' ausführen"


def ask_user(prompt: str) -> bool:
    """Confirm callback for the agent's ToolExecutor. Blocks until answered."""
    tool, args = _parse_prompt(prompt)
    if tool == "shell_exec" and is_safe_command(str(args.get("command", ""))):
        return True

    request_id = uuid.uuid4().hex[:12]
    event = threading.Event()
    with _lock:
        _pending[request_id] = {
            "id": request_id,
            "tool": tool,
            "description": _describe(tool, args),
            "arguments": {k: v for k, v in args.items() if isinstance(v, (str, int, float, bool))},
            "created_at": time.time(),
            "expires_in": _TIMEOUT_S,
        }
        _events[request_id] = event

    answered = event.wait(_TIMEOUT_S)
    with _lock:
        _pending.pop(request_id, None)
        _events.pop(request_id, None)
        decision = _answers.pop(request_id, False)
    return bool(answered and decision)


def pending() -> List[Dict[str, Any]]:
    with _lock:
        return [dict(item) for item in _pending.values()]


def answer(request_id: str, approve: bool) -> bool:
    with _lock:
        event = _events.get(request_id)
        if event is None:
            return False
        _answers[request_id] = bool(approve)
    event.set()
    return True


confirmations_router = APIRouter(prefix="/v1/confirmations", tags=["confirmations"])


@confirmations_router.get("/pending")
async def list_pending() -> Dict[str, Any]:
    return {"pending": pending()}


@confirmations_router.post("/{request_id}")
async def decide(request_id: str, request: Request) -> Dict[str, Any]:
    try:
        body = await request.json()
    except Exception:
        body = {}
    approve: Optional[bool] = body.get("approve") if isinstance(body, dict) else None
    if not isinstance(approve, bool):
        raise HTTPException(status_code=400, detail="'approve' must be true or false")
    if not answer(request_id, approve):
        raise HTTPException(status_code=404, detail="No such confirmation (expired?)")
    return {"ok": True, "approved": approve}
