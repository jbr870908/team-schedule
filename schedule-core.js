/* 우리 팀 근무표 — 구글 시트 읽기 규칙 (브라우저·노드 공용)
 *
 * 미니앱 백엔드(app.py)와 안드로이드 앱의 core.js 가 읽던 규칙을 그대로 옮겼습니다.
 *   - 탭 이름: "12월" / "27.1." / "2027.2" (그 밖의 탭은 건너뜀)
 *   - 표 구조: A열 "구분" 머리 행 → 요일 행 → 팀원 행, 초과근무(3)/(2) 행
 *   - gviz/tq 응답(JSON)을 받아 표(grid)로 만들고, 달력용 days 로 묶습니다.
 */
(function (root) {
  "use strict";

  var WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

  var HOLIDAY_WORDS = [
    "신정", "설날", "설연휴", "추석", "추석연휴", "대체휴일", "대체공휴일", "공휴일",
    "성탄절", "기독탄신일", "광복절", "어린이날", "어버이날", "현충일", "제헌절",
    "노동절", "근로자의날", "부처님오신날", "석가탄신일", "개천절", "한글날", "삼일절", "3.1절",
    "초복", "중복", "말복", "입춘", "동지", "단오", "한식", "청명"
  ];

  var TAB_BLACKLIST = ["사본", "완", "전보", "신규", "특이", "의견", "상담", "정리", "간담", "때 제시"];

  /* 대한민국 법정 공휴일 2026~2028 (관공서의 공휴일에 관한 규정 제2조·제3조, 대체공휴일 포함)
   *   - 2026년: 월력요항 + 2026.4.30. 규정 개정(노동절·제헌절 공휴일 지정), 3.2.·5.25.·8.17.·10.5. 대체공휴일,
   *     6.3. 제9회 전국동시지방선거일
   *   - 2027년: 우주항공청 2027년 월력요항(2026-06-29) — 대체공휴일 7일(2.9.·5.3.·7.19.·8.16.·10.4.·10.11.·12.27.)
   *   - 2028년: 한국천문연구원 특일 정보(잠정) — 10.5. 추석 대체공휴일, 4.12. 제23대 국회의원선거일(예정)
   *   임시공휴일(정부 수시 지정)은 넣지 않았다. 시트에 공휴일 이름(day.h)이 있으면 시트 값을 먼저 쓰고,
   *   비어 있을 때만 이 표에서 채운다. */
  var BUILTIN_HOLIDAYS = {
    /* 2026년 */
    "2026-01-01": "신정",
    "2026-02-16": "설날 연휴",
    "2026-02-17": "설날",
    "2026-02-18": "설날 연휴",
    "2026-03-01": "삼일절",
    "2026-03-02": "대체공휴일",
    "2026-05-01": "노동절",
    "2026-05-05": "어린이날",
    "2026-05-24": "부처님오신날",
    "2026-05-25": "대체공휴일",
    "2026-06-03": "지방선거일",
    "2026-06-06": "현충일",
    "2026-07-17": "제헌절",
    "2026-08-15": "광복절",
    "2026-08-17": "대체공휴일",
    "2026-09-24": "추석 연휴",
    "2026-09-25": "추석",
    "2026-09-26": "추석 연휴",
    "2026-10-03": "개천절",
    "2026-10-05": "대체공휴일",
    "2026-10-09": "한글날",
    "2026-12-25": "성탄절",
    /* 2027년 */
    "2027-01-01": "신정",
    "2027-02-06": "설날 연휴",
    "2027-02-07": "설날",
    "2027-02-08": "설날 연휴",
    "2027-02-09": "대체공휴일",
    "2027-03-01": "삼일절",
    "2027-05-01": "노동절",
    "2027-05-03": "대체공휴일",
    "2027-05-05": "어린이날",
    "2027-05-13": "부처님오신날",
    "2027-06-06": "현충일",
    "2027-07-17": "제헌절",
    "2027-07-19": "대체공휴일",
    "2027-08-15": "광복절",
    "2027-08-16": "대체공휴일",
    "2027-09-14": "추석 연휴",
    "2027-09-15": "추석",
    "2027-09-16": "추석 연휴",
    "2027-10-03": "개천절",
    "2027-10-04": "대체공휴일",
    "2027-10-09": "한글날",
    "2027-10-11": "대체공휴일",
    "2027-12-25": "성탄절",
    "2027-12-27": "대체공휴일",
    /* 2028년 */
    "2028-01-01": "신정",
    "2028-01-26": "설날 연휴",
    "2028-01-27": "설날",
    "2028-01-28": "설날 연휴",
    "2028-03-01": "삼일절",
    "2028-04-12": "국회의원선거일",
    "2028-05-01": "노동절",
    "2028-05-02": "부처님오신날",
    "2028-05-05": "어린이날",
    "2028-06-06": "현충일",
    "2028-07-17": "제헌절",
    "2028-08-15": "광복절",
    "2028-10-02": "추석 연휴",
    "2028-10-03": "추석·개천절",
    "2028-10-04": "추석 연휴",
    "2028-10-05": "대체공휴일",
    "2028-10-09": "한글날",
    "2028-12-25": "성탄절"
  };

  /* 그 날의 공휴일 이름: 시트 값(day.h)이 있으면 시트 값, 없으면 내장 표 */
  function holidayOf(dateKey, day) {
    var fromSheet = day && day.h ? trim(day.h) : "";
    if (fromSheet) return fromSheet;
    return BUILTIN_HOLIDAYS[dateKey] || "";
  }

  /* 시트에 있는 날 가운데 공휴일 이름이 비어 있는 날만 내장 표로 채운다.
     (시트에 없는 날은 days 에 새로 만들지 않고, 화면에서 holidayOf 로 찾는다) */
  function applyHolidays(days) {
    if (!days) return days;
    for (var key in BUILTIN_HOLIDAYS) {
      if (!Object.prototype.hasOwnProperty.call(BUILTIN_HOLIDAYS, key)) continue;
      var day = days[key];
      if (!day) continue;
      if (!trim(day.h)) day.h = BUILTIN_HOLIDAYS[key];
    }
    return days;
  }

  var NAME_KO = /^[가-힣]{2,4}$/;
  var NAME_EN = /^[A-Za-z][A-Za-z ]{1,15}$/;
  var DAY_HEAD = /^(\d{1,2})\s*[_/. ]\s*(.*)$/;
  var DAY_HEAD2 = /^(\d{1,2})\s*-\s*(?!\d)(.*)$/;
  var DAY_ONLY = /^(\d{1,2})$/;
  var TAB_YM = /^(\d{2}|\d{4})\s*[.\-/]\s*(\d{1,2})\s*\.?$/;
  var TAB_M = /^(\d{1,2})\s*월$/;
  var RANGE = /^(\d{1,2})\s*[~\-–]\s*(\d{1,2})\s*일?\s*(.*)$/;

  function trim(v) {
    if (v === null || v === undefined) return "";
    return String(v).replace(/\u00a0/g, " ").trim();
  }

  function numText(v) {
    var f = Number(v);
    if (!isFinite(f)) return trim(v);
    var r = Math.round(f * 1000) / 1000;
    if (r === Math.floor(r)) return String(Math.floor(r));
    return r.toFixed(3).replace(/0+$/, "").replace(/\.$/, "");
  }

  function pad2(n) { return (n < 10 ? "0" : "") + n; }

  function dateKey(y, m, d) { return String(y).padStart(4, "0") + "-" + pad2(m) + "-" + pad2(d); }
  function ymKey(y, m) { return String(y).padStart(4, "0") + "-" + pad2(m); }

  function isHolidayWord(label) {
    var s = trim(label);
    if (!s) return false;
    for (var i = 0; i < HOLIDAY_WORDS.length; i++) {
      if (s.indexOf(HOLIDAY_WORDS[i]) >= 0) return true;
    }
    return false;
  }

  function isNameLike(text) {
    var s = trim(text);
    if (!s) return false;
    return NAME_KO.test(s) || NAME_EN.test(s);
  }

  function parseDayHeader(raw) {
    if (raw === null || raw === undefined) return null;
    if (typeof raw === "boolean") return null;
    if (typeof raw === "number") {
      var n = Math.round(raw);
      return (n >= 1 && n <= 31) ? { day: n, label: "" } : null;
    }
    var s = trim(raw);
    if (!s) return null;
    var m = DAY_HEAD.exec(s) || DAY_HEAD2.exec(s);
    if (m) {
      var d = parseInt(m[1], 10);
      if (d >= 1 && d <= 31) return { day: d, label: trim(m[2]) };
    }
    var only = DAY_ONLY.exec(s);
    if (only) return { day: parseInt(only[1], 10), label: "" };
    return null;
  }

  function parseTabName(name) {
    var s = trim(name);
    if (!s) return null;
    for (var i = 0; i < TAB_BLACKLIST.length; i++) {
      if (s.indexOf(TAB_BLACKLIST[i]) >= 0) return null;
    }
    var m = TAB_YM.exec(s);
    if (m) {
      var y = parseInt(m[1], 10);
      if (y < 100) y += 2000;
      var mo = parseInt(m[2], 10);
      if (mo >= 1 && mo <= 12) return { year: y, month: mo };
      return null;
    }
    var m2 = TAB_M.exec(s);
    if (m2) {
      var mo2 = parseInt(m2[1], 10);
      if (mo2 >= 1 && mo2 <= 12) return { year: null, month: mo2 };
    }
    return null;
  }

  function inferYear(month, today) {
    var y = today.getFullYear();
    var cur = today.getMonth() + 1;
    if (month < cur - 6) y += 1;
    return y;
  }

  /* gviz 응답(객체) → grid: 행마다 셀 리스트(셀은 {v, f} 또는 null) */
  function parseGviz(obj) {
    if (typeof obj === "string") {
      var s = obj;
      var start = s.indexOf("{");
      var end = s.lastIndexOf("}");
      if (start < 0 || end <= start) throw new Error("gviz 응답을 읽을 수 없습니다.");
      obj = JSON.parse(s.slice(start, end + 1));
    }
    if (!obj || typeof obj !== "object") throw new Error("gviz 응답을 읽을 수 없습니다.");
    if (obj.status === "error") {
      var errs = obj.errors || [{}];
      throw new Error((errs[0] && errs[0].message) || "gviz 오류");
    }
    var table = obj.table || {};
    var cols = table.cols || [];
    var rows = table.rows || [];
    var grid = [];
    for (var r = 0; r < rows.length; r++) {
      var cells = (rows[r] && rows[r].c) || [];
      var out = [];
      for (var i = 0; i < cols.length; i++) {
        var cell = i < cells.length ? cells[i] : null;
        if (!cell || typeof cell !== "object") out.push(null);
        else if (cell.v !== undefined && cell.v !== null) out.push({ v: cell.v, f: cell.f });
        else if (cell.f !== undefined && cell.f !== null) out.push({ v: cell.f, f: cell.f });
        else out.push(null);
      }
      grid.push(out);
    }
    return grid;
  }

  function cellRaw(cell) {
    if (!cell || typeof cell !== "object") return null;
    var v = cell.v;
    if (v === undefined || v === null) return cell.f;
    return v;
  }

  function cellText(cell) {
    var v = cellRaw(cell);
    if (v === null || v === undefined) return "";
    if (typeof v === "boolean") return v ? "true" : "false";
    if (typeof v === "number") return numText(v);
    return trim(v);
  }

  function parseRangeNote(text) {
    var s = trim(text);
    if (!s) return null;
    s = s.replace(/^[^0-9]{1,3}/, "");
    var m = RANGE.exec(s);
    if (!m) return null;
    var frm = parseInt(m[1], 10);
    var to = parseInt(m[2], 10);
    if (!(frm >= 1 && frm <= 31) || !(frm <= to && to <= 31)) return null;
    var label = trim(m[3]).replace(/^[)\],:]+/, "").trim();
    if (!label) return null;
    if (!/[가-힣A-Za-z]/.test(label)) return null;
    return { from: frm, to: to, label: label };
  }

  function ensureDay(days, key) {
    if (!days[key]) days[key] = { h: "", e: "", m: {}, ot3: [], ot2: [] };
    return days[key];
  }

  function putLabel(day, label) {
    var text = trim(label);
    if (!text) return;
    if (isHolidayWord(text)) {
      if (day.h.indexOf(text) < 0) day.h = day.h ? day.h + ", " + text : text;
    } else {
      if (day.e.indexOf(text) < 0) day.e = day.e ? day.e + ", " + text : text;
    }
  }

  function parseGrid(grid, year, month, days, members, memberIndex) {
    var r0List = [];
    for (var r = 0; r < grid.length; r++) {
      var row = grid[r] || [];
      if (cellText(row[0]).indexOf("구분") === 0) r0List.push(r);
    }

    var parsedBlocks = 0;
    for (var bi = 0; bi < r0List.length; bi++) {
      var r0 = r0List[bi];
      var headerRow = grid[r0] || [];
      var dayCols = {};
      var maxDay = 0;
      for (var c = 1; c < headerRow.length; c++) {
        var info = parseDayHeader(cellRaw(headerRow[c]));
        if (!info) continue;
        dayCols[c] = info.day;
        if (info.day > maxDay) maxDay = info.day;
        if (info.label) putLabel(ensureDay(days, dateKey(year, month, info.day)), info.label);
      }
      if (!maxDay) continue;
      parsedBlocks++;

      var emptyRun = 0;
      for (var rr = r0 + 2; rr < grid.length; rr++) {
        var row2 = grid[rr] || [];
        var aText = row2.length ? cellText(row2[0]) : "";
        if (!aText) {
          emptyRun++;
          if (emptyRun >= 3) break;
          continue;
        }
        emptyRun = 0;
        if (aText.indexOf("구분") === 0) break;
        if (/^(A조|B조|C조)\s*[(（]/.test(aText) || /^(A조|B조|C조)$/.test(aText)) continue;

        if (aText.indexOf("초과근무") === 0) {
          var is3 = aText.indexOf("(3)") >= 0 || /3\s*시간/.test(aText);
          var is2 = aText.indexOf("(2)") >= 0 || (/2\s*시간/.test(aText) && !is3);
          for (var cd in dayCols) {
            if (!Object.prototype.hasOwnProperty.call(dayCols, cd)) continue;
            var cc = parseInt(cd, 10);
            var who = cc < row2.length ? cellText(row2[cc]) : "";
            if (!who) continue;
            var dayObj = ensureDay(days, dateKey(year, month, dayCols[cd]));
            var target = is3 ? dayObj.ot3 : (is2 ? dayObj.ot2 : null);
            if (target && target.indexOf(who) < 0) target.push(who);
          }
          continue;
        }
        if (!isNameLike(aText)) continue;

        var anyCell = false;
        for (var cd2 in dayCols) {
          if (!Object.prototype.hasOwnProperty.call(dayCols, cd2)) continue;
          var cc2 = parseInt(cd2, 10);
          if (cc2 < row2.length && cellText(row2[cc2])) { anyCell = true; break; }
        }
        if (!anyCell) break; /* 팀원 표가 끝나고 아래쪽 메모가 시작된 경우 */

        var name = aText;
        if (!Object.prototype.hasOwnProperty.call(memberIndex, name)) {
          memberIndex[name] = members.length;
          members.push(name);
        }
        for (var cd3 in dayCols) {
          if (!Object.prototype.hasOwnProperty.call(dayCols, cd3)) continue;
          var cc3 = parseInt(cd3, 10);
          var st = cc3 < row2.length ? cellText(row2[cc3]) : "";
          if (!st) continue;
          ensureDay(days, dateKey(year, month, dayCols[cd3])).m[name] = st;
        }
      }
    }

    /* 날짜 범위 일정 메모 ("3-4 대기측정일", "*18~20일 대기측정일") */
    for (var r3 = 0; r3 < grid.length; r3++) {
      var row3 = grid[r3];
      if (!row3 || !row3.length) continue;
      var aOfRow = cellText(row3[0]);
      if (isNameLike(aOfRow)) continue;
      if (/^(A조|B조|C조|초과근무)/.test(aOfRow)) continue;
      for (var c3 = 1; c3 < row3.length; c3++) {
        var rng = parseRangeNote(cellText(row3[c3]));
        if (!rng) continue;
        for (var d3 = rng.from; d3 <= rng.to; d3++) {
          putLabel(ensureDay(days, dateKey(year, month, d3)), rng.label);
        }
      }
    }

    return parsedBlocks;
  }

  /* tabs: [{name, grid}] → {members, days, months, warnings} */
  function buildFromTabs(tabs, today) {
    today = today || new Date();
    var members = [];
    var memberIndex = {};
    var days = {};
    var warnings = [];
    var chosen = {};
    var i, tab, info, year, ym, priority;

    for (i = 0; i < (tabs || []).length; i++) {
      tab = tabs[i];
      info = parseTabName(tab.name);
      if (!info) continue;
      year = info.year ? info.year : inferYear(info.month, today);
      ym = ymKey(year, info.month);
      priority = info.year ? 2 : 1;
      if (chosen[ym] && chosen[ym].priority >= priority) continue;
      chosen[ym] = { tabName: tab.name, priority: priority };
    }

    var tabMonths = {};
    for (i = 0; i < (tabs || []).length; i++) {
      tab = tabs[i];
      info = parseTabName(tab.name);
      if (!info) continue;
      year = info.year ? info.year : inferYear(info.month, today);
      ym = ymKey(year, info.month);
      if (!chosen[ym] || chosen[ym].tabName !== tab.name) continue;
      try {
        var blocks = parseGrid(tab.grid || [], year, info.month, days, members, memberIndex);
        if (!blocks) warnings.push(tab.name + " 탭에서 근무표 표를 찾지 못했습니다.");
      } catch (err) {
        warnings.push(tab.name + " 탭을 읽는 중 오류: " + (err && err.message ? err.message : err));
        continue;
      }
      tabMonths[ym] = tab.name;
    }

    var dayKeys = Object.keys(days).sort();

    /* 최근 근무표에 나온 사람이 앞에 오도록 정렬 (안정 정렬 두 번) */
    var lastSeen = {};
    for (i = 0; i < dayKeys.length; i++) {
      var dk = dayKeys[i];
      for (var nm in days[dk].m) {
        if (!Object.prototype.hasOwnProperty.call(days[dk].m, nm)) continue;
        if (!lastSeen[nm] || dk > lastSeen[nm]) lastSeen[nm] = dk;
      }
    }
    members.sort(function (a, b) {
      return (memberIndex[a] || 0) - (memberIndex[b] || 0);
    });
    members.sort(function (a, b) {
      var x = lastSeen[a] || "";
      var y = lastSeen[b] || "";
      if (x === y) return 0;
      return x < y ? 1 : -1;
    });

    if (!Object.keys(tabMonths).length || !dayKeys.length) {
      return {
        members: [],
        days: {},
        months: [],
        warnings: warnings.concat(["시트에서 근무표를 읽지 못했습니다."])
      };
    }

    /* 팀원이 한 명도 없는 날은 남기지 않는다 */
    Object.keys(days).forEach(function (key) {
      var day = days[key];
      var count = 0;
      for (var k = 0; k < members.length; k++) if (day.m[members[k]]) count++;
      if (!count && !day.h && !day.e) delete days[key];
    });

    var outDays = {};
    Object.keys(days).sort().forEach(function (key) { outDays[key] = days[key]; });
    applyHolidays(outDays); /* 시트에 공휴일 이름이 없는 날은 내장 공휴일 표로 채운다 */

    return {
      members: members,
      days: outDays,
      months: Object.keys(tabMonths).sort(),
      warnings: warnings
    };
  }

  var api = {
    WEEKDAYS: WEEKDAYS,
    BUILTIN_HOLIDAYS: BUILTIN_HOLIDAYS,
    holidayOf: holidayOf,
    applyHolidays: applyHolidays,
    trim: trim,
    cellText: cellText,
    cellRaw: cellRaw,
    dateKey: dateKey,
    ymKey: ymKey,
    parseDayHeader: parseDayHeader,
    parseTabName: parseTabName,
    inferYear: inferYear,
    parseGviz: parseGviz,
    parseRangeNote: parseRangeNote,
    parseGrid: parseGrid,
    buildFromTabs: buildFromTabs
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.ScheduleCore = api;
})(typeof window !== "undefined" ? window : globalThis);
