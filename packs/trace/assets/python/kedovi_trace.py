# 실행 흐름 기록기 (Python: 3.12 이상은 sys.monitoring, 그 아래는 sys.settrace): 프로젝트 코드만 한 줄씩 기록해 JSON 으로 쓴다. kedovi trace run 이 띄운다
#
# 테스트: python -m pytest -p kedovi_trace <테스트>      (pytest 플러그인. 그 테스트 함수가 도는 동안 기록)
# 서버  : python -m kedovi_trace <모듈|파일.py> [인자…]   (예: uvicorn app:app · manage.py runserver). 표준 입력 「start」 에 기록을 켜고 「stop」 에 끄고 쓴다
# 설정(환경 변수): KEDOVI_TRACE_OUT(출력 파일) · KEDOVI_TRACE_ROOT(프로젝트 폴더) · KEDOVI_TRACE_TEST(기록할 테스트 nodeid)
#                 KEDOVI_TRACE_MAX_STEPS(5000) · KEDOVI_TRACE_MAX_HITS(30) · KEDOVI_TRACE_SQL(on|off)
#                 KEDOVI_TRACE_NET(on|off: 나가는 HTTP 기록 · traceparent) · KEDOVI_TRACE_ID(여러 서비스 기록을 한 흐름으로 묶는 32자리 16진수)
# 값은 __dict__ · 슬롯 · 기본 자료형만 읽는다. 프로젝트 객체의 메서드 · 프로퍼티 · __repr__ 를 부르지 않는다 (실행 결과가 바뀌지 않게)
# 의존성 없음 (표준 라이브러리만)
import contextvars
import functools
import json
import os
import re
import sys
import sysconfig
import threading
import time
import types
from enum import Enum

MAX_DEPTH, MAX_ITEMS, MAX_FIELDS, MAX_STR, MAX_EX = 3, 20, 40, 500, 50
SECRET = ("passw", "pwd", "secret", "token", "apikey", "api_key", "credential", "authorization", "private_key", "privatekey")
QUIET_EX = {"StopIteration", "StopAsyncIteration", "GeneratorExit", "CancelledError"}
HERE = os.path.dirname(os.path.abspath(__file__))
IMMUTABLE = {int, float, str, bool, type(None), bytes, complex}
DISABLE = getattr(getattr(sys, "monitoring", None), "DISABLE", None)
NET_MAX = 20000  # 요청 · 응답 본문 글자 상한
NET_BYTES = NET_MAX * 4
TP_LOCAL = ("localhost", "127.0.0.1", "::1", "host.docker.internal")  # traceparent 를 붙여도 되는 호스트 (그 밖에는 절대 붙이지 않는다)
TP_MAX_IN = 500
_TP_RE = re.compile(r"^([0-9a-f]{2})-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})(-.*)?$")
_HEX32 = re.compile(r"^[0-9a-f]{32}$")
_TP_IN = contextvars.ContextVar("kedovi_tp_in", default=None)  # 지금 처리 중인 들어온 요청 (스레드 · 태스크마다)
_NET_CUR = contextvars.ContextVar("kedovi_net", default=None)  # 지금 보내는 요청 (httpx · aiohttp: 보낼 때마다 헤더를 넣는 층에 넘긴다)
_TP_PROC = [None]  # 이 프로세스의 흐름 ID (한 번만 만든다)


def _suspended(frame):
    """settrace 의 return 이 yield · await 로 멈춘 것인가 (끝난 것이 아니라)"""
    try:
        import dis
        if not frame.f_code.co_flags & 0x3A0:  # 제너레이터 · 코루틴 · async 제너레이터가 아니면 끝난 것
            return False
        code, i = frame.f_code.co_code, frame.f_lasti
        # 3.10 의 YIELD_FROM 은 f_lasti 를 한 칸 앞으로 돌려 둔다 (다시 실행하려고)
        return any(j < len(code) and dis.opname[code[j]] in ("YIELD_VALUE", "YIELD_FROM", "SEND") for j in (i, i + 2))
    except Exception:  # noqa: BLE001
        return False


def _secret(name):
    n = str(name).lower()
    return any(s in n for s in SECRET)


def _qual(t):
    m = getattr(t, "__module__", "") or ""
    q = getattr(t, "__qualname__", None) or getattr(t, "__name__", "?")
    return q if m in ("builtins", "") else f"{m}.{q}"


ROOT = [None]  # 프로젝트 폴더 (Recorder 가 정한다)
_MOD_OURS = {}


def _ours_type(t):
    """프로젝트 코드에 정의된 클래스인가 (아니면 라이브러리 객체: 공개 필드만 한 단계)"""
    m = getattr(t, "__module__", None) or ""
    r = _MOD_OURS.get(m)
    if r is None:
        f = getattr(sys.modules.get(m), "__file__", None) or ""
        f = os.path.realpath(f) if f else ""
        r = bool(ROOT[0]) and f.startswith(ROOT[0] + os.sep) and f"{os.sep}site-packages{os.sep}" not in f and f"{os.sep}.venv{os.sep}" not in f
        _MOD_OURS[m] = r
    return r


def _plain_dict(o):
    try:
        d = object.__getattribute__(o, "__dict__")
        return d if type(d) is dict else None
    except Exception:
        return None


