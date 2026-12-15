/* 디버깅 기록 (테스트 탭, 이 PC 서버 전용): 실행 흐름 기록(trace 팩) 목록과 한 건 보기.
   자료는 kedovi docs serve 의 /_api/traces · 뷰어는 /_trace/<기록>.html (기록에 실제 값이 들어 있어 Pages 빌드에는 넣지 않는다).
   목록 = 때 · 어디서(리뷰 · 테스트 · 직접) · 대상 · repo · 브랜치 · 바뀐 줄 실행 수 · 함수 · SQL · 예외 · 핀. 한 건 = 뷰어를 끼워 넣고 이전 · 다음 기록으로 넘긴다 */
(function () {
  "use strict";
  var DS = window.DS, html = DS.html, H = DS.hooks, V = DS.VIEWS, C = DS.V;
  var Head = C.Head, Tbl = C.Tbl, Empty = C.Empty, Note = C.Note, U = C.U;
  var enc = encodeURIComponent;
  var FROM = { review: "리뷰", test: "테스트", done: "완료", manual: "직접" };

  function useTraces() {
    var s = H.useState(null), data = s[0], set = s[1];
    var load = H.useCallback(function () {
      return fetch(DS.url("_api/traces"), { cache: "no-store" }).then(function (r) { return r.json(); })
        .then(function (j) { set(j && j.ok ? j : { ok: false, error: (j && j.error) || "읽지 못했습니다" }); }, function (e) { set({ ok: false, error: String(e.message || e) }); });
    }, []);
    H.useEffect(function () {
      if (!DS.localOk("traces")) return undefined;
      load();
      var t = setInterval(load, 15000); /* 뒤에서 자동 기록이 끝나면 목록에 보이게 */
      return function () { clearInterval(t); };
    }, [DS.conn.mode]);
    return [data, load];
  }
  var pinIt = function (rel, on, done) {
    fetch(DS.url("_api/traces/pin"), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ rel: rel, pin: on }) }).then(done, done);
  };
  var viewUrl = function (rel) { return U("_/debug.html", "f=" + enc(rel)); };
  /* 이 기록이 든 여러 서버 흐름 (없으면 null) */
  var flowOf = function (d, rel) { return (d.flows || []).filter(function (f) { return f.items.some(function (x) { return x.rel === rel; }); })[0] || null; };
  var size = function (n) { return n > 1048576 ? (n / 1048576).toFixed(1) + "MB" : Math.max(1, Math.round(n / 1024)) + "KB"; };
  var changedCell = function (e) {
    var c = e.changed;
    if (!c || !c.lines) return html`<span class="muted-s">없음</span>`;
    var k = c.run === 0 ? "bad" : c.run < c.lines ? "cur" : "done";
    return html`<span title=${"바뀐 줄 " + c.lines + "줄 중 이 실행에서 " + c.run + "줄이 돌았습니다 (" + c.files + "개 파일)"}><${DS.State} k=${k}>${c.run} / ${c.lines}<//></span>`;
  };

  function NotLocal() {
    return html`<div class="view"><${Head} title="디버깅 기록" />
      <${Empty}>이 PC 의 문서 사이트(kedovi docs serve · kedovi start 가 띄운 주소)에서만 보입니다. 기록에 실제 값(조회 결과 · 요청 본문)이 들어 있어 Pages 에는 올리지 않습니다<//></div>`;
  }

  /* 목록 */
  function List(props) {
    var d = props.data, items = d.items || [];
    var fs = H.useState({ from: "", repo: "", pin: false, q: "" }), f = fs[0], setF = fs[1];
    var repos = items.reduce(function (a, e) { if (e.repo && a.indexOf(e.repo) < 0) a.push(e.repo); return a; }, []);
    var q = f.q.trim().toLowerCase();
    var list = items.filter(function (e) {
      if (f.from && ((e.origin || {}).from || "manual") !== f.from) return false;
      if (f.repo && e.repo !== f.repo) return false;
      if (f.pin && !e.pin) return false;
      if (q && (e.title + " " + e.entry + " " + ((e.git || {}).branch || "") + " " + ((e.origin || {}).why || "")).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    var total = items.reduce(function (n, e) { return n + (e.size || 0); }, 0);
    var st = d.settings || {};
    var set = function (o) { setF(Object.assign({}, f, o)); };
    var chip = function (k, v, label) { return html`<button type="button" class="chip" aria-pressed=${f[k] === v} onClick=${function () { var o = {}; o[k] = f[k] === v ? (typeof v === "boolean" ? false : "") : v; set(o); }}>${label}</button>`; };
    return html`<div class="view">
      <${Head} title="디버깅 기록" sub=${items.length + "건 · " + size(total) + " · 자동 기록 " + (d.packOn === false ? "동작 안 함 (trace 팩 꺼짐: kedovi upgrade --add trace)" : st.auto ? "켜짐 (리뷰 · 테스트 뒤 " + st.max + "건까지)" : "꺼짐") + " · 보관 " + st.keep + "건 · " + st.keepMB + "MB" + (d.running ? " · 지금 기록 중" : "")} />
      <div class="filter-row" style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:0 0 12px">
        ${chip("from", "", "전체")}${chip("from", "review", "리뷰")}${chip("from", "test", "테스트")}${chip("from", "done", "완료")}${chip("from", "manual", "직접")}
        ${repos.length > 1 ? html`<select class="tin df-range" value=${f.repo} onChange=${function (e) { set({ repo: e.currentTarget.value }); }}><option value="">모든 repo</option>${repos.map(function (r) { return html`<option key=${r} value=${r}>${r}</option>`; })}</select>` : null}
        ${chip("pin", true, "📌 핀만")}
        <input class="tin" style="max-width:240px;height:30px" placeholder="대상 · 브랜치 찾기" value=${f.q} onInput=${function (e) { set({ q: e.currentTarget.value }); }} />
      </div>
      ${list.length ? html`<${Tbl} head=${["때", "어디서", "대상", "repo · 브랜치", "바뀐 줄 실행", "함수 · SQL · 예외", "", ""]}>${list.map(function (e) {
        var o = e.origin || {}, g = e.git || {}, c = e.counts || {};
        return html`<tr key=${e.rel}>
          <td class="dm">${DS.mdhm(e.at)}</td>
          <td><span class="kind" title=${o.why || ""}>${FROM[o.from] || "직접"}</span></td>
          <td><b>${e.title}</b>${e.entry && e.entry !== e.title ? html`<div class="muted-s">${e.entry}</div>` : null}${o.why ? html`<div class="muted-s">${o.why}</div>` : null}${(e.req || []).length || flowOf(d, e.rel) ? html`<div class="muted-s">${(e.req || []).map(function (n) { return html`<a key=${n} href=${U("_/request.html", "no=" + n)}>#${n}</a> `; })}${flowOf(d, e.rel) ? "여러 서버 흐름 " + flowOf(d, e.rel).items.length + "건" : ""}</div>` : null}</td>
          <td>${e.repo}${g.branch ? html`<div class="muted-s">${g.branch}${g.commit ? " · " + g.commit : ""}${g.dirty ? " · 커밋 전" : ""}</div>` : null}</td>
          <td>${changedCell(e)}</td>
          <td class="num-td">${c.calls || 0} · ${c.sql || 0} · ${c.ex ? html`<span class="state bad">${c.ex}</span>` : 0}${e.truncated ? html` <span class="muted-s">상한</span>` : null}</td>
          <td><button type="button" class="lbtn" title=${e.pin ? "핀 떼기" : "핀 달기: 보관 정리에서 빠짐"} onClick=${function () { pinIt(e.rel, !e.pin, props.reload); }}>${e.pin ? "📌" : "핀"}</button></td>
          <td class="go-td"><${DS.Go} href=${viewUrl(e.rel)} /></td>
        </tr>`;
      })}<//>` : html`<${Empty}>${items.length ? "고른 조건에 맞는 기록이 없습니다" : "기록이 없습니다. 리뷰 · 테스트가 끝나면 바뀐 코드의 테스트를 자동으로 기록합니다 (지금 돌리기: kedovi trace auto run)"}<//>`}
      <${Note}>기록은 이 PC 에만 있습니다 (.agents/traces/). 바뀐 줄 실행 = git 기본 브랜치와 다른 줄 중 이 실행에서 돈 줄 수. 끄기: kedovi trace auto off · 보관 상한: kedovi trace keep<//>
    </div>`;
  }

  /* 한 건: 뷰어를 끼워 넣고 이전 · 다음 기록 */
  function One(props) {
    var d = props.data, items = d.items || [], rel = props.rel;
    var i = items.findIndex(function (e) { return e.rel === rel; }), e = items[i];
    var src = DS.url("_trace/" + rel.split("/").map(enc).join("/").replace(/\.json$/, ".html"));
    var newer = i > 0 ? items[i - 1] : null, older = i >= 0 && i < items.length - 1 ? items[i + 1] : null;
    if (!e) return html`<div class="view"><${Head} title="디버깅 기록" acts=${html`<a class="abtn" href=${U("_/debug.html")}>목록</a>`} /><${Empty}>없는 기록입니다 (보관 상한으로 지워졌을 수 있습니다)<//></div>`;
    var o = e.origin || {}, g = e.git || {};
    return html`<div class="view debug-one">
      <${Head} title=${e.title} sub=${[DS.mdhm(e.at), FROM[o.from] || "직접", e.repo, g.branch ? g.branch + (g.commit ? " · " + g.commit : "") : "", e.changed && e.changed.lines ? "바뀐 줄 " + e.changed.run + " / " + e.changed.lines + " 실행" : ""].filter(Boolean).join(" · ")}
        acts=${html`<a class="abtn" href=${newer ? viewUrl(newer.rel) : undefined} aria-disabled=${!newer} style=${newer ? null : { opacity: 0.45, pointerEvents: "none" }} title=${newer ? newer.title : ""}>◀ 새 기록</a>
          <a class="abtn" href=${older ? viewUrl(older.rel) : undefined} aria-disabled=${!older} style=${older ? null : { opacity: 0.45, pointerEvents: "none" }} title=${older ? older.title : ""}>지난 기록 ▶</a>
          <button type="button" class="abtn" onClick=${function () { pinIt(e.rel, !e.pin, props.reload); }}>${e.pin ? "📌 핀 떼기" : "핀 달기"}</button>
          <a class="abtn" href=${src} target="_blank" rel="noopener">새 창<${DS.Icon} paths=${DS.ICON.ext} size=${14} /></a>
          <a class="abtn" href=${U("_/debug.html")}>목록</a>`} />
      ${flowOf(d, rel) || (e.req || []).length ? html`<p class="vnote">${(e.req || []).map(function (n) { return html`<a key=${n} class="abtn" href=${U("_/request.html", "no=" + n)}>요청 #${n}</a> `; })}
        ${flowOf(d, rel) ? html`같은 흐름: ${flowOf(d, rel).items.map(function (x) { return x.rel === rel ? html`<b key=${x.rel}> ${x.repo || x.title} </b>` : html`<a key=${x.rel} href=${viewUrl(x.rel)}> ${x.repo || x.title} </a>`; }).reduce(function (a, x, k) { return k ? a.concat(["→", x]) : [x]; }, [])}` : null}</p>` : null}
      <iframe class="trace-frame" key=${rel} src=${src} title=${"실행 흐름: " + e.title} style="width:100%;height:calc(100vh - 210px);min-height:520px;border:1px solid var(--line);border-radius:10px;background:var(--bg)"></iframe>
    </div>`;
  }

  V.debug = function () {
    var conn = DS.useConn();
    var t = useTraces(), data = t[0], reload = t[1];
    if (!DS.localOk("traces")) return conn.mode == null ? html`<div class="view"><p class="muted-s">불러오는 중…</p></div>` : html`<${NotLocal} />`;
    if (!data) return html`<div class="view"><p class="muted-s">불러오는 중…</p></div>`;
    if (!data.ok) return html`<div class="view"><${Head} title="디버깅 기록" /><${Empty}>${data.error}<//></div>`;
    var rel = DS.param("f");
    return rel ? html`<${One} data=${data} rel=${rel} reload=${reload} />` : html`<${List} data=${data} reload=${reload} />`;
  };
})();
