/* 시험 케이스 (테스트 탭): 빌드 DB 의 cases (lib/cases.js). 판정 수 · 구멍(케이스 없는 대상 · 필수 관점 · 시험과 잇지 못한 케이스) · 대상별 덮음 · 케이스 목록.
   정본은 docs-site/테스트/ 의 케이스 문서 · 관점표 · 대응표. 여기서는 읽기만 (판정은 build 때의 시험 결과 보고서) */
(function () {
  "use strict";
  var DS = window.DS, html = DS.html, H = DS.hooks, V = DS.VIEWS, C = DS.V;
  var Head = C.Head, Tbl = C.Tbl, Empty = C.Empty, Note = C.Note, Card = C.Card;
  var KIND = { "통과": "done", "실패": "bad", "미실행": "wait", "해당 없음": "cur" };
  var docUrl = function (c) { return c.src === "docs-site" && c.rel ? DS.url(c.rel.replace(/\.md$/i, ".html")) : null; };

  V.cases = function (props) {
    var d = props.db.cases;
    var fs = H.useState({ v: "", q: "" }), f = fs[0], setF = fs[1];
    if (!d) return html`<div class="view"><${Head} title="시험 케이스" /><${Empty}>시험 케이스 문서가 아직 없습니다. docs-site/테스트/ 의 관점표 · 케이스/_template.md 를 보고 대상별 케이스 문서를 씁니다 (kedovi cases 로 구멍 확인)<//></div>`;
    var n = d.counts, h = d.holes;
    var q = f.q.trim().toLowerCase();
    var list = d.cases.filter(function (c) { return (!f.v || c.verdict === f.v) && (!q || (c.id + " " + c.title + " " + c.targets.join(" ") + " " + c.view).toLowerCase().indexOf(q) >= 0); });
    var missing = {};
    h.views.forEach(function (x) { (missing[x.id] = missing[x.id] || []).push(x.view); });
    var chip = function (v, label) { return html`<button type="button" class="chip" aria-pressed=${f.v === v} onClick=${function () { setF({ v: f.v === v ? "" : v, q: f.q }); }}>${label}</button>`; };
    var stat = function (label, v, sub) { return html`<div class="stat"><span class="sl">${label}</span><span class="sv">${v}</span><span class="sc">${sub}</span></div>`; };
    return html`<div class="view">
      <${Head} title="시험 케이스" sub=${"케이스 " + d.cases.length + "건 · 대상 " + d.targets.length + "개 · 잇기 " + d.config.link.join(" · ") + (d.reportAt ? " · 시험 결과 " + DS.mdhm(d.reportAt) : " · 시험 결과 보고서 없음")} />
      <div class="stats">
        ${stat("통과", n["통과"], "이은 시험 모두 통과")}
        ${stat("실패", n["실패"], "이은 시험 하나라도 실패")}
        ${stat("미실행", n["미실행"], "시험 없음 · 건너뜀 · 결과 없음")}
        ${stat("구멍", h.noCase.length + h.views.length, "케이스 없는 대상 " + h.noCase.length + " · 필수 관점 " + h.views.length)}
      </div>
      <div class="dash-grid two">
        <${Card} title=${"케이스 없는 대상 " + h.noCase.length}>${h.noCase.length ? html`<div class="ids">${h.noCase.slice(0, 60).map(function (id) { return html`<${DS.IdChip} key=${id} id=${id} />`; })}${h.noCase.length > 60 ? html`<span class="muted-s">외 ${h.noCase.length - 60}개</span>` : null}</div>` : html`<${Empty}>모든 대상에 케이스가 있습니다<//>`}<//>
        <${Card} title=${"시험과 잇지 못한 케이스 " + h.unlinked.length}>${h.unlinked.length ? html`<div class="ids">${h.unlinked.slice(0, 60).map(function (id) { return html`<span key=${id} class="idc">${id}</span>`; })}</div><p class="muted-s">시험 코드에 케이스 ID · 대응표 · 근거에 API 경로나 작업 번호(#123)</p>` : html`<${Empty}>자동 케이스가 모두 시험과 이어져 있습니다<//>`}<//>
      </div>
      ${Object.keys(missing).length ? html`<h2>필수 관점 구멍</h2><${Tbl} head=${["대상", "종류", "케이스", "빠진 필수 관점"]}>${d.targets.filter(function (t) { return missing[t.id]; }).map(function (t) {
        return html`<tr key=${t.id}><td><${DS.IdChip} id=${t.id} /></td><td>${t.kind}</td><td class="num-td">${t.cases.length}</td><td>${missing[t.id].join(" · ")}</td></tr>`;
      })}<//>` : d.views.length ? null : html`<${Note}>관점표(docs-site/테스트/관점표.md)가 없어 필수 관점 구멍은 세지 않았습니다<//>`}
      <h2>케이스</h2>
      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:0 0 12px">
        ${chip("", "전체")}${chip("실패", "실패 " + n["실패"])}${chip("미실행", "미실행 " + n["미실행"])}${chip("통과", "통과 " + n["통과"])}${chip("해당 없음", "해당 없음 " + n["해당 없음"])}
        <input class="tin" style="max-width:240px;height:30px" placeholder="케이스 · 대상 ID 찾기" value=${f.q} onInput=${function (e) { setF({ v: f.v, q: e.currentTarget.value }); }} />
      </div>
      ${list.length ? html`<${Tbl} head=${["ID", "케이스", "대상", "관점 · 층", "자동 시험", "판정"]}>${list.map(function (c) {
        var u = docUrl(c);
        return html`<tr key=${c.id}>
          <td>${u ? html`<a class="ilink" href=${u}>${c.id}</a>` : c.id}</td>
          <td>${c.title}</td>
          <td>${c.targets.length ? html`<span class="ids">${c.targets.map(function (id) { return html`<${DS.IdChip} key=${id} id=${id} />`; })}</span>` : html`<span class="muted-s">없음</span>`}</td>
          <td>${[c.view, c.layer].filter(Boolean).join(" · ")}</td>
          <td>${c.links.length ? c.links.slice(0, 3).map(function (l, i) { return html`<div key=${i} class="muted-s" title=${l.how}>${(l.repo ? l.repo + "/" : "") + l.test} · ${l.how}</div>`; }) : html`<span class="muted-s">${c.why}</span>`}</td>
          <td><span title=${c.why}><${DS.State} k=${KIND[c.verdict]}>${c.verdict}<//></span></td>
        </tr>`;
      })}<//>` : html`<${Empty}>고른 조건에 맞는 케이스가 없습니다<//>`}
      <${Note}>판정 = 통과 · 실패 · 미실행 · 해당 없음 (건너뛴 시험 · 결과 없음은 미실행). 시험 결과는 사이트를 만들 때의 JUnit 보고서. 추적표 문서: kedovi cases md<//>
    </div>`;
  };
})();