def ser(v, depth=0, path=()):
    """값 → 화면용 JSON 값 (Java 기록기와 같은 모양: 기본값 · {t,f} · {t,n,items} · {t,n,entries} · {t,v})"""
    t = type(v)
    if v is None or t is bool:
        return v
    if t is int:
        return v if -(2 ** 53) < v < 2 ** 53 else {"t": "int", "v": str(v)}
    if t is float:
        return v if v == v and v not in (float("inf"), float("-inf")) else {"t": "float", "v": repr(v)}
    if t is str:
        return v if len(v) <= MAX_STR else v[:MAX_STR] + "…"
    if t in (bytes, bytearray, memoryview):
        return {"t": t.__name__, "n": len(v)}
    if isinstance(v, Enum):
        return {"t": _qual(t), "v": v.name}
    mod = getattr(t, "__module__", "")
    if mod in ("decimal", "datetime", "uuid", "pathlib", "ipaddress", "fractions", "_pydecimal"):
        return {"t": _qual(t), "v": str(v)}
    if isinstance(v, (types.FunctionType, types.BuiltinFunctionType, types.MethodType, type, types.ModuleType)):
        return {"t": t.__name__, "v": getattr(v, "__qualname__", getattr(v, "__name__", "?"))}
    if isinstance(v, (types.CoroutineType, types.GeneratorType, types.AsyncGeneratorType)):
        return {"t": t.__name__, "v": getattr(v, "__qualname__", "?")}
    if isinstance(v, BaseException):
        a = v.args[0] if v.args else ""
        return {"t": _qual(t), "msg": a if type(a) is str else ser(a, MAX_DEPTH)}
    i = id(v)
    if i in path:
        return {"t": _qual(t), "ref": i, "cycle": True}
    p = path + (i,)
    if isinstance(v, (list, tuple, set, frozenset)) or mod == "collections" and t.__name__ == "deque":
        n = len(v)
        if depth >= MAX_DEPTH:
            return {"t": _qual(t), "n": n, "ref": i}
        items = []
        for k, x in enumerate(v):
            if k >= MAX_ITEMS:
                items.append(f"… {n - MAX_ITEMS}개 더")
                break
            items.append(ser(x, depth + 1, p))
        return {"t": _qual(t), "n": n, "items": items}
    if isinstance(v, dict):
        n = len(v)
        if depth >= MAX_DEPTH:
            return {"t": _qual(t), "n": n, "ref": i}
        es = []
        for k, (a, b) in enumerate(dict.items(v)):
            if k >= MAX_ITEMS:
                break
            es.append([ser(a, MAX_DEPTH), "***" if _secret(a) and b is not None else ser(b, depth + 1, p)])
        return {"t": _qual(t), "n": n, "entries": es}
    if mod == "sqlite3" and t.__name__ == "Row":
        ks = v.keys()
        return {"t": "sqlite3.Row", "n": len(ks), "entries": [[k, "***" if _secret(k) else ser(v[k], depth + 1, p)] for k in ks[:MAX_FIELDS]]}
    if depth >= MAX_DEPTH:
        return {"t": _qual(t), "ref": i}
    lib = not _ours_type(t)
    if lib:
        depth = max(depth, MAX_DEPTH - 1)  # 라이브러리 객체: 공개 필드만, 그 아래는 이름만
    f = {}
    d = _plain_dict(v)
    if d is not None:
        for k, x in list(d.items()):
            if k.startswith("_sa_") or k.startswith("__pydantic") or lib and k.startswith("_"):
                continue
            if len(f) >= MAX_FIELDS:
                f["…"] = "필드 더 있음"
                break
            f[k] = "***" if _secret(k) and x is not None else ser(x, depth + 1, p)
    for c in t.__mro__:
        for k in c.__dict__.get("__slots__", ()) if isinstance(c.__dict__.get("__slots__", ()), (tuple, list)) else ():
            if k in f or k.startswith("__") or lib and k.startswith("_") or len(f) >= MAX_FIELDS:
                continue
            try:
                x = object.__getattribute__(v, k)
            except Exception:
                continue
            f[k] = "***" if _secret(k) and x is not None else ser(x, depth + 1, p)
    if f or d is not None:
        return {"t": _qual(t), "f": f}
    return {"t": _qual(t)}


class _Call:
    __slots__ = ("cid", "code", "thread", "last", "vals", "raw", "hits", "cur", "muted", "pending", "d", "unwinding", "pcaught")

    def __init__(self, cid, code, thread, parent=None):
        self.cid, self.code, self.thread = cid, code, thread
        self.last, self.vals, self.raw, self.hits, self.cur, self.muted, self.unwinding, self.pcaught = -1, {}, {}, {}, 0, False, None, None
        self.pending = (parent.cid, parent.last) if parent else (-1, -1)
        self.d = parent.d + 1 if parent else 1


