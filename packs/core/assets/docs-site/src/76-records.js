/* 기록 탭 (이 PC 서버 전용): 보고(kedovi report) · 로드맵 · 핸드오프 + 나 공간의 요청작업(kedovi requests).
   자료는 kedovi docs serve 의 /_api/local/… 가 그때그때 읽어 준다 (lib/sitelocal.js). 사이트 빌드에는 없다: 보고(.agents/reports)는 이 PC 에만 있고(커밋 안 함),
   요청작업(.agents/requests, 나 공간 메뉴)도 이 PC 에만 있다. 핸드오프 · 로드맵(handoffs/)은 커밋하는 기록이지만 세션마다 바뀌어 빌드에 굽지 않고 작업 폴더를 읽는다.
   목록 = 표 한 장, 한 건 = 문서와 같은 본문. 주소: _/reports.html?f=<날짜>/<시각>.md · _/handoffs.html?f=<경로> · _/requests.html */
(function () {
  "use strict";
  var DS = window.DS, html = DS.html, H = DS.hooks, V = DS.VIEWS, C = DS.V;
  var Head = C.Head, Tbl = C.Tbl, Empty = C.Empty, Note = C.Note, Card = C.Card, U = C.U;
  var enc = encodeURIComponent;

  /* /_api/local/<길> 읽기 (15초마다 다시: 에이전트가 쓰는 중인 보고 · 장부가 보이게) → [자료 | null, 다시 읽기] */
  function useLocal(q) {
    var s = H.useState(null), data = s[0], set = s[1];
    var load = H.useCallback(function () {
      return fetch(DS.url("_api/local/" + q), { cache: "no-store" }).then(function (r) { return r.json(); })
        .then(function (j) { set(j && j.ok ? j : { ok: false, error: (j && j.error) || "읽지 못했습니다" }); }, function (e) { set({ ok: false, error: String(e.message || e) }); });
    }, [q]);
    H.useEffect(function () {
      set(null); load();
      var t = setInterval(load, 15000);
      return function () { clearInterval(t); };
    }, [q]);
    return [data, load];
  }
  var Loading = function () { return html`<div class="view"><p class="muted-s">불러오는 중…</p></div>`; };
  /* 이 PC 서버가 아니면 안내만 (Pages · 파일로 열었을 때) */
  var WHY = { pc: "이 PC 에만 있는 기록이라 공유 사이트에는 올리지 않습니다", live: "세션마다 바뀌는 기록이라 사이트에 굽지 않고 작업 폴더에서 그때그때 읽습니다" };
  function gate(title, Inner, why) {
    return function (props) {
      var conn = DS.useConn();
      if (!DS.localOk("records")) return conn.mode == null ? html`<${Loading} />` : html`<div class="view"><${Head} title=${title} />
        <${Empty}>이 PC 의 문서 사이트(kedovi docs serve · kedovi start 가 띄운 주소)에서만 보입니다. ${WHY[why]}<//></div>`;
      return html`<${Inner} db=${props.db} />`;
    };
  }

  /* 한 건: 문서와 같은 본문 (그림은 그린 뒤 mermaid 로) */
  function Doc(props) {
    var l = useLocal("doc?kind=" + props.kind + "&f=" + enc(props.rel)), d = l[0];
    var el = H.useRef(null);
    H.useLayoutEffect(function () { if (d && d.ok && el.current) DS.drawDiagrams(el.current); }, [d && d.html]);
    var back = html`<a class="abtn" href=${U(props.page)}>목록</a>`;
    if (!d) return html`<${Loading} />`;
    if (!d.ok) return html`<div class="view"><${Head} title=${props.title} acts=${back} /><${Empty}>${d.error}<//></div>`;
    return html`<div class="local-rec">
      <div class="view"><${Head} title=${d.title} sub=${DS.mdhm(d.at) + " · " + d.file} acts=${back} />
        ${d.draft ? html`<p class="vnote"><${DS.State} k="cur">작성 중<//> 틀의 자리 글(「<…>」)이 남아 있습니다. 아직 채우지 않은 보고입니다</p>` : null}</div>
      <div class="local-doc" ref=${el} dangerouslySetInnerHTML=${{ __html: d.html.replace(/^\s*<h1[\s\S]*?<\/h1>/, "") }}></div>
    </div>`;
  }

  /* ── 보고 (이 PC) ── */
  function Reports() {
    var rel = DS.param("f");
    var l = useLocal("list?kind=reports"), d = l[0];
    var fs = H.useState(false), onlyDone = fs[0];
    if (rel) return html`<${Doc} kind="reports" rel=${rel} page="_/reports.html" title="보고" />`;
    if (!d) return html`<${Loading} />`;
    if (!d.ok) return html`<div class="view"><${Head} title="보고" /><${Empty}>${d.error}<//></div>`;
    var items = d.items || [], drafts = items.filter(function (x) { return x.draft; }).length;
    var list = onlyDone ? items.filter(function (x) { return !x.draft; }) : items;
    return html`<div class="view">
      <${Head} title="보고" sub=${items.length + "건" + (drafts ? " · 작성 중 " + drafts + "건" : "") + " · 이 PC 에만 있습니다"} />
      ${drafts ? html`<div class="filter-row"><button type="button" class="chip" aria-pressed=${onlyDone} onClick=${function () { fs[1](!onlyDone); }}>작성 중 빼기</button></div>` : null}
      ${list.length ? html`<${Tbl} head=${["때", "제목", "상태", ""]}>${list.map(function (x) {
        return html`<tr key=${x.rel}><td class="nowrap">${DS.mdhm(x.at)}</td><td>${x.title}</td>
          <td>${x.draft ? html`<span title="틀의 자리 글이 남아 있습니다"><${DS.State} k="cur">작성 중<//></span>` : html`<span class="muted-s">-</span>`}</td>
          <td class="go-td"><${DS.Go} href=${U("_/reports.html", "f=" + enc(x.rel))} /></td></tr>`;
      })}<//>` : html`<${Empty}>보고가 없습니다. 긴 답은 에이전트가 kedovi report new 로 만든 보고에 씁니다<//>`}
      <${Note}>보고는 이 PC 에만 있습니다. 남길 내용은 핸드오프로 옮깁니다. 자리 글이 남은 보고 찾기: kedovi report check<//>
    </div>`;
  }

  /* ── 로드맵 · 핸드오프 ── */
  var SHARED = { "PLAN.md": "로드맵", "MODELS.md": "모델 조사", "README.md": "핸드오프 안내" };
  function Handoffs() {
    var rel = DS.param("f");
    var l = useLocal("list?kind=handoffs"), d = l[0];
    if (rel) return html`<${Doc} kind="handoffs" rel=${rel} page="_/handoffs.html" title="로드맵 · 핸드오프" />`;
    if (!d) return html`<${Loading} />`;
    if (!d.ok) return html`<div class="view"><${Head} title="로드맵 · 핸드오프" /><${Empty}>${d.error}<//></div>`;
    var items = d.items || [], me = DS.meId && DS.meId();
    var groups = items.reduce(function (a, x) { if (a.indexOf(x.group) < 0) a.push(x.group); return a; }, []);
    groups.sort(function (a, b) { var r = function (g) { return g === "공용" ? 0 : g === me ? 1 : 2; }; return r(a) - r(b) || a.localeCompare(b); });
    var order = function (x) { var n = x.rel.split("/").pop(); return /^LATEST\.md$/.test(n) ? 0 : /^TODO\.md$/.test(n) ? 1 : /\/topics\//.test(x.rel) ? 3 : 2; };
    return html`<div class="view">
      <${Head} title="로드맵 · 핸드오프" sub=${"기록 " + items.length + "개 · 이 PC 의 작업 폴더 기준"} acts=${html`<a class="abtn" href=${U("_/requests.html")}>요청작업</a>`} />
      ${items.length ? groups.map(function (g) {
        var list = items.filter(function (x) { return x.group === g; }).sort(function (a, b) { return order(a) - order(b) || a.rel.localeCompare(b.rel); });
        return html`<${Card} key=${g} title=${g === "공용" ? "로드맵 · 공용 기록" : g + (g === me ? " (나)" : "")} wide=${true}>${list.map(function (x) {
          var name = x.rel.split("/").pop();
          return html`<div class="dl" key=${x.rel}><span class="kind">${g === "공용" ? SHARED[name] || "기록" : /\/topics\//.test(x.rel) ? "작업" : name.replace(/\.md$/, "")}</span><span class="dt">${x.title}</span><span class="dm">${DS.mdhm(x.at)}</span><${DS.Go} href=${U("_/handoffs.html", "f=" + enc(x.rel))} /></div>`;
        })}<//>`;
      }) : html`<${Empty}>핸드오프가 아직 없습니다<//>`}
      <${Note}>커밋하는 기록(handoffs/)을 이 PC 의 작업 폴더에서 읽습니다. 다른 사람 것은 받아 온(pull) 데까지 보입니다<//>
    </div>`;
  }

  /* ── 요청 장부 ── */
  var ST = { "완료": "done", "진행": "cur", "접수": "cur", "보류": "wait", "취소": "wait", "후보": "wait", "물음": "wait", "답함": "done", "합침": "done" };
  function Requests() {
    var l = useLocal("requests"), d = l[0];
    var fs = H.useState("open"), f = fs[0];
    if (!d) return html`<${Loading} />`;
    if (!d.ok) return html`<div class="view"><${Head} title="요청작업" /><${Empty}>${d.error}<//></div>`;
    var rows = d.rows || [];
    var open = rows.filter(function (r) { return r.open && r.work; });
    var list = (f === "open" ? open : f === "work" ? rows.filter(function (r) { return r.work; }) : rows).slice().reverse();
    var chip = function (k, label) { return html`<button type="button" class="chip" aria-pressed=${f === k} onClick=${function () { fs[1](k); }}>${label}</button>`; };
    return html`<div class="view">
      <${Head} title="요청작업" sub=${"열린 업무 " + open.length + "건 · 전체 " + rows.length + "건 · " + d.id} />
      <div class="filter-row">${chip("open", "열린 업무")}${chip("work", "업무 전체")}${chip("all", "물음 · 후보까지")}</div>
      ${list.length ? html`<${Tbl} head=${["번호", "받은 때", "요청", "맡은", "상태", "진행", "결과", ""]}>${list.map(function (r) {
        return html`<tr key=${r.no}><td class="nowrap">#${r.no}</td><td class="nowrap">${r.at}</td>
          <td>${r.label}${r.title && r.text !== r.title ? html`<details class="req-orig"><summary>원문</summary>${r.text}</details>` : null}</td>
          <td>${r.agent}</td><td><${DS.State} k=${ST[r.status] || "wait"}>${r.status}<//></td>
          <td class="nowrap">${r.pct == null ? "-" : (r.units ? r.units + " " : "") + r.pct + "%"}</td>
          <td>${(r.stale ? "갱신 없음 " + r.stale + "분 · " : "") + (r.result || "-")}</td>
          <td class="go-td">${r.work ? html`<a class="abtn" href=${U("_/request.html", "no=" + r.no)} title="이 요청의 바뀐 코드와 실행 흐름">코드 · 실행 흐름</a>` : null}</td></tr>`;
      })}<//>` : html`<${Empty}>${rows.length ? "열린 업무가 없습니다" : "아직 적힌 요청이 없습니다. 기록 방식: kedovi requests mode"}<//>`}
      <${Note}>이 PC 사용자 본인의 요청만 보입니다 (${d.file}). 다른 사람의 요청은 보이지 않습니다. 상태 · 제목은 에이전트가 kedovi requests set 으로 고칩니다<//>
    </div>`;
  }

  /* ── 요청 하나: 바뀐 코드(커밋 · 작성 중) · 실행 흐름 기록 · 진행 (이 PC) ── */
  var when = function (ms) { return ms ? DS.mdhm(new Date(ms).toISOString()) : ""; };
  var sum = function (files) { var a = 0, d = 0; files.forEach(function (f) { a += f.add || 0; d += f.del || 0; }); return "+" + a + " −" + d; };
  /* 통합 diff 글 → 줄마다 색 (파일 머리 · 구간 · 더한 줄 · 뺀 줄) */
  function DiffText(props) {
    var lines = String(props.text || "").split("\n");
    return html`<pre class="req-diff">${lines.map(function (l, i) {
      var k = /^diff --git /.test(l) ? "f" : /^@@/.test(l) ? "h" : /^\+(?!\+\+ )/.test(l) ? "a" : /^-(?!-- )/.test(l) ? "d" : /^(\+\+\+|---|index |new file|deleted file)/.test(l) ? "m" : "";
      return html`<span key=${i} class=${k ? "rdl " + k : "rdl"}>${l || " "}</span>`;
    })}</pre>`;
  }
  /* 차이 한 덩이: 펼칠 때 읽는다 (작성 중은 다시 펼치면 새로 읽는다) */
  function Diff(props) {
    var s = H.useState(null), d = s[0], set = s[1];
    var load = function () {
      set({ wait: true });
      fetch(DS.url("_api/local/reqdiff?" + props.q), { cache: "no-store" }).then(function (r) { return r.json(); })
        .then(function (j) { set(j && j.ok ? j : { error: (j && j.error) || "읽지 못했습니다" }); }, function (e) { set({ error: String(e.message || e) }); });
    };
    return html`<details class="req-files" onToggle=${function (e) { if (e.target.open) load(); }}>
      <summary>${props.label}</summary>
      ${!d || d.wait ? html`<p class="muted-s">불러오는 중…</p>` : d.error ? html`<p class="muted-s">${d.error}</p>` : html`
        ${d.cut ? html`<p class="vnote">차이가 커서 앞부분만 보입니다. 전체는 터미널에서 git show 로 봅니다</p>` : null}
        <${DiffText} text=${d.text} />`}
    </details>`;
  }
  var fileList = function (files) { return files.slice(0, 40).map(function (f) { return f.path + (f.new ? " (새 파일)" : f.add == null ? "" : " +" + f.add + " −" + f.del); }).join("\n") + (files.length > 40 ? "\n… 외 " + (files.length - 40) + "개" : ""); };
  function RequestOne() {
    var no = DS.param("no");
    var l = useLocal("request?no=" + enc(no || "")), d = l[0];
    var ts = H.useState(""), tab = ts[0];
    var back = html`<a class="abtn" href=${U("_/requests.html")}>요청작업</a>`;
    if (!d) return html`<${Loading} />`;
    if (!d.ok) return html`<div class="view"><${Head} title="요청의 코드 · 실행 흐름" acts=${back} /><${Empty}>${d.error}<//></div>`;
    var repos = d.repos || [], cur = repos.filter(function (r) { return r.name === tab; })[0] || repos[0];
    var traces = d.traces || [], flows = d.flows || [], units = d.units || [];
    var tview = function (rel) { return U("_/debug.html", "f=" + enc(rel)); };
    var byRel = {}; traces.forEach(function (e) { byRel[e.rel] = e; });
    var inFlow = {}; flows.forEach(function (f) { f.items.forEach(function (x) { inFlow[x.rel] = true; }); });
    var depth = function (f, x) { var n = 0, p = x; while (p && p.parent && n < 8) { p = f.items.filter(function (y) { return y.rel === p.parent; })[0]; n++; } return n; };
    return html`<div class="view">
      <${Head} title=${"#" + d.no + " " + d.label} sub=${d.at + " · " + d.agent + (d.pct == null ? "" : " · " + d.pct + "%")} acts=${back} />
      <p class="vnote"><${DS.State} k=${ST[d.status] || "wait"}>${d.status}<//> ${d.result || (d.open ? "진행 중인 요청입니다. 15초마다 다시 읽습니다" : "")}</p>
      ${d.open && d.others ? html`<p class="vnote">진행 중인 요청이 ${d.others + 1}건입니다. 「작성 중」 에는 다른 요청의 변경이 섞여 있을 수 있습니다 (커밋하면 요청별로 갈립니다)</p>` : null}

      <${Card} title=${"바뀐 코드 · repo " + repos.length + "개"} wide=${true}>
        ${repos.length ? html`<div class="filter-row">${repos.map(function (r) {
          var n = r.wip.reduce(function (a, w) { return a + w.files.length; }, 0);
          return html`<button type="button" key=${r.name} class="chip" aria-pressed=${cur.name === r.name} onClick=${function () { ts[1](r.name); }}>${r.name} · 커밋 ${r.commits.length}${n ? " · 작성 중 " + n : ""}</button>`;
        })}</div>
        ${cur.wip.map(function (w) {
          return html`<div class="req-commit" key=${"w" + w.dir}><div class="req-chead"><${DS.State} k="cur">작성 중<//> <b>${w.dir}</b> <span class="muted-s">${w.branch} · 파일 ${w.files.length}개 · 아직 커밋하지 않음</span></div>
            <pre class="req-flist">${fileList(w.files)}</pre>
            <${Diff} label="차이 보기" q=${"repo=" + enc(cur.name) + "&dir=" + enc(w.dir)} /></div>`;
        })}
        ${cur.commits.map(function (c) {
          return html`<div class="req-commit" key=${c.sha}><div class="req-chead"><code>${c.short}</code> <b>${c.subject}</b> <span class="muted-s">${when(c.at)} · ${c.author} · 파일 ${c.files.length}개 ${sum(c.files)}${c.by === "메시지" ? " · 메시지의 #번호로 찾음" : ""}</span></div>
            <pre class="req-flist">${fileList(c.files)}</pre>
            <${Diff} label="차이 보기" q=${"repo=" + enc(cur.name) + "&sha=" + enc(c.sha)} /></div>`;
        })}` : html`<${Empty}>이 요청에 이어진 커밋 · 작성 중인 변경이 없습니다. 커밋할 때 지금 요청에 저절로 이어 적습니다 (메시지에 #${d.no} 를 적어도 됩니다)<//>`}
      <//>

      <${Card} title=${"실행 흐름 기록 " + traces.length + "건"} wide=${true}>
        ${flows.map(function (f) {
          return html`<div class="req-commit" key=${f.id}><div class="req-chead"><b>여러 서버 흐름</b> <span class="muted-s">기록 ${f.items.length}건 · ${f.id.slice(0, 8)}</span></div>
            ${f.items.map(function (x) {
              return html`<div class="req-flow" key=${x.rel} style=${{ paddingLeft: depth(f, x) * 20 + "px" }}>${x.parent ? "↳ " : ""}<a href=${tview(x.rel)}>${x.repo || "기록"} · ${x.title}</a>
                <span class="muted-s"> ${x.via ? x.via + (x.how === "주소" ? " (주소로 이음)" : "") : ""}</span></div>`;
            })}</div>`;
        })}
        ${traces.length ? html`<${Tbl} head=${["때", "repo", "기록", "바뀐 줄", "호출 · SQL · 요청", ""]}>${traces.map(function (e) {
          return html`<tr key=${e.rel}><td class="nowrap">${e.at ? DS.mdhm(e.at) : ""}</td><td>${e.repo}</td><td>${e.title}${inFlow[e.rel] ? html` <span class="muted-s">(흐름)</span>` : null}</td>
            <td class="nowrap">${e.changed && e.changed.lines ? e.changed.run + "/" + e.changed.lines + " 실행" : "-"}</td>
            <td class="nowrap">${e.counts ? e.counts.calls + " · " + e.counts.sql + " · " + (e.counts.net || 0) : "-"}</td>
            <td class="go-td"><${DS.Go} href=${tview(e.rel)} /></td></tr>`;
        })}<//>` : html`<${Empty}>${d.traceOn ? "이 요청 번호가 붙은 기록이 없습니다. 시험이 돌면 저절로 기록되고, 손으로는 kedovi trace run --test <테스트> --req " + d.no : "trace 팩이 꺼져 있어 실행 흐름을 기록하지 않습니다. 켜기: kedovi upgrade --add trace"}<//>`}
      <//>

      ${units.length ? html`<${Card} title="진행" wide=${true}><${Tbl} head=${["단위", "지금 단계", "지난 단계", "남은 단계", "끝"]}>${units.map(function (u) {
        return html`<tr key=${u.unit}><td>${u.unit}</td><td>${u.stage || "-"}</td><td>${u.steps.join(" → ") || "-"}</td><td>${u.left || "-"}</td><td>${u.endedAt ? u.end + " · " + when(u.endedAt) : "-"}</td></tr>`;
      })}<//><//>` : null}
      <${Note}>이 PC 의 기록입니다. 커밋은 커밋할 때 훅이 요청에 이어 적은 것과 메시지에 #${d.no} 가 든 것을 모읍니다. 명령: kedovi requests code ${d.no}<//>
    </div>`;
  }

  V.reports = gate("보고", Reports, "pc");
  V.request = gate("요청의 코드 · 실행 흐름", RequestOne, "pc");
  V.handoffs = gate("로드맵 · 핸드오프", Handoffs, "live");
  V.requests = gate("요청작업", Requests, "pc");
})();
