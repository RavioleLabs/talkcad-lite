"""talkcad-mcp: your own AI works in your TalkCAD space (https://talkcad.raviolelabs.com), from your computer.

    talkcad-mcp https://talkcad.raviolelabs.com/mcp/<your key>

It runs on your machine over stdio and talks to the site with the key of your space, which the TalkCAD page shows under
"Connect your AI". Every tool works on the part named by `part` (its name or its code, K7F2); without it, on the part this
session already works on, else on the one open in the page. Exports are saved on your disk."""
import functools
import inspect
import io
import http.client
import json
import os
import re
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
import webbrowser

from mcp.server.mcpserver import Context, Image, MCPServer
from mcp.types import Icon
from mcp.server.mcpserver.exceptions import ToolError

__version__ = "3.0.0"
AUTHOR = "claude"
ME = uuid.uuid4().hex[:12]            # this AI session, for the page
STATE = {"part": None, "client": ""}  # the part it works on, the name of the program it runs in
SITE, KEY = "", ""

mcp = MCPServer("talkcad", title="TalkCAD", description="CAD with your own AI: parts, dimensioned drawings, STEP and STL.", website_url="https://talkcad.raviolelabs.com",
                icons=[Icon(src="https://talkcad.raviolelabs.com/a/mark.png", mime_type="image/png", sizes=["256x256"]), Icon(src="https://talkcad.raviolelabs.com/a/mark.svg", mime_type="image/svg+xml", sizes=["any"])],
                version=__version__, instructions=(
    "TalkCAD is a parametric CAD in the human's browser: you and the human work on the same part, live. "
    "Every part has a short code such as K7F2: when the human gives one, pass it as `part`. Without a code, they mean the "
    "part open in their page: call cad_active at the start of each new request, it says which one, what they selected and "
    "what the part is made of. Later calls stay on that part. "
    "Read cad_guide once before the first change. Change a part only through cad_apply, read the report it returns, "
    "look with cad_render, and check the dimensioned drawing with cad_drawing. "
    "When the human wants to work from the page (\"listen to TalkCAD\", \"work with me in TalkCAD\"), call cad_listen: it "
    "gives what they write there. Do it, answer with cad_reply, call cad_listen again, and go on until they stop. "
    "If no page is open, cad_open shows one."))


def address(text):
    """(site, key) of the address TalkCAD shows: https://<site>/mcp/<key>, or the private link /w/<key>."""
    m = re.fullmatch(r"(https://[^/\s]+|http://(?:127\.0\.0\.1|localhost):\d+)/(?:mcp|w)/([a-z2-7]{32})/?", (text or "").strip())
    if not m:
        raise ValueError("the address looks like https://talkcad.raviolelabs.com/mcp/... : copy it from TalkCAD, \"Connect your AI\"")
    return m.groups()


class Away(ToolError):
    """No answer from the site, for now."""