class Recorder:
    def __init__(self, root, out, max_steps=5000, max_hits=30):
        self.root = os.path.realpath(root)
        ROOT[0] = self.root
        self.out, self.max_steps, self.max_hits = out, max_steps, max_hits
        skip = {os.path.realpath(p) for p in (sysconfig.get_paths().get(k) for k in ("stdlib", "platstdlib", "purelib", "platlib")) if p}
        self.skip = tuple(s + os.sep for s in skip) + (HERE + os.sep,)
        self.steps, self.notes = [], []
        self.live = {}  # id(frame) → _Call
        self.ours_cache = {}
        self.lock = threading.RLock()
        self.seq = 0
        self.on = False
        self.done = False
        self.truncated = False
        self.entry_thread = None
        self.t0 = time.time()
        self.started = self.ended = 0
        self.tool = None
        self.n_ex = 0
        self.exs = {}  # id(예외) → (예외, 기록)
        self.mode = os.environ.get("KEDOVI_TRACE_MODE", "test")
        self.net_on = os.environ.get("KEDOVI_TRACE_NET", "on") != "off"
        self.tp_in = []  # 들어온 요청의 traceparent
        self.nets = []  # 응답 본문을 나중에 채울 요청
        self.patched = []  # 기록하는 동안만 바꿔 둔 (대상, 이름, 원본, 감싼 것, 원래 있었나)
        self.hooked = set()
        self.finder = None

    # ── 프로젝트 코드인가 ──
    def ours(self, code):
        r = self.ours_cache.get(code.co_filename)
        if r is None:
            f = os.path.realpath(code.co_filename) if not code.co_filename.startswith("<") else ""
            r = bool(f) and f.startswith(self.root + os.sep) and not f.startswith(self.skip) and f"{os.sep}site-packages{os.sep}" not in f and f"{os.sep}.venv{os.sep}" not in f
            self.ours_cache[code.co_filename] = r
        return r

    def src(self, code):
        return os.path.relpath(os.path.realpath(code.co_filename), self.root).replace(os.sep, "/")

    def now(self):
        return int((time.time() - self.t0) * 1000)

    # ── 켜고 끄기: 3.12 이상은 sys.monitoring (라이브러리 코드는 DISABLE 로 비용 0), 그 아래는 sys.settrace ──
    def install(self):
        if self.tool is not None:
            return True
        mon = getattr(sys, "monitoring", None)
        if mon is None or os.environ.get("KEDOVI_TRACE_ENGINE") == "settrace":
            self.tool = "settrace"
            return True
        for tid in (4, 5, 3, mon.DEBUGGER_ID, mon.PROFILER_ID):  # 0 디버거 · 1 커버리지 · 2 프로파일러는 되도록 피한다
            if mon.get_tool(tid) is None:
                mon.use_tool_id(tid, "kedovi-trace")
                self.tool = tid
                break
        if self.tool is None:
            self.notes.append("sys.monitoring 도구 칸이 모두 쓰여 기록하지 못함 (디버거 · 커버리지를 끄고 다시)")
            return False
        E = mon.events
        for ev, fn in ((E.PY_START, self.m_start), (E.PY_RESUME, self.m_resume), (E.LINE, self.m_line), (E.PY_RETURN, self.m_return),
                       (E.PY_UNWIND, self.m_unwind), (E.RAISE, self.m_raise), (E.EXCEPTION_HANDLED, self.m_handled)):
            mon.register_callback(self.tool, ev, fn)
        return True

    def start(self):
        with self.lock:
            if not self.install():
                return
            self.on = True
            self.started = self.now()
            self.entry_thread = threading.get_ident()
            if self.net_on:
                try:
                    hook_http(self)
                except Exception as e:  # noqa: BLE001
                    self.notes.append(f"HTTP 감싸기 실패: {e!r}")
            if self.tool == "settrace":
                threading.settrace(self.t_global)
                sys.settrace(self.t_global)
                f = sys._getframe(1)
                while f is not None:  # 이미 도는 프로젝트 함수(테스트 함수 등)에도 줄 기록을 건다
                    if self.ours(f.f_code):
                        f.f_trace = self.t_local
                    f = f.f_back
                return
            E = sys.monitoring.events
            # restart_events 는 부르지 않는다: 같이 도는 coverage 같은 다른 도구의 DISABLE 까지 풀린다
            sys.monitoring.set_events(self.tool, E.PY_START | E.PY_RESUME | E.LINE | E.PY_RETURN | E.PY_UNWIND | E.RAISE | E.EXCEPTION_HANDLED)

    def stop(self, why=None):
        with self.lock:
            if self.done:
                return
            self.on = False
            self.done = True
            self.ended = self.now()
            if why:
                self.notes.append(why)
            try:
                unhook_http(self)
            except Exception:  # noqa: BLE001
                pass
            if self.tool == "settrace":
                sys.settrace(None)
                threading.settrace(None)
            elif self.tool is not None:
                sys.monitoring.set_events(self.tool, 0)
                for ev in range(20):
                    try:
                        sys.monitoring.register_callback(self.tool, 1 << ev, None)
                    except Exception:  # noqa: BLE001
                        break
                sys.monitoring.free_tool_id(self.tool)
            self.write()

    # ── 호출 찾기 ──
    def owner(self, frame):
        """frame 에서 위로 올라가며 기록 중인 가장 가까운 호출"""
        f = frame
        while f is not None:
            c = self.live.get(id(f))
            if c is not None and c.code is f.f_code:
                return c
            f = f.f_back
        return None

    def fallback_parent(self):
        """다른 스레드 · 다른 태스크에서 시작한 호출 (테스트 클라이언트의 앱 스레드 · 스레드 풀 · 이벤트 루프): 가장 최근에 움직인 열린 호출 아래로"""
        best = None
        for c in self.live.values():
            if not c.muted and c.last >= 0 and (best is None or c.last > best.last):
                best = c
        return best

    def snapshot(self, frame, c):
        """지역 변수 → {이름: JSON 문자열}. 같은 객체이고 바뀔 수 없는 값이면 앞 줄 것을 다시 쓴다 (값 읽기가 비용 대부분)"""
        out, raw = {}, {}
        try:
            loc = dict(frame.f_locals)  # 3.13+ 의 f_locals 는 쓰기 프록시: 읽기만 한다
        except Exception as e:  # noqa: BLE001
            if len(self.notes) < 20:
                self.notes.append(f"값 읽기 오류: {e!r}")
            return out
        prev = c.raw
        for k, x in loc.items():
            if k.startswith("@") or k.startswith("__") and k.endswith("__") or k.startswith("__kedovi"):  # __class__ (super() 가 만드는 숨은 변수) 등
                continue
            p = prev.get(k)
            if p is not None and p[0] is x and type(x) in IMMUTABLE:
                j = p[1]
            elif _secret(k) and x is not None:
                j = '"***"'
            else:
                try:
                    j = json.dumps(ser(x), ensure_ascii=False, default=str)
                except Exception as e:  # noqa: BLE001
                    j = json.dumps({"t": _qual(type(x)), "err": repr(e)[:200]})
            out[k] = j
            raw[k] = (x, j)
        c.raw = raw
        return out

    def full(self):
        if len(self.steps) >= self.max_steps:
            self.truncated = True
            threading.Thread(target=self.stop, args=(f"단계 상한({self.max_steps})에 닿아 멈춤",), daemon=True).start()
            self.on = False
            return True
        return False

    # ── 기록 (frame 기준. sys.monitoring · settrace 모두 여기로) ──
    def _enter(self, frame):
        c = self.live.get(id(frame))
        if c is not None and c.code is frame.f_code:  # 코루틴 · 제너레이터가 이어짐
            return c
        parent = self.owner(frame.f_back) or self.fallback_parent()
        c = _Call(self.seq, frame.f_code, threading.get_ident(), parent)
        self.seq += 1
        if parent is not None and (parent.muted or parent.hits.get(parent.cur, 0) > self.max_hits):
            c.muted = True
            if not parent.muted and parent.last >= 0:
                s = self.steps[parent.last]
                s["skippedCalls"] = s.get("skippedCalls", 0) + 1
        self.live[id(frame)] = c
        return c

    def _line(self, frame, line):
        code = frame.f_code
        c = self.live.get(id(frame))
        if c is None or c.code is not code:  # 기록 시작 전에 시작한 함수 (테스트 함수 자신 등)
            c = _Call(self.seq, code, threading.get_ident(), self.owner(frame.f_back))
            self.seq += 1
            self.live[id(frame)] = c
        if c.pcaught is not None:  # 방금 잡은 예외: 잡은 곳 = 처리기에서 처음 실행한 줄 (except 줄)
            c.pcaught["caught"] = self.where(code, line)
            c.pcaught = None
        if c.muted or self.full():
            return
        c.cur = line
        h = c.hits.get(line, 0) + 1
        c.hits[line] = h
        first = c.pending is not None
        if not first and h > self.max_hits:
            if c.last >= 0:
                s = self.steps[c.last]
                s["skipped"] = s.get("skipped", 0) + 1
            return
        cur = self.snapshot(frame, c)
        q = code.co_qualname if hasattr(code, "co_qualname") else code.co_name
        mod = frame.f_globals.get("__name__", "")
        cls = f"{mod}.{q.rsplit('.', 1)[0]}" if "." in q else mod
        s = {"i": len(self.steps), "k": "line", "c": c.cid, "d": c.d, "t": self.now(), "ln": line, "cls": cls, "m": code.co_name, "src": self.src(code)}
        if first:
            s["call"] = True
            s["p"], s["site"] = c.pending
            s["args"] = {k: json.loads(v) for k, v in cur.items()}
            c.pending = None
        elif c.last >= 0:
            self._after(c, cur)
        c.vals = cur
        c.last = len(self.steps)
        self.steps.append(s)

    def _after(self, c, cur):
        ch = {k: v for k, v in cur.items() if c.vals.get(k) != v}
        if ch:
            self.steps[c.last].setdefault("after", {}).update({k: json.loads(v) for k, v in ch.items()})

    def _close(self, frame, ret, raised=None):
        c = self.live.get(id(frame))
        if c is None or c.code is not frame.f_code:
            return
        self.live.pop(id(frame), None)
        if c.muted:
            return
        if c.last >= 0 and c.pending is None:
            self._after(c, self.snapshot(frame, c))  # 마지막 줄이 바꾼 값 (list.append 처럼 객체 안이 바뀐 것도)
        s = {"i": len(self.steps), "k": "return", "c": c.cid, "d": c.d, "t": self.now()}
        if c.last >= 0:
            s["ln"] = self.steps[c.last]["ln"]
        s["ret"] = ser(raised) if raised is not None else ser(ret)
        if raised is not None:
            s["raised"] = True
        self.steps.append(s)

    def _ex(self, exc, c, at, caught=None):
        if self.n_ex >= MAX_EX or type(exc).__name__ in QUIET_EX:
            return
        self.n_ex += 1
        a = exc.args[0] if exc.args else ""
        x = {"type": _qual(type(exc)), "msg": a if type(a) is str else str(ser(a, MAX_DEPTH)), "at": at, "caught": caught}
        s = {"i": len(self.steps), "k": "ex", "c": c.cid if c else -1, "d": c.d if c else 1, "t": self.now(), "x": x}
        if c is not None:
            s["site"] = c.last
            if c.last >= 0:
                s["ln"] = self.steps[c.last]["ln"]
        self.exs[id(exc)] = (exc, x)
        self.steps.append(s)

    def where(self, code, line):
        return f"{self.src(code) if self.ours(code) else code.co_filename}:{line}"

    def _origin(self, exc):
        tb = exc.__traceback__
        while tb is not None and tb.tb_next is not None:
            tb = tb.tb_next
        return self.where(tb.tb_frame.f_code, tb.tb_lineno) if tb else "?"

    def _raise(self, frame, exc):
        """프로젝트 코드에서 던진 예외 (부른 쪽으로 넘어갈 때 다시 오는 RAISE 는 건너뜀)"""
        seen = self.exs.get(id(exc))
        if seen and seen[0] is exc:
            return
        self._ex(exc, self.owner(frame), self.where(frame.f_code, frame.f_lineno))

    def _handled(self, frame, exc):
        """프로젝트 코드가 잡은 예외 (라이브러리에서 던졌어도). 잡은 곳은 다음 줄 기록 때 except 줄로 고친다"""
        here = self.where(frame.f_code, frame.f_lineno)
        seen = self.exs.get(id(exc))
        if seen and seen[0] is exc:
            seen[1]["caught"] = here
            x = seen[1]
        else:
            self._ex(exc, self.owner(frame), self._origin(exc), here)
            x = self.exs.get(id(exc), (None, None))[1]
        c = self.live.get(id(frame))
        if c is not None and x is not None:
            c.pcaught = x

    def _unwind(self, frame, exc):
        """예외로 끝난 프로젝트 함수: 라이브러리에서 던져 프로젝트 코드를 빠져나가는 예외도 기록"""
        seen = self.exs.get(id(exc))
        if not (seen and seen[0] is exc):
            self._ex(exc, self.owner(frame), self._origin(exc))
        self._close(frame, None, exc)

    # ── sys.monitoring 콜백 (3.12+): 프로젝트 밖 코드는 DISABLE ──
    def m_start(self, code, offset):
        if not self.ours(code):
            return DISABLE
        if self.on:
            with self.lock:
                self._enter(sys._getframe(1))
        return None

    def m_resume(self, code, offset):
        return None if self.ours(code) else DISABLE

    def m_line(self, code, line):
        if not self.ours(code):
            return DISABLE
        if self.on:
            with self.lock:
                self._line(sys._getframe(1), line)
        return None

    def m_return(self, code, offset, retval):
        if not self.ours(code):
            return DISABLE
        if self.on:
            with self.lock:
                self._close(sys._getframe(1), retval)
        return None

    def m_unwind(self, code, offset, exc):
        if self.on and self.ours(code):
            with self.lock:
                self._unwind(sys._getframe(1), exc)

    def m_raise(self, code, offset, exc):
        if self.on and self.ours(code):
            with self.lock:
                self._raise(sys._getframe(1), exc)

    def m_handled(self, code, offset, exc):
        if self.on and self.ours(code):
            with self.lock:
                self._handled(sys._getframe(1), exc)

    # ── sys.settrace (3.11 이하) ──
    def t_global(self, frame, event, arg):
        if event != "call" or not self.on or not self.ours(frame.f_code):
            return None
        with self.lock:
            self._enter(frame)
        return self.t_local

    def t_local(self, frame, event, arg):
        if not self.on:
            return None
        with self.lock:
            c = self.live.get(id(frame))
            if event == "line":
                if c is not None and c.unwinding is not None:  # 예외가 이 함수 안에서 잡혀 다음 줄로
                    self._handled(frame, c.unwinding)
                    c.unwinding = None
                self._line(frame, frame.f_lineno)
            elif event == "exception":
                exc = arg[1]
                if arg[2] is not None and arg[2].tb_next is None:
                    self._raise(frame, exc)
                c = c or self._enter(frame)
                c.unwinding = exc
            elif event == "return":
                if c is not None and c.unwinding is not None:
                    self._unwind(frame, c.unwinding)
                elif not _suspended(frame):
                    self._close(frame, arg)
        return self.t_local

    # ── SQL (기록할 때만 감싼다. 프로젝트 코드는 고치지 않는다) ──
    def sql(self, q, params, ms, ok=True):
        if not self.on:
            return
        with self.lock:
            caller = sys._getframe(1)
            c = self.owner(caller)
            if c is None or c.muted:
                return
            ps = []
            if isinstance(params, dict):
                ps = [[[k, "***" if _secret(k) else ser(v, 1)] for k, v in params.items()]]
            elif isinstance(params, (list, tuple)):
                rows = params if params and isinstance(params[0], (list, tuple, dict)) and not isinstance(params, dict) else [params]
                for r in rows[:20]:
                    ps.append([[k, "***" if _secret(k) else ser(v, 1)] for k, v in (r.items() if isinstance(r, dict) else enumerate(r, 1))])
            s = {"i": len(self.steps), "k": "sql", "c": c.cid, "d": c.d, "t": self.now(), "site": c.last, "x": {"ms": round(ms, 2), "ok": ok, "qs": [{"q": str(q)[:4000], "ps": ps}]}}
            if c.last >= 0:
                s["ln"] = self.steps[c.last]["ln"]
            self.steps.append(s)

    # ── 나가는 HTTP (기록할 때만 감싼다) ──
    def net_owner(self, frame):
        """요청을 보낸 프로젝트 호출 → (호출 | None, 프로젝트 코드에서 보냈나). 조용해진 호출이면 그 위 호출로"""
        f, found = frame, False
        while f is not None:
            c = self.live.get(id(f))
            if c is not None and c.code is f.f_code:
                found = True
                if not c.muted and c.last >= 0:
                    return c, True
            f = f.f_back
        return None, found

    def net(self, st, status=0, error=None, res=None):
        """요청 하나가 끝남 (응답 머리를 받았거나 실패) → net 단계. JS 기록기와 같은 모양"""
        try:
            if st.done:
                return
            st.done = True
            if not self.on or len(self.steps) >= self.max_steps:  # 요청은 반복 예산을 넘어도 남긴다 (단계 상한까지만)
                return
            with self.lock:
                c = st.call
                x = {"method": st.method, "url": st.url, "status": int(status or 0), "ms": int(round((time.perf_counter() - st.t0) * 1000)),
                     "req": _text(st.req), "res": _text(res)}
                if error is not None:
                    x["error"] = (str(error) or type(error).__name__)[:500]
                if st.tp:
                    x["tp"] = {"trace": st.tp["trace"], "span": st.tp["span"]}
                s = {"i": len(self.steps), "k": "net", "c": c.cid if c else -1, "d": c.d if c else 1, "t": self.now(), "site": st.site, "x": x}
                if 0 <= st.site < len(self.steps) and "ln" in self.steps[st.site]:
                    s["ln"] = self.steps[st.site]["ln"]
                self.steps.append(s)
                st.step = s
        except Exception as e:  # noqa: BLE001
            if len(self.notes) < 20:
                self.notes.append(f"요청 기록 오류: {e!r}")

    def write(self):
        for st in self.nets:  # 앱이 읽은 만큼의 응답 본문 (기록기가 스트림을 읽지 않는다)
            try:
                if st.step is not None and st.rbuf:
                    st.step["x"]["res"] = _text(bytes(st.rbuf), st.charset)
            except Exception:  # noqa: BLE001
                pass
        try:
            tp = {"id": tp_env() or (self.tp_in[0]["trace"] if self.tp_in else tp_default()), "in": self.tp_in}
        except Exception:  # noqa: BLE001
            tp = {"id": None, "in": []}
        data = {"version": 1, "lang": "python", "mode": self.mode, "entry": os.environ.get("KEDOVI_TRACE_TEST"),
                "include": [self.root], "startedAt": self.started, "endedAt": self.ended, "truncated": self.truncated, "maxHits": self.max_hits,
                "notes": self.notes, "steps": self.steps, "tp": tp}
        tmp = self.out + ".part"
        with open(tmp, "w", encoding="utf-8") as fh:
            json.dump(data, fh, ensure_ascii=False, default=str)
        os.replace(tmp, self.out)

# ── 여러 서비스 기록을 한 흐름으로: W3C traceparent (00-<trace 32>-<span 16>-<flags>) ──
def tp_parse(v):
    """traceparent 값 → {"trace", "span"} | None (모양이 틀리면 None)"""
    try:
        if isinstance(v, (bytes, bytearray)):
            v = bytes(v).decode("latin-1")
        m = _TP_RE.match(str(v).strip().lower())
        if not m or m.group(1) == "ff" or (m.group(1) == "00" and m.group(5)) or not m.group(2).strip("0") or not m.group(3).strip("0"):
            return None
        return {"trace": m.group(2), "span": m.group(3)}
    except Exception:  # noqa: BLE001
        return None


def tp_env():
    v = (os.environ.get("KEDOVI_TRACE_ID") or "").strip().lower()
    return v if _HEX32.match(v) and v.strip("0") else None


def tp_default():
    """들어온 요청이 없을 때의 흐름 ID: KEDOVI_TRACE_ID, 없으면 이 프로세스에서 한 번 만든 것"""
    v = tp_env()
    if v:
        return v
    if _TP_PROC[0] is None:
        _TP_PROC[0] = os.urandom(16).hex()
    return _TP_PROC[0]


def tp_local(host):
    """traceparent 를 붙여도 되는 호스트인가 (이 PC 의 서비스만)"""
    try:
        if isinstance(host, (bytes, bytearray)):
            host = bytes(host).decode("latin-1")
        return str(host or "").strip().lower().strip("[]").rstrip(".") in TP_LOCAL
    except Exception:  # noqa: BLE001
        return False