def _call(method, path, body=None, raw=False, timeout=120):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(SITE + path, data=data, method=method, headers={
        "Content-Type": "application/json", "Authorization": f"Bearer {KEY}", "X-TalkCAD-Agent": ME, "User-Agent": f"talkcad-mcp/{__version__}"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            payload = r.read()
            return (payload, dict(r.headers)) if raw else json.loads(payload)
    except urllib.error.HTTPError as e:
        try:
            msg = json.loads(e.read()).get("error")
        except ValueError:
            msg = str(e)
        raise (Away if e.code in (502, 503, 504, 520, 521, 522, 523, 524, 530) else ToolError)(msg)
    except (OSError, http.client.HTTPException) as e:
        raise Away(f"TalkCAD does not answer at {SITE}: {getattr(e, 'reason', e)}")


def _link(what, **body):
    return _call("POST", f"/api/link/{what}", {"agent": ME, "client": STATE["client"], **body})


def _q(name):
    return urllib.parse.quote(name, safe="")


def _doc(part):
    return f"/api/docs/{_q(part)}"


def _beat():
    """Tells the page this session is there, as long as it lives."""
    while True:
        try:
            _call("POST", "/api/link/beat", {"agent": ME, "client": STATE["client"], "part": None}, timeout=5)
        except Exception:  # no network for a moment: nobody to tell
            pass
        time.sleep(5)


def _work_on(ref):
    """The part a call is about: the one named, else the one this session works on, else the one on screen."""
    if ref:
        STATE["part"] = _call("GET", "/api/resolve?ref=" + _q(ref))["part"]
    elif STATE["part"] is None or STATE["part"] not in _call("GET", "/api/docs")["documents"]:
        front = _call("GET", "/api/active")
        if not front["part"]:
            known = ", ".join(front["parts"]) or "none yet"
            raise ToolError(f"no part is open in the human's page (parts: {known}). Name one, make one with cad_create, or show the page with cad_open.")
        STATE["part"] = front["part"]
    return STATE["part"]


def _detail(tool, args):
    """One line for the page: what this call does."""
    if tool == "cad_apply":
        parts = []
        for op in args.get("ops") or []:
            kind = op.get("op", "?") if isinstance(op, dict) else "?"
            if kind == "add_feature":
                f = op.get("feature") or {}
                parts.append(f"+ {f.get('type', '?')} {f.get('id', '')}")
            elif kind == "set_param":
                parts.append(f"{op.get('name')} = {op.get('value')}")
            elif kind == "set_params":
                ps = op.get("params") or {}
                parts.append(", ".join(f"{k} = {v}" for k, v in ps.items()) if len(ps) < 4 else f"{len(ps)} dimensions")
            elif kind != "set_meta":
                parts.append(f"{kind} {op.get('id', '')}".strip())
        return ("try: " if args.get("dry_run") else "") + "; ".join(parts)[:300]
    if tool == "cad_render":
        return str(args.get("view") or "iso")
    if tool in ("cad_face_info", "cad_measure"):
        return ", ".join(str(v) for v in args.values() if v)[:120]
    return ""


def tool(fn):
    """A tool that works on a part: finds the part, shows the call in the page, stops when the human pressed Stop."""
    @functools.wraps(fn)
    def run(*args, part="", **kw):
        name = _work_on(part)
        bound = inspect.signature(fn).bind_partial(*args, **kw).arguments
        if _link("tool", part=name, tool=fn.__name__, detail=_detail(fn.__name__, bound)).get("stopped"):
            raise ToolError("The human pressed Stop in TalkCAD: stop here, change nothing more, and wait for what they say next.")
        try:
            return fn(*args, part=name, **kw)
        finally:
            _link("tool_over", part=name)
    return mcp.tool()(run)


def _json(x):
    return json.dumps(x, indent=1, ensure_ascii=False)


# ---- which part, and what the human wants

@mcp.tool()
def cad_active(ctx: Context) -> str:
    """The part the human has in front of them right now: its name and code, its state (parameters, features, faces,
    errors) and what they selected. Call it at the start of each new request: "this part", "here", "that hole" mean
    what is on their screen. The next calls stay on this part until you name another one or call this again."""
    _who(ctx)
    front = _call("GET", "/api/active")
    if not front["part"]:
        return _json({"part": None, "parts": front["parts"], "page": front["url"],
                      "next": "No part is on screen. cad_create makes one, cad_open shows the page."})
    STATE["part"] = front["part"]
    desc = _call("GET", _doc(front["part"]) + "/describe?brief=1")
    sel = _call("GET", _doc(front["part"]) + "/selection")["selection"]
    return _json({"part": front["part"], "code": front["code"], "page": front["url"], "page_open": front["pages"] > 0, "selection": sel, **desc})


@mcp.tool()
def cad_open(ctx: Context, part: str = "") -> str:
    """Show the page to the human: opens it in their browser, on a part (its name or code) or on the last one."""
    _who(ctx)
    front = _call("GET", "/api/active")
    ref = _call("GET", "/api/resolve?ref=" + _q(part)) if part else front
    if front["pages"] and ref["part"]:  # a page is there already: it goes to that part
        ref = _link("open", part=ref["part"])
    else:
        webbrowser.open(f"{SITE}/w/{KEY}")
    STATE["part"] = ref["part"] or STATE["part"]
    return _json({"part": ref["part"], "code": ref["code"], "page": ref["url"], "parts": front["parts"]})


@mcp.tool()
async def cad_listen(ctx: Context, part: str = "", wait_seconds: int = 50) -> str:
    """Wait for what the human writes in the TalkCAD page, and get it. Without `part`, on any part: the answer
    says which one. Do what they ask with the other tools, answer with cad_reply, then call cad_listen again. When
    nothing came in wait_seconds, call it again to keep listening, unless the human told you to stop."""
    import anyio
    _who(ctx)
    ref = (await anyio.to_thread.run_sync(lambda: _call("GET", "/api/resolve?ref=" + _q(part))))["part"] if part else None
    end, lost = time.time() + max(5, min(wait_seconds, 3600)), 0
    while time.time() < end:
        try:
            got = await anyio.to_thread.run_sync(lambda: _link("listen", part=ref, wait=min(20, max(1, end - time.time()))))
            lost = 0
        except Away:  # the site was just updated, or the line was cut: nothing is lost, the message waits there
            lost += 1
            if lost > 5:
                raise
            await anyio.sleep(3)
            continue
        if got.get("message"):
            STATE["part"] = got["part"]
            files = got.pop("attachments") or []
            if files:
                got["attachments"] = files
                got["attachments_note"] = "Look at each with cad_attachment(name=...) before you build."
            if got.get("looking_at") == "plan":
                got["looking_at"] = ("the 2D drawing of this part: read it with cad_drawing, change its dimensions, tolerances and sections with "
                                     "cad_apply (add_dim, set_tolerance...) and cad_drawing_edit")
            desc = await anyio.to_thread.run_sync(lambda: _call("GET", _doc(got["part"]) + "/describe?brief=1"))
            return _json({**{k: v for k, v in got.items() if v}, "the_part_now": desc, "then": "cad_reply, then cad_listen again"})
        await ctx.report_progress(time.time(), None, "listening")
    return _json({"message": None, "next": "Nothing yet. Call cad_listen again to keep listening."})


@mcp.tool()
def cad_reply(ctx: Context, text: str, part: str = "") -> str:
    """Answer the human in the page's conversation, once the work is done: one to three short sentences, in their
    language, with the main dimensions and the choices you made for them."""
    _who(ctx)
    _link("reply", part=_work_on(part), text=text)
    return "Shown in the page. Call cad_listen for their next message."


@mcp.tool()
def cad_ask(ctx: Context, questions: list[dict], part: str = "", wait_seconds: int = 80) -> str:
    """Ask the human in the page, with a button per answer, and wait for what they choose. Only for what changes the part
    and that nobody but them can know (which face, which thread, what it must fit). questions: 1 to 4 of
    {"question": "Which screws hold it?", "header": "Screws", "options": [{"label": "M6", "description": "6.6 mm
    clearance hole", "recommended": true}, {"label": "M8"}], "multi": false}. They can always write another answer."""
    _who(ctx)
    name = _work_on(part)
    got = _link("ask", part=name, questions=questions, wait=max(20, min(wait_seconds, 80)))["answers"]
    return got or "No answer yet. Take the values you advise and say so, or call cad_listen: their answer will come as a message."


def _who(ctx):
    """The program this session runs in, for the page ("Claude is listening")."""
    if not STATE["client"]:
        try:
            info = ctx.session.client_params
            info = getattr(info, "client_info", None) or getattr(info, "clientInfo", None)
            STATE["client"] = str(getattr(info, "title", None) or getattr(info, "name", "") or "")[:40]
        except Exception:
            pass


# ---- the manual, the parts

@mcp.tool()
def cad_guide(feature: str = "") -> str:
    """The manual: conventions (units, axes, face names, references, frames), every feature type with
    examples, operations, materials and threads. Pass a feature type for just that entry."""
    cat = _call("GET", "/api")
    if feature:
        if feature in cat["features"]:
            return _json({feature: cat["features"][feature], "_common": cat["features"]["_common"]})
        if feature in ("shapes", "operations", "materials", "threads", "views"):
            return _json(cat[feature])
        return f"unknown entry {feature!r}: features {', '.join(k for k in cat['features'] if k[0] != '_')}, or shapes, operations, materials, threads, views"
    return cat["guide"] + "\n\nCATALOG\n" + _json({k: cat[k] for k in ("features", "shapes", "operations", "views")}) + \
        "\n\nMATERIALS " + ", ".join(cat["materials"]) + "\nTHREADS " + ", ".join(cat["threads"])


@mcp.tool()
def cad_list() -> str:
    """The parts, with their codes, and the one on the human's screen."""
    d = _call("GET", "/api/docs")
    return _json({"parts": d["codes"], "on_screen": _call("GET", "/api/active")["part"]})


@mcp.tool()
def cad_create(ctx: Context, name: str, description: str = "", document: dict | None = None) -> str:
    """Create a part, and show it to the human. name: letters, digits, - and _ (say what it is: motor_bracket; the
    drawing's title reads "Motor bracket", set_meta designation changes it).
    Optionally a full document {params, material, features}; building step by step with cad_apply shows better."""
    _who(ctx)
    out = _call("POST", "/api/docs", {"name": name, "description": description, "document": document, "author": AUTHOR})
    STATE["part"] = out["name"]
    front = _call("GET", "/api/active")
    if not front["pages"]:
        out["page"] = "No page is open: cad_open shows the part to the human."
    return _json(out)


@tool
def cad_describe(*, part: str = "") -> str:
    """Everything about a part: params (raw and resolved), per-feature status with errors and hints,
    mass, volume, bounding box, and what every face is, like: bore Ø42 along Y, y -10 to 15."""
    return _json(_call("GET", _doc(part) + "/describe?brief=1"))


@tool
def cad_get_document(*, part: str = "") -> str:
    """The raw JSON document (params, material, features) and its revision."""
    return _json(_call("GET", _doc(part)))


@tool
def cad_apply(ops: list[dict], message: str = "", dry_run: bool = False, base_rev: int | None = None, *, part: str = "") -> str:
    """Apply operations atomically (all or nothing), rebuild, and return the report: the features you
    touched or that came out different, what each of their faces is (diameter, axis, where it starts and ends), errors with
    hints, features this change broke or fixed, mass and bounding box. cad_describe gives the whole part.
    ops: [{"op": "add_feature", "feature": {...}}, {"op": "set_param", "name": "T", "value": 8}, ...]
    (see cad_guide('operations')). The human sees each call build in front of them: a few features per call, in the
    order one would make the part. dry_run: rebuild and report without saving. base_rev: refuse if the human changed
    the part since that revision."""
    return _json(_call("POST", _doc(part) + "/ops", {"ops": ops, "author": AUTHOR, "message": message or None, "dry_run": dry_run, "base_rev": base_rev, "brief": True}))


@tool
def cad_render(view: str = "iso", labels: str = "all", highlight: str = "", section: str = "", width: int = 900, height: int = 700, *, part: str = ""):
    """Look at the part. view: iso, iso_back, iso_below, front, back, right, left, top, bottom, or
    '{"azimuth": -30, "elevation": 20}'. labels: 'all', '' for none, or references like 'holes,boss'
    to name only those faces on the image. highlight: references drawn in orange. section: cut the part open to see inside,
    'Y' (through its middle), 'Y=0' or 'X=12.5'; the half in front of the eye is removed and the cut drawn in orange."""
    q = urllib.parse.urlencode({"view": view, "labels": labels, "highlight": highlight, "section": section, "w": width, "h": height})
    png, headers = _call("GET", _doc(part) + f"/render?{q}", raw=True)
    extra = f"  human_changes: {headers['X-Human-Changes']}" if headers.get("X-Human-Changes") else ""
    return [Image(data=png, format="png"), f"labeled faces: {headers.get('X-Labels', '[]')}{extra}"]


@tool
def cad_drawing(page: int = 1, *, part: str = "") -> str:
    """The part's 2D drawing as text: every dimension shown (key, text, value, parameter, feature, tolerance),
    the check (dimensions a machinist still needs, texts over each other), sections, hidden dimensions, the
    designation, and the functional dimensions of the part (functional_dims: add_dim / update_dim / delete_dim /
    set_dims through cad_apply). Read it before changing the drawing, and again after."""
    return _json(_call("GET", _doc(part) + f"/drawing/info?page={page}"))


@tool
def cad_drawing_edit(hide: list[str] | None = None, show: list[str] | None = None, show_all: bool = False, move: dict | None = None,
                     reset: str = "", positions: str = "", add_section: dict | None = None, remove_section: str = "", *, part: str = "") -> str:
    """Change the drawing's layout (not the part): hide or show dimensions by their key (from cad_drawing), move one
    ({"key", "dx", "dy"} in mm on the sheet), put one back where the drawing puts it (reset=key), how hole positions
    are dimensioned (positions: auto, parallel, running, ordinates, centered), add a section
    ({"axis": "front"|"top"|"right", "pos": mm}) or remove one (its id). Tolerances and the designation are part
    of the part: cad_apply set_tolerance / set_meta. The human sees the drawing change live."""
    done = []

    def layout(what, **body):
        _call("POST", _doc(part) + "/drawing/move", body, raw=True)
        done.append(what)
    for k in hide or []:
        layout(f"hidden {k}", key=k, hide=True)
    for k in show or []:
        layout(f"shown {k}", key=k, unhide=True)
    if show_all:
        layout("all shown", unhide_all=True)
    if move:
        layout(f"moved {move.get('key')}", key=move.get("key"), dx=move.get("dx", 0), dy=move.get("dy", 0))
    if reset:
        layout(f"reset {reset}", key=reset, reset=True)
    if positions:
        layout(f"positions {positions}", style=positions)
    if add_section:
        r = _call("POST", _doc(part) + "/drawing/sections", {"action": "add", **add_section})
        done.append(f"section {r.get('id')} on page {r.get('page')}")
    if remove_section:
        _call("POST", _doc(part) + "/drawing/sections", {"action": "delete", "id": remove_section})
        done.append(f"section {remove_section} removed")
    return _json({"done": done, "check": _call("GET", _doc(part) + "/drawing/info").get("check")})


@tool
def cad_selection(*, part: str = "") -> str:
    """What the human selected in the page: face names, types, and the clicked point both in world
    coordinates and in the face frame (ready for hole points or sketches on that face)."""
    return _json(_call("GET", _doc(part) + "/selection"))


@tool
def cad_face_info(ref: str, *, part: str = "") -> str:
    """Details of faces matching a reference: type, area, center, normal, frame and extent in the
    frame (planar), radius and axis (cylinders)."""
    return _json(_call("GET", _doc(part) + f"/face?ref={urllib.parse.quote(ref)}"))


@tool
def cad_measure(a: str, b: str = "", *, part: str = "") -> str:
    """Measure between two face references (distance, angle, plane gap, diameters) or describe one."""
    return _json(_call("POST", _doc(part) + "/measure", {"a": a, "b": b or None}))


@tool
def cad_point(refs: list[str], note: str = "", *, part: str = "") -> str:
    """Point at faces in the human's page (they glow, with your note), to show what you mean."""
    return _json(_call("POST", _doc(part) + "/highlight", {"refs": refs, "note": note, "author": AUTHOR}))


@tool
def cad_undo(*, part: str = "") -> str:
    """Undo the last change (whoever made it)."""
    return _json(_call("POST", _doc(part) + "/undo", {"author": AUTHOR}))


@tool
def cad_redo(*, part: str = "") -> str:
    """Redo the last undone change."""
    return _json(_call("POST", _doc(part) + "/redo", {"author": AUTHOR}))


@tool
def cad_history(limit: int = 30, *, part: str = "") -> str:
    """Recent changes with their author (human or claude) and what they did."""
    return _json(_call("GET", _doc(part) + f"/history?limit={limit}"))


@tool
def cad_export(format: str = "step", folder: str = "", *, part: str = "") -> str:
    """Save the part on this computer: step (exact solid, for other CAD and machining), stl (3D printing) or svg (the
    dimensioned drawing). folder: an absolute path, for example the human's project; by default ~/TalkCAD. A file that
    is already there is never replaced."""
    if format not in ("step", "stl", "svg"):
        raise ToolError("format must be step, stl or svg")
    folder = os.path.abspath(os.path.expanduser(folder or "~/TalkCAD"))
    if not os.path.isdir(folder):
        if folder != os.path.abspath(os.path.expanduser("~/TalkCAD")):
            raise ToolError(f"no folder {folder!r}")
        os.makedirs(folder)
    data, _ = _call("GET", _doc(part) + ("/drawing.svg" if format == "svg" else f"/export?format={format}&download=1"), raw=True)
    stem, k = re.sub(r"[^A-Za-z0-9_-]", "_", part) + ("_drawing" if format == "svg" else ""), 1
    path = os.path.join(folder, f"{stem}.{format}")
    while os.path.exists(path):
        k += 1
        path = os.path.join(folder, f"{stem}_{k}.{format}")
    with open(path, "xb") as fh:
        fh.write(data)
    return _json({"path": path, "bytes": len(data)})


@tool
def cad_attachment(name: str = "", *, part: str = ""):
    """Files the human attached in the page (drawings, photos of hand sketches, PDFs). Without a name:
    the list. With a name: look at it (images and PDF pages come back as images)."""
    files = _call("GET", _doc(part) + "/files")["files"]
    if not name:
        return _json(files)
    info = next((f for f in files if f["name"] == name), None)
    if info is None:
        return f"no attachment {name!r}: {', '.join(f['name'] for f in files) or 'none'}"
    if info["kind"] not in ("image", "pdf"):
        return _json(info)
    data, _ = _call("GET", _doc(part) + f"/files/{_q(name)}", raw=True)
    return [Image(data=img, format="png" if img[:4] == b"\x89PNG" else "jpeg") for img in (_pages(data) if info["kind"] == "pdf" else [_picture(data)])]


def _pages(data, most=4, width=1600):
    """The first pages of a PDF, as pictures."""
    import pypdfium2
    pdf, out = pypdfium2.PdfDocument(data), []
    for i in range(min(len(pdf), most)):
        buf = io.BytesIO()
        pdf[i].render(scale=width / max(pdf[i].get_width(), 1)).to_pil().convert("RGB").save(buf, "PNG", optimize=True)
        out.append(buf.getvalue())
    return out


def _picture(data, side=1600):
    """A photo the right way up, no larger than an AI needs."""
    from PIL import Image as Photo, ImageOps
    im = ImageOps.exif_transpose(Photo.open(io.BytesIO(data)))
    im.thumbnail((side, side))
    buf = io.BytesIO()
    if im.mode in ("RGBA", "LA", "P"):
        im.convert("RGBA").save(buf, "PNG", optimize=True)
    else:
        im.convert("RGB").save(buf, "JPEG", quality=88)
    return buf.getvalue()


@mcp.prompt(name="work", title="Work with me in TalkCAD")
def work(part: str = "") -> str:
    """Listen to what I write in the TalkCAD page, and do it."""
    return (f"Work with me in TalkCAD{' on part ' + part if part else ''}. Open the page if none is open (cad_open), read cad_guide once, then "
            "call cad_listen" + (f"(part={part!r})" if part else "") + ", do what I write there, answer with cad_reply, and listen again until I say stop.")


def main():
    global SITE, KEY
    arg = sys.argv[1] if len(sys.argv) > 1 else os.environ.get("TALKCAD_ADDRESS", "")
    if arg in ("--version", "-V"):
        return print(__version__)
    if arg in ("-h", "--help"):
        return print(__doc__)
    try:
        SITE, KEY = address(arg)
    except ValueError as e:
        sys.exit(f"talkcad-mcp: {e}")
    threading.Thread(target=_beat, daemon=True).start()
    mcp.run()


if __name__ == "__main__":
    main()