def tp_value(tp):
    return f"00-{tp['trace']}-{tp['span']}-01"


def _text(b, charset=None):
    """본문 → 글자 (상한까지). 글자 · 바이트가 아니면 None (파일 · 스트림은 읽지 않는다)"""
    try:
        if isinstance(b, str):
            return b[:NET_MAX]
        if isinstance(b, (bytes, bytearray, memoryview)):
            raw = bytes(b[:NET_BYTES])
            try:
                return raw.decode(charset or "utf-8", "replace")[:NET_MAX]
            except LookupError:
                return raw.decode("utf-8", "replace")[:NET_MAX]
    except Exception:  # noqa: BLE001
        pass
    return None


class _Net:
    """보내는 요청 하나"""
    __slots__ = ("method", "url", "host", "t0", "call", "site", "tp", "own", "seen", "req", "phase", "step", "rbuf", "charset", "done")

    def __init__(self, method, url, host, call):
        self.method, self.url, self.host, self.call = str(method).upper(), str(url), host, call
        self.site = call.last if call is not None else -1
        self.t0 = time.perf_counter()
        self.tp = self.own = self.req = self.step = self.rbuf = self.charset = None
        self.seen, self.phase, self.done = False, 0, False

    def fresh(self):
        """이 요청에 붙일 traceparent (리다이렉트로 여러 번 보내도 같은 값)"""
        if self.own is None:
            cur = _TP_IN.get()
            span = os.urandom(8).hex()
            self.own = {"trace": cur["trace"] if cur else tp_default(), "span": span if span.strip("0") else "0000000000000001"}
        return self.own


def net_begin(rec, method, url, host, frame):
    """요청 시작 → _Net | None (기록하지 않을 요청)"""
    if not rec.on:
        return None
    with rec.lock:
        c, found = rec.net_owner(frame)
        if c is None and not found:
            c = rec.fallback_parent()  # 다른 태스크 · 스레드에서 보낸 요청 (asyncio.gather 등): 호출 기록과 같은 규칙으로 붙인다
            if c is None and rec.mode == "request":
                return None  # 서버: 프로젝트 코드가 하나도 돌고 있지 않을 때의 요청 (라이브러리가 스스로 보내는 것)은 뺀다
    return _Net(method, url, host, c)


def net_hop(rec, st, headers, host):
    """실제로 한 번 보낼 때 (리다이렉트마다): 헤더가 없고 로컬이면 붙이고, 있으면 그대로 두고 읽는다"""
    cur = headers.get("traceparent")
    if cur is not None:
        if st.own is not None and str(cur) == tp_value(st.own):
            if not tp_local(host):  # 우리가 붙인 값이 리다이렉트를 따라 밖으로 나가지 않게
                del headers["traceparent"]
        else:
            st.tp = tp_parse(cur)
    elif tp_local(host):
        headers["traceparent"] = tp_value(st.fresh())
        st.tp = st.own


def tp_inbound(rec, header, method, path):
    """들어온 요청의 traceparent 를 기억 → 되돌릴 토큰 | None"""
    if not rec.on or _TP_IN.get() is not None:  # 안쪽 앱(마운트 · 미들웨어)이 다시 부른 것
        return None
    p = tp_parse(header) if header else None
    r = {"trace": p["trace"] if p else tp_default(), "parent": p["span"] if p else None, "method": str(method or ""), "path": str(path or ""),
         "i": len(rec.steps), "t": rec.now()}
    with rec.lock:
        if len(rec.tp_in) < TP_MAX_IN:
            rec.tp_in.append(r)
    return _TP_IN.set(r)


def tp_done(tok):
    try:
        _TP_IN.reset(tok)
    except Exception:  # noqa: BLE001
        try:
            _TP_IN.set(None)
        except Exception:  # noqa: BLE001
            pass


def _swap(rec, owner, name, make):
    """owner.name 을 감싼 것으로 바꾼다 (stop 때 되돌린다)"""
    orig = getattr(owner, name)
    if getattr(orig, "_kedovi_tp", False):
        return
    w = make(orig)
    try:
        functools.update_wrapper(w, orig)
    except Exception:  # noqa: BLE001
        pass
    w._kedovi_tp = True
    had = name in owner.__dict__
    setattr(owner, name, w)
    rec.patched.append((owner, name, orig, w, had))


def _hook_httpclient(rec, m):
    """http.client: urllib · requests(urllib3) 가 모두 지나는 가장 낮은 층"""
    C, R = m.HTTPConnection, m.HTTPResponse
    o_header = C.putheader

    def state(conn):
        try:
            return conn.__dict__.get("_kedovi_net")
        except Exception:  # noqa: BLE001
            return None

    def putrequest(o):
        def putrequest(self, method, url, *a, **k):
            try:
                self.__dict__.pop("_kedovi_net", None)
                if rec.on:
                    tunnel = getattr(self, "_tunnel_host", None)
                    host, port = (tunnel, getattr(self, "_tunnel_port", None)) if tunnel else (self.host, self.port)
                    u = str(url)
                    if u.lower().startswith(("http://", "https://")):  # 프록시로 보내는 요청: 요청 줄에 전체 주소
                        from urllib.parse import urlsplit
                        full, host = u, urlsplit(u).hostname
                    else:
                        scheme = "https" if isinstance(self, getattr(m, "HTTPSConnection", ())) else "http"
                        h = f"[{host}]" if ":" in str(host) else str(host)
                        full = f"{scheme}://{h}{'' if not port or port == getattr(self, 'default_port', None) else f':{port}'}{u}"
                    st = net_begin(rec, method, full, host, sys._getframe(1))
                    if st is not None:
                        self.__dict__["_kedovi_net"] = st
            except Exception:  # noqa: BLE001
                pass
            return o(self, method, url, *a, **k)
        return putrequest

    def putheader(o):
        def putheader(self, header, *values):
            st = state(self)
            if st is not None and not st.seen:
                try:
                    h = header.decode("latin-1") if isinstance(header, (bytes, bytearray)) else str(header)
                    if h.lower() == "traceparent":  # 이미 있는 헤더: 바꾸지 않고 읽기만
                        st.seen = True
                        st.tp = tp_parse(values[0]) if values else None
                except Exception:  # noqa: BLE001
                    pass
            return o(self, header, *values)
        return putheader

    def endheaders(o):
        def endheaders(self, *a, **k):
            st = state(self)
            if st is None or st.done:
                return o(self, *a, **k)
            try:
                if rec.on and not st.seen and tp_local(st.host):
                    o_header(self, "traceparent", tp_value(st.fresh()))
                    st.seen, st.tp = True, st.own
                body = a[0] if a else k.get("message_body")
                if isinstance(body, (bytes, bytearray)):
                    st.req = bytearray(body[:NET_BYTES])
            except Exception:  # noqa: BLE001
                pass
            try:
                r = o(self, *a, **k)
            except BaseException as e:
                rec.net(st, 0, e)
                raise
            st.phase = 1
            return r
        return endheaders

    def send(o):
        def send(self, data):
            st = state(self)
            if st is None or st.phase != 1 or st.done:
                return o(self, data)
            try:  # 머리 뒤에 따로 보내는 본문 (urllib3 2)
                if isinstance(data, (bytes, bytearray, memoryview)):
                    if st.req is None:
                        st.req = bytearray()
                    if len(st.req) < NET_BYTES:
                        st.req += bytes(data[:NET_BYTES])
            except Exception:  # noqa: BLE001
                pass
            try:
                return o(self, data)
            except BaseException as e:
                rec.net(st, 0, e)
                raise
        return send

    def getresponse(o):
        def getresponse(self, *a, **k):
            st = state(self)
            if st is None:
                return o(self, *a, **k)
            try:
                self.__dict__.pop("_kedovi_net", None)
            except Exception:  # noqa: BLE001
                pass
            try:
                r = o(self, *a, **k)
            except BaseException as e:
                rec.net(st, 0, e)
                raise
            try:
                rec.net(st, getattr(r, "status", 0))
                if st.step is not None and _textual(r.getheader("Content-Type"), r.getheader("Content-Encoding")):
                    st.rbuf, st.charset = bytearray(), _charset(r.getheader("Content-Type"))
                    r.__dict__["_kedovi_net"] = st
                    with rec.lock:
                        rec.nets.append(st)
            except Exception:  # noqa: BLE001
                pass
            return r
        return getresponse

    def tee(st, data):
        try:
            if data and rec.on and len(st.rbuf) < NET_BYTES:
                st.rbuf += bytes(data[:NET_BYTES])
        except Exception:  # noqa: BLE001
            pass

    def read(o):  # read · read1: 앱이 읽은 것을 옆에서 본다 (기록기가 먼저 읽지 않는다)
        def read(self, *a, **k):
            st = self.__dict__.get("_kedovi_net")
            if st is None or st.phase == 2:  # 2 = 감싼 읽기 안에서 다시 부른 읽기 (3.11 이하의 read → readinto): 한 번만 센다
                return o(self, *a, **k)
            st.phase = 2
            try:
                data = o(self, *a, **k)
            finally:
                st.phase = 1
            tee(st, data)
            return data
        return read

    def readinto(o):
        def readinto(self, b):
            st = self.__dict__.get("_kedovi_net")
            if st is None or st.phase == 2:
                return o(self, b)
            st.phase = 2
            try:
                n = o(self, b)
            finally:
                st.phase = 1
            try:
                if n:
                    tee(st, memoryview(b)[:n])
            except Exception:  # noqa: BLE001
                pass
            return n
        return readinto

    for owner, name, make in ((C, "putrequest", putrequest), (C, "putheader", putheader), (C, "endheaders", endheaders), (C, "send", send),
                              (C, "getresponse", getresponse), (R, "read", read), (R, "read1", read), (R, "readinto", readinto)):
        if hasattr(owner, name):
            _swap(rec, owner, name, make)


def _textual(ctype, cenc):
    """응답 본문을 글자로 남길 만한가 (압축 · 이진은 뺀다)"""
    if cenc and str(cenc).strip().lower() not in ("", "identity"):
        return False
    c = str(ctype or "").lower()
    return not c or c.startswith("text/") or any(k in c for k in ("json", "xml", "javascript", "x-www-form-urlencoded", "html"))


def _charset(ctype):
    m = re.search(r"charset=\"?([\w.:-]+)", str(ctype or ""), re.I)
    return m.group(1) if m else None


def _hook_httpx(rec, m):
    """httpx: send 가 요청 하나(리다이렉트 포함), _send_single_request 가 실제로 한 번 보내는 곳"""
    def begin(request, frame):
        st = net_begin(rec, request.method, request.url, request.url.host, frame)
        if st is None:
            return None, None
        st.req = getattr(request, "_content", None)  # 스트림 본문이면 없다 (읽지 않는다)
        return st, _NET_CUR.set(st)

    def end(st, r):
        res = None
        try:
            if _textual(r.headers.get("content-type"), None):
                res = _text(getattr(r, "_content", None), getattr(r, "charset_encoding", None))  # 이미 읽은 응답만 (stream=True 면 없다)
        except Exception:  # noqa: BLE001
            pass
        rec.net(st, getattr(r, "status_code", 0), None, res)

    def reset(tok):
        try:
            _NET_CUR.reset(tok)
        except Exception:  # noqa: BLE001
            pass

    def hop(request):
        try:
            st = _NET_CUR.get()
            if st is not None and not st.done and rec.on:
                net_hop(rec, st, request.headers, request.url.host)
        except Exception:  # noqa: BLE001
            pass

    def send_sync(per_hop):
        def make(o):
            def send(self, request, *a, **k):
                if not rec.on:
                    return o(self, request, *a, **k)
                st = tok = None
                try:
                    st, tok = begin(request, sys._getframe(1))
                    if st is not None and not per_hop:
                        hop(request)
                except Exception:  # noqa: BLE001
                    pass
                try:
                    r = o(self, request, *a, **k)
                except BaseException as e:
                    if st is not None:
                        rec.net(st, 0, e)
                    raise
                finally:
                    if tok is not None:
                        reset(tok)
                if st is not None:
                    end(st, r)
                return r
            return send
        return make

    def send_async(per_hop):
        def make(o):
            async def send(self, request, *a, **k):
                if not rec.on:
                    return await o(self, request, *a, **k)
                st = tok = None
                try:
                    st, tok = begin(request, sys._getframe(1))
                    if st is not None and not per_hop:
                        hop(request)
                except Exception:  # noqa: BLE001
                    pass
                try:
                    r = await o(self, request, *a, **k)
                except BaseException as e:
                    if st is not None:
                        rec.net(st, 0, e)
                    raise
                finally:
                    if tok is not None:
                        reset(tok)
                if st is not None:
                    end(st, r)
                return r
            return send
        return make

    def single_sync(o):
        def _send_single_request(self, request, *a, **k):
            hop(request)
            return o(self, request, *a, **k)
        return _send_single_request

    def single_async(o):
        async def _send_single_request(self, request, *a, **k):
            hop(request)
            return await o(self, request, *a, **k)
        return _send_single_request

    for cls, mk_send, mk_single in ((m.Client, send_sync, single_sync), (m.AsyncClient, send_async, single_async)):
        per_hop = "_send_single_request" in cls.__dict__
        if per_hop:
            _swap(rec, cls, "_send_single_request", mk_single)
        _swap(rec, cls, "send", mk_send(per_hop))


def _hook_aiohttp(rec, m):
    """aiohttp: ClientSession._request 가 요청 하나, ClientRequest.send 가 실제로 한 번 보내는 곳"""
    def request(o):
        async def _request(self, method, str_or_url, *a, **k):
            if not rec.on:
                return await o(self, method, str_or_url, *a, **k)
            st = tok = None
            try:
                url = str_or_url
                try:
                    url = self._build_url(str_or_url)  # base_url 을 쓰는 세션
                except Exception:  # noqa: BLE001
                    pass
                st = net_begin(rec, method, url, getattr(url, "host", None), sys._getframe(1))
                if st is not None:
                    if isinstance(k.get("data"), (str, bytes, bytearray)):
                        st.req = k["data"]
                    elif k.get("json") is not None:
                        st.req = json.dumps(k["json"], ensure_ascii=False, default=str)
                    tok = _NET_CUR.set(st)
            except Exception:  # noqa: BLE001
                pass
            try:
                r = await o(self, method, str_or_url, *a, **k)
            except BaseException as e:
                if st is not None:
                    rec.net(st, 0, e)
                raise
            finally:
                if tok is not None:
                    try:
                        _NET_CUR.reset(tok)
                    except Exception:  # noqa: BLE001
                        pass
            if st is not None:
                rec.net(st, getattr(r, "status", 0))  # 응답 본문은 스트림이라 남기지 않는다
            return r
        return _request

    def send(o):
        def send(self, *a, **k):  # 코루틴을 그대로 돌려준다 (헤더는 부르기 전에 넣는다)
            try:
                st = _NET_CUR.get()
                if st is not None and not st.done and rec.on:
                    net_hop(rec, st, self.headers, self.url.host)
            except Exception:  # noqa: BLE001
                pass
            return o(self, *a, **k)
        return send

    req = getattr(getattr(m, "client_reqrep", None), "ClientRequest", None) or getattr(m, "ClientRequest", None)
    if req is not None and hasattr(req, "send"):
        _swap(rec, req, "send", send)
    _swap(rec, m.ClientSession, "_request", request)


def _wsgi(rec):
    def make(o):
        def call(self, environ, *a, **k):
            tok = None
            if rec.on:
                try:
                    tok = tp_inbound(rec, environ.get("HTTP_TRACEPARENT"), environ.get("REQUEST_METHOD"), (environ.get("SCRIPT_NAME") or "") + (environ.get("PATH_INFO") or ""))
                except Exception:  # noqa: BLE001
                    pass
            try:
                return o(self, environ, *a, **k)
            finally:
                if tok is not None:
                    tp_done(tok)
        return call
    return make


def _asgi(rec):
    def make(o):
        async def call(self, scope, *a, **k):
            tok = None
            if rec.on:
                try:
                    if scope.get("type") == "http":
                        header = next((v for n, v in scope.get("headers") or () if bytes(n).lower() == b"traceparent"), None)
                        tok = tp_inbound(rec, header, scope.get("method"), scope.get("path"))
                except Exception:  # noqa: BLE001
                    pass
            try:
                return await o(self, scope, *a, **k)
            finally:
                if tok is not None:
                    tp_done(tok)
        return call
    return make


def hook_http(rec):
    """기록하는 동안만: 나가는 HTTP(http.client · httpx · aiohttp)와 들어오는 요청(Starlette · Flask · Django)을 감싼다. stop 때 되돌린다"""
    import importlib.abc
    import importlib.util

    hooks = {
        "http.client": _hook_httpclient,
        "httpx": _hook_httpx,
        "aiohttp": _hook_aiohttp,
        "starlette.applications": lambda r, m: _swap(r, m.Starlette, "__call__", _asgi(r)),  # FastAPI 도 여기를 지난다
        "flask": lambda r, m: [_swap(r, m.Flask, n, _wsgi(r)) for n in ("wsgi_app", "__call__")],
        "django.core.handlers.wsgi": lambda r, m: _swap(r, m.WSGIHandler, "__call__", _wsgi(r)),
        "django.core.handlers.asgi": lambda r, m: _swap(r, m.ASGIHandler, "__call__", _asgi(r)),
        "django.test.client": lambda r, m: [_swap(r, m.ClientHandler, "__call__", _wsgi(r)), _swap(r, m.AsyncClientHandler, "__call__", _asgi(r))],  # 테스트 클라이언트
    }

    def apply(name):
        m = sys.modules.get(name)
        if m is None or name in rec.hooked or rec.done:
            return
        try:
            hooks[name](rec, m)
            rec.hooked.add(name)
        except AttributeError:  # 아직 불러오는 중인 모듈: 다음에 다시
            pass
        except Exception as e:  # noqa: BLE001
            rec.hooked.add(name)
            rec.notes.append(f"HTTP 감싸기 실패 {name}: {e!r}")

    def sweep():
        for name in hooks:
            if name not in rec.hooked and name in sys.modules:
                apply(name)

    sweep()

    class Finder(importlib.abc.MetaPathFinder):  # 기록 중에 처음 불러오는 모듈
        def find_spec(self, name, path, target=None):
            try:
                if len(rec.hooked) < len(hooks):
                    sweep()
            except Exception:  # noqa: BLE001
                pass
            if name not in hooks or name in rec.hooked:
                return None
            try:
                sys.meta_path.remove(self)
            except ValueError:
                return None
            try:
                spec = importlib.util.find_spec(name)
            except Exception:  # noqa: BLE001
                return None
            finally:
                sys.meta_path.insert(0, self)
            if spec is None or spec.loader is None or not hasattr(spec.loader, "exec_module"):
                return None
            orig = spec.loader.exec_module

            def exec_module(module, _o=orig, _n=name):
                _o(module)
                try:
                    if rec.on:
                        apply(_n)
                except Exception:  # noqa: BLE001
                    pass
            try:
                spec.loader.exec_module = exec_module
            except Exception:  # noqa: BLE001
                pass
            return spec

    if rec.finder is None:
        rec.finder = Finder()
        sys.meta_path.insert(0, rec.finder)


def unhook_http(rec):
    """감싼 것을 원래대로 (다른 도구가 그 위를 다시 감쌌으면 두고, 감싼 것은 기록이 꺼져 있으면 그대로 통과시킨다)"""
    for owner, name, orig, w, had in reversed(rec.patched):
        try:
            if owner.__dict__.get(name) is w:
                if had:
                    setattr(owner, name, orig)
                else:
                    delattr(owner, name)
        except Exception:  # noqa: BLE001
            pass
    rec.patched = []
    rec.hooked = set()
    if rec.finder is not None:
        try:
            sys.meta_path.remove(rec.finder)
        except ValueError:
            pass
        rec.finder = None


REC = None


def recorder():
    global REC
    if REC is None:
        REC = Recorder(os.environ.get("KEDOVI_TRACE_ROOT") or os.getcwd(), os.environ.get("KEDOVI_TRACE_OUT") or "kedovi-trace.json",
                       int(os.environ.get("KEDOVI_TRACE_MAX_STEPS") or 5000), int(os.environ.get("KEDOVI_TRACE_MAX_HITS") or 30))
        if os.environ.get("KEDOVI_TRACE_SQL", "on") != "off":
            hook_sql(REC)
    return REC


def _timed(rec, q, params, fn):
    t = time.perf_counter()
    try:
        r = fn()
    except Exception:
        rec.sql(q, params, (time.perf_counter() - t) * 1000, False)
        raise
    rec.sql(q, params, (time.perf_counter() - t) * 1000)
    return r


def hook_sql(rec):
    """sqlite3 · psycopg(3) · SQLAlchemy 를 기록하는 동안만 감싼다"""
    import importlib.abc
    import importlib.util

    def sqlite(m):
        if getattr(m, "_kedovi", False):
            return
        base_cur, base_con = m.Cursor, m.Connection

        class Cursor(base_cur):
            def execute(self, q, p=(), /):
                return _timed(rec, q, p, lambda: base_cur.execute(self, q, p))

            def executemany(self, q, ps, /):
                ps = list(ps)
                return _timed(rec, q, ps, lambda: base_cur.executemany(self, q, ps))

        class Connection(base_con):
            def cursor(self, factory=Cursor):
                return base_con.cursor(self, factory)

            def execute(self, q, p=(), /):
                return self.cursor().execute(q, p)

            def executemany(self, q, ps, /):
                return self.cursor().executemany(q, ps)

        orig = m.connect

        def connect(*a, **k):
            k.setdefault("factory", Connection)
            return orig(*a, **k)

        for k in (Cursor, Connection):
            k.__module__, k.__qualname__ = "sqlite3", k.__name__
        m.connect = connect
        m._kedovi = True

    def psycopg(m):
        for name in ("Cursor", "AsyncCursor", "ServerCursor"):
            cls = getattr(m, name, None)
            if cls is None or getattr(cls, "_kedovi", False):
                continue
            orig = cls.execute
            if name == "AsyncCursor":
                async def ex(self, query, params=None, *a, _o=orig, **k):
                    t = time.perf_counter()
                    try:
                        r = await _o(self, query, params, *a, **k)
                    except Exception:
                        rec.sql(query, params, (time.perf_counter() - t) * 1000, False)
                        raise
                    rec.sql(query, params, (time.perf_counter() - t) * 1000)
                    return r
            else:
                def ex(self, query, params=None, *a, _o=orig, **k):
                    return _timed(rec, query, params, lambda: _o(self, query, params, *a, **k))
            cls.execute = ex
            cls._kedovi = True

    def sqlalchemy(m):
        try:
            from sqlalchemy import event
            from sqlalchemy.engine import Engine
        except Exception:
            return
        if getattr(Engine, "_kedovi", False):
            return
        Engine._kedovi = True

        def before(conn, cursor, statement, parameters, context, executemany):
            conn.info["_kedovi_t"] = time.perf_counter()

        def after(conn, cursor, statement, parameters, context, executemany):
            rec.sql(statement, parameters, (time.perf_counter() - conn.info.pop("_kedovi_t", time.perf_counter())) * 1000)

        event.listen(Engine, "before_cursor_execute", before)
        event.listen(Engine, "after_cursor_execute", after)

    hooks = {"sqlite3": sqlite, "psycopg": psycopg, "sqlalchemy.engine": sqlalchemy}
    rec_sql_direct = {"sqlalchemy.engine"}  # sqlalchemy 는 sqlite3 를 직접 쓰므로 sqlite 감싸기와 겹친다
    for name, fn in hooks.items():
        if name in sys.modules:
            try:
                fn(sys.modules[name])
            except Exception as e:  # noqa: BLE001
                rec.notes.append(f"SQL 감싸기 실패 {name}: {e!r}")

    class Finder(importlib.abc.MetaPathFinder):
        def find_spec(self, name, path, target=None):
            if name not in hooks:
                return None
            sys.meta_path.remove(self)
            try:
                spec = importlib.util.find_spec(name)
            finally:
                sys.meta_path.insert(0, self)
            if spec is None or spec.loader is None:
                return None
            orig = spec.loader.exec_module

            def exec_module(module, _o=orig, _n=name):
                _o(module)
                try:
                    hooks[_n](module)
                except Exception as e:  # noqa: BLE001
                    rec.notes.append(f"SQL 감싸기 실패 {_n}: {e!r}")
            spec.loader.exec_module = exec_module
            return spec

    sys.meta_path.insert(0, Finder())
    del rec_sql_direct


# ── pytest 플러그인 (-p kedovi_trace) ──
def pytest_configure(config):
    recorder()


def _wanted(item):
    want = os.environ.get("KEDOVI_TRACE_TEST", "")
    if not want:
        return True
    base = item.nodeid.split("[", 1)[0]  # 매개변수화된 테스트는 첫 회차를 기록한다
    return item.nodeid == want or item.nodeid.endswith(want) or base == want or base.endswith(want) or item.name == want or getattr(item, "originalname", None) == want


try:
    import pytest

    @pytest.hookimpl(hookwrapper=True)
    def pytest_runtest_call(item):
        rec = recorder()
        if rec.done or not _wanted(item):
            yield
            return
        rec.start()
        try:
            yield
        finally:
            rec.stop()
except ImportError:  # pytest 없이 서버 모드로만
    pass


def pytest_sessionfinish(session, exitstatus):
    rec = recorder()
    if not rec.done:
        rec.notes.append("기록할 테스트가 실행되지 않음 (이름 확인)")
        rec.stop()


# ── 서버 모드: python -m kedovi_trace <모듈> [인자…] ──
def _serve():
    import runpy
    rec = recorder()
    if len(sys.argv) < 2:
        print("사용법: python -m kedovi_trace <모듈> [인자…]", file=sys.stderr)
        sys.exit(2)

    def control():
        for line in sys.stdin:
            cmd = line.strip()
            if cmd == "start":
                rec.start()
                print("ARMED", flush=True)
            elif cmd == "stop":
                rec.stop()
                print("WRITTEN", flush=True)
                os._exit(0)
        if not rec.done:
            rec.stop("표준 입력이 닫혀 멈춤")
        os._exit(0)

    rec.install()
    threading.Thread(target=control, daemon=True).start()
    print("ATTACHED", flush=True)
    target = sys.argv[1]
    sys.argv = sys.argv[1:]
    if target.endswith(".py"):  # python manage.py runserver …
        sys.path.insert(0, os.path.dirname(os.path.abspath(target)))
        runpy.run_path(target, run_name="__main__")
    else:  # uvicorn · flask · gunicorn … (모듈)
        sys.path.insert(0, os.getcwd())
        runpy.run_module(target, run_name="__main__", alter_sys=True)


if __name__ == "__main__":
    _serve()
