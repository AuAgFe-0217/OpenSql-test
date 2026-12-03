/* Open SQL Lab · 프로젝트 기반 문제 생성기
 *
 * 구조
 *  1) 코어  : 스키마 인식, 시드 난수, 정규화(canon), 체크 헬퍼(K), 결과셋 비교 채점, build()/variants()
 *  2) 카탈로그: def('id', 주제, 난이도, 유형, 사용가능조건, 생성함수) 한 줄로 문제 유형을 추가
 *  3) 프로젝트 소스 문제: 사용자가 등록한 ABAP 코드의 SELECT를 그대로 재작성/빈칸 채우기
 *
 * 새 유형을 추가하려면 아래 "카탈로그" 구역에 def(...)를 하나 더 적으면 됩니다.
 * 기존 variant id(오답노트에 저장된 값)는 모두 그대로 유지됩니다.
 */
(() => {
  'use strict';

  /* ================= 1. 코어 ================= */
  const T = { basic: 'SELECT 기초', cond: '조건과 범위', agg: '집계와 그룹', join: 'JOIN과 서브쿼리', syn: 'ABAP 7.4 문법', res: '결과 처리', perf: '성능과 코드 리뷰' };

  const SCHEMA = {
    SCARR: { key: ['CARRID'], group: [], f: { CARRID: 'id', CARRNAME: 'text', CURRCODE: 'cur', URL: 'text' } },
    SPFLI: { key: ['CARRID', 'CONNID'], group: ['COUNTRYFR', 'CITYFROM', 'COUNTRYTO', 'DISTID'], f: { CARRID: 'id', CONNID: 'id', COUNTRYFR: 'id', CITYFROM: 'text', AIRPFROM: 'id', COUNTRYTO: 'id', CITYTO: 'text', AIRPTO: 'id', FLTIME: 'num', DEPTIME: 'time', ARRTIME: 'time', DISTANCE: 'num', DISTID: 'id', FLTYPE: 'flag', PERIOD: 'num' } },
    SFLIGHT: { key: ['CARRID', 'CONNID', 'FLDATE'], group: ['CARRID', 'PLANETYPE', 'CURRENCY', 'CONNID'], f: { CARRID: 'id', CONNID: 'id', FLDATE: 'date', PRICE: 'num', CURRENCY: 'cur', PLANETYPE: 'id', SEATSMAX: 'num', SEATSOCC: 'num', PAYMENTSUM: 'num', SEATSMAX_B: 'num', SEATSOCC_B: 'num', SEATSMAX_F: 'num', SEATSOCC_F: 'num' } },
    SBOOK: { key: ['CARRID', 'CONNID', 'FLDATE', 'BOOKID'], group: ['CARRID', 'CLASS', 'CUSTTYPE', 'FORCURKEY'], f: { MANDT: 'id', CARRID: 'id', CONNID: 'id', FLDATE: 'date', BOOKID: 'id', CUSTOMID: 'id', CUSTTYPE: 'id', SMOKER: 'flag', LUGGWEIGHT: 'num', WUNIT: 'id', INVOICE: 'flag', CLASS: 'id', FORCURAM: 'num', FORCURKEY: 'cur', LOCCURAM: 'num', LOCCURKEY: 'cur', ORDER_DATE: 'date', COUNTER: 'id', AGENCYNUM: 'id', CANCELLED: 'flag', RESERVED: 'flag', PASSNAME: 'text', PASSFORM: 'text', PASSBIRTH: 'date' } }
  };
  const LABEL = { MANDT: '클라이언트', CARRID: '항공사 코드', CONNID: '항공편 번호', FLDATE: '운항 날짜', PRICE: '운임', CURRENCY: '통화', PLANETYPE: '기종', SEATSMAX: '최대 좌석', SEATSOCC: '예약 좌석', PAYMENTSUM: '결제 합계', CITYFROM: '출발 도시', CITYTO: '도착 도시', DISTANCE: '거리', FLTIME: '비행 시간', COUNTRYFR: '출발 국가', COUNTRYTO: '도착 국가', CARRNAME: '항공사 이름', CURRCODE: '통화 코드', BOOKID: '예약 번호', CUSTOMID: '고객 번호', CUSTTYPE: '고객 유형', CLASS: '좌석 등급', FORCURAM: '외화 금액', LOCCURAM: '현지 통화 금액', ORDER_DATE: '예약 일자', COUNTER: '판매 카운터', AGENCYNUM: '여행사 번호', CANCELLED: '취소 여부', RESERVED: '예약 상태', SMOKER: '흡연 여부', PASSNAME: '탑승자 이름', PASSFORM: '호칭', PASSBIRTH: '생년월일', LUGGWEIGHT: '수하물 무게', WUNIT: '무게 단위', FLTYPE: '전세기 여부', INVOICE: '청구서 발행 여부' };
  const ALIAS = { CARRID: 'AIRLINE', CONNID: 'FLIGHT_NO', FLDATE: 'FLIGHT_DATE', PRICE: 'TICKET_PRICE', CITYFROM: 'ORIGIN', CITYTO: 'DESTINATION', CARRNAME: 'AIRLINE_NAME', SEATSMAX: 'SEATS_TOTAL', SEATSOCC: 'SEATS_TAKEN', DISTANCE: 'DIST', CLASS: 'CABIN', BOOKID: 'BOOKING_NO', CUSTOMID: 'CUSTOMER', FORCURAM: 'FOREIGN_AMT', CURRENCY: 'CURR', PLANETYPE: 'PLANE' };
  const TA = { SCARR: 'C', SPFLI: 'P', SFLIGHT: 'F', SBOOK: 'B' };
  Object.entries({ DISTID: '거리 단위', PERIOD: '도착 일수 차이', AIRPFROM: '출발 공항', AIRPTO: '도착 공항', DEPTIME: '출발 시각', ARRTIME: '도착 시각', URL: '웹사이트', PAYMENTSUM: '결제 합계', SEATSMAX_B: '비즈니스석 최대 좌석', SEATSOCC_B: '비즈니스석 예약 좌석', SEATSMAX_F: '일등석 최대 좌석', SEATSOCC_F: '일등석 예약 좌석' }).forEach(([k, v]) => { if (!LABEL[k]) LABEL[k] = v; });
  const L = f => (LABEL[f] ? LABEL[f] + '(' + f + ')' : f);

  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const rxEsc = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const uniq = a => [...new Set(a)];
  const DB = () => window.OPEN_SQL_DATA || {};
  const kindOf = (t, f) => (SCHEMA[t] && SCHEMA[t].f[f]) || (/PRICE|AMOUNT|AM$|SEATS|DISTANCE|TIME|COUNT|QUANT|QTY|MENGE|BETRG|WEIGHT|SUM/i.test(f) ? 'num' : /DATE|DAT$/i.test(f) ? 'date' : 'text');
  const colVals = (t, f) => uniq((DB()[t] || []).map(r => r[f]).filter(v => v !== undefined && v !== null && v !== ''));
  const quant = (t, f, p) => { const v = (DB()[t] || []).map(r => Number(r[f])).filter(Number.isFinite).sort((a, b) => a - b); return v.length ? v[Math.min(v.length - 1, Math.floor(v.length * p))] : 0; };
  const quantStr = (t, f, p) => { const v = colVals(t, f).sort(); return v.length ? v[Math.min(v.length - 1, Math.floor(v.length * p))] : ''; };

  const rng = seed => {
    let a = (parseInt(String(seed).slice(0, 8), 16) || 1) >>> 0;
    const next = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    return { next, int: n => Math.floor(next() * n), pick: list => list[Math.floor(next() * list.length)] };
  };

  /* ABAP 소스 정규화: 주석 제거 → 대문자 → 토큰을 한 칸 공백으로 연결
     예) COUNT( * ) / COUNT(*)  →  "COUNT ( * )"  → 공백 차이로 오답 처리되지 않음 */
  const strip = src => String(src || '').split(/\r?\n/).map(line => {
    if (/^\*/.test(line)) return '';
    let q = '';
    for (let i = 0; i < line.length; i++) { const ch = line[i]; if (q) { if (ch === q) q = ''; continue; } if (ch === "'" || ch === '`') { q = ch; continue; } if (ch === '"') return line.slice(0, i); }
    return line;
  }).join('\n');
  const TOK = /'(?:[^']|'')*'|`[^`]*`|<[A-Z_][A-Z0-9_]*>|<>|<=|>=|!=|@?[A-Z_][A-Z0-9_]*(?:~[A-Z_*][A-Z0-9_]*)?(?:-[A-Z_][A-Z0-9_]*)*|\d+(?:\.\d+)?|\S/g;
  const canonStrict = src => (strip(src).toUpperCase().match(TOK) || []).join(' ');
  /* 문법 중립 정규화: '@'와 쉼표를 지워 새 문법/클래식 코드를 같은 모양으로 비교한다.
     (새 문법 vs 클래식 형식 준수 여부는 아래 '문법 모드' 검사가 따로 판정) */
  const canon = src => (strip(src).toUpperCase().match(TOK) || []).filter(t => t !== ',').map(t => (t.length > 1 && t[0] === '@' ? t.slice(1) : t)).join(' ');
  const nz = re => new RegExp(re.source.replace(/@/g, '').replace(/ , /g, ' '), re.flags);

  /* 체크 헬퍼: [라벨, 함수(정규화된 코드)] */
  const K = {
    sel: ['SELECT 구문 작성', c => /\bSELECT\b/.test(c)],
    from: t => [t + ' 테이블에서 조회', c => new RegExp('\\bFROM ' + t + '\\b').test(c)],
    cols: (list, label) => [label || list.join(', ') + ' 열 포함', c => list.every(f => new RegExp('(^|[^A-Z0-9_])' + rxEsc(f) + '(?![A-Z0-9_])').test(c))],
    has: (label, ...alts) => [label, c => alts.some(a => c.includes(canon(a)))],
    re: (label, re) => { const r = nz(re); return [label, c => r.test(c)]; },
    sre: (label, re) => [label, c => re.test(c), 'strict'],
    no: (label, re) => { const r = nz(re); return [label, c => !r.test(c)]; },
    sno: (label, re) => [label, c => !re.test(c), 'strict'],
    intoTable: rv => ['결과를 @' + rv + ' 내부 테이블에 저장', c => new RegExp('\\bINTO (?:CORRESPONDING FIELDS OF )?TABLE ' + rv + '(?![A-Z0-9_])').test(c)],
    intoVar: v => ['결과를 @' + v + ' 변수에 저장', c => new RegExp('\\bINTO ' + v + '(?![A-Z0-9_])').test(c)],
    upTo: n => ['UP TO ' + n + ' ROWS로 건수 제한', c => new RegExp('\\bUP TO ' + n + ' ROWS\\b').test(c)],
    orderBy: (items, label) => ['ORDER BY ' + items.map(([f, d]) => f + (d ? ' DESCENDING' : '')).join(', ') + (label || ''),
      c => new RegExp('\\bORDER BY ' + items.map(([f, d]) => '(?:\\w+~)?' + f + '(?![A-Z0-9_~])' + (d ? ' (?:DESCENDING|DESC)' : '(?: ASCENDING| ASC)?(?! DESC)')).join(' ')).test(c)],
    fn: (name, arg, label) => [label || name + '( ' + arg + ' ) 집계', c => new RegExp('\\b' + name + ' \\( (?:DISTINCT )?(?:\\w+~)?' + rxEsc(arg) + ' \\)').test(c)]
  };

  /* 결과셋 비교: 열 이름이 같으면 이름 기준, 열 수가 같으면 위치 기준으로 비교(별칭 차이 허용) */
  const cv = v => (typeof v === 'number' || /^-?\d+(\.\d+)?$/.test(String(v)) ? String(Number(v)) : String(v == null ? '' : v).replace(/\s+$/, ''));
  const sameRows = (ref, got, ordered) => {
    if (ref.length !== got.length) return false;
    if (!ref.length) return true;
    const rc = Object.keys(ref[0]), gc = Object.keys(got[0]);
    const proj = (rows, cols) => rows.map(r => cols.map(k => cv(r[k])).join('\u0001'));
    const eqList = (a, b) => { const x = ordered ? a : [...a].sort(), y = ordered ? b : [...b].sort(); return x.every((v, i) => v === y[i]); };
    if (rc.every(k => gc.includes(k)) && eqList(proj(ref, rc), proj(got, rc))) return true;
    return rc.length === gc.length && eqList(proj(ref, rc), proj(got, gc));
  };

  const getWhere = source => {
    const m = String(source || '').match(/\bWHERE\s+([\s\S]*?)(?=\b(?:GROUP\s+BY|HAVING|ORDER\s+BY|INTO|UP\s+TO|ENDSELECT)\b|\.)/i);
    return m && m[1] ? m[1].trim().replace(/\s+/g, ' ') : '';
  };
  const fmt = o => [
    'SELECT ' + (o.single ? 'SINGLE ' : '') + (o.distinct ? 'DISTINCT ' : '') + o.cols.join(', '),
    '  FROM ' + o.from,
    ...(o.joins || []).map(j => '  ' + j),
    o.where && '  WHERE ' + o.where,
    o.group && '  GROUP BY ' + o.group,
    o.having && '  HAVING ' + o.having,
    o.order && '  ORDER BY ' + o.order,
    o.into && '  INTO ' + o.into,
    o.upTo && '  UP TO ' + o.upTo + ' ROWS'
  ].filter(Boolean).join('\n') + '.';

  function ctxOf(project, seed, syntax) {
    const table = String(project.primaryTable || (project.tables || [])[0] || 'SFLIGHT').toUpperCase();
    const info = SCHEMA[table] || null;
    // A project's SELECT list can include AS aliases (for example SMOKER_CNT).
    // Keep only real DDIC columns when generating source-column exercises.
    const declaredFields = (project.fields || []).map(x => String(x).toUpperCase());
    const sourceFields = info ? declaredFields.filter(x => x in info.f) : declaredFields;
    const fields = (sourceFields.length ? sourceFields : (info ? Object.keys(info.f).slice(0, 6) : ['CARRID', 'CONNID']));
    const r = rng(seed);
    const offset = parseInt(String(seed).slice(0, 2), 16) % fields.length;
    const pick = (start, count = 1) => Array.from({ length: Math.min(count, fields.length) }, (_, i) => fields[(start + i) % fields.length]);
    const kindFields = k => { const own = fields.filter(f => kindOf(table, f) === k); return own.length ? own : (info ? Object.keys(info.f).filter(f => info.f[f] === k) : []); };
    const c = { project, seed, syntax: syntax === 'classic' ? 'classic' : 'new', r, table, info, fields, offset, pick, kindFields, rv: String(project.resultVar || 'GT_DATA').toUpperCase(), focused: pick(offset, Math.min(2, fields.length)), keyField: fields[offset], where: getWhere(project.source), cvars: project.conditionVars || [] };
    c.num = kindFields('num')[0];
    const gcand = info ? uniq([...fields.filter(f => info.group.includes(f)), ...info.group]) : [];
    c.gf = gcand.length ? gcand[offset % gcand.length] : c.keyField;
    return c;
  }
  const dv = (c, t, f, fb) => { const v = colVals(t, f); return v.length ? c.r.pick(v) : fb; };

  /* ================= 문제 객체 조립 ================= */
  const REG = {}; const ORDER = [];
  const def = (id, topic, level, kind, ok, make) => { REG[id] = { id, topic, level, kind, ok: ok || (() => true), make }; ORDER.push(id); };


  /* ================= 업무 요청(비즈니스 시나리오) =================
   * 가상 회사 'SkyBridge 항공 예약 플랫폼': 제휴 항공사(SCARR) → 취항 노선(SPFLI) → 날짜별 운항 일정(SFLIGHT) → 고객 예약(SBOOK).
   * 각 문제에 담당자의 업무 요청을 붙인다. 시나리오에는 SQL 문법을 넣지 않고(정답 노출 방지) 업무 언어로 상황·이유만 말한다.
   * 값(항공사 이름, 기준 금액, 기간)은 문제의 바인딩/조건에서 가져와 seed마다 달라진다.
   */
  const BIZ = {
    SCARR: { dept: '제휴관리팀', who: '박지훈 과장', unit: '제휴 항공사' },
    SPFLI: { dept: '노선기획팀', who: '최유나 대리', unit: '취항 노선' },
    SFLIGHT: { dept: '수익관리팀', who: '김서연 대리', unit: '운항 일정' },
    SBOOK: { dept: '고객서비스팀', who: '이도윤 사원', unit: '예약' }
  };
  const PERSONA = { '코드 리뷰': { dept: '시스템운영팀', who: '정민재 대리', tag: '성능 개선' }, '오류 수정': { dept: '개발팀', who: '이서준 선임', tag: '장애 대응' }, '문법 변환': { dept: '개발팀', who: '이서준 선임', tag: '코드 현대화' }, '결과 예측': { dept: '교육팀', who: '강하윤 책임', tag: '신입 교육' }, '빈칸 채우기': { dept: '개발팀', who: '이서준 선임', tag: '코드 복원' }, '프로젝트 코드': { dept: '개발팀', who: '이서준 선임', tag: '유지보수' } };
  const CLASSKO = { Y: '일반석', C: '비즈니스석', F: '일등석' }, CUSTKO = { B: '기업 고객', P: '개인 고객' };
  const FLAGKO = { CANCELLED: '취소된 예약', SMOKER: '흡연석 예약', FLTYPE: '전세기 노선', INVOICE: '청구서가 발행된 예약' };
  const hasBat = w => { const ch = String(w).trim().slice(-1), code = ch.charCodeAt(0); if (code >= 0xAC00 && code <= 0xD7A3) return (code - 0xAC00) % 28 !== 0; if (/[0136-8]/.test(ch)) return true; return /[LMNRlmnr]/.test(ch); };
  const jo = (w, pair) => { const [a, b] = pair.split('/'); if (pair === '으로/로') { const code = String(w).trim().slice(-1).charCodeAt(0); return w + (hasBat(w) && !(code >= 0xAC00 && code <= 0xD7A3 && (code - 0xAC00) % 28 === 8) ? '으로' : '로'); } return w + (hasBat(w) ? a : b); };
  const num = v => (typeof v === 'number' ? Number(v).toLocaleString('en-US') : String(v));
  /* 템플릿에 '이(가)', '과(와)'처럼 적어 두면 앞 단어의 받침을 보고 알맞은 조사로 바꾼다 */
  const fixJosa = t => String(t).replace(/([^\s“”‘’"']+?)(이\(가\)|을\(를\)|은\(는\)|과\(와\)|\(으\)로)(?=[\s,.]|$)/g, (m, w, j) => {
    const core = w.replace(/\)+$/, ''), bat = hasBat(core), code = core.slice(-1).charCodeAt(0), rieul = code >= 0xAC00 && code <= 0xD7A3 && (code - 0xAC00) % 28 === 8;
    return w + ({ '이(가)': bat ? '이' : '가', '을(를)': bat ? '을' : '를', '은(는)': bat ? '은' : '는', '과(와)': bat ? '과' : '와', '(으)로': bat && !rieul ? '으로' : '로' })[j];
  });
  const quoteFix = t => String(t).replace(/“/g, '‘').replace(/”/g, '’');
  const carrName = code => { const r = (DB().SCARR || []).find(x => x.CARRID === code); return r ? `${r.CARRNAME}(${code})` : code; };
  const pretty = (f, v) => { if (v == null || v === '') return ''; const s = String(v); if (f === 'CARRID') return carrName(s); if (f === 'CLASS' && CLASSKO[s]) return `${CLASSKO[s]}(${s})`; if (f === 'CUSTTYPE' && CUSTKO[s]) return `${CUSTKO[s]}(${s})`; return typeof v === 'number' ? num(v) : s; };
  const fldKo = f => (f ? (LABEL[String(f).toUpperCase()] || f) : '');
  const BF = { CARR: 'CARRID', CONN: 'CONNID', CITYFR: 'CITYFROM', CUST: 'CUSTOMID' };
  const bindField = n => { const f = String(n).replace(/^(LV_|S_|P_|GV_)/, ''); if (BF[f]) return BF[f]; return LABEL[f] || (SCHEMA.SFLIGHT.f[f] || SCHEMA.SBOOK.f[f] || SCHEMA.SPFLI.f[f]) ? f : ''; };

  function storyFacts(c, spec, newAnswer, d) {
    const A = String(newAnswer || ''), tables = String(spec.table || c.table).split(/\s*\+\s*/).map(t => t.trim().toUpperCase());
    const T0 = tables[0], per = PERSONA[d.kind], biz = per ? { dept: per.dept, who: per.who, unit: (BIZ[T0] || {}).unit || '데이터' } : (BIZ[T0] || BIZ[c.table] || { dept: '업무팀', who: '담당자', unit: '데이터' });
    const m = (re, i = 1) => (A.match(re) || [])[i], B = spec.bindings || {}, bn = Object.keys(B);
    const lit = [...A.matchAll(/'((?:[^']|'')+)'/g)].map(x => x[1]).filter(x => x.trim() && !(/\bCASE\b/i.test(A) && /^(FULL|OPEN|ACTIVE|CANCELLED|LONG|SHORT|US|OTHER)$/.test(x)));
    const kf = m(/\bWHERE\s+\(?\s*(?:\w+~)?([A-Z][A-Z0-9_]*)/i), nf = m(/\b(?:SUM|AVG|MIN|MAX)\(\s*(?:DISTINCT\s+)?(?:\w+~)?([A-Z][A-Z0-9_]*)/i) || c.num, gf = m(/\bGROUP BY\s+(?:\w+~)?([A-Z][A-Z0-9_]*)/i);
    const gf2 = m(/\bGROUP BY\s+(?:\w+~)?[A-Z][A-Z0-9_]*\s*,?\s*(?:\w+~)?([A-Z][A-Z0-9_]*)/i), of = m(/\bORDER BY\s+(?:\w+~)?([A-Z][A-Z0-9_]*)/i), odesc = /\bORDER BY\s+(?:\w+~)?[A-Z0-9_]+\s+DESC/i.test(A);
    const df = (c.kindFields && c.kindFields('date')[0]) || m(/\b(FLDATE|ORDER_DATE|PASSBIRTH)\b/i);
    const bv = (name) => { const v = B[name]; if (v === undefined) return ''; const f = bindField(name) || (/LV_(LOW|HIGH|MIN|VALUE)$/.test(name) ? nf : ''); return Array.isArray(v) ? v.map(y => pretty(f, y)).join(', ') : pretty(f, v); };
    const cols = (spec.cols || []).map(x => String(x).replace(/\s+AS\s+\w+$/i, '').replace(/^\w+~/, '')).filter(x => /^[A-Z][A-Z0-9_]*$/.test(x)).map(fldKo);
    const rel = tables.length > 1 ? tables[0] + '>' + tables[tables.length - 1] : '';
    return {
      biz, T: T0, tables, A, who: biz.dept + ' ' + biz.who, unit: biz.unit, lit: lit.map(x => (/^[A-Z]{2}$/.test(x) ? carrName(x) : x)), litRaw: lit,
      kf, kfKo: fldKo(kf), nf, nfKo: fldKo(nf), gf, gfKo: fldKo(gf), gf2Ko: fldKo(gf2), of, ofKo: fldKo(of), odesc, df, dfKo: fldKo(df),
      n: m(/\bUP TO (\d+) ROWS/i), colsTxt: cols.slice(0, 3).join(', '), b: bn.length ? bv(bn[0]) : '', bv, bn, B, rel, spec, c, d,
      fn: ({ SUM: '합계', AVG: '평균', MIN: '최솟값', MAX: '최댓값' })[(m(/\b(SUM|AVG|MIN|MAX)\(/i) || '').toUpperCase()] || '', jo
    };
  }
  const REL_STORY = {
    'SCARR>SPFLI': {
      inner: ['임원 회의 자료로 “제휴 항공사별 운영 노선”을 한 장으로 정리해 달라는 요청이 왔어요. 지금은 항공사 코드와 노선이 따로 있어서 눈으로 맞춰 보고 있습니다.', '코드만 보이는 표에 항공사 이름을 붙이면 비전문가도 바로 읽을 수 있어요.'],
      missing: ['제휴 계약은 했는데 아직 운영 노선이 하나도 없는 항공사가 있는지 점검하려고 해요.', '노선이 없는 제휴사는 계약 갱신 때 우선 검토 대상이 됩니다.'],
      group: ['항공사별로 운영 노선이 몇 개이고 총 비행 거리가 얼마인지 비교 보고서에 넣어야 해요.', '묶어서 집계하면 항공사 규모를 한눈에 비교할 수 있어요.'],
      exists: ['{cond} 노선을 운영하는 항공사만 골라 홍보 제휴 대상 목록을 만들려고 해요.', '조건에 맞는 노선이 있는 항공사만 남기면 대상이 정확해져요.'],
      notexists: ['{cond} 노선이 하나도 없는 항공사를 찾고 있어요. 신규 노선 제안 대상이에요.', '“없는 것”을 찾을 때는 존재 여부를 따지는 방식이 가장 안전해요.'],
      onfilter: ['모든 제휴 항공사를 목록에 그대로 두되, {cond} 노선이 있으면 옆에 함께 보여 주세요.', '조건에 맞는 노선이 없는 항공사도 목록에서 사라지면 안 돼요.'],
      count: ['모든 항공사에 대해 운영 노선 수를 세어 주세요. 노선이 없는 항공사는 0으로 보여야 해요.', '노선이 없는 항공사가 빠지면 점검 보고서가 틀어져요.'],
      loop: ['야간 배치가 항공사 수만큼 노선 조회를 반복해서 시간이 너무 오래 걸린다는 운영 알림이 왔어요.', '조회를 한 번에 묶으면 DB 왕복이 항공사 수에서 1회로 줄어요.']
    },
    'SCARR>SFLIGHT': {
      inner: ['항공사 이름과 함께 날짜별 운항 일정, 운임을 보여 주는 가격 비교표가 필요해요.', '운항 일정에는 항공사 코드만 있어서, 이름을 붙이려면 두 테이블을 연결해야 해요.'],
      missing: ['제휴 항공사 중 이번 시즌 운항 일정이 하나도 등록되지 않은 곳을 찾아 주세요(판매 누락 점검).', '운항 일정이 없으면 고객이 예약할 수 없어서 바로 영업 손실이 생겨요.'],
      group: ['항공사별 운항 건수와 운임 합계를 월간 실적 보고서에 넣어야 해요.', '항공사별로 묶어 집계하면 실적 비교가 쉬워져요.'],
      exists: ['{cond} 운항 일정이 있는 항공사만 골라 프로모션 대상 명단을 만들려고 해요.', '조건에 맞는 일정이 있는 항공사만 남기면 대상이 정확해져요.'],
      notexists: ['{cond} 운항 일정이 하나도 없는 항공사를 찾고 있어요. 운임 인하 협의 대상이에요.', '“없는 것”을 찾을 때는 존재 여부를 따지는 방식이 가장 안전해요.'],
      onfilter: ['모든 제휴 항공사를 유지하면서, {cond} 운항 일정이 있으면 함께 보여 주세요.', '조건에 맞는 일정이 없는 항공사도 목록에서 사라지면 안 돼요.'],
      count: ['모든 항공사의 운항 일정 수를 세어 주세요. 일정이 없는 항공사는 0으로 보여야 해요.', '일정이 없는 항공사가 빠지면 누락 점검이 불가능해요.'],
      loop: ['야간 배치가 항공사마다 운항 일정을 다시 조회하는 바람에 DB 왕복이 많다는 알림이 왔어요.', '한 번의 JOIN으로 읽으면 왕복 횟수가 크게 줄어요.']
    },
    'SPFLI>SFLIGHT': {
      inner: ['노선(출발·도착 도시)별로 날짜 운항 일정과 운임을 한 표로 보고 싶어요.', '노선 정보와 운항 일정이 나뉘어 있어서, 키를 맞춰 연결해야 도시 이름과 운임을 함께 볼 수 있어요.'],
      missing: ['노선은 만들어 놓았는데 날짜별 운항 일정이 열리지 않은 노선을 찾아 주세요(판매 개시 누락).', '일정이 없는 노선은 고객이 검색해도 나오지 않아요.'],
      group: ['노선별로 운항 건수와 운임 합계를 구해 노선 수익성 검토에 쓸 거예요.', '노선 단위로 묶어 집계해야 수익성 비교가 가능해요.'],
      exists: ['{cond} 운항 일정이 있는 노선만 골라 주요 노선 목록에 올릴 거예요.', '조건에 맞는 일정이 있는 노선만 남기면 목록이 정확해져요.'],
      notexists: ['{cond} 운항 일정이 하나도 없는 노선을 찾고 있어요. 운임 정책을 다시 볼 노선이에요.', '“없는 것”을 찾을 때는 존재 여부를 따지는 방식이 가장 안전해요.'],
      onfilter: ['모든 노선을 유지하면서, {cond} 운항 일정이 있으면 함께 보여 주세요.', '조건에 맞는 일정이 없는 노선도 목록에서 사라지면 안 돼요.'],
      count: ['모든 노선에 대해 운항 일정이 몇 건인지 세어 주세요. 일정이 없는 노선은 0으로 보여야 해요.', '0건 노선이 빠지면 판매 개시 누락을 놓칩니다.'],
      loop: ['야간 배치가 노선마다 운항 일정을 다시 조회해서 느려졌다는 알림이 왔어요.', '노선 수만큼 반복되는 조회를 한 번으로 줄일 수 있어요.']
    },
    'SFLIGHT>SBOOK': {
      inner: ['운항편별 예약 현황(예약 번호, 고객, 좌석 등급)을 한 표로 보고 싶어요.', '예약 정보에는 운항 키만 있어서, 운항 일정과 연결해야 날짜와 운임까지 함께 볼 수 있어요.'],
      missing: ['운항 일정은 열렸는데 예약이 하나도 없는 항공편을 찾아 프로모션을 걸려고 해요.', '예약이 없는 항공편은 출발 전에 조치하지 않으면 빈 좌석으로 떠나요.'],
      group: ['운항편별 예약 건수와 외화 금액 합계를 구해 인기 항공편을 파악하려고 해요.', '운항편 단위로 묶어 집계해야 인기도 비교가 가능해요.'],
      exists: ['{cond} 예약이 있는 운항편만 골라 확정 운항 목록에 올릴 거예요.', '조건에 맞는 예약이 있는 운항편만 남기면 목록이 정확해져요.'],
      notexists: ['{cond} 예약이 하나도 없는 운항편을 찾고 있어요. 좌석 프로모션 대상이에요.', '“없는 것”을 찾을 때는 존재 여부를 따지는 방식이 가장 안전해요.'],
      onfilter: ['모든 운항편을 유지하면서, {cond} 예약이 있으면 함께 보여 주세요.', '조건에 맞는 예약이 없는 운항편도 목록에서 사라지면 안 돼요.'],
      count: ['모든 운항편의 예약 건수를 세어 주세요. 예약이 없는 항공편은 0으로 보여야 해요.', '0건 항공편이 빠지면 프로모션 대상을 놓쳐요.'],
      loop: ['야간 배치가 운항편마다 예약을 다시 조회해서 DB 부하가 크다는 알림이 왔어요.', '운항편 수만큼 반복되는 조회를 JOIN 한 번으로 줄일 수 있어요.']
    }
  };
  const REL_ALIAS = { 'SCARR>SFLIGHT': 'SCARR>SFLIGHT', 'SPFLI>SBOOK': 'SFLIGHT>SBOOK' };
  const condPhrase = (x, bTable) => (bTable === 'SFLIGHT' ? `운임이 ${x.bv('LV_MIN') || '기준값'}을 넘는` : bTable === 'SPFLI' ? `거리가 ${x.bv('LV_MIN') || '기준값'}을 넘는` : '취소되지 않은');

  const FAMS = {};
  const fam = (ids, fn) => ids.forEach(id => { FAMS[id] = fn; });
  const R = (x, key) => { const e = (REL_STORY[REL_ALIAS[x.rel] || x.rel] || {})[key]; if (!e) return null; const cond = condPhrase(x, x.tables[x.tables.length - 1]); return { sit: e[0].replace('{cond}', cond), why: e[1] }; };

  fam(['projection', 'focused', 'into_corresponding', 'inline_table', 'from_first'], x => ({ sit: `${x.unit} 현황을 회의 자료로 만들어야 해요. ${x.colsTxt || '필요한 항목'}만 한 표로 뽑아 주세요. 지금 화면은 열이 너무 많아서 필요한 숫자를 찾기 힘들어요.`, why: '필요한 열만 읽으면 시스템 부담이 줄고, 담당자가 확인할 정보도 단순해집니다.' }));
  fam(['alias_columns'], x => { const al = [...x.A.matchAll(/(?:\w+~)?([A-Z][A-Z0-9_]*)\s+AS\s+([A-Z][A-Z0-9_]*)/g)].map(m => `${m[1]}은 ${m[2]}`); return { sit: `보고서 양식의 머리글 이름이 이미 정해져 있어요. ${al.join(', ')}(으)로 이름을 바꿔서 뽑아 주세요.`, why: '시스템 열 이름(영문 약어)과 보고서 머리글이 다를 때는 별칭을 붙여 읽기 쉽게 만듭니다.' }; });
  fam(['distinct'], x => ({ sit: `${jo(x.gfKo || x.kfKo || '해당 항목', '이/가')} 시스템에 어떤 값들로 들어 있는지 종류만 알고 싶어요. 같은 값이 수백 번 나오면 읽을 수가 없어요.`, why: '값의 종류를 먼저 확인하면 코드 정비나 오입력 점검이 쉬워집니다.' }));
  fam(['count_distinct'], x => ({ sit: `대시보드 카드에 “서로 다른 ${x.gfKo || '값'}의 수”를 숫자 하나로 표시해야 해요.`, why: '전체 행을 가져와 세는 대신 DB에서 고유 값 개수만 계산하면 훨씬 빠릅니다.' }));
  fam(['ordering', 'ordering_desc'], x => ({ sit: `${x.unit} 목록을 ${x.ofKo || '기준 항목'} 기준으로 ${x.odesc ? '큰 값부터' : '작은 값부터'} 보고 싶어요. 정렬이 안 돼 있어서 찾는 데 시간이 걸려요.`, why: '정렬해 두면 상위·하위 항목을 눈으로 바로 찾을 수 있어요.' }));
  fam(['order_multi'], x => ({ sit: `${x.unit}을 먼저 ${x.gfKo || x.ofKo || '분류'}별로 모아 보이게 하고, 같은 묶음 안에서는 ${x.ofKo || '수치'}가 큰 순서로 보고 싶어요.`, why: '기준이 두 개일 때는 앞 기준이 같은 행끼리만 뒤 기준으로 정렬됩니다.' }));
  fam(['primary_key_order'], x => ({ sit: `감사팀이 원본 대조용으로 ${x.unit}을 시스템에 저장된 기본 키 순서 그대로 달라고 요청했어요.`, why: '기본 키 순서는 DB가 이미 정렬해 둔 순서라 대조 작업에 안전해요.' }));
  fam(['limit_one', 'limit_three'], x => ({ sit: `전체는 필요 없고 처음 ${x.n || '몇'}건만 미리보기로 확인하면 돼요. 큰 테이블이라 전부 열면 화면이 한참 걸려요.`, why: '건수를 제한하면 데이터가 많아도 빠르게 확인할 수 있어요.' }));
  fam(['select_single_key'], x => { const keyDesc = x.bn.map(n => `${fldKo(bindField(n))} ${x.bv(n)}`).join(', '); return { sit: `고객 문의 전화가 왔어요. ${keyDesc}에 해당하는 ${x.unit} 한 건을 정확히 찾아 주세요.`, why: '키를 모두 지정해야 정확히 한 건이 보장돼서, 응대 중 다른 고객 정보를 말하는 실수를 막아 줍니다.' }; });
  fam(['where_project_variable', 'conditions'], x => ({ sit: `선택 화면에서 입력한 ${x.kfKo || '조건'}에 해당하는 ${x.unit}만 보고 싶어요.${x.b ? ` 오늘은 ${jo(x.b, '으로/로')} 조회할게요.` : ''}`, why: '조건 없이 전체를 읽으면 담당 밖 데이터까지 화면에 올라 느려지고 정보가 노출돼요.' }));
  fam(['where_between'], x => ({ sit: `${jo(x.nfKo || '수치', '이/가')} ${x.bv('LV_LOW')}부터 ${x.bv('LV_HIGH')} 사이인 ${x.unit}만 점검하려고 해요. 범위를 벗어난 건 이번 건과 무관해요.`, why: '범위 조건을 DB에 내려 보내면 필요한 행만 읽어 옵니다. 양 끝 값도 포함돼요.' }));
  fam(['where_numeric'], x => { const op = (x.A.match(/\s(>=|<=|>|<)\s/) || [])[1]; const w = ({ '>': '초과', '>=': '이상', '<': '미만', '<=': '이하' })[op] || '조건에 맞는'; return { sit: `${x.nfKo}이(가) ${x.bv('LV_VALUE')} ${w}인 ${x.unit}만 골라 주세요. 기준값 근처는 따로 검토할 거예요.`, why: '“초과/이상”, “미만/이하”는 경계값을 포함하는지가 달라서 결과 건수가 달라져요.' }; });
  fam(['where_date'], x => ({ sit: `${x.dfKo || '날짜'}가 ${x.bv('LV_FROM')}부터 ${x.bv('LV_TO')}까지인 ${x.unit}만 보면 돼요. 이번 분기 마감 점검 기간이에요.`, why: '기간 조건이 없으면 지난 데이터까지 읽어 느려지고 숫자가 섞여요.' }));
  fam(['where_like'], x => ({ sit: `${x.kfKo || '이름'}이 정확히 기억나지 않아요. '${String(x.B.LV_PATTERN || '').replace('%', '')}'로 시작하는 것만 먼저 찾아볼게요.`, why: '패턴 검색은 앞글자만 알아도 후보를 좁힐 수 있어요. 대소문자도 구분됩니다.' }));
  fam(['where_in_literal'], x => ({ sit: `${x.lit.slice(0, 2).join('과(와) ') || '지정한 값'} 두 곳만 나란히 비교하는 보고서를 만들 거예요. 다른 곳은 빼 주세요.`, why: '여러 값 중 하나를 고를 때는 값 목록으로 묶으면 조건이 한눈에 보여요.' }));
  fam(['where_not_in'], x => ({ sit: `이번 분석에서는 ${x.lit[0] || '특정 값'}은 제외하고 나머지 ${x.unit}만 보고 싶어요.`, why: '“아닌 것”을 고를 때는 제외 조건을 정확히 써야 의도치 않은 행이 섞이지 않아요.' }));
  fam(['where_flag'], x => { const f = (x.A.match(/\b(CANCELLED|SMOKER|FLTYPE|INVOICE)\b/) || [])[1], pos = /=\s*'X'/.test(x.A), ko = FLAGKO[f] || '표시된 항목'; return { sit: pos ? `${ko}만 목록으로 뽑아 주세요. 확인 전화를 돌릴 거예요.` : `${ko}은 빼고 나머지만 필요해요. 정상 건만 집계할 거예요.`, why: f === 'CANCELLED' ? '취소된 예약은 매출과 좌석 점유 계산에서 빼야 해서 취소 표시를 꼭 확인합니다.' : "ABAP의 플래그 필드는 'X'(설정됨)와 초기값(공백)으로 표현해요." }; });
  fam(['where_not_initial'], x => ({ sit: `${x.kfKo || '항목'}이 비어 있는 행은 입력 누락이라 이번 목록에서 제외하고 싶어요.`, why: '비어 있는 값을 걸러 내면 보고서에 빈 칸이 줄어요.' }));
  fam(['where_and_or'], x => ({ sit: `${x.lit.slice(0, 2).join(' 또는 ') || '지정한 항공사'} 중에서, ${x.nfKo}이(가) ${x.bv('LV_MIN')} 이상인 ${x.unit}만 보고 싶어요.`, why: '“또는” 조건과 “그리고” 조건을 섞을 때는 묶는 범위에 따라 결과가 완전히 달라져요.' }));
  fam(['where_column_compare'], x => { const eq = /SEATSOCC(_B)?\s*=\s*SEATSMAX/.test(x.A), b = /_B\b/.test(x.A); return { sit: eq ? `이미 ${b ? '비즈니스석이 ' : ''}만석이 된 운항편을 찾아 주세요. 증편을 검토하려고요.` : `${b ? '비즈니스석에 ' : ''}아직 좌석이 남아 있는 운항편만 찾아 주세요. 프로모션 문자를 보낼 대상이에요.`, why: '두 열을 서로 비교하는 조건은 DB가 행마다 계산해서 ABAP에서 돌리는 것보다 빠릅니다.' }; });
  fam(['count_all'], x => ({ sit: `대시보드 숫자 카드에 전체 ${x.unit} 수를 표시해야 해요. 목록은 필요 없고 건수만요.`, why: '전체 행을 가져와 세지 말고 DB에서 건수만 세면 빠르고 메모리도 아낍니다.' }));
  fam(['count_where'], x => ({ sit: `${x.gfKo || x.kfKo || '조건'}이(가) ${x.lit[0] || '특정 값'}인 ${x.unit}이 몇 건인지 숫자만 알려 주세요.`, why: '건수만 필요하면 행을 읽어 오지 말고 조건과 함께 DB에서 세세요.' }));
  fam(['aggregate_min', 'aggregate_max', 'aggregate_sum', 'aggregate_avg'], x => ({ sit: `경영진 보고서에 ${x.nfKo}의 ${x.fn}을(를) 한 줄로 넣어야 해요. 전체 목록은 필요 없어요.`, why: '합계·평균·최솟값·최댓값은 DB가 가장 빠르게 계산해요.' }));
  fam(['aggregate_multi'], x => ({ sit: `${x.nfKo}의 최솟값, 최댓값, 평균을 한 번에 보여 주는 요약 카드가 필요해요.`, why: '여러 집계를 한 번의 조회에 모으면 DB를 한 번만 읽어요.' }));
  fam(['group_count'], x => ({ sit: `${x.gfKo}별로 ${x.unit}이 몇 건씩인지 비교하는 표가 필요해요. 어디에 몰려 있는지 보고 싶어요.`, why: '같은 값끼리 묶어 세면 분포를 한눈에 볼 수 있어요.' }));
  fam(['group_sum'], x => ({ sit: `${x.gfKo}별 ${x.nfKo} 합계를 구해 주세요. 월간 실적 보고서에 들어가요.`, why: '묶음 기준 열과 합계 열만 있으면 보고서가 바로 완성돼요.' }));
  fam(['group_having'], x => ({ sit: `${x.gfKo}별 건수를 세되, ${x.bv('LV_MIN_COUNT') || '기준'}건 미만인 곳은 이번 보고서에서 빼고 싶어요. 소규모는 별도로 관리해요.`, why: '집계한 결과로 그룹을 거르는 조건은 묶은 뒤에 적용돼요.' }));
  fam(['group_where_having'], x => ({ sit: `${x.nfKo}이(가) ${x.bv('LV_MIN')} 이상인 건만 합산 대상으로 삼고, 그중 건수가 ${x.bv('LV_MIN_COUNT') || '기준'}건 이상인 ${x.gfKo}만 보고하려고 해요.`, why: '행을 먼저 거르는 조건과 묶은 뒤 거르는 조건은 적용 시점이 달라요.' }));
  fam(['group_multi'], x => ({ sit: `${x.gfKo}와 ${x.gf2Ko} 조합별로 몇 건씩인지 교차 집계표를 만들고 싶어요.`, why: '기준이 두 개면 두 열을 모두 묶어야 조합별 건수가 나와요.' }));
  fam(['topn_group'], x => ({ sit: `${x.gfKo}별 ${x.nfKo} 합계가 큰 상위 3곳만 이사회 보고 자료에 넣을 거예요.`, why: '집계 후 정렬하고 건수를 제한하면 순위표가 바로 나와요.' }));
  fam(['scalar_sub'], x => ({ sit: `${x.unit} 중에서 ${x.nfKo}이(가) 전체 평균보다 높은 것만 골라 주세요. 이상치 점검이에요.`, why: '평균 같은 기준값은 SQL 안에서 직접 계산하면 값이 바뀌어도 코드를 고칠 필요가 없어요.' }));
  fam(['subquery'], x => ({ sit: `어떤 값(${x.b || '기준값'})이 나온 적이 있는 항목의 다른 행도 함께 보고 싶어요. 같은 키를 가진 행을 모두 모아 주세요.`, why: '조건에 맞는 키를 먼저 찾고, 그 키로 다시 조회하는 두 단계를 한 문장으로 합칠 수 있어요.' }));
  fam(['case_expr'], x => { const t = x.T; const s = /FULL/.test(x.A) ? ['운항 목록에 “만석/여유” 표시 열을 붙여 달라는 요청이에요. 영업팀이 색깔로 구분해서 보려고 해요.'] : /ACTIVE/.test(x.A) ? ['예약 목록에 상태 열(취소/유효)을 붙여 달라는 요청이에요. 콜센터가 바로 확인하려고 해요.'] : /LONG/.test(x.A) ? ['노선 목록에 장거리/단거리 구분 열을 붙여 달라는 요청이에요.'] : ['목록에 구분 열을 붙여 달라는 요청이에요.']; return { sit: s[0], why: '조건에 따라 값을 DB에서 계산하면 ABAP 루프에서 IF로 구분하는 것보다 효율적이에요.' }; });
  fam(['arith_expr'], x => { const s = /SEATS_FREE/.test(x.A) ? '운항 목록에 잔여 좌석 수 열을 계산해서 붙여 주세요. 판매팀이 남은 좌석을 바로 보고 싶어 해요.' : /REVENUE/.test(x.A) ? '운항편별 예상 매출 열을 계산해서 붙여 주세요. 수익관리 회의에서 쓸 거예요.' : '노선별 왕복 거리 열을 계산해서 붙여 주세요. 연료 비용 추정에 필요해요.'; return { sit: s, why: '계산은 DB에서 하면 한 번에 읽어 오면서 바로 쓸 수 있어요.' }; });
  fam(['appending'], x => ({ sit: `두 ${x.gfKo || '항목'}의 데이터를 하나의 목록에 이어 붙여서 보고서 표를 만들어야 해요.`, why: '앞 조회 결과를 지우지 않고 뒤에 이어 붙이려면 추가 방식으로 받아야 해요.' }));
  fam(['fae_guard'], x => ({ sit: `다른 화면에서 고른 ${x.kfKo || '키'} 목록(LT_KEYS)에 해당하는 데이터만 조회해야 해요. 목록이 비어 있는 날도 있어요.`, why: '기준 목록이 비어 있으면 조건이 무시되어 전체를 읽는 사고가 생길 수 있어요.' }));
  fam(['join_inner'], x => R(x, 'inner')); fam(['join_left_null'], x => R(x, 'missing')); fam(['join_group'], x => R(x, 'group'));
  fam(['exists_sub', 'in_sub'], x => R(x, 'exists')); fam(['not_exists_sub'], x => R(x, 'notexists')); fam(['join_on_filter'], x => R(x, 'onfilter')); fam(['left_join_count'], x => R(x, 'count')); fam(['rev_loop_select'], x => R(x, 'loop'));
  fam(['join_three'], x => ({ sit: `고객이 “어느 항공사의 어느 노선, 어느 날짜”를 예약했는지 한 화면에서 보고 싶다고 해요. 정보가 ${x.tables.length}개 테이블에 나뉘어 있어요.`, why: '여러 테이블에 나뉜 정보는 키를 따라 차례로 연결하면 한 표로 만들 수 있어요.' }));
  fam(['rev_star'], x => ({ sit: `야간 배치가 어제부터 2시간 넘게 걸려요. 로그를 보니 테이블 전체 열을 읽는 조회가 있었는데, 실제로 쓰는 열은 ${x.colsTxt || '몇 개'}뿐이에요.`, why: '열을 줄이면 DB에서 옮기는 데이터가 줄어 배치 시간이 짧아져요.' }));
  fam(['rev_count_rows'], x => ({ sit: `건수만 보여 주는 화면이 ${x.unit} 전체를 읽어 오는 바람에 느려요. 숫자 하나만 필요한데요.`, why: '건수는 DB가 가장 빠르게 셉니다. 내부 테이블로 옮기지 마세요.' }));
  fam(['rev_single_order'], x => ({ sit: `“가장 낮은 ${x.nfKo}” 항목을 가져와야 하는데 가끔 엉뚱한 값이 나온다는 문의가 왔어요. 키 일부만 지정해서 읽고 있대요.`, why: '키를 전부 주지 않은 단건 조회는 어느 행이 선택될지 보장되지 않아요.' }));
  fam(['rev_filter_db'], x => ({ sit: `${x.unit} 전체를 읽어 온 뒤 ABAP에서 하나씩 지워 걸러 내는 코드가 있어요. 메모리 경고가 뜨기 시작했어요.`, why: '걸러 낼 조건은 DB에 내려 보내 필요한 행만 읽어 오는 게 가장 효율적이에요.' }));
  fam(['rev_sum_abap'], x => ({ sit: `${x.nfKo} 합계를 구하려고 전체 행을 읽어 ABAP 루프에서 더하고 있어요. 데이터가 늘면서 점점 느려져요.`, why: '합계는 DB가 가장 빠르게 계산하니 한 문장으로 바꿔 주세요.' }));
  fam(['fix_groupby'], x => ({ sit: `인수인계 받은 프로그램이 활성화되지 않아요. 구문 오류 내용은 “집계 함수와 함께 쓴 열이 그룹 기준에 없다”는 거예요.`, why: '집계되지 않은 열은 모두 그룹 기준에 포함해야 한다는 규칙이 있어요.' }));
  fam(['fix_having'], x => ({ sit: `인수인계 받은 프로그램에서 “조건에 집계 함수를 쓸 수 없다”는 오류가 나요. 건수가 기준 이상인 그룹만 남기려던 코드예요.`, why: '묶기 전의 행 조건과 묶은 뒤의 집계 조건은 쓰는 자리가 달라요.' }));
  fam(['fix_range_eq'], x => ({ sit: `선택 화면의 범위 입력값을 조건에 쓰는 코드가 구문 오류로 활성화되지 않아요. 범위 안에 있는 행만 조회하려던 코드예요.`, why: '선택 범위는 하나의 값이 아니라 여러 구간을 담은 표라서 비교 방식이 달라요.' }));
  fam(['fix_single_endselect', 'fix_missing_at', 'fix_comma', 'fix_col_at', 'old_to_new'], x => ({ sit: `선배가 넘겨 준 코드가 새 시스템에서 활성화되지 않아요. 구문 오류가 나는 부분을 찾아서 고쳐 달라고 부탁받았어요.`, why: '새 Open SQL 문법은 열 목록, 변수 표기, 절 순서에 정해진 규칙이 있어서 하나만 어긋나도 오류가 나요.' }));

  function storyFor(c, spec, d, variant, newAnswer) {
    try {
      const x = storyFacts(c, spec, newAnswer, d), fn = FAMS[variant];
      let s = fn ? fn(x) : null;
      const per = PERSONA[d.kind];
      if (!s || !s.sit) s = { sit: `${x.unit} 데이터를 조회해 달라는 요청이 왔어요. 요구사항을 확인하고 SELECT 문으로 만들어 주세요.`, why: '요청받은 데이터를 정확히, 필요한 만큼만 읽어 오는 것이 Open SQL의 기본이에요.' };
      return { who: `${x.biz.dept} · ${x.biz.who}`, tag: per ? per.tag : ({ SCARR: '제휴 관리', SPFLI: '노선 분석', SFLIGHT: '운임·좌석 운영', SBOOK: '고객 응대' })[x.T] || '업무 요청', sit: quoteFix(fixJosa(s.sit.replace(/@/g, ''))), why: quoteFix(fixJosa((s.why || '').replace(/@/g, ''))) };
    } catch (e) { return null; }
  }
  function sourceStory(c, purpose, tableKo) {
    return { who: '개발팀 · 이서준 선임', tag: '유지보수', sit: `${c.project.name} 프로그램을 인수받았어요.${purpose ? ` 코드 주석에 ‘${purpose}’라고 적힌 조회 로직이 있는데,` : ' 아래 조회 로직이 있는데,'} 이 부분을 다시 구현해야 해요. 화면과 다른 로직이 이 조회 결과를 이어서 쓰기 때문에 결과를 받는 곳까지 맞춰야 해요.`, why: '기존 프로그램의 변수명과 결과 형태를 그대로 맞추면 나머지 코드를 고치지 않고 교체할 수 있어요.' };
  }

  /* ================= 문법 모드: 새 문법(7.40+) / 클래식(옛 문법) =================
   * 문제는 새 문법 정답으로 만들고, 클래식 모드에서는 정답·설명을 변환해 보여준다.
   * 채점은 문법 중립 비교 + '이 모드의 문법 형식을 지켰는가' 검사로 나눈다.
   */
  const NEW_ONLY = new Set(['inline_table', 'case_expr', 'arith_expr', 'from_first', 'old_to_new', 'fix_missing_at', 'fix_comma', 'fix_col_at', 'topn_group']);
  const NEW_ONLY_SQL = /\bCASE\b|\bFIELDS\b|\bCOALESCE\b|\bCAST\b/i;
  const stripLit = src => strip(src).replace(/'(?:[^']|'')*'|`[^`]*`/g, "''");
  const hasAt = src => /@/.test(stripLit(src));
  const topComma = text => { let d = 0; for (const ch of text) { if (ch === '(') d++; else if (ch === ')') d--; else if (ch === ',' && d === 0) return true; } return false; };
  function listSpans(src) {
    const t = stripLit(src).replace(/\s+/g, ' ').toUpperCase(), m = t.match(/\bSELECT\b(?!-)/);
    if (!m) return [];
    const q = t.slice(m.index), out = [];
    const ff = q.match(/^SELECT (?:SINGLE |DISTINCT )?FROM \S+(?: AS \S+)? FIELDS (.*?)(?= (?:WHERE|GROUP BY|HAVING|ORDER BY|INTO|UP TO)\b|\.|$)/);
    const sl = ff ? ff[1] : (q.match(/^SELECT (?:SINGLE |DISTINCT )?(.*?) FROM /) || [])[1];
    if (sl) out.push(sl);
    const gb = q.match(/\bGROUP BY (.*?)(?= (?:HAVING|ORDER BY|INTO|UP TO)\b|\.|$)/); if (gb) out.push(gb[1]);
    const ob = q.match(/\bORDER BY (.*?)(?= (?:INTO|UP TO)\b|\.|$)/); if (ob) out.push(ob[1]);
    return out;
  }
  const hasListComma = src => listSpans(src).some(topComma);

  /* 한 문장(statement)의 SELECT 목록·GROUP BY·ORDER BY 목록에서 최상위 쉼표를 제거 */
  function declist(stmt) {
    const mk = []; let d = 0, q = '';
    for (let i = 0; i < stmt.length; i++) {
      const ch = stmt[i];
      if (q) { mk.push('_'); if (ch === q) q = ''; continue; }
      if (ch === "'" || ch === '`') { q = ch; mk.push('_'); continue; }
      if (ch === '(') { d++; mk.push('_'); continue; }
      if (ch === ')') { d--; mk.push('_'); continue; }
      mk.push(d > 0 ? '_' : ch);
    }
    const mask = mk.join(''), spans = [], chars = stmt.split('');
    const a = mask.match(/^\s*SELECT\s+(?:SINGLE\s+|DISTINCT\s+)?/i);
    if (!a) return stmt;
    const f = mask.slice(a[0].length).search(/\sFROM\s/i);
    if (f >= 0) spans.push([a[0].length, a[0].length + f]);
    [/\bGROUP\s+BY\s+/i, /\bORDER\s+BY\s+/i].forEach(re => {
      const m = re.exec(mask); if (!m) return;
      const st = m.index + m[0].length, e = mask.slice(st).search(/\s(?:HAVING|ORDER\s+BY|INTO|APPENDING|UP\s+TO|FOR\s+ALL|WHERE)\b/i);
      spans.push([st, e < 0 ? stmt.length : st + e]);
    });
    spans.forEach(([s0, e0]) => {
      for (let i = s0; i < e0; i++) if (mask[i] === ',') { chars[i] = ' '; let j = i + 1; while (j < e0 && /\s/.test(stmt[j])) { chars[j] = ''; j++; } i = j - 1; }
    });
    return chars.join('');
  }
  function toClassic(text) {
    let s = String(text == null ? '' : text).replace(/@?DATA\(\s*(\w+)\s*\)/gi, '$1');
    s = s.replace(/('(?:[^']|'')*'|`[^`]*`)|@(?=[A-Za-z_])/g, (m, lit) => lit || '');
    return s.split(/(\.[ \t]*(?:\n|$))/).map(part => (/^\.[ \t]*(?:\n|$)/.test(part) ? part : declist(part))).join('');
  }
  /* 설명 문장용: @ 표기를 지우고, @ 문법 자체를 설명하는 문장(쉼표·@ 규칙)은 클래식에서 뺀다 */
  function classicText(str) {
    if (str == null) return str;
    let t = String(str).replace(/@DATA\(구조\)\s*또는\s*@?변수/g, '구조/변수').replace(/@?DATA\(\s*(\w+)\s*\)/gi, '$1');
    const parts = t.split(/(\.\s+)/); let out = '';
    for (let i = 0; i < parts.length; i += 2) {
      const sent = parts[i], delim = parts[i + 1] || '';
      if (/@(?![A-Za-z_])/.test(sent) || /쉼표/.test(sent)) continue;
      out += sent.replace(/@(?=[A-Za-z_])/g, '') + delim;
    }
    return out.trim();
  }
  function classicSpec(spec, newAnswer) {
    const out = { ...spec };
    out.answer = toClassic(spec.answer);
    if (spec.snippet) out.snippet = toClassic(spec.snippet);
    ['req', 'h1', 'h2', 'note', 'name'].forEach(k => { if (typeof spec[k] === 'string') out[k] = classicText(spec[k]); });
    if (/@DATA\s*\(/i.test(newAnswer || '') || /@DATA\s*\(/i.test(spec.snippet || '')) out.req = (out.req || '') + ' (결과를 받는 변수·구조는 프로그램에 미리 선언돼 있다고 가정합니다.)';
    out.checks = spec.checks.map(ch => { let l = classicText(ch[0]); if (/^(SELECT|GROUP BY|ORDER BY)\b/i.test(l)) l = l.replace(/,\s*/g, ' '); return [l, ...ch.slice(1)]; }).filter(ch => ch[0]);
    return out;
  }

  function finalize(c, spec, d, variant) {
    const syntax = c.syntax === 'classic' ? 'classic' : 'new', newAnswer = spec.answer;
    if (syntax === 'classic') spec = classicSpec(spec, newAnswer);
    const bindings = spec.bindings || {};
    const run = code => window.openSqlRunner ? window.openSqlRunner.run(code, { data: DB(), project: c.project, bindings }) : { ok: false };
    const checks = spec.checks.slice();
    let ref = null;
    if (spec.expects != null) {
      const want = String(spec.expects);
      if (spec.snippet) ref = run(spec.snippet);
      checks.push(['결과 값이 ' + (spec.expectsLabel || '기대 값') + '과 일치', code => new RegExp('(^|[^0-9A-Za-z.])' + rxEsc(want) + '($|[^0-9A-Za-z])', 'i').test(String(code)), true]);
    } else if (spec.semantic !== false) {
      ref = run(spec.answer);
      if (ref.ok) checks.push(['가상 실행 결과가 기대 결과와 일치', code => { const g = run(code); return g.ok && sameRows(ref.rows, g.rows, !!spec.ordered); }, true]);
    }
    if (/\bSELECT\b(?!-)/i.test(newAnswer || '')) {
      if (syntax === 'classic') checks.push(['클래식 문법 형식 — 열·정렬 목록은 공백으로 구분, @ 없이 ABAP 변수 사용', code => !hasAt(code) && !hasListComma(code), true]);
      else {
        const needAt = hasAt(newAnswer), needComma = hasListComma(newAnswer);
        if (needAt || needComma) checks.push(['새 문법 형식 — ' + [needComma ? '열·정렬 목록은 쉼표로 구분' : '', needAt ? 'ABAP 변수·INTO 대상은 @로 표시' : ''].filter(Boolean).join(', '), code => (!needAt || hasAt(code)) && (!needComma || hasListComma(code)), true]);
      }
    }
    let brief = null;
    try {
      const stmts = strip(newAnswer || '').split(/\.\s*(?:\n|$)/).filter(x => /\bSELECT\b(?!-)/i.test(x));
      const first = (strip(newAnswer || '').match(/\bSELECT\b(?!-)[\s\S]*?\.(?=\s*(?:\n|$))/i) || [])[0];
      if (spec.brief !== false && spec.expects == null && stmts.length === 1 && first) brief = describeSql(first.replace(/\.\s*$/, ''), { c, classic: syntax === 'classic', bindings: Object.fromEntries(Object.entries(bindings).map(([k, v]) => [k.toUpperCase(), v])) });
    } catch (e) { brief = null; }
    const fixRL = rl => (syntax === 'classic' && rl ? rl.map(x => ({ k: x.k, v: classicText(x.v), why: classicText(x.why || '') })) : rl);
    const flat = String(spec.answer || '').replace(/\s+/g, ' ');
    const answerFields = (spec.cols || []).join(', ') || '문제에서 요청한 열';
    const keyClause = String(spec.answer || '').split('\n').map(line => line.trim()).find(line => /^(?:WHERE|INNER JOIN|LEFT OUTER JOIN|GROUP BY|HAVING|ORDER BY|UP TO)\b/i.test(line)) || '추가 조건이 없다면 FROM 뒤에 INTO TABLE을 배치합니다.';
    return {
      topic: d.topic, level: spec.level || d.level, kind: d.kind, title: c.project.name + ' · ' + spec.name,
      table: spec.table || c.table, cols: spec.cols || [], schemaText: spec.schemaText || '',
      hints: [
        `1단계: ${c.table}에서 ${answerFields}를 조회하는 SELECT 열 목록을 만드세요. 결과는 내부 테이블 ${syntax === 'classic' ? '' : '@'}${c.rv}에 담습니다.`,
        `2단계: 이번 문제의 핵심 절은 다음과 같습니다: ${keyClause} ※ ${syntax === 'classic' ? '열 목록은 공백으로 구분하고, ABAP 변수에는 @를 붙이지 않습니다.' : 'DB 열에는 @를 붙이지 않고 ABAP 호스트 변수에만 @를 붙이세요.'}${spec.h1 ? ' 참고: ' + spec.h1 : ''}${spec.h2 ? ' ' + spec.h2 : ''}`,
        spec.expects != null ? `3단계: 기대 값은 ${spec.expects}입니다. 조건을 조정해 가상 실행 결과와 맞춰 보세요.` : `3단계: 완성된 Open SQL SELECT 예시입니다.\n${flat}`
      ],
      answer: spec.expects != null ? spec.expects + '\n\n' + (spec.snippet || '') : spec.answer,
      criteria: checks.map(x => x[0]),
      check: code => { const p = canon(code), ps = canonStrict(code); return checks.map(([, fn, raw]) => { try { return !!fn(raw === 'strict' ? ps : raw ? code : p); } catch (e) { return false; } }); },
      story: ((spec.level || d.level) === '기초') ? null : (spec.story || storyFor(c, spec, d, variant, newAnswer)),
      ctx: acContext(c, spec, newAnswer, [spec.req, spec.snippet, brief ? JSON.stringify(brief.list) + ' ' + brief.notes.join(' ') : '']),
      syntax, reqList: fixRL(spec.reqList || (brief ? brief.list : null)), varNotes: (spec.reqList ? (spec.varNotes || []) : (brief ? brief.notes : [])).map(n => (syntax === 'classic' ? classicText(n) : n)),
      plain: !!spec.plain, req: spec.req, snippet: spec.snippet || '', preview: spec.preview || null, note: spec.note || '', bindings, expects: spec.expects != null ? String(spec.expects) : null,
      run: () => (ref && ref.ok ? ref.rows : [{ 안내: '이 문제는 가상 실행 결과를 제공하지 않습니다.' }]),
      projectId: c.project.id, resultVar: c.rv, sourceContext: c.project.source || '', variant,
      id: 'SQL-' + String(c.seed).slice(0, 6).toUpperCase(), seed: c.seed, created: new Date().toISOString(), params: {}, hintLevel: 0
    };
  }

  /* ================= 2. 카탈로그 ================= */
  const okInfo = c => !!c.info;
  const intoT = c => 'TABLE @' + c.rv;
  const NUM = { SFLIGHT: 'PRICE', SPFLI: 'DISTANCE', SBOOK: 'FORCURAM' };
  const DISP = { SFLIGHT: ['CARRID', 'CONNID', 'FLDATE', 'PRICE'], SPFLI: ['CARRID', 'CONNID', 'CITYFROM', 'DISTANCE'], SBOOK: ['BOOKID', 'PASSNAME', 'FORCURAM'] };
  const minCnt = (c, f) => { const rows = DB()[c.table]; if (!rows) return 2; const m = {}; rows.forEach(r => { m[r[f]] = (m[r[f]] || 0) + 1; }); return Math.min(2, Math.max(1, ...Object.values(m))); };
  const baseChecks = (c, cols, extra = []) => [K.sel, K.from(c.table), K.cols(cols), ...extra, K.intoTable(c.rv)];
  const anyCol = f => '(?:\\w+~)?' + f + '(?![A-Z0-9_])';

  /* ---------- SELECT 기초 ---------- */
  def('projection', T.basic, '기초', '작성', null, c => { const cols = c.fields.slice(0, 6); return { name: '프로젝트 열 조회하기', cols, req: `${c.table}에서 ${cols.join(', ')} 열을 조회해 @${c.rv}에 저장하세요.`, answer: fmt({ cols, from: c.table, into: intoT(c) }), checks: baseChecks(c, cols) }; });

  def('focused', T.basic, '기초', '작성', null, c => { const cols = c.focused; return { name: '필요한 열만 조회하기', cols, req: `${c.table}에서 ${cols.join(', ')} 열만 조회해 @${c.rv}에 저장하세요.`, answer: fmt({ cols, from: c.table, into: intoT(c) }), checks: baseChecks(c, cols) }; });

  def('distinct', T.basic, '기초', '작성', null, c => { const f = c.gf; return { name: '중복 없이 값 조회하기', cols: [f], req: `${c.table}에서 ${f}의 중복을 제거해 조회하세요.`, answer: fmt({ distinct: true, cols: [f], from: c.table, into: intoT(c) }), checks: [K.sel, K.from(c.table), K.re('DISTINCT로 중복 제거', /\bSELECT DISTINCT\b/), K.cols([f]), K.intoTable(c.rv)] }; });

  const ordDef = desc => c => {
    const f = c.num || c.keyField, other = c.fields.find(x => x !== f) || f, cols = uniq([other, f]), dir = desc ? 'DESCENDING' : 'ASCENDING';
    return { name: desc ? '내림차순 정렬' : '오름차순 정렬', cols, ordered: true, req: `${c.table}에서 ${cols.join(', ')}를 조회하고 ${f} 기준 ${desc ? '내림차순' : '오름차순'}으로 정렬하세요.`, answer: fmt({ cols, from: c.table, order: `${f} ${dir}`, into: intoT(c) }), checks: baseChecks(c, cols, [K.orderBy([[f, desc]])]) };
  };
  def('ordering', T.basic, '기초', '작성', null, ordDef(false));
  def('ordering_desc', T.basic, '기초', '작성', null, ordDef(true));

  const limDef = n => c => { const cols = c.pick(c.offset, Math.min(2, c.fields.length)); return { name: `${n}건만 조회하기`, cols, req: `${c.table}에서 ${cols.join(', ')}를 ${n}건까지만 조회하세요.`, answer: fmt({ cols, from: c.table, into: intoT(c), upTo: n }), checks: baseChecks(c, cols, [K.upTo(n)]) }; };
  def('limit_one', T.basic, '기초', '작성', null, limDef(1));
  def('limit_three', T.basic, '기초', '작성', null, limDef(3));

  def('select_single_key', T.basic, '기초', '작성', okInfo, c => {
    const keys = c.info.key, row = c.r.pick(DB()[c.table] || [{}]);
    const cols = c.fields.filter(f => !keys.includes(f)).slice(0, 2), cc = cols.length ? cols : keys.slice(0, 1);
    const where = keys.map(k => `${k} = @LV_${k}`).join(' AND ');
    return {
      name: '키로 한 건 조회하기 (SELECT SINGLE)', cols: cc, bindings: Object.fromEntries(keys.map(k => [`LV_${k}`, row[k]])),
      req: `${c.table}의 키 필드 ${keys.join(', ')}를 모두 ABAP 변수(@LV_키이름)와 비교해 한 건을 읽고, ${cc.join(', ')}를 @DATA(LS_RESULT)에 받으세요.`,
      answer: fmt({ single: true, cols: cc, from: c.table, where, into: '@DATA(LS_RESULT)' }),
      h1: 'SELECT SINGLE은 전체 키를 = 로 지정할 때 한 건이 확정됩니다.', note: 'SELECT SINGLE은 키를 전부 지정해야 “정확히 한 행”이 보장됩니다. 일부 키만 쓰면 어느 행이 나올지 불분명해 확장 문법 검사에서 경고가 납니다.',
      checks: [K.sel, K.from(c.table), K.re('SELECT SINGLE 사용', /\bSELECT SINGLE\b/), K.cols(cc), ...keys.map(k => K.re(`키 ${k}를 호스트 변수와 비교`, new RegExp(anyCol(k) + ' = @\\w+'))), K.re('결과를 @DATA(구조) 또는 @변수에 저장', /\bINTO (?:@DATA \( \w+ \)|@\w+)/)]
    };
  });

  def('alias_columns', T.basic, '기초', '작성', null, c => {
    const cols = c.focused.length > 1 ? c.focused : [c.fields[0]], al = cols.map(f => ALIAS[f] || f + '_VAL');
    return { name: '열에 별칭(AS) 붙이기', cols: al, req: `${c.table}에서 ${cols.map((f, i) => `${f}는 ${al[i]}`).join(', ')} 이름으로 바꿔 조회하세요(AS 사용). 결과는 @${c.rv}에 저장합니다.`, answer: fmt({ cols: cols.map((f, i) => `${f} AS ${al[i]}`), from: c.table, into: intoT(c) }), checks: [K.sel, K.from(c.table), ...cols.map((f, i) => K.re(`${f} AS ${al[i]}`, new RegExp(anyCol(f) + ' AS ' + al[i] + '(?![A-Z0-9_])'))), K.intoTable(c.rv)] };
  });

  def('order_multi', T.basic, '중급', '작성', c => c.fields.length > 1, c => {
    const a = c.gf, b = c.num && c.num !== a ? c.num : (c.fields.find(x => x !== a) || a), cols = uniq([a, b]);
    return { name: '두 기준으로 정렬하기', cols, ordered: true, req: `${c.table}에서 ${cols.join(', ')}를 조회하고 ${a}는 오름차순, ${b}는 내림차순으로 정렬하세요.`, answer: fmt({ cols, from: c.table, order: `${a} ASCENDING, ${b} DESCENDING`, into: intoT(c) }), checks: baseChecks(c, cols, [K.orderBy([[a, false], [b, true]])]) };
  });

  def('primary_key_order', T.basic, '기초', '작성', okInfo, c => ({ name: '기본 키 순서로 정렬하기', cols: c.focused, ordered: true, req: `${c.table}에서 ${c.focused.join(', ')}를 조회하되 테이블의 기본 키 순서(PRIMARY KEY)로 정렬하세요.`, answer: fmt({ cols: c.focused, from: c.table, order: 'PRIMARY KEY', into: intoT(c) }), checks: baseChecks(c, c.focused, [K.re('ORDER BY PRIMARY KEY', /\bORDER BY PRIMARY KEY\b/)]) }));

  /* ---------- 조건과 범위 ---------- */
  def('conditions', T.cond, '기초', '작성', c => !!c.where, c => ({ name: '프로젝트 WHERE 조건 적용하기', cols: c.focused, bindings: bindSource(`SELECT ${c.focused.join(', ')} FROM ${c.table} WHERE ${c.where}`, c), req: `프로젝트 코드의 조건을 유지해 ${c.table}에서 ${c.focused.join(', ')}를 조회하세요: ${esc(c.where)}`, answer: fmt({ cols: c.focused, from: c.table, where: c.where, into: intoT(c) }), checks: baseChecks(c, c.focused, [K.has('프로젝트의 WHERE 조건 유지', c.where)]) }));

  def('where_project_variable', T.cond, '기초', '작성', c => c.cvars.length > 0, c => {
    const variable = c.cvars[0], f = c.cvars.map(v => c.fields.find(x => v.endsWith(x))).find(Boolean) || c.keyField, isRange = /^S_/i.test(variable);
    const pred = isRange ? `${f} IN @${variable}` : `${f} = @${variable}`, val = dv(c, c.table, f, 'AA');
    return { name: isRange ? '선택 범위로 필터링하기' : '호스트 변수로 필터링하기', cols: c.focused, bindings: { [variable]: isRange ? [val] : val }, req: `${c.table}에서 ${f} 조건을 적용하세요. 프로젝트 변수 @${variable}을 사용해 ${c.focused.join(', ')}를 조회하세요.`, answer: fmt({ cols: c.focused, from: c.table, where: pred, into: intoT(c) }), note: isRange ? '선택 범위(SELECT-OPTIONS)가 비어 있으면 IN 조건은 제한이 없어 전체가 조회됩니다.' : '', checks: baseChecks(c, c.focused, [K.re(pred, new RegExp(anyCol(f) + (isRange ? ' IN ' : ' = ') + '@' + variable + '(?![A-Z0-9_])'))]) };
  });

  def('where_between', T.cond, '중급', '작성', c => !!c.num, c => {
    const f = c.num;
    return { name: 'BETWEEN 범위 조건', cols: c.focused, bindings: { LV_LOW: quant(c.table, f, 0.25), LV_HIGH: quant(c.table, f, 0.75) }, req: `${c.table}에서 ${f} 값이 @LV_LOW와 @LV_HIGH 사이인 행만 조회하세요. 열은 ${c.focused.join(', ')}로 제한하세요.`, answer: fmt({ cols: c.focused, from: c.table, where: `${f} BETWEEN @LV_LOW AND @LV_HIGH`, into: intoT(c) }), note: 'BETWEEN은 양 끝 값을 포함합니다.', checks: baseChecks(c, c.focused, [K.re(`${f} BETWEEN @LV_LOW AND @LV_HIGH`, new RegExp(anyCol(f) + ' BETWEEN @LV_LOW AND @LV_HIGH'))]) };
  });

  def('where_like', T.cond, '중급', '작성', null, c => {
    const f = c.kindFields('text')[0] || c.keyField, v = String(dv(c, c.table, f, 'AA')), pat = v.slice(0, Math.max(1, Math.min(2, v.length - 1))) + '%';
    return { name: 'LIKE 패턴 검색', cols: uniq([f, ...c.focused]), bindings: { LV_PATTERN: pat }, req: `${c.table}에서 ${f}가 ABAP 호스트 변수 @LV_PATTERN 패턴과 일치하는 행을 조회하세요.`, answer: fmt({ cols: uniq([f, ...c.focused]), from: c.table, where: `${f} LIKE @LV_PATTERN`, into: intoT(c) }), note: 'LIKE에서 %는 임의 문자열, _는 한 글자입니다. 대소문자를 구분합니다.', checks: baseChecks(c, uniq([f, ...c.focused]), [K.re(`${f} LIKE @LV_PATTERN`, new RegExp(anyCol(f) + ' LIKE @LV_PATTERN'))]) };
  });

  def('where_not_initial', T.cond, '중급', '작성', null, c => ({ name: '초기값이 아닌 행 찾기', cols: c.focused, req: `${c.table}에서 ${c.keyField}가 초기값이 아닌 행만 조회하세요.`, answer: fmt({ cols: c.focused, from: c.table, where: `${c.keyField} IS NOT INITIAL`, into: intoT(c) }), checks: baseChecks(c, c.focused, [K.re(`${c.keyField} IS NOT INITIAL`, new RegExp(anyCol(c.keyField) + ' IS NOT INITIAL'))]) }));

  def('where_numeric', T.cond, '기초', '작성', c => !!c.num, c => {
    const f = c.num, [op, ko] = c.r.pick([['>', '초과'], ['>=', '이상'], ['<', '미만'], ['<=', '이하']]), cols = uniq([c.fields.find(x => x !== f) || f, f]);
    return { name: `숫자 비교 (${ko})`, cols, bindings: { LV_VALUE: quant(c.table, f, 0.5) }, req: `${c.table}에서 ${L(f)}가 @LV_VALUE ${ko}인 행의 ${cols.join(', ')}를 조회하세요.`, answer: fmt({ cols, from: c.table, where: `${f} ${op} @LV_VALUE`, into: intoT(c) }), note: '비교 연산자의 경계(초과/이상, 미만/이하)를 정확히 구분하세요.', checks: baseChecks(c, cols, [K.re(`${f} ${op} @LV_VALUE`, new RegExp(anyCol(f) + ' ' + rxEsc(op) + ' @LV_VALUE(?![A-Z0-9_])'))]) };
  });

  def('where_and_or', T.cond, '중급', '작성', c => c.info && c.kindFields('id').length > 0 && !!c.num, c => {
    const idf = c.kindFields('id').includes('CARRID') ? 'CARRID' : c.kindFields('id')[0], vals = colVals(c.table, idf).map(String);
    const a = vals.length ? vals[c.r.int(vals.length)] : 'AA', b = vals.length > 1 ? vals[(vals.indexOf(a) + 1 + c.r.int(vals.length - 1)) % vals.length] : 'LH', n = c.num;
    const cols = uniq([idf, c.fields.find(x => x !== idf && x !== n) || idf, n]), A = a.toUpperCase(), B = b.toUpperCase();
    const orRe = new RegExp(`\\( ${anyCol(idf)} = '${A}' OR ${anyCol(idf)} = '${B}' \\)|\\( ${anyCol(idf)} = '${B}' OR ${anyCol(idf)} = '${A}' \\)|${anyCol(idf)} IN \\( '${A}' , '${B}' \\)|${anyCol(idf)} IN \\( '${B}' , '${A}' \\)`);
    return { name: 'AND/OR 괄호 우선순위', cols, bindings: { LV_MIN: quant(c.table, n, 0.4) }, req: `${c.table}에서 ${idf}가 '${a}' 또는 '${b}'이면서, ${n}이 @LV_MIN 이상인 행의 ${cols.join(', ')}를 조회하세요.`, answer: fmt({ cols, from: c.table, where: `( ${idf} = '${a}' OR ${idf} = '${b}' )\n    AND ${n} >= @LV_MIN`, into: intoT(c) }), h2: 'AND가 OR보다 먼저 계산됩니다. OR 조건은 괄호로 묶거나 IN을 사용하세요.', note: 'AND는 OR보다 우선합니다. 괄호 없이 쓰면 의도와 다른 행이 조회될 수 있습니다.', checks: baseChecks(c, cols, [K.re('OR 조건을 괄호로 묶거나 IN 사용', orRe), K.re(`${n} >= @LV_MIN 조건`, new RegExp(anyCol(n) + ' >= @LV_MIN'))]) };
  });

  def('where_in_literal', T.cond, '기초', '작성', okInfo, c => {
    const idf = c.gf, vals = colVals(c.table, idf).map(String), a = vals[0] || 'AA', b = vals[Math.min(2, vals.length - 1)] || 'LH';
    const cols = uniq([idf, ...c.focused]);
    return { name: '여러 값 중 하나 (IN 목록)', cols, req: `${c.table}에서 ${idf}가 '${a}' 또는 '${b}'인 행의 ${cols.join(', ')}를 조회하세요. IN 목록을 사용하세요.`, answer: fmt({ cols, from: c.table, where: `${idf} IN ( '${a}', '${b}' )`, into: intoT(c) }), checks: baseChecks(c, cols, [K.re(`${idf} IN ( ... ) 목록`, new RegExp(anyCol(idf) + ' IN \\(')), K.re(`값 '${a}', '${b}' 포함`, new RegExp(`'${a.toUpperCase()}'.*'${b.toUpperCase()}'|'${b.toUpperCase()}'.*'${a.toUpperCase()}'`))]) };
  });

  def('where_not_in', T.cond, '중급', '작성', okInfo, c => {
    const idf = c.gf, vals = colVals(c.table, idf).map(String), v = vals[0] || 'AA', cols = uniq([idf, ...c.focused]);
    return { name: '특정 값 제외하기', cols, req: `${c.table}에서 ${idf}가 '${v}'가 아닌 행의 ${cols.join(', ')}를 조회하세요. (<> 또는 NOT IN)`, answer: fmt({ cols, from: c.table, where: `${idf} <> '${v}'`, into: intoT(c) }), checks: baseChecks(c, cols, [K.re(`'${v}' 제외 조건(<> 또는 NOT IN)`, new RegExp(anyCol(idf) + ` (?:<> '${v.toUpperCase()}'|NOT IN \\()`))]) };
  });

  const PAIRS = { SFLIGHT: [['SEATSOCC', 'SEATSMAX', '<', '좌석 여유가 있는'], ['SEATSOCC', 'SEATSMAX', '=', '만석인'], ['SEATSOCC_B', 'SEATSMAX_B', '<', '비즈니스석 여유가 있는']] };
  def('where_column_compare', T.cond, '중급', '작성', c => !!PAIRS[c.table], c => {
    const [a, b, op, ko] = c.r.pick(PAIRS[c.table]), cols = ['CARRID', 'CONNID', a, b];
    return { name: `열끼리 비교 (${ko} 항공편)`, cols, req: `${c.table}에서 ${ko} 운항 일정의 ${cols.join(', ')}를 조회하세요. 두 열을 서로 비교하는 조건이 필요합니다.`, answer: fmt({ cols, from: c.table, where: `${a} ${op} ${b}`, into: intoT(c) }), h2: '두 항목이 모두 DB 열이면 @를 붙이지 않습니다.', note: 'DB 열끼리 비교할 때는 @를 쓰지 않습니다. @는 ABAP 변수 전용입니다.', checks: baseChecks(c, cols, [K.re(`${a} ${op} ${b} 열 비교`, new RegExp(anyCol(a) + ' ' + rxEsc(op) + ' ' + anyCol(b))), K.sno('DB 열에 @를 붙이지 않음', new RegExp('@(?:' + a + '|' + b + ')(?![A-Z0-9_])'))]) };
  });

  def('where_date', T.cond, '중급', '작성', c => c.info && !!c.kindFields('date')[0], c => {
    const f = c.kindFields('date')[0], cols = uniq([...c.info.key.slice(0, 2), f]);
    return { name: '날짜 범위로 조회하기', cols, bindings: { LV_FROM: quantStr(c.table, f, 0.25), LV_TO: quantStr(c.table, f, 0.75) }, req: `${c.table}에서 ${L(f)}가 @LV_FROM부터 @LV_TO 사이인 행의 ${cols.join(', ')}를 조회하세요.`, answer: fmt({ cols, from: c.table, where: `${f} BETWEEN @LV_FROM AND @LV_TO`, into: intoT(c) }), checks: baseChecks(c, cols, [K.re(`${f} BETWEEN @LV_FROM AND @LV_TO`, new RegExp(anyCol(f) + ' BETWEEN @LV_FROM AND @LV_TO'))]) };
  });

  def('where_flag', T.cond, '중급', '작성', c => c.info && !!c.kindFields('flag')[0], c => {
    const f = c.kindFields('flag')[0], pos = c.r.next() < 0.5, cols = uniq([...c.info.key.slice(0, 2), ...(c.info.key[3] ? [c.info.key[3]] : []), f]);
    const re = pos ? new RegExp(anyCol(f) + " = (?:'X'|@ABAP_TRUE)") : new RegExp(anyCol(f) + " (?:= (?:' '|''|@ABAP_FALSE)|<> (?:'X'|@ABAP_TRUE)|IS INITIAL)");
    return { name: pos ? '플래그가 설정된 행' : '플래그가 비어 있는 행', cols, req: `${c.table}에서 ${L(f)}가 ${pos ? "'X'(설정됨)" : '초기값(설정되지 않음)'}인 행의 ${cols.join(', ')}를 조회하세요.`, answer: fmt({ cols, from: c.table, where: pos ? `${f} = 'X'` : `${f} = ' '`, into: intoT(c) }), note: "ABAP의 플래그 필드는 'X'(참)와 초기값(공백, 거짓)으로 표현합니다.", checks: baseChecks(c, cols, [K.re(pos ? `${f} = 'X'` : `${f}가 공백/초기값`, re)]) };
  });

  /* ---------- 집계와 그룹 ---------- */
  def('count_all', T.agg, '중급', '작성', null, c => ({ name: '전체 행 개수 세기', cols: [], req: `${c.table}의 전체 행 개수를 집계해 @LV_COUNT에 받으세요.`, answer: `SELECT COUNT( * )\n  FROM ${c.table}\n  INTO @LV_COUNT.`, checks: [K.sel, K.from(c.table), K.fn('COUNT', '*'), K.intoVar('LV_COUNT')] }));

  def('count_distinct', T.agg, '고급', '작성', null, c => ({ name: '고유 값 개수 세기', cols: [c.gf], req: `${c.table}에서 서로 다른 ${c.gf} 값의 개수를 COUNT DISTINCT로 구해 @LV_COUNT에 받으세요.`, answer: `SELECT COUNT( DISTINCT ${c.gf} )\n  FROM ${c.table}\n  INTO @LV_COUNT.`, checks: [K.sel, K.from(c.table), K.re(`COUNT( DISTINCT ${c.gf} )`, new RegExp('\\bCOUNT \\( DISTINCT ' + anyCol(c.gf) + ' \\)')), K.intoVar('LV_COUNT')] }));

  def('count_where', T.agg, '중급', '작성', okInfo, c => {
    const f = c.gf, v = String(dv(c, c.table, f, 'AA'));
    return { name: '조건에 맞는 행 개수 세기', cols: [f], req: `${c.table}에서 ${f}가 '${v}'인 행이 몇 건인지 집계해 @LV_COUNT에 받으세요. 행 전체를 읽어 오지 마세요.`, answer: `SELECT COUNT( * )\n  FROM ${c.table}\n  WHERE ${f} = '${v}'\n  INTO @LV_COUNT.`, checks: [K.sel, K.from(c.table), K.fn('COUNT', '*'), K.re(`WHERE ${f} = '${v}'`, new RegExp(anyCol(f) + ` = '${v.toUpperCase()}'`)), K.intoVar('LV_COUNT')] };
  });

  def('group_count', T.agg, '중급', '작성', null, c => { const cols = [c.gf, 'COUNT( * ) AS ROW_COUNT']; return { name: 'GROUP BY별 건수 집계', cols, req: `${c.table}에서 ${c.gf}별 행 개수를 세어 ${c.gf}와 ROW_COUNT를 @${c.rv}에 저장하세요.`, answer: fmt({ cols, from: c.table, group: c.gf, into: intoT(c) }), checks: baseChecks(c, [c.gf], [K.re('COUNT( * ) AS ROW_COUNT', /\bCOUNT \( \* \) AS ROW_COUNT\b/), K.re(`GROUP BY ${c.gf}`, new RegExp('\\bGROUP BY ' + anyCol(c.gf)))]) }; });

  def('group_having', T.agg, '고급', '작성', null, c => { const cols = [c.gf, 'COUNT( * ) AS ROW_COUNT']; return { name: 'HAVING으로 그룹 걸러내기', cols, bindings: { LV_MIN_COUNT: minCnt(c, c.gf) }, req: `${c.table}에서 ${c.gf}별로 그룹화하고, 그룹 건수가 @LV_MIN_COUNT 이상인 그룹만 남기세요.`, answer: fmt({ cols, from: c.table, group: c.gf, having: 'COUNT( * ) >= @LV_MIN_COUNT', into: intoT(c) }), note: '행을 거르는 조건은 WHERE, 그룹 결과(집계값)를 거르는 조건은 HAVING에 둡니다.', checks: baseChecks(c, [c.gf], [K.re(`GROUP BY ${c.gf}`, new RegExp('\\bGROUP BY ' + anyCol(c.gf))), K.re('HAVING COUNT( * ) >= @LV_MIN_COUNT', /\bHAVING COUNT \( \* \) >= @LV_MIN_COUNT\b/)]) }; });

  [['min', 'MIN'], ['max', 'MAX'], ['sum', 'SUM'], ['avg', 'AVG']].forEach(([k, fn]) => def('aggregate_' + k, T.agg, '중급', '작성', c => !!c.num, c => ({ name: `${fn} 집계`, cols: [c.num], req: `${c.table}에서 ${c.num}의 ${fn} 값을 계산해 @LV_${fn}에 받으세요.`, answer: `SELECT ${fn}( ${c.num} )\n  FROM ${c.table}\n  INTO @LV_${fn}.`, checks: [K.sel, K.from(c.table), K.fn(fn, c.num), K.intoVar('LV_' + fn)] })));

  def('group_sum', T.agg, '고급', '작성', c => !!c.num, c => { const cols = [c.gf, `SUM( ${c.num} ) AS TOTAL_VALUE`]; return { name: '그룹별 합계 계산', cols, req: `${c.table}에서 ${c.gf}별 ${c.num} 합계를 구하고 두 결과 열을 @${c.rv}에 저장하세요. 합계 열 이름은 TOTAL_VALUE입니다.`, answer: fmt({ cols, from: c.table, group: c.gf, into: intoT(c) }), checks: baseChecks(c, [c.gf], [K.fn('SUM', c.num), K.re('AS TOTAL_VALUE', /\bAS TOTAL_VALUE\b/), K.re(`GROUP BY ${c.gf}`, new RegExp('\\bGROUP BY ' + anyCol(c.gf)))]) }; });

  def('group_multi', T.agg, '고급', '작성', c => c.info && c.info.group.length >= 2, c => {
    const g = c.info.group, i = c.r.int(g.length), a = g[i], b = g[(i + 1 + c.r.int(g.length - 1)) % g.length], cols = [a, b, 'COUNT( * ) AS ROW_COUNT'];
    return { name: '두 열로 그룹화하기', cols, req: `${c.table}에서 ${a}와 ${b} 조합별 행 개수를 ROW_COUNT로 구해 @${c.rv}에 저장하세요.`, answer: fmt({ cols, from: c.table, group: `${a}, ${b}`, into: intoT(c) }), note: 'SELECT 목록의 집계되지 않은 열은 모두 GROUP BY에 있어야 합니다.', checks: baseChecks(c, [a, b], [K.re('COUNT( * ) AS ROW_COUNT', /\bCOUNT \( \* \) AS ROW_COUNT\b/), K.re(`GROUP BY ${a}, ${b}`, new RegExp(`\\bGROUP BY (?:${anyCol(a)} , ${anyCol(b)}|${anyCol(b)} , ${anyCol(a)})`))]) };
  });

  def('group_where_having', T.agg, '고급', '작성', c => c.info && c.info.group.length > 0 && !!c.num, c => {
    const n = c.num, cols = [c.gf, `SUM( ${n} ) AS TOTAL_VALUE`];
    return { name: 'WHERE → GROUP BY → HAVING', cols, bindings: { LV_MIN: quant(c.table, n, 0.2), LV_MIN_COUNT: minCnt(c, c.gf) }, req: `${c.table}에서 ${n}이 @LV_MIN 이상인 행만 대상으로 ${c.gf}별 ${n} 합계(TOTAL_VALUE)를 구하고, 그룹 건수가 @LV_MIN_COUNT 이상인 그룹만 @${c.rv}에 저장하세요.`, answer: fmt({ cols, from: c.table, where: `${n} >= @LV_MIN`, group: c.gf, having: 'COUNT( * ) >= @LV_MIN_COUNT', into: intoT(c) }), note: 'WHERE는 그룹을 만들기 전에 행을, HAVING은 그룹을 만든 뒤 집계 결과를 거릅니다.', checks: baseChecks(c, [c.gf], [K.fn('SUM', n), K.re(`WHERE ${n} >= @LV_MIN`, new RegExp('\\bWHERE ' + anyCol(n) + ' >= @LV_MIN')), K.re('HAVING COUNT( * ) >= @LV_MIN_COUNT', /\bHAVING COUNT \( \* \) >= @LV_MIN_COUNT\b/), K.re('절 순서: WHERE → GROUP BY → HAVING', /\bWHERE\b.*\bGROUP BY\b.*\bHAVING\b/)]) };
  });

  def('topn_group', T.agg, '고급', '작성', c => c.info && c.info.group.length > 0 && !!c.num, c => {
    const n = c.num, cols = [c.gf, `SUM( ${n} ) AS TOTAL_VALUE`];
    return { name: '그룹 합계 상위 3개', cols, ordered: true, req: `${c.table}에서 ${c.gf}별 ${n} 합계(TOTAL_VALUE)를 구하고, 합계가 큰 순서로 상위 3개 그룹만 @${c.rv}에 저장하세요.`, answer: fmt({ cols, from: c.table, group: c.gf, order: 'TOTAL_VALUE DESCENDING', into: intoT(c), upTo: 3 }), checks: baseChecks(c, [c.gf], [K.fn('SUM', n), K.re(`GROUP BY ${c.gf}`, new RegExp('\\bGROUP BY ' + anyCol(c.gf))), K.orderBy([['TOTAL_VALUE', true]], ' (별칭 기준)'), K.upTo(3)]) };
  });

  def('aggregate_multi', T.agg, '중급', '작성', c => !!c.num, c => {
    const n = c.num;
    return { name: '여러 집계를 한 번에', cols: ['MIN_V', 'MAX_V', 'AVG_V'], req: `${c.table}에서 ${n}의 최소(MIN_V), 최대(MAX_V), 평균(AVG_V)을 한 번의 SELECT로 구해 @DATA(LS_STATS)에 받으세요.`, answer: `SELECT MIN( ${n} ) AS MIN_V,\n       MAX( ${n} ) AS MAX_V,\n       AVG( ${n} ) AS AVG_V\n  FROM ${c.table}\n  INTO @DATA(LS_STATS).`, note: '집계 함수 여러 개를 한 SELECT에 쓰면 DB를 한 번만 읽습니다.', checks: [K.sel, K.from(c.table), K.fn('MIN', n), K.fn('MAX', n), K.fn('AVG', n), K.re('결과를 @DATA(구조) 또는 @변수에 저장', /\bINTO @(?:DATA \( \w+ \)|\w+)/)] };
  });

  /* ---------- JOIN과 서브쿼리 ---------- */
  def('subquery', T.join, '고급', '작성', null, c => {
    const k = c.keyField, o = c.fields.length > 1 ? c.fields[(c.offset + 1) % c.fields.length] : k, val = dv(c, c.table, o, 'AA');
    return { name: 'IN 서브쿼리 작성', cols: [k, o], bindings: { LV_VALUE: val }, req: `${c.table}을 별칭 A와 B로 두 번 사용하세요. 내부 조회에서 @LV_VALUE와 일치하는 ${o}의 ${k}를 찾고, 그 키에 해당하는 바깥 행의 ${k}, ${o}를 조회하세요.`, answer: `SELECT A~${k}, A~${o}\n  FROM ${c.table} AS A\n  WHERE A~${k} IN ( SELECT B~${k}\n    FROM ${c.table} AS B\n    WHERE B~${o} = @LV_VALUE )\n  INTO TABLE @${c.rv}.`, checks: [K.sel, K.re('IN ( SELECT ... ) 서브쿼리', /\bIN \( SELECT\b/), K.re(`FROM ${c.table} AS A 와 AS B`, new RegExp(`\\bFROM ${c.table} AS \\w+ .*\\bFROM ${c.table} AS \\w+`)), K.re(`내부 조건 ${o} = @LV_VALUE`, new RegExp(anyCol(o) + ' = @LV_VALUE')), K.intoTable(c.rv)] };
  });

  const REL = [
    { a: 'SCARR', b: 'SPFLI', on: ['CARRID'], aCols: ['CARRID', 'CARRNAME'], bCols: ['CONNID', 'CITYFROM', 'CITYTO'], ko: ['항공사', '운항 노선'], bNum: 'DISTANCE', cond: '{B}~DISTANCE > @LV_MIN', condKo: '거리가 @LV_MIN보다 긴', bind: () => ({ LV_MIN: quant('SPFLI', 'DISTANCE', 0.5) }) },
    { a: 'SCARR', b: 'SFLIGHT', on: ['CARRID'], aCols: ['CARRID', 'CARRNAME'], bCols: ['CONNID', 'FLDATE', 'PRICE'], ko: ['항공사', '운항 일정'], bNum: 'PRICE', cond: '{B}~PRICE > @LV_MIN', condKo: '운임이 @LV_MIN보다 높은', bind: () => ({ LV_MIN: quant('SFLIGHT', 'PRICE', 0.5) }) },
    { a: 'SPFLI', b: 'SFLIGHT', on: ['CARRID', 'CONNID'], aCols: ['CARRID', 'CONNID', 'CITYFROM', 'CITYTO'], bCols: ['FLDATE', 'PRICE'], ko: ['운항 노선', '운항 일정'], bNum: 'PRICE', cond: '{B}~PRICE > @LV_MIN', condKo: '운임이 @LV_MIN보다 높은', bind: () => ({ LV_MIN: quant('SFLIGHT', 'PRICE', 0.5) }) },
    { a: 'SFLIGHT', b: 'SBOOK', on: ['CARRID', 'CONNID', 'FLDATE'], aCols: ['CARRID', 'CONNID', 'FLDATE', 'PRICE'], bCols: ['BOOKID', 'CUSTOMID', 'CLASS'], ko: ['운항 일정', '예약'], bNum: 'FORCURAM', cond: "{B}~CANCELLED = ' '", condKo: '취소되지 않은', bind: () => ({}) }
  ];
  const onTxt = (rel, A, B) => rel.on.map(k => `${B}~${k} = ${A}~${k}`).join('\n      AND ');
  const onChecks = rel => rel.on.map(k => K.re(`ON 조건: ${k} 연결`, new RegExp(`\\b\\w+~${k} = \\w+~${k}\\b`)));
  const condRe = cond => new RegExp(rxEsc(canon(cond.replace(/\{B\}/g, 'ZZ'))).replace(/ZZ~/g, '\\w+~'));
  const pickRel = (c, filter) => { const all = REL.filter(filter || (() => true)), mine = c.info ? all.filter(x => x.a === c.table || x.b === c.table) : all; return c.r.pick(mine.length ? mine : all); };
  const relMeta = rel => { const A = TA[rel.a], B = TA[rel.b]; return { A, B, schemaText: `${rel.a} AS ${A}: ${rel.aCols.join(', ')} · ${rel.b} AS ${B}: ${uniq([...rel.on, ...rel.bCols]).join(', ')}`, table: `${rel.a} + ${rel.b}` }; };
  const q = (A, cols) => cols.map(f => `${A}~${f}`);

  def('join_inner', T.join, '중급', '작성', okInfo, c => {
    const rel = pickRel(c), { A, B, schemaText, table } = relMeta(rel), cols = [...q(A, rel.aCols), ...q(B, rel.bCols)];
    return { name: `${rel.a}·${rel.b} INNER JOIN`, table, schemaText, cols, req: `${rel.ko[0]}(${rel.a})와 ${rel.ko[1]}(${rel.b})를 키로 연결해 ${cols.join(', ')}를 @${c.rv}에 저장하세요. 별칭은 ${rel.a} AS ${A}, ${rel.b} AS ${B}를 쓰세요.`, answer: fmt({ cols, from: `${rel.a} AS ${A}`, joins: [`INNER JOIN ${rel.b} AS ${B}\n    ON ${onTxt(rel, A, B)}`], into: intoT(c) }), h2: '두 테이블에 같은 이름의 열이 있으므로 별칭~열 형태로 구분합니다. 키 열을 모두 ON에서 연결하세요.', checks: [K.sel, K.re(`INNER JOIN ${rel.b}`, new RegExp(`\\b(?:INNER )?JOIN ${rel.b}\\b`)), ...onChecks(rel), K.cols([...rel.aCols, ...rel.bCols]), K.intoTable(c.rv)] };
  });

  def('join_left_null', T.join, '고급', '작성', okInfo, c => {
    const rel = pickRel(c), { A, B, schemaText, table } = relMeta(rel), cols = q(A, rel.aCols);
    return { name: `${rel.b}가 없는 ${rel.a} 찾기`, table, schemaText, cols, req: `${rel.ko[0]}(${rel.a}) 중 ${rel.ko[1]}(${rel.b})가 한 건도 없는 행의 ${cols.join(', ')}를 @${c.rv}에 저장하세요. LEFT OUTER JOIN과 IS NULL을 사용하세요.`, answer: fmt({ cols, from: `${rel.a} AS ${A}`, joins: [`LEFT OUTER JOIN ${rel.b} AS ${B}\n    ON ${onTxt(rel, A, B)}`], where: `${B}~${rel.on[0]} IS NULL`, into: intoT(c) }), h2: 'LEFT OUTER JOIN은 짝이 없으면 오른쪽 열을 NULL로 채웁니다. 오른쪽 키가 NULL인 행이 “짝 없는” 행입니다.', note: '짝이 없는 행 찾기는 LEFT OUTER JOIN + IS NULL 또는 NOT EXISTS로 풉니다.', checks: [K.sel, K.re(`LEFT OUTER JOIN ${rel.b}`, new RegExp(`\\bLEFT OUTER JOIN ${rel.b}\\b`)), ...onChecks(rel), K.re(`${rel.on[0]} IS NULL (오른쪽 테이블)`, new RegExp(`\\b\\w+~${rel.on[0]} IS NULL\\b`)), K.intoTable(c.rv)] };
  });

  def('join_group', T.join, '고급', '작성', okInfo, c => {
    const rel = pickRel(c), { A, B, schemaText, table } = relMeta(rel), g = q(A, rel.aCols.slice(0, 2)), cols = [...g, 'COUNT( * ) AS ROW_COUNT', `SUM( ${B}~${rel.bNum} ) AS TOTAL_VALUE`];
    return { name: `${rel.a}별 ${rel.b} 집계`, table, schemaText, cols, req: `${rel.a}와 ${rel.b}를 INNER JOIN하고 ${rel.aCols.slice(0, 2).join(', ')}별로 행 개수(ROW_COUNT)와 ${rel.bNum} 합계(TOTAL_VALUE)를 구해 @${c.rv}에 저장하세요.`, answer: fmt({ cols, from: `${rel.a} AS ${A}`, joins: [`INNER JOIN ${rel.b} AS ${B}\n    ON ${onTxt(rel, A, B)}`], group: g.join(', '), into: intoT(c) }), checks: [K.sel, K.re(`INNER JOIN ${rel.b}`, new RegExp(`\\b(?:INNER )?JOIN ${rel.b}\\b`)), ...onChecks(rel), K.fn('COUNT', '*'), K.fn('SUM', rel.bNum), ...rel.aCols.slice(0, 2).map(f => K.re(`GROUP BY에 ${f} 포함`, new RegExp('\\bGROUP BY .*' + anyCol(f)))), K.intoTable(c.rv)] };
  });

  def('left_join_count', T.join, '고급', '작성', okInfo, c => {
    const rel = pickRel(c), { A, B, schemaText, table } = relMeta(rel), g = q(A, rel.aCols.slice(0, 2)), cnt = `${B}~${rel.bCols[0]}`, cols = [...g, `COUNT( ${cnt} ) AS ROW_COUNT`];
    return { name: `${rel.b} 개수를 0건까지 포함해 세기`, table, schemaText, cols, ordered: true, req: `모든 ${rel.a}(${rel.ko[0]})에 대해 ${rel.b}가 몇 건인지 ROW_COUNT로 구하세요. ${rel.b}가 없는 행도 0건으로 나와야 하며, ${g.join(', ')} 순서로 정렬해 @${c.rv}에 저장합니다.`, answer: fmt({ cols, from: `${rel.a} AS ${A}`, joins: [`LEFT OUTER JOIN ${rel.b} AS ${B}\n    ON ${onTxt(rel, A, B)}`], group: g.join(', '), order: g.join(', '), into: intoT(c) }), h2: 'COUNT( * )는 NULL 확장 행도 1로 세므로 0건이 나오지 않습니다. 오른쪽 테이블의 열을 COUNT( 열 )로 세어 보세요.', note: 'LEFT OUTER JOIN 뒤 COUNT( * )는 짝이 없는 행도 1건으로 셉니다. 오른쪽 열을 세면 NULL이 제외되어 0이 됩니다.', checks: [K.sel, K.re(`LEFT OUTER JOIN ${rel.b}`, new RegExp(`\\bLEFT OUTER JOIN ${rel.b}\\b`)), ...onChecks(rel), K.re('COUNT( 오른쪽 열 )', /\bCOUNT \( \w+~\w+ \)/), K.no('COUNT( * )는 짝 없는 행도 1로 셈', /\bCOUNT \( \* \)/), K.re('GROUP BY', /\bGROUP BY\b/), K.intoTable(c.rv)] };
  });

  def('join_on_filter', T.join, '고급', '작성', okInfo, c => {
    const rel = pickRel(c), { A, B, schemaText, table } = relMeta(rel), cond = rel.cond, cols = [...q(A, rel.aCols.slice(0, 2)), `${B}~${rel.bNum}`], real = cond.replace(/\{B\}/g, B);
    return { name: 'LEFT JOIN에서 조건 위치 (ON vs WHERE)', table, schemaText, cols, bindings: rel.bind(), req: `모든 ${rel.a}를 유지하면서, ${rel.condKo} ${rel.b}만 결합해 ${cols.join(', ')}를 @${c.rv}에 저장하세요. 조건에 맞는 ${rel.b}가 없는 ${rel.a}도 결과에 남아야 합니다.`, answer: fmt({ cols, from: `${rel.a} AS ${A}`, joins: [`LEFT OUTER JOIN ${rel.b} AS ${B}\n    ON ${onTxt(rel, A, B)}\n      AND ${real}`], into: intoT(c) }), h2: '오른쪽 테이블의 조건을 WHERE에 두면 NULL 확장 행이 걸러져 INNER JOIN처럼 동작합니다. ON 절에 AND로 붙이세요.', note: 'LEFT OUTER JOIN에서 오른쪽 테이블 조건은 ON에 두어야 왼쪽 행이 보존됩니다.', checks: [K.sel, K.re(`LEFT OUTER JOIN ${rel.b}`, new RegExp(`\\bLEFT OUTER JOIN ${rel.b}\\b`)), ...onChecks(rel), K.re('오른쪽 조건을 ON 절에 포함', new RegExp('\\bON .*' + condRe(cond).source)), K.no('오른쪽 조건을 WHERE에 두지 않음', /\bWHERE\b/), K.intoTable(c.rv)] };
  });

  const existsDef = neg => c => {
    const rel = pickRel(c), { A, B, schemaText, table } = relMeta(rel), cols = q(A, rel.aCols), cond = rel.cond.replace(/\{B\}/g, B);
    const where = `${neg ? 'NOT ' : ''}EXISTS ( SELECT ${B}~${rel.on[0]}\n      FROM ${rel.b} AS ${B}\n      WHERE ${onTxt(rel, A, B)}\n        AND ${cond} )`;
    return { name: `${rel.a} ${neg ? 'NOT EXISTS' : 'EXISTS'} 서브쿼리`, table, schemaText, cols, bindings: rel.bind(), req: `${rel.a}(${rel.ko[0]}) 중 ${rel.condKo} ${rel.b}가 ${neg ? '하나도 없는' : '하나 이상 있는'} 행의 ${cols.join(', ')}를 @${c.rv}에 저장하세요. ${neg ? 'NOT EXISTS' : 'EXISTS'} 서브쿼리를 사용하세요.`, answer: fmt({ cols, from: `${rel.a} AS ${A}`, where, into: intoT(c) }), h2: '서브쿼리 안에서 바깥 테이블 별칭(' + A + ')과 키를 연결하는 상관 조건이 필요합니다.', note: neg ? 'NOT EXISTS는 짝이 없는 행을 찾을 때 NULL 처리 실수가 적어 안전합니다.' : '', checks: [K.sel, K.from(rel.a), K.re(neg ? 'NOT EXISTS ( SELECT ... )' : 'EXISTS ( SELECT ... )', new RegExp(`\\b${neg ? 'NOT ' : ''}EXISTS \\( SELECT\\b`)), K.re(`서브쿼리에서 ${rel.b} 조회`, new RegExp(`\\bFROM ${rel.b}\\b`)), ...onChecks(rel), K.re('서브쿼리 조건', condRe(cond)), K.intoTable(c.rv)] };
  };
  def('exists_sub', T.join, '고급', '작성', okInfo, existsDef(false));
  def('not_exists_sub', T.join, '고급', '작성', okInfo, existsDef(true));

  def('in_sub', T.join, '중급', '작성', okInfo, c => {
    const rel = pickRel(c, r => r.on.length === 1), { A, B, schemaText, table } = relMeta(rel), cols = q(A, rel.aCols), k = rel.on[0], cond = rel.cond.replace(/\{B\}/g, B);
    return { name: `${rel.a} IN 서브쿼리`, table, schemaText, cols, bindings: rel.bind(), req: `${rel.a}(${rel.ko[0]}) 중 ${rel.condKo} ${rel.b}가 있는 행의 ${cols.join(', ')}를 @${c.rv}에 저장하세요. ${k}를 IN ( SELECT ... ) 서브쿼리로 비교하세요.`, answer: fmt({ cols, from: `${rel.a} AS ${A}`, where: `${A}~${k} IN ( SELECT ${B}~${k}\n      FROM ${rel.b} AS ${B}\n      WHERE ${cond} )`, into: intoT(c) }), checks: [K.sel, K.from(rel.a), K.re(`${k} IN ( SELECT ... )`, new RegExp(anyCol(k) + ' IN \\( SELECT\\b')), K.re(`서브쿼리에서 ${rel.b} 조회`, new RegExp(`\\bFROM ${rel.b}\\b`)), K.re('서브쿼리 조건', condRe(cond)), K.intoTable(c.rv)] };
  });

  def('scalar_sub', T.join, '고급', '작성', okInfo, c => {
    const t = NUM[c.table] ? c.table : c.r.pick(Object.keys(NUM)), n = NUM[t], cols = DISP[t];
    return { name: '평균보다 큰 행 (스칼라 서브쿼리)', table: t, cols, req: `${t}에서 ${n}이 전체 평균(AVG)보다 큰 행의 ${cols.join(', ')}를 @${c.rv}에 저장하세요. 평균은 서브쿼리로 구하세요.`, answer: fmt({ cols, from: t, where: `${n} > ( SELECT AVG( ${n} ) FROM ${t} )`, into: intoT(c) }), checks: [K.sel, K.from(t), K.cols(cols), K.re('( SELECT AVG( ... ) FROM ... ) 서브쿼리와 비교', new RegExp(anyCol(n) + ' > \\( SELECT AVG \\( ' + anyCol(n) + ' \\) FROM ' + t)), K.intoTable(c.rv)] };
  });

  def('join_three', T.join, '고급', '작성', okInfo, c => {
    const useB = c.table === 'SBOOK' || (c.table !== 'SCARR' && c.r.next() < 0.4), lv = dv(c, useB ? 'SBOOK' : 'SFLIGHT', 'CARRID', 'LH');
    const s = useB
      ? { cols: ['P~CITYFROM', 'P~CITYTO', 'F~FLDATE', 'B~BOOKID', 'B~PASSNAME'], from: 'SPFLI AS P', joins: ['INNER JOIN SFLIGHT AS F\n    ON F~CARRID = P~CARRID\n   AND F~CONNID = P~CONNID', 'INNER JOIN SBOOK AS B\n    ON B~CARRID = F~CARRID\n   AND B~CONNID = F~CONNID\n   AND B~FLDATE = F~FLDATE'], where: 'P~CARRID = @LV_CARRID', tables: ['SPFLI', 'SFLIGHT', 'SBOOK'], keys: ['CARRID', 'CONNID', 'FLDATE'], schemaText: 'SPFLI AS P: CARRID, CONNID, CITYFROM, CITYTO · SFLIGHT AS F: CARRID, CONNID, FLDATE · SBOOK AS B: CARRID, CONNID, FLDATE, BOOKID, PASSNAME', w: 'P~CARRID' }
      : { cols: ['C~CARRNAME', 'P~CITYFROM', 'P~CITYTO', 'F~FLDATE', 'F~PRICE'], from: 'SCARR AS C', joins: ['INNER JOIN SPFLI AS P\n    ON P~CARRID = C~CARRID', 'INNER JOIN SFLIGHT AS F\n    ON F~CARRID = P~CARRID\n   AND F~CONNID = P~CONNID'], where: 'C~CARRID = @LV_CARRID', tables: ['SCARR', 'SPFLI', 'SFLIGHT'], keys: ['CARRID', 'CONNID'], schemaText: 'SCARR AS C: CARRID, CARRNAME · SPFLI AS P: CARRID, CONNID, CITYFROM, CITYTO · SFLIGHT AS F: CARRID, CONNID, FLDATE, PRICE', w: 'C~CARRID' };
    return { name: `${s.tables.join('·')} 3개 테이블 JOIN`, table: s.tables.join(' + '), schemaText: s.schemaText, cols: s.cols, bindings: { LV_CARRID: lv }, req: `${s.tables.join(' → ')} 순서로 키를 따라 연결하고, 항공사 코드가 @LV_CARRID인 행의 ${s.cols.join(', ')}를 @${c.rv}에 저장하세요.`, answer: fmt({ cols: s.cols, from: s.from, joins: s.joins, where: s.where, into: intoT(c) }), h2: '앞 JOIN의 결과에 다음 JOIN을 이어 붙입니다. 복합 키는 AND로 모두 연결하세요.', checks: [K.sel, K.re('JOIN을 2번 사용 (3개 테이블)', /\bJOIN \w+ AS \w+ ON .*\bJOIN \w+ AS \w+ ON\b/), ...s.tables.slice(1).map(t => K.re(`JOIN ${t}`, new RegExp(`\\bJOIN ${t}\\b`))), ...s.keys.map(k => K.re(`ON 조건: ${k} 연결`, new RegExp(`\\b\\w+~${k} = \\w+~${k}\\b`))), K.re('항공사 코드 조건 @LV_CARRID', new RegExp('\\b\\w+~CARRID = @LV_CARRID\\b')), K.intoTable(c.rv)] };
  });

  /* ---------- ABAP 7.4 문법 ---------- */
  def('inline_table', T.syn, '기초', '작성', null, c => ({ name: '인라인 선언으로 결과 받기', cols: c.focused, req: `${c.table}에서 ${c.focused.join(', ')}를 조회해 미리 선언하지 않은 내부 테이블 @DATA(LT_RESULT)에 한 번에 받으세요.`, answer: fmt({ cols: c.focused, from: c.table, into: 'TABLE @DATA(LT_RESULT)' }), note: '@DATA(...) 인라인 선언은 SELECT 결과 구조에 맞는 변수를 자동 생성합니다(7.40 이상).', checks: [K.sel, K.from(c.table), K.cols(c.focused), K.re('INTO TABLE @DATA( 이름 )', /\bINTO TABLE @DATA \( \w+ \)/)] }));

  def('into_corresponding', T.syn, '기초', '작성', null, c => ({ name: 'INTO CORRESPONDING FIELDS', cols: c.focused, req: `${c.table}에서 ${c.focused.join(', ')}를 조회해 열 이름이 같은 필드끼리 매핑되도록 @${c.rv}에 저장하세요. (CORRESPONDING FIELDS OF TABLE)`, answer: fmt({ cols: c.focused, from: c.table, into: `CORRESPONDING FIELDS OF TABLE @${c.rv}` }), note: 'CORRESPONDING은 이름이 같은 열만 옮깁니다. 내부 테이블 구조와 SELECT 열 이름이 어긋나면 값이 비어 있을 수 있습니다.', checks: [K.sel, K.from(c.table), K.cols(c.focused), K.re(`INTO CORRESPONDING FIELDS OF TABLE @${c.rv}`, new RegExp('\\bINTO CORRESPONDING FIELDS OF TABLE @' + c.rv + '(?![A-Z0-9_])'))] }));

  const CASES = {
    SFLIGHT: () => ({ cols: ['CARRID', 'CONNID', 'FLDATE'], cond: 'SEATSOCC = SEATSMAX', yes: 'FULL', no: 'OPEN', alias: 'STATUS', ko: '예약 좌석이 최대 좌석과 같으면' }),
    SBOOK: () => ({ cols: ['BOOKID', 'PASSNAME'], cond: "CANCELLED = 'X'", yes: 'CANCELLED', no: 'ACTIVE', alias: 'STATUS', ko: "취소 여부가 'X'이면" }),
    SPFLI: () => ({ cols: ['CARRID', 'CONNID'], cond: 'DISTANCE >= @LV_LIMIT', yes: 'LONG', no: 'SHORT', alias: 'HAUL', ko: '거리가 @LV_LIMIT 이상이면', bind: { LV_LIMIT: quant('SPFLI', 'DISTANCE', 0.5) } }),
    SCARR: () => ({ cols: ['CARRID', 'CARRNAME'], cond: "CURRCODE = 'USD'", yes: 'US', no: 'OTHER', alias: 'REGION', ko: "통화 코드가 'USD'이면" })
  };
  def('case_expr', T.syn, '중급', '작성', okInfo, c => {
    const s = CASES[c.table]();
    return { name: 'CASE 식으로 값 분류하기', cols: [...s.cols, s.alias], bindings: s.bind || {}, req: `${c.table}에서 ${s.cols.join(', ')}와 함께, ${s.ko} '${s.yes}', 아니면 '${s.no}'를 ${s.alias} 열로 계산해 @${c.rv}에 저장하세요. (CASE WHEN ... THEN ... ELSE ... END)`, answer: fmt({ cols: [...s.cols, `CASE WHEN ${s.cond}\n            THEN '${s.yes}'\n            ELSE '${s.no}'\n       END AS ${s.alias}`], from: c.table, into: intoT(c) }), note: 'Open SQL의 CASE는 DB에서 값을 계산하므로 ABAP LOOP에서 IF로 분류하는 것보다 효율적입니다.', checks: baseChecks(c, s.cols, [K.re(`CASE WHEN ... THEN '${s.yes}' ELSE '${s.no}' END AS ${s.alias}`, new RegExp(`\\bCASE WHEN .+ THEN '${s.yes}' ELSE '${s.no}' END AS ${s.alias}\\b`))]) };
  });

  const ARITH = [
    { t: 'SFLIGHT', cols: ['CARRID', 'CONNID', 'FLDATE'], expr: 'SEATSMAX - SEATSOCC', alias: 'SEATS_FREE', ko: '잔여 좌석 수(SEATSMAX - SEATSOCC)' },
    { t: 'SFLIGHT', cols: ['CARRID', 'CONNID', 'FLDATE'], expr: 'PRICE * SEATSOCC', alias: 'REVENUE', ko: '예상 매출(PRICE * SEATSOCC)' },
    { t: 'SPFLI', cols: ['CARRID', 'CONNID'], expr: 'DISTANCE * 2', alias: 'ROUND_TRIP', ko: '왕복 거리(DISTANCE * 2)' }
  ];
  def('arith_expr', T.syn, '중급', '작성', okInfo, c => {
    const s = c.r.pick(ARITH.filter(x => x.t === c.table).length ? ARITH.filter(x => x.t === c.table) : ARITH);
    return { name: 'SELECT 목록에서 계산하기', table: s.t, cols: [...s.cols, s.alias], req: `${s.t}에서 ${s.cols.join(', ')}와 함께 ${s.ko}을 ${s.alias} 열로 계산해 @${c.rv}에 저장하세요.`, answer: fmt({ cols: [...s.cols, `${s.expr} AS ${s.alias}`], from: s.t, into: intoT(c) }), h2: '연산자 양쪽에 공백이 필요합니다. 계산 결과 열에는 AS로 이름을 붙이세요.', checks: [K.sel, K.from(s.t), K.cols(s.cols), K.re(`${s.expr} AS ${s.alias}`, new RegExp(rxEsc(canon(s.expr + ' AS ' + s.alias)))), K.intoTable(c.rv)] };
  });

  def('from_first', T.syn, '중급', '작성', null, c => {
    const f = c.focused[0];
    return { name: 'FROM 먼저 쓰는 SELECT (FIELDS)', cols: c.focused, ordered: true, req: `SELECT FROM ... FIELDS 형태로 ${c.table}에서 ${c.focused.join(', ')}를 ${f} 기준 오름차순으로 조회해 @${c.rv}에 저장하세요.`, answer: `SELECT FROM ${c.table}\n  FIELDS ${c.focused.join(', ')}\n  ORDER BY ${f} ASCENDING\n  INTO TABLE @${c.rv}.`, note: 'SELECT FROM 테이블 FIELDS 열목록 형태는 7.40 SP05 이상에서 지원하는 새 문법입니다.', checks: [K.sel, K.re(`SELECT FROM ${c.table} FIELDS`, new RegExp(`\\bSELECT FROM ${c.table} FIELDS\\b`)), K.cols(c.focused), K.orderBy([[f, false]]), K.intoTable(c.rv)] };
  });

  /* ---------- 결과 처리 ---------- */
  const keyWhere = (c, row) => ({ where: c.info.key.map(k => `${k} = @LV_${k}`).join(' AND '), bindings: Object.fromEntries(c.info.key.map(k => [`LV_${k}`, row[k]])) });

  def('sy_subrc', T.res, '기초', '작성', okInfo, c => {
    const row = c.r.pick(DB()[c.table] || [{}]), { where, bindings } = keyWhere(c, row), f = c.fields.find(x => !c.info.key.includes(x)) || c.info.key[0];
    return { name: 'sy-subrc로 조회 성공 확인', cols: [f], semantic: false, bindings, req: `${c.table}에서 키(${c.info.key.join(', ')})로 SELECT SINGLE ${f}를 @DATA(LS_RESULT)에 읽고, sy-subrc가 0이면 값을 WRITE, 아니면 'NOT FOUND'를 WRITE하는 IF 블록을 작성하세요.`, answer: `SELECT SINGLE ${f}\n  FROM ${c.table}\n  WHERE ${where}\n  INTO @DATA(LS_RESULT).\nIF sy-subrc = 0.\n  WRITE: / LS_RESULT-${f}.\nELSE.\n  WRITE: / 'NOT FOUND'.\nENDIF.`, note: 'SELECT 직후 sy-subrc를 확인하세요. 0이면 한 건 이상 읽은 것입니다. 다른 문장이 끼면 값이 바뀝니다.', checks: [K.re('SELECT SINGLE 사용', /\bSELECT SINGLE\b/), K.from(c.table), K.re('키 조건 작성', new RegExp(c.info.key.map(k => anyCol(k) + ' = @\\w+').join('.*'))), K.re('IF sy-subrc = 0 으로 성공 여부 확인', /\bIF SY-SUBRC (?:=|EQ) 0\b/), K.re('IF 블록 종료 (ENDIF)', /\bENDIF\b/)] };
  });

  def('sy_dbcnt', T.res, '기초', '작성', null, c => ({ name: '조회 건수 sy-dbcnt로 확인', cols: c.focused, semantic: false, req: `${c.table}에서 ${c.focused.join(', ')}를 @${c.rv}에 조회한 뒤, 조회된 건수를 sy-dbcnt를 이용해 @LV_COUNT 변수에 옮기세요. (LV_COUNT = sy-dbcnt.)`, answer: fmt({ cols: c.focused, from: c.table, into: intoT(c) }) + '\nLV_COUNT = sy-dbcnt.', note: 'sy-dbcnt는 바로 직전 Open SQL이 처리한 행 수입니다. 다른 SQL이 끼기 전에 읽으세요.', checks: baseChecks(c, c.focused, [K.re('sy-dbcnt 사용', /\bSY-DBCNT\b/)]) }));

  def('endselect', T.res, '중급', '작성', null, c => { const [a, b] = c.focused.length > 1 ? c.focused : [c.focused[0], c.focused[0]]; return { name: 'SELECT ... ENDSELECT 루프', cols: c.focused, semantic: false, req: `${c.table}에서 ${c.focused.join(', ')}를 한 행씩 @DATA(LS_ROW)에 받아 WRITE로 출력하는 SELECT ... ENDSELECT 루프를 작성하세요.`, answer: `SELECT ${c.focused.join(', ')}\n  FROM ${c.table}\n  INTO @DATA(LS_ROW).\n  WRITE: / LS_ROW-${a}, LS_ROW-${b}.\nENDSELECT.`, note: 'ENDSELECT 루프는 한 행씩 DB를 가져오므로 건수가 많으면 INTO TABLE 후 LOOP가 더 효율적입니다.', checks: [K.sel, K.from(c.table), K.cols(c.focused), K.re('INTO @DATA( 구조 )로 한 행씩 받기', /\bINTO @DATA \( \w+ \)/), K.re('ENDSELECT로 루프 종료', /\bENDSELECT\b/), K.no('INTO TABLE은 쓰지 않음', /\bINTO (?:CORRESPONDING FIELDS OF )?TABLE\b/)] }; });

  def('loop_result', T.res, '기초', '작성', null, c => { const [a, b] = c.focused.length > 1 ? c.focused : [c.focused[0], c.focused[0]]; return { name: '조회 결과 LOOP로 출력하기', cols: c.focused, semantic: false, plain: true, snippet: fmt({ cols: c.focused, from: c.table, into: intoT(c) }), req: `위 SELECT로 @${c.rv}에 채워진 결과를 LOOP AT으로 한 행씩 읽어 ${a}, ${b}를 WRITE하세요. 필드 심볼(ASSIGNING FIELD-SYMBOL) 또는 INTO DATA(...)를 사용합니다.`, answer: `LOOP AT ${c.rv} ASSIGNING FIELD-SYMBOL(<LS_ROW>).\n  WRITE: / <LS_ROW>-${a}, <LS_ROW>-${b}.\nENDLOOP.`, note: 'ASSIGNING FIELD-SYMBOL은 행을 복사하지 않아 INTO보다 효율적이고, 값을 바꾸면 내부 테이블에도 반영됩니다.', checks: [K.re(`LOOP AT ${c.rv}`, new RegExp('\\bLOOP AT ' + c.rv + '\\b')), K.re('ASSIGNING FIELD-SYMBOL( <fs> ) 또는 INTO 사용', /\bLOOP AT \w+ (?:ASSIGNING FIELD-SYMBOL \( <\w+> \)|INTO (?:DATA \( \w+ \)|\w+))/), K.re('WRITE로 출력', /\bWRITE\b/), K.re('ENDLOOP로 종료', /\bENDLOOP\b/)] }; });

  def('appending', T.res, '중급', '작성', okInfo, c => {
    const f = c.gf, vals = colVals(c.table, f).map(String), a = vals[0] || 'AA', b = vals[1] || 'LH', cols = c.focused;
    return { name: 'APPENDING TABLE로 결과 이어붙이기', cols, semantic: false, req: `${c.table}에서 ${f}가 '${a}'인 행의 ${cols.join(', ')}를 @${c.rv}에 먼저 조회하고, ${f}가 '${b}'인 행은 기존 내용 뒤에 이어 붙이도록 두 개의 SELECT를 작성하세요.`, answer: fmt({ cols, from: c.table, where: `${f} = '${a}'`, into: intoT(c) }) + '\n' + fmt({ cols, from: c.table, where: `${f} = '${b}'`, into: 'APPENDING TABLE @' + c.rv }), note: 'INTO TABLE은 기존 내용을 지우고 채우지만 APPENDING TABLE은 뒤에 추가합니다.', checks: [K.re('SELECT 문 두 개', /\bSELECT\b.*\bSELECT\b/), K.from(c.table), K.re(`첫 조회는 INTO TABLE @${c.rv}`, new RegExp('\\bINTO (?:CORRESPONDING FIELDS OF )?TABLE @' + c.rv + '(?![A-Z0-9_])')), K.re(`두 번째 조회는 APPENDING TABLE @${c.rv}`, new RegExp('\\bAPPENDING (?:CORRESPONDING FIELDS OF )?TABLE @' + c.rv + '(?![A-Z0-9_])')), K.re(`두 값 '${a}', '${b}' 조건`, new RegExp(`'${a.toUpperCase()}'.*'${b.toUpperCase()}'`))] };
  });

  /* ---------- 성능과 코드 리뷰 ---------- */
  def('fae_guard', T.perf, '중급', '코드 리뷰', okInfo, c => {
    const k = c.info.key[0], cols = uniq([k, ...c.fields.filter(f => f !== k).slice(0, 1)]);
    return { name: 'FOR ALL ENTRIES 빈 테이블 방어', cols, semantic: false, snippet: `" LT_KEYS : ${k} 필드를 가진 내부 테이블 (조회 기준, 이미 채워져 있다고 가정)`, req: `LT_KEYS에 있는 ${k}에 해당하는 ${c.table}의 ${cols.join(', ')}를 @${c.rv}에 조회하세요. 기준 테이블이 비어 있을 때 전체 조회가 일어나지 않도록 방어하세요.`, answer: `IF LT_KEYS IS NOT INITIAL.\n  ${fmt({ cols, from: c.table, where: `${k} = @LT_KEYS-${k}`, into: intoT(c) }).replace('\n  FROM', '\n    FROM').replace('\n  WHERE', '\n    FOR ALL ENTRIES IN @LT_KEYS\n    WHERE').replace('\n  INTO', '\n    INTO')}\nENDIF.`, note: '기준 내부 테이블이 비어 있으면 FOR ALL ENTRIES 조건이 무시되어 테이블 전체를 읽을 수 있습니다. 또한 결과의 중복 행은 자동 제거됩니다.', checks: [K.re('IF LT_KEYS IS NOT INITIAL 방어', /\bIF LT_KEYS IS NOT INITIAL\b/), K.re('FOR ALL ENTRIES IN @LT_KEYS', /\bFOR ALL ENTRIES IN @LT_KEYS\b/), K.re(`WHERE ${k} = @LT_KEYS-${k}`, new RegExp(anyCol(k) + ' = @LT_KEYS-' + k + '(?![A-Z0-9_])')), K.re('IF 블록 종료 (ENDIF)', /\bENDIF\b/), K.intoTable(c.rv)] };
  });

  def('rev_star', T.perf, '기초', '코드 리뷰', null, c => {
    const [a, b] = c.focused.length > 1 ? c.focused : [c.focused[0], c.focused[0]];
    return { name: 'SELECT * 줄이기', cols: c.focused, snippet: `SELECT *\n  FROM ${c.table}\n  INTO TABLE @${c.rv}.\nLOOP AT ${c.rv} INTO DATA(LS_ROW).\n  WRITE: / LS_ROW-${a}, LS_ROW-${b}.\nENDLOOP.`, req: `위 코드는 LOOP에서 ${a}, ${b}만 사용하는데 모든 열을 읽습니다. 필요한 열만 읽도록 SELECT 문을 고쳐 작성하세요(결과 @${c.rv}).`, answer: fmt({ cols: c.focused, from: c.table, into: intoT(c) }), note: '필요한 열만 읽으면 DB 전송량과 메모리가 줄어듭니다.', checks: [K.sel, K.no('SELECT * 대신 필요한 열만 지정', /\bSELECT (?:SINGLE |DISTINCT )?\*/), ...baseChecks(c, c.focused).slice(1)] };
  });

  def('rev_loop_select', T.perf, '고급', '코드 리뷰', okInfo, c => {
    const rel = pickRel(c), { A, B, schemaText, table } = relMeta(rel), cols = [...q(A, rel.aCols), ...q(B, rel.bCols)];
    const snippet = `SELECT ${rel.aCols.join(', ')}\n  FROM ${rel.a}\n  INTO TABLE @DATA(LT_PARENT).\nLOOP AT LT_PARENT INTO DATA(LS_PARENT).\n  SELECT ${rel.bCols.join(', ')}\n    FROM ${rel.b}\n    WHERE ${rel.on.map(k => `${k} = @LS_PARENT-${k}`).join('\n      AND ')}\n    APPENDING TABLE @${c.rv}.\nENDLOOP.`;
    return { name: 'LOOP 안의 SELECT를 JOIN으로', table, schemaText, cols, snippet, req: `위 코드는 ${rel.a} 행마다 ${rel.b}를 다시 조회합니다(N+1 문제). 한 번의 INNER JOIN SELECT로 바꿔 ${cols.join(', ')}를 @${c.rv}에 저장하세요. 별칭은 ${A}, ${B}를 쓰세요.`, answer: fmt({ cols, from: `${rel.a} AS ${A}`, joins: [`INNER JOIN ${rel.b} AS ${B}\n    ON ${onTxt(rel, A, B)}`], into: intoT(c) }), note: 'LOOP 안에서 SELECT를 반복하면 DB 왕복 횟수가 행 수만큼 늘어납니다. JOIN이나 FOR ALL ENTRIES로 한 번에 읽으세요.', checks: [K.sel, K.re(`INNER JOIN ${rel.b}`, new RegExp(`\\b(?:INNER )?JOIN ${rel.b}\\b`)), ...onChecks(rel), K.no('LOOP 안의 반복 SELECT 제거', /\bLOOP AT\b/), K.intoTable(c.rv)] };
  });

  def('rev_count_rows', T.perf, '중급', '코드 리뷰', null, c => ({ name: '건수만 필요하면 COUNT', cols: [], snippet: `SELECT *\n  FROM ${c.table}\n  INTO TABLE @${c.rv}.\nDESCRIBE TABLE ${c.rv} LINES LV_COUNT.`, req: `위 코드는 건수만 알면 되는데 모든 행을 내부 테이블로 읽습니다. DB에서 건수만 집계해 @LV_COUNT에 받는 SELECT로 고쳐 쓰세요.`, answer: `SELECT COUNT( * )\n  FROM ${c.table}\n  INTO @LV_COUNT.`, note: '건수나 합계만 필요하면 집계 함수를 DB에서 계산하세요.', checks: [K.sel, K.from(c.table), K.fn('COUNT', '*'), K.no('행 전체를 내부 테이블로 읽지 않음', /\bINTO (?:CORRESPONDING FIELDS OF )?TABLE\b/), K.intoVar('LV_COUNT')] }));

  def('rev_single_order', T.perf, '중급', '코드 리뷰', c => c.info && c.info.key.length > 1 && !!NUM[c.table], c => {
    const k = c.info.key[0], n = NUM[c.table], cols = uniq([...c.info.key.slice(0, 2), n]), v = dv(c, c.table, k, 'AA');
    return { name: 'SELECT SINGLE 대신 ORDER BY + UP TO 1 ROWS', cols, ordered: true, bindings: { [`LV_${k}`]: v }, snippet: `SELECT SINGLE ${cols.join(', ')}\n  FROM ${c.table}\n  WHERE ${k} = @LV_${k}\n  INTO @DATA(LS_ROW).`, req: `위 코드는 ${k}만 지정해(전체 키가 아님) “${n}이 가장 낮은 1건”이 필요한데 SELECT SINGLE을 씁니다. 정렬 후 1건만 읽도록 바꿔 ${cols.join(', ')}를 @${c.rv}에 저장하세요.`, answer: fmt({ cols, from: c.table, where: `${k} = @LV_${k}`, order: `${n} ASCENDING`, into: intoT(c), upTo: 1 }), note: '전체 키가 아닌 조건의 SELECT SINGLE은 어느 행이 선택될지 보장되지 않습니다. 의도한 행은 ORDER BY로 명시하세요.', checks: [K.sel, K.from(c.table), K.no('SELECT SINGLE 사용 안 함', /\bSELECT SINGLE\b/), K.re(`WHERE ${k} = @LV_${k}`, new RegExp(anyCol(k) + ' = @LV_' + k)), K.orderBy([[n, false]]), K.upTo(1), K.intoTable(c.rv)] };
  });

  def('rev_filter_db', T.perf, '중급', '코드 리뷰', okInfo, c => {
    const f = c.gf, cols = uniq([f, ...c.focused]), v = dv(c, c.table, f, 'AA');
    return { name: 'ABAP에서 거르지 말고 WHERE로', cols, bindings: { [`LV_${f}`]: v }, snippet: `SELECT ${cols.join(', ')}\n  FROM ${c.table}\n  INTO TABLE @${c.rv}.\nDELETE ${c.rv} WHERE ${f} <> LV_${f}.`, req: `위 코드는 전체를 읽은 뒤 ABAP에서 DELETE로 걸러 냅니다. ${f}가 @LV_${f}인 행만 DB에서 읽도록 SELECT를 고쳐 @${c.rv}에 저장하세요.`, answer: fmt({ cols, from: c.table, where: `${f} = @LV_${f}`, into: intoT(c) }), note: '조건은 가능한 한 WHERE로 DB에 내려 보내세요. 불필요한 행 전송이 줄어듭니다.', checks: [K.sel, K.from(c.table), K.cols(cols), K.no('DELETE로 걸러내지 않음', /\bDELETE\b/), K.re(`WHERE ${f} = @LV_${f}`, new RegExp(anyCol(f) + ' = @LV_' + f)), K.intoTable(c.rv)] };
  });

  def('rev_sum_abap', T.perf, '중급', '코드 리뷰', okInfo, c => {
    const t = NUM[c.table] ? c.table : c.r.pick(Object.keys(NUM)), n = NUM[t];
    return { name: 'ABAP 합산 대신 SUM', table: t, cols: [n], snippet: `SELECT ${n}\n  FROM ${t}\n  INTO TABLE @DATA(LT_VALUES).\nLOOP AT LT_VALUES INTO DATA(LS_VALUE).\n  LV_SUM = LV_SUM + LS_VALUE-${n}.\nENDLOOP.`, req: `위 코드는 ${n}의 합계를 ABAP LOOP에서 계산합니다. DB에서 합계만 구해 @LV_SUM에 받도록 SELECT 한 문장으로 바꿔 쓰세요.`, answer: `SELECT SUM( ${n} )\n  FROM ${t}\n  INTO @LV_SUM.`, note: '집계는 DB가 가장 빠르게 계산합니다. 많은 행을 읽어 와서 ABAP에서 더하지 마세요.', checks: [K.sel, K.from(t), K.fn('SUM', n), K.no('LOOP 제거', /\bLOOP\b/), K.intoVar('LV_SUM')] };
  });

  /* ---------- 오류 수정 · 문법 변환 ---------- */
  def('fix_missing_at', T.syn, '기초', '오류 수정', okInfo, c => {
    const f = c.gf, cols = uniq([f, ...c.focused]), v = dv(c, c.table, f, 'AA');
    return { name: '@ 빠진 호스트 변수 고치기', cols, bindings: { [`LV_${f}`]: v }, snippet: `SELECT ${cols.join(', ')}\n  FROM ${c.table}\n  WHERE ${f} = LV_${f}\n  INTO TABLE ${c.rv}.`, req: `위 코드는 열 목록에 쉼표를 썼으므로 새 Open SQL(엄격 모드) 규칙이 적용되어 구문 오류가 납니다. 올바르게 고쳐 쓰세요.`, answer: fmt({ cols, from: c.table, where: `${f} = @LV_${f}`, into: intoT(c) }), note: '쉼표 구분 열 목록을 쓰면 엄격 모드가 적용되어 ABAP 변수에는 반드시 @가 필요합니다.', checks: [K.sel, K.from(c.table), K.sre(`WHERE ${f} = @LV_${f} (@ 사용)`, new RegExp(anyCol(f) + ' = @LV_' + f)), K.intoTable(c.rv)] };
  });

  def('fix_comma', T.syn, '기초', '오류 수정', c => c.fields.length > 1, c => {
    const cols = uniq([c.gf, ...c.focused]).slice(0, 3), f = c.gf, v = dv(c, c.table, f, 'AA');
    return { name: '쉼표 빠진 열 목록 고치기', cols, bindings: { [`LV_${f}`]: v }, snippet: `SELECT ${cols.join(' ')}\n  FROM ${c.table}\n  WHERE ${f} = @LV_${f}\n  INTO TABLE @${c.rv}.`, req: `위 코드는 @ 호스트 변수를 쓰면서 열 목록에 쉼표가 없어 구문 오류가 납니다. 올바르게 고쳐 쓰세요.`, answer: fmt({ cols, from: c.table, where: `${f} = @LV_${f}`, into: intoT(c) }), note: '@를 쓰는 새 문법에서는 열 목록을 쉼표로 구분해야 합니다.', checks: [K.sel, K.from(c.table), K.sre('열 목록을 쉼표로 구분', /\bSELECT (?:SINGLE |DISTINCT )?(?:\w+~)?\w+ , (?:\w+~)?\w+/), K.cols(cols), K.intoTable(c.rv)] };
  });

  def('fix_col_at', T.cond, '중급', '오류 수정', c => !!PAIRS[c.table], c => {
    const [a, b, op] = PAIRS[c.table][0], cols = ['CARRID', 'CONNID', a, b];
    return { name: '열 비교에 붙은 @ 고치기', cols, snippet: `SELECT ${cols.join(', ')}\n  FROM ${c.table}\n  WHERE ${a} ${op} @${b}\n  INTO TABLE @${c.rv}.`, req: `위 코드는 DB 열 ${b}에 @를 붙여 ABAP 변수로 취급해 오류가 납니다. ${a}가 ${b}보다 작은 행을 조회하도록 고쳐 쓰세요.`, answer: fmt({ cols, from: c.table, where: `${a} ${op} ${b}`, into: intoT(c) }), checks: baseChecks(c, cols, [K.re(`${a} ${op} ${b} 열 비교`, new RegExp(anyCol(a) + ' ' + rxEsc(op) + ' ' + anyCol(b))), K.sno('DB 열에 @를 붙이지 않음', new RegExp('@(?:' + a + '|' + b + ')(?![A-Z0-9_])'))]) };
  });

  def('fix_single_endselect', T.res, '기초', '오류 수정', okInfo, c => {
    const row = c.r.pick(DB()[c.table] || [{}]), { where, bindings } = keyWhere(c, row), f = c.fields.find(x => !c.info.key.includes(x)) || c.info.key[0];
    return { name: 'SELECT SINGLE과 ENDSELECT 고치기', cols: [f], bindings, snippet: `SELECT SINGLE ${f}\n  FROM ${c.table}\n  WHERE ${where}\n  INTO @DATA(LS_RESULT).\n  WRITE: / LS_RESULT-${f}.\nENDSELECT.`, req: `위 코드는 SELECT SINGLE 뒤에 ENDSELECT를 써서 구문 오류가 납니다. 올바르게 고쳐 쓰세요.`, answer: `SELECT SINGLE ${f}\n  FROM ${c.table}\n  WHERE ${where}\n  INTO @DATA(LS_RESULT).\nWRITE: / LS_RESULT-${f}.`, note: 'SELECT SINGLE은 루프가 아니므로 ENDSELECT가 없습니다. 루프가 필요하면 SINGLE을 빼세요.', checks: [K.re('SELECT SINGLE 사용', /\bSELECT SINGLE\b/), K.from(c.table), K.no('ENDSELECT 제거', /\bENDSELECT\b/), K.re('결과를 @DATA(구조)에 저장', /\bINTO @(?:DATA \( \w+ \)|\w+)/)] };
  });

  def('fix_groupby', T.agg, '중급', '오류 수정', c => c.info && c.info.group.length >= 2, c => {
    const g = c.info.group, a = g[0], b = g[1], cols = [a, b, 'COUNT( * ) AS ROW_COUNT'];
    return { name: 'GROUP BY에서 빠진 열 고치기', cols, snippet: `SELECT ${cols.join(', ')}\n  FROM ${c.table}\n  GROUP BY ${a}\n  INTO TABLE @${c.rv}.`, req: `위 코드는 SELECT 목록의 ${b}가 GROUP BY에 없어 구문 오류가 납니다. ${a}, ${b} 조합별 건수를 구하도록 고쳐 쓰세요.`, answer: fmt({ cols, from: c.table, group: `${a}, ${b}`, into: intoT(c) }), note: '집계되지 않은 SELECT 열은 모두 GROUP BY에 포함해야 합니다.', checks: baseChecks(c, [a, b], [K.fn('COUNT', '*'), K.re(`GROUP BY ${a}, ${b}`, new RegExp(`\\bGROUP BY (?:${anyCol(a)} , ${anyCol(b)}|${anyCol(b)} , ${anyCol(a)})`))]) };
  });

  def('fix_having', T.agg, '중급', '오류 수정', null, c => {
    const cols = [c.gf, 'COUNT( * ) AS ROW_COUNT'];
    return { name: 'WHERE의 집계 함수를 HAVING으로', cols, bindings: { LV_MIN_COUNT: minCnt(c, c.gf) }, snippet: `SELECT ${cols.join(', ')}\n  FROM ${c.table}\n  WHERE COUNT( * ) >= @LV_MIN_COUNT\n  GROUP BY ${c.gf}\n  INTO TABLE @${c.rv}.`, req: `위 코드는 WHERE에서 집계 함수를 써서 오류가 납니다. ${c.gf}별 건수가 @LV_MIN_COUNT 이상인 그룹만 남기도록 고쳐 쓰세요.`, answer: fmt({ cols, from: c.table, group: c.gf, having: 'COUNT( * ) >= @LV_MIN_COUNT', into: intoT(c) }), note: '집계 결과를 거르는 조건은 HAVING에만 쓸 수 있습니다.', checks: baseChecks(c, [c.gf], [K.no('WHERE에 집계 함수를 쓰지 않음', /\bWHERE COUNT\b/), K.re('HAVING COUNT( * ) >= @LV_MIN_COUNT', /\bHAVING COUNT \( \* \) >= @LV_MIN_COUNT\b/), K.re(`GROUP BY ${c.gf}`, new RegExp('\\bGROUP BY ' + anyCol(c.gf)))]) };
  });

  def('fix_range_eq', T.cond, '기초', '오류 수정', okInfo, c => {
    const f = c.gf, name = c.cvars.find(v => /^S_/i.test(v) && v.endsWith(f)) || 'S_' + f, cols = uniq([f, ...c.focused]), vals = colVals(c.table, f).slice(0, 2);
    return { name: '선택 범위에 = 쓴 코드 고치기', cols, bindings: { [name]: vals }, snippet: `SELECT ${cols.join(', ')}\n  FROM ${c.table}\n  WHERE ${f} = @${name}\n  INTO TABLE @${c.rv}.`, req: `@${name}은 SELECT-OPTIONS로 만든 선택 범위(내부 테이블)입니다. 위 코드는 = 로 비교해 오류가 납니다. 범위에 포함된 행만 조회하도록 고쳐 쓰세요.`, answer: fmt({ cols, from: c.table, where: `${f} IN @${name}`, into: intoT(c) }), note: '선택 범위는 = 가 아니라 IN으로 비교합니다. 범위가 비어 있으면 전체가 조회됩니다.', checks: baseChecks(c, cols, [K.re(`WHERE ${f} IN @${name}`, new RegExp(anyCol(f) + ' IN @' + name + '(?![A-Z0-9_])'))]) };
  });

  def('old_to_new', T.syn, '중급', '문법 변환', okInfo, c => {
    const f = c.gf, cols = uniq([f, ...c.focused]).slice(0, 3), v = dv(c, c.table, f, 'AA');
    return { name: '옛 문법을 새 Open SQL로 바꾸기', cols, bindings: { [`LV_${f}`]: v }, snippet: `SELECT ${cols.join(' ')}\n  FROM ${c.table}\n  INTO TABLE ${c.rv}\n  WHERE ${f} = LV_${f}.`, req: `위 클래식 문법의 SELECT를 7.4 이상 새 Open SQL(쉼표 구분 열 목록, @ 호스트 변수, INTO를 마지막에)로 바꿔 쓰세요.`, answer: fmt({ cols, from: c.table, where: `${f} = @LV_${f}`, into: intoT(c) }), note: '새 문법: ① 열은 쉼표로 구분 ② ABAP 변수는 @ ③ INTO는 마지막 절.', checks: [K.sel, K.from(c.table), K.sre('열 목록을 쉼표로 구분', /\bSELECT (?:SINGLE |DISTINCT )?(?:\w+~)?\w+ , (?:\w+~)?\w+/), K.cols(cols), K.sre(`WHERE ${f} = @LV_${f} (@ 사용)`, new RegExp(anyCol(f) + ' = @LV_' + f)), K.intoTable(c.rv), K.re('INTO를 WHERE 뒤 마지막에 배치', /\bWHERE\b.*\bINTO\b/)] };
  });

  /* ---------- 결과 예측 ---------- */
  const previewRows = (t, cols) => (DB()[t] || []).map(r => Object.fromEntries(cols.map(f => [f, r[f]])));
  const runRows = (t, text, project) => { const r = window.openSqlRunner.run(text, { data: DB(), project }); return r.ok ? r.rows : null; };

  def('predict_count', T.cond, '중급', '결과 예측', c => okInfo(c) && !!window.openSqlRunner, c => {
    const f = c.gf, n = c.num, total = (DB()[c.table] || []).length;
    let best = null;
    for (let i = 0; i < 8 && !best; i++) {
      const v = String(dv(c, c.table, f, 'AA')), th = n ? Math.round(quant(c.table, n, 0.3 + c.r.next() * 0.5)) : 0, mode = n ? c.r.int(3) : 0;
      const where = mode === 0 ? `${f} = '${v}'` : mode === 1 ? `${n} > ${th}` : `${f} = '${v}' AND ${n} > ${th}`;
      const rows = runRows(c.table, `SELECT COUNT( * ) FROM ${c.table} WHERE ${where}.`, c.project), cnt = rows ? Object.values(rows[0])[0] : -1;
      if (cnt > 0 && cnt < total) best = { where, cnt };
    }
    best = best || { where: `${f} = '${colVals(c.table, f)[0] || 'AA'}'`, cnt: (DB()[c.table] || []).filter(r => r[f] === colVals(c.table, f)[0]).length };
    const showCols = uniq([...(c.info.key.length > 1 ? c.info.key.slice(0, 2) : c.info.key), f, ...(n ? [n] : [])]);
    return { name: '실행 결과 건수 예측하기', cols: showCols, expects: best.cnt, expectsLabel: '조회 건수', preview: previewRows(c.table, showCols), snippet: fmt({ cols: showCols, from: c.table, where: best.where, into: intoT(c) }), req: `아래 SELECT가 실행되면 @${c.rv}에 몇 건이 들어갈까요? 아래 가상 데이터를 보고 직접 세어, 입력창에 숫자만 적어 제출하세요.`, checks: [] };
  });

  def('predict_agg', T.agg, '중급', '결과 예측', c => okInfo(c) && !!c.num && !!window.openSqlRunner, c => {
    const f = c.gf, n = c.num, v = String(dv(c, c.table, f, 'AA')), fn = c.r.pick(['SUM', 'MAX', 'MIN']);
    const text = `SELECT ${fn}( ${n} ) FROM ${c.table} WHERE ${f} = '${v}'`, rows = runRows(c.table, text + '.', c.project), val = rows ? Object.values(rows[0])[0] : 0;
    const showCols = uniq([f, n]);
    return { name: `${fn} 결과 값 예측하기`, cols: showCols, expects: val, expectsLabel: `${fn} 값`, preview: previewRows(c.table, showCols).filter(r => String(r[f]) === v), snippet: `SELECT ${fn}( ${n} )\n  FROM ${c.table}\n  WHERE ${f} = '${v}'\n  INTO @LV_RESULT.`, req: `아래 SELECT 실행 후 @LV_RESULT에 들어갈 값은 무엇일까요? (${f}가 '${v}'인 행만 표시했습니다.) 입력창에 숫자만 적어 제출하세요.`, checks: [] };
  });

  def('predict_first', T.basic, '중급', '결과 예측', c => okInfo(c) && !!c.num && !!window.openSqlRunner, c => {
    const n = c.num, lab = c.info.key.find(k => k !== c.info.key[0]) || c.info.key[0], desc = c.r.next() < 0.5;
    const text = `SELECT ${lab} FROM ${c.table} ORDER BY ${n} ${desc ? 'DESCENDING' : 'ASCENDING'} UP TO 1 ROWS`, rows = runRows(c.table, text + '.', c.project), val = rows && rows[0] ? Object.values(rows[0])[0] : '';
    const showCols = uniq([...c.info.key.slice(0, 3), n]);
    return { name: '정렬 후 첫 행 예측하기', cols: showCols, expects: val, expectsLabel: `첫 행의 ${lab}`, preview: previewRows(c.table, showCols), snippet: fmt({ cols: [lab], from: c.table, order: `${n} ${desc ? 'DESCENDING' : 'ASCENDING'}`, into: 'TABLE @GT_RESULT', upTo: 1 }), req: `아래 SELECT 실행 후 @GT_RESULT의 첫(유일한) 행에서 ${lab} 값은 무엇일까요? 아래 가상 데이터를 보고 입력창에 값만 적어 제출하세요.`, checks: [] };
  });

  /* ================= 3. 프로젝트 소스에서 만드는 문제 ================= */
  const sourceQueries = source => strip(source).match(/\bSELECT\b(?!-)[\s\S]*?\./gi) || [];
  const CLAUSES = [
    ['WHERE', /(\bWHERE\s+)([\s\S]*?)(?=\bGROUP\s+BY\b|\bHAVING\b|\bORDER\s+BY\b|\bINTO\b|\bUP\s+TO\b|$)/i],
    ['GROUP BY', /(\bGROUP\s+BY\s+)([\s\S]*?)(?=\bHAVING\b|\bORDER\s+BY\b|\bINTO\b|\bUP\s+TO\b|$)/i],
    ['HAVING', /(\bHAVING\s+)([\s\S]*?)(?=\bORDER\s+BY\b|\bINTO\b|\bUP\s+TO\b|$)/i],
    ['ORDER BY', /(\bORDER\s+BY\s+)([\s\S]*?)(?=\bINTO\b|\bUP\s+TO\b|$)/i],
    ['INTO', /(\bINTO\s+)([\s\S]*?)(?=\bUP\s+TO\b|$)/i]
  ];
  const stmtText = s => String(s).trim().replace(/\.$/, '');
  const hideable = q => CLAUSES.filter(([, re]) => { const m = stmtText(q).match(re); return m && m[2].trim(); }).map(x => x[0]);
  const sqlInfo = sql => /\bJOIN\b/i.test(sql) ? [T.join, '중급'] : /\bGROUP\s+BY\b/i.test(sql) ? [T.agg, '중급'] : /\bSINGLE\b/i.test(sql) ? [T.basic, '기초'] : /\bWHERE\b/i.test(sql) ? [T.cond, '기초'] : [T.basic, '기초'];
  const pieceList = sql => {
    const pieces = [], head = sql.match(/^\s*SELECT\s+(?:SINGLE\s+|DISTINCT\s+)?([\s\S]*?)\s+FROM\s+([A-Z][A-Z0-9_]*)/i);
    if (!head) return [sql];
    const mod = (sql.match(/^\s*SELECT\s+(SINGLE|DISTINCT)\s/i) || [, ''])[1];
    pieces.push(('SELECT ' + (mod ? mod + ' ' : '') + head[1]).replace(/\s+/g, ' ').trim(), 'FROM ' + head[2]);
    const join = sql.match(/\b((?:INNER|LEFT\s+OUTER|LEFT|RIGHT\s+OUTER|RIGHT)\s+JOIN\s+[A-Z][A-Z0-9_]*(?:\s+AS\s+[A-Z][A-Z0-9_]*)?)/i);
    if (join) pieces.push(join[1].replace(/\s+/g, ' '));
    const on = sql.match(/\bON\s+([\s\S]*?)(?=\bWHERE\b|\bGROUP\s+BY\b|\bHAVING\b|\bORDER\s+BY\b|\bINTO\b|\bUP\s+TO\b|$)/i);
    if (on) pieces.push('ON ' + on[1].trim().replace(/\s+/g, ' '));
    CLAUSES.forEach(([name, re]) => { const m = sql.match(re); if (m && m[2].trim()) pieces.push(name + ' ' + m[2].trim().replace(/\s+/g, ' ')); });
    const limit = sql.match(/\bUP\s+TO\s+\d+\s+ROWS/i);
    if (limit) pieces.push(limit[0]);
    return pieces;
  };


  /* ================= 요구사항 설명기 =================
   * 정답 SELECT를 "무엇을 / 어떤 조건으로 / 왜 필요한지 / 어디에 받는지"로 풀어 써서
   * 채점 기준이 문제 문장에 그대로 드러나게 합니다. (문법은 알려주지 않고 '무엇'만 설명)
   */
  const TABLE_KO = { SCARR: '항공사', SPFLI: '항공편 노선', SFLIGHT: '항공편 운항 일정', SBOOK: '항공편 예약' };
  const OP_TAIL = { '=': '와 같은', '<>': '와 다른', '<': '보다 작은', '>': '보다 큰', '<=': ' 이하인', '>=': ' 이상인' };
  const colKo = ref => { const f = String(ref).replace(/^\w+~/, '').toUpperCase(); return LABEL[f] ? LABEL[f] + '(' + f + ')' : f; };
  const tko = t => (TABLE_KO[t] ? `${t}(${TABLE_KO[t]})` : t);
  const flatSql = sql => String(sql).replace(/\s+/g, ' ').trim();
  const showVal = v => (Array.isArray(v) ? '[' + v.map(x => "'" + x + "'").join(', ') + ']' : typeof v === 'number' ? String(v) : "'" + v + "'");
  const ann = (tok, env) => { const t = String(tok).trim(); if (t[0] !== '@') return t; const b = env.bindings[t.slice(1).toUpperCase()]; return b === undefined ? t : `${t}(이 문제에서는 ${showVal(b)})`; };
  const firstVal = (table, field) => { const r = (DB()[table] || [])[0]; return r ? r[field] : undefined; };
  const noTail = s => s.replace(/\s*행만.*$/, '');
  const ifText = s => s.replace(/같은$/, '같으면').replace(/다른$/, '다르면').replace(/큰$/, '크면').replace(/작은$/, '작으면').replace(/이상인$/, '이상이면').replace(/이하인$/, '이하이면').replace(/없는$/, '없으면').replace(/있는$/, '있으면').replace(/아닌$/, '아니면').replace(/인$/, '이면');

  function splitTop(text, word) {
    const out = []; let depth = 0, q = '', cur = '', between = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { cur += ch; if (ch === q) q = ''; continue; }
      if (ch === "'" || ch === '`') { q = ch; cur += ch; continue; }
      if (ch === '(') depth++; else if (ch === ')') depth--;
      if (depth === 0 && /\s/.test(ch)) {
        const m = text.slice(i).match(new RegExp('^\\s+' + word + '\\s+', 'i'));
        if (m) {
          if (word.toUpperCase() === 'AND' && /\bBETWEEN\b/i.test(cur) && !between) { between = true; cur += m[0]; i += m[0].length - 1; continue; }
          out.push(cur.trim()); cur = ''; between = false; i += m[0].length - 1; continue;
        }
      }
      cur += ch;
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }
  function splitComma(text) {
    const out = []; let depth = 0, q = '', cur = '';
    for (const ch of text) {
      if (q) { cur += ch; if (ch === q) q = ''; continue; }
      if (ch === "'" || ch === '`') { q = ch; cur += ch; continue; }
      if (ch === '(') depth++; else if (ch === ')') depth--;
      if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = ''; } else cur += ch;
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }
  const isWrapped = p => {
    if (p[0] !== '(' || p[p.length - 1] !== ')') return false;
    let d = 0, q = '';
    for (let i = 0; i < p.length; i++) { const ch = p[i]; if (q) { if (ch === q) q = ''; continue; } if (ch === "'" || ch === '`') { q = ch; continue; } if (ch === '(') d++; else if (ch === ')') { d--; if (d === 0 && i < p.length - 1) return false; } }
    return d === 0;
  };
  const parenBody = (text, open) => {
    let d = 0, q = '';
    for (let i = open; i < text.length; i++) { const ch = text[i]; if (q) { if (ch === q) q = ''; continue; } if (ch === "'" || ch === '`') { q = ch; continue; } if (ch === '(') d++; else if (ch === ')') { d--; if (d === 0) return { body: text.slice(open + 1, i), end: i }; } }
    return null;
  };

  /* 서브쿼리 본문을 { 테이블, 바깥과 연결하는 키, 나머지 조건 설명, 선택 열 }로 분해 */
  function parseSub(inner, env) {
    const h = flatSql(inner).match(/^SELECT\s+(?:SINGLE\s+|DISTINCT\s+)?(.*?)\s+FROM\s+(\w+)(?:\s+AS\s+(\w+))?(?:\s+WHERE\s+(.*))?$/i);
    if (!h) return null;
    const t = h[2].toUpperCase(), al = (h[3] || h[2]).toUpperCase(), outer = new Set(Object.keys(env.alias));
    const env2 = { ...env, table: t, alias: { ...env.alias, [al]: t } }, corr = [], others = [];
    splitTop(h[4] || '', 'AND').forEach(pt => {
      const mm = pt.match(/^(\w+)~(\w+)\s*=\s*(\w+)~(\w+)$/);
      if (mm && outer.has(mm[1].toUpperCase()) !== outer.has(mm[3].toUpperCase())) corr.push((outer.has(mm[1].toUpperCase()) ? mm[2] : mm[4]).toUpperCase());
      else if (pt) others.push(noTail(describePred(pt, env2).v));
    });
    return { t, corr, others, sel: h[1].trim() };
  }
  const subWhere = s => [s.corr.length ? `키 ${s.corr.join(', ')}가 바깥 행과 같은` : '', ...s.others].filter(Boolean).join(', ');

  function describePred(raw, env) {
    let p = raw.trim();
    while (isWrapped(p) && !/^\(\s*SELECT\b/i.test(p)) p = p.slice(1, -1).trim();
    const ors = splitTop(p, 'OR');
    if (ors.length > 1) return { v: '다음 중 하나라도 만족하는 행: ' + ors.map(o => noTail(describePred(o, env).v)).join(' 또는 ') };
    const ands = splitTop(p, 'AND');
    if (ands.length > 1) return { v: ands.map(o => noTail(describePred(o, env).v)).join(' 그리고 ') + ' 행만' };
    const ID = '((?:\\w+~)?[A-Z][A-Z0-9_]*)', tableOf = ref => { const m = String(ref).match(/^(\w+)~/); return m ? (env.alias[m[1].toUpperCase()] || env.table) : env.table; };
    const fieldOf = ref => String(ref).replace(/^\w+~/, '').toUpperCase();
    let m;
    if ((m = p.match(/^(NOT\s+)?EXISTS\s*\(/i))) {
      const pb = parenBody(p, p.indexOf('(', m[0].length - 1)), s = pb && parseSub(pb.body, env);
      return { v: s ? `${tko(s.t)}에서 [${subWhere(s)}] 행이 ${m[1] ? '하나도 없는' : '하나라도 있는'} 행만` : `서브쿼리 결과가 ${m[1] ? '없는' : '있는'} 행만`, why: '서브쿼리 안에서 바깥 테이블의 키로 연결해야 “이 행에 대해” 존재 여부를 따질 수 있습니다.' };
    }
    if ((m = p.match(new RegExp('^' + ID + '\\s+(NOT\\s+)?IN\\s*\\(\\s*SELECT\\b', 'i')))) {
      const pb = parenBody(p, p.indexOf('(')), s = pb && parseSub(pb.body, env);
      return { v: s ? `${colKo(m[1])} 값이 [${tko(s.t)}에서 ${subWhere(s) || '모든'} 행의 ${colKo(s.sel)}] 목록에 ${m[2] ? '없는' : '있는'} 행만` : `${colKo(m[1])} 값이 서브쿼리 결과 목록에 ${m[2] ? '없는' : '있는'} 행만` };
    }
    if ((m = p.match(new RegExp('^' + ID + '\\s*(=|<>|<=|>=|<|>)\\s*\\(\\s*SELECT\\b', 'i')))) {
      const pb = parenBody(p, p.indexOf('(')), fm = pb && flatSql(pb.body).match(/^SELECT\s+(AVG|SUM|MIN|MAX|COUNT)\s*\(\s*(.+?)\s*\)\s+FROM\s+(\w+)/i);
      return { v: fm ? `${colKo(m[1])} 값이 ${tko(fm[3].toUpperCase())} 전체의 ${({ AVG: '평균', SUM: '합계', MIN: '최솟값', MAX: '최댓값', COUNT: '건수' })[fm[1].toUpperCase()]}(${colKo(fm[2])})${OP_TAIL[m[2]]} 행만` : `${colKo(m[1])} 값이 서브쿼리 결과${OP_TAIL[m[2]]} 행만`, why: '기준값(평균 등)을 SQL 안에서 직접 계산하려고 서브쿼리를 씁니다.' };
    }
    if ((m = p.match(new RegExp('^' + ID + '\\s+IN\\s+@([\\w-]+)$', 'i')))) {
      const v = env.bindings[m[2].toUpperCase()];
      return { v: `${colKo(m[1])} 값이 선택 범위 @${m[2]} 안에 있는 행만${v !== undefined ? ' (이 문제의 가상 범위: ' + showVal(v) + ')' : ''}`, why: '화면에서 사용자가 고른 범위만 읽기 위해서입니다. 범위가 비어 있으면 제한 없이 전체가 조회됩니다.' };
    }
    if ((m = p.match(new RegExp('^' + ID + '\\s*(=|<>|<=|>=|<|>)\\s*@([\\w-]+)$', 'i')))) {
      const name = m[3].toUpperCase(), bound = env.bindings[name], first = firstVal(tableOf(m[1]), fieldOf(m[1]));
      let why = `프로그램 변수 @${m[3]}에 담긴 값을 기준으로 행을 고르기 위해서입니다.`;
      if (m[2] === '=' && bound !== undefined && first !== undefined && String(first) !== String(bound)) why += ` 이 조건이 없으면 값과 상관없이 테이블의 첫 행(${colKo(m[1]).split('(')[0]} '${first}')이 읽혀 결과가 달라집니다.`;
      const vt = OP_TAIL[m[2]].replace(/^와/, hasBat(m[3]) ? '과' : '와');
      return { v: `${colKo(m[1])} 값이 변수 @${m[3]}${vt} 행만${bound !== undefined ? ' (이 문제에서는 ' + showVal(bound) + ')' : ''}`, why };
    }
    if ((m = p.match(new RegExp('^' + ID + "\\s*(=|<>|<=|>=|<|>)\\s*('(?:[^']|'')*'|-?\\d+(?:\\.\\d+)?)$", 'i')))) {
      const blank = m[3] === "' '" || m[3] === "''", lit = blank ? '공백(초기값)' : m[3], tail = OP_TAIL[m[2]].replace(/^와/, hasBat(blank ? '값' : m[3].replace(/^'|'$/g, '')) ? '과' : '와');
      return { v: `${colKo(m[1])} 값이 ${lit}${tail} 행만`, why: '원하는 행만 남기기 위한 고정 조건입니다.' };
    }
    if ((m = p.match(new RegExp('^' + ID + '\\s*(=|<>|<=|>=|<|>)\\s*' + ID + '$', 'i')))) return { v: `${colKo(m[1])} 값이 ${colKo(m[3])} 값${OP_TAIL[m[2]].replace(/^와/, '과')} 행만 (같은 행 안에서 두 열을 서로 비교)`, why: '두 항목이 모두 DB 열이라 ABAP 변수가 아닙니다. 그래서 @를 붙이지 않습니다.' };
    if ((m = p.match(new RegExp('^' + ID + '\\s+BETWEEN\\s+(.+?)\\s+AND\\s+(.+)$', 'i')))) return { v: `${colKo(m[1])} 값이 ${ann(m[2], env)} 이상, ${ann(m[3], env)} 이하인 행만 (양 끝 포함)` };
    if ((m = p.match(new RegExp('^' + ID + '\\s+(NOT\\s+)?LIKE\\s+(.+)$', 'i')))) return { v: `${colKo(m[1])} 값이 ${ann(m[3], env)} 패턴${m[2] ? '이 아닌' : '과 일치하는'} 행만 (%는 임의 문자열, _는 한 글자)` };
    if ((m = p.match(new RegExp('^' + ID + '\\s+IS\\s+(NOT\\s+)?(NULL|INITIAL)$', 'i')))) {
      const isNull = m[3].toUpperCase() === 'NULL';
      const who = /~/.test(m[1]) ? `${tko(tableOf(m[1]))}의 ` : '';
      return { v: isNull ? (m[2] ? `${who}${colKo(m[1])} 값이 NULL이 아닌 행만` : `${who}${colKo(m[1])} 값이 NULL인 행만 (LEFT OUTER JOIN에서 오른쪽 짝을 못 찾은 행)`) : `${colKo(m[1])} 값이 ${m[2] ? '비어 있지 않은' : '비어 있는(초기값)'} 행만` };
    }
    if ((m = p.match(new RegExp('^' + ID + '\\s+(NOT\\s+)?IN\\s*\\((.+)\\)$', 'i')))) return { v: `${colKo(m[1])} 값이 ${m[3].trim()} 중 하나${m[2] ? '가 아닌' : '인'} 행만` };
    if ((m = p.match(/^(COUNT|SUM|AVG|MIN|MAX)\s*\(\s*(\*|[\w~]+)\s*\)\s*(=|<>|<=|>=|<|>)\s*(@[\w-]+|-?\d+)$/i))) {
      const fn = m[1].toUpperCase();
      return { v: `그룹의 ${fn === 'COUNT' ? '건수' : fn + ' 값'}가 ${ann(m[4], env)}${OP_TAIL[m[3]]} 그룹만`.replace('건수가', '건수가').replace('값가', '값이').replace(/^그룹의 건수가/, '그룹의 건수가'), why: '그룹으로 묶은 뒤의 집계 결과를 기준으로 거르므로 WHERE가 아니라 HAVING에 씁니다.' };
    }
    return { v: '조건: ' + p };
  }

  function describeItem(item, env) {
    let m;
    if (item === '*') return '모든 열';
    if ((m = item.match(/^(COUNT|SUM|AVG|MIN|MAX)\s*\(\s*(DISTINCT\s+)?(.+?)\s*\)(?:\s+AS\s+(\w+))?$/i))) {
      const fn = m[1].toUpperCase(), tgt = m[3] === '*' ? '전체 행' : colKo(m[3]);
      return `${({ COUNT: '건수', SUM: '합계', AVG: '평균', MIN: '최솟값', MAX: '최댓값' })[fn]}(${tgt}${m[2] ? ', 중복 제외' : ''})${m[4] ? ' → 열 이름 ' + m[4] : ''}`;
    }
    if ((m = item.match(/^CASE\s+WHEN\s+(.+?)\s+THEN\s+(.+?)\s+ELSE\s+(.+?)\s+END(?:\s+AS\s+(\w+))?$/i))) {
      const c = noTail(describePred(m[1], env).v), say = x => (/^'.*'$/.test(x.trim()) ? x.trim() : x.trim());
      return `계산 열${m[4] ? ' ' + m[4] : ''}: ${ifText(c)} ${say(m[2])}, 아니면 ${say(m[3])}`;
    }
    if (/^CASE\b/i.test(item)) { const a = item.match(/\bEND(?:\s+AS\s+(\w+))?$/i); return `조건에 따라 값을 고르는 계산 열${a && a[1] ? ' ' + a[1] : ''}`; }
    if ((m = item.match(/^(.+?)\s+AS\s+(\w+)$/i))) return /[+\-*/]/.test(m[1]) ? `계산식 ${m[1]} → 열 이름 ${m[2]}` : `${colKo(m[1])} → 열 이름 ${m[2]}`;
    return colKo(item);
  }

  function describeInto(body, single, aggOnly, classic) {
    const b = flatSql(body);
    const inline = b.match(/@DATA\(\s*(\w+)\s*\)/i), plain = b.match(/@(\w+)\s*$/);
    if (/^CORRESPONDING FIELDS OF TABLE/i.test(b)) return { v: `내부 테이블 @${(plain || [, '?'])[1]}에 받기 — 열 이름이 같은 필드끼리 맞춰 채움`, why: '내부 테이블은 프로그램에 이미 선언돼 있어야 합니다.' };
    if (/^APPENDING/i.test(b)) return { v: `내부 테이블 @${(plain || [, '?'])[1]}의 기존 내용 뒤에 이어 붙이기` };
    if (classic && inline) return { v: `${/^TABLE/i.test(b) ? '내부 테이블' : single ? '한 건을 구조' : aggOnly ? '집계 결과 한 줄을 변수/구조' : '한 행을 구조'} ${inline[1]}에 받기 (프로그램에 미리 선언된 변수라고 가정)` };
    if (/^TABLE/i.test(b)) return inline ? { v: `내부 테이블 ${inline[1]}에 받기 — @DATA(${inline[1]})로 즉석 선언`, why: '미리 DATA 선언을 하지 않아도 SELECT 결과 구조에 맞는 테이블이 만들어집니다.' } : { v: `내부 테이블 @${(plain || [, '?'])[1]}에 받기`, why: '여러 행을 한 번에 담는 곳이라 INTO TABLE을 씁니다.' };
    if (inline) return { v: `${single ? '한 건' : aggOnly ? '집계 결과 한 줄' : '한 행'}을 구조/변수 ${inline[1]}에 받기 — @DATA(${inline[1]})로 즉석 선언`, why: single ? 'SELECT SINGLE은 결과가 한 건이라 내부 테이블(TABLE)이 아니라 구조에 바로 받습니다.' : '' };
    return { v: `변수 @${(plain || [, '?'])[1]}에 받기` };
  }

  function describeSql(sql, env) {
    let flat = flatSql(sql);
    const ff = flat.match(/^SELECT\s+(SINGLE\s+|DISTINCT\s+)?FROM\s+(\w+(?:\s+AS\s+\w+)?)\s+FIELDS\s+(.*?)(?=\s+(?:WHERE|GROUP|HAVING|ORDER|INTO|UP)\b|$)(.*)$/i);
    if (ff) flat = `SELECT ${ff[1] || ''}${ff[3]} FROM ${ff[2]}${ff[4]}`;
    const list = [], notes = [];
    const head = flat.match(/^SELECT\s+(SINGLE\s+|DISTINCT\s+)?(.*?)\s+FROM\s+(\w+)(?:\s+AS\s+(\w+))?/i);
    if (!head) return null;
    const mod = (head[1] || '').trim().toUpperCase(), single = mod === 'SINGLE';
    env.alias = { [(head[4] || head[3]).toUpperCase()]: head[3].toUpperCase() }; env.table = head[3].toUpperCase();
    const joinRe = /\b(INNER|LEFT\s+OUTER|LEFT)?\s*JOIN\s+(\w+)(?:\s+AS\s+(\w+))?\s+ON\s+(.*?)(?=\bINNER\b|\bLEFT\b|\bJOIN\b|\bWHERE\b|\bGROUP\b|\bORDER\b|\bINTO\b|\bHAVING\b|\bUP\b|$)/gi;
    const joins = []; let jm;
    while ((jm = joinRe.exec(flat))) { env.alias[(jm[3] || jm[2]).toUpperCase()] = jm[2].toUpperCase(); joins.push({ type: /LEFT/i.test(jm[1] || '') ? 'LEFT OUTER JOIN' : 'INNER JOIN', table: jm[2].toUpperCase(), on: jm[4].trim() }); }
    let target = `${tko(head[3].toUpperCase())} 테이블${single ? '에서 한 건만 읽기 (SELECT SINGLE)' : mod === 'DISTINCT' ? '에서 중복 없이 읽기 (DISTINCT)' : '에서 읽기'}`;
    if (joins.length) target += '. ' + joins.map(j => {
      const keys = [...new Set([...j.on.matchAll(/\w+~(\w+)\s*=\s*\w+~(\w+)/g)].map(x => x[1].toUpperCase()))];
      return `${tko(j.table)}를 ${j.type === 'INNER JOIN' ? '짝이 있는 행끼리만(INNER JOIN)' : '왼쪽 행을 모두 남기고(LEFT OUTER JOIN)'} ${keys.length ? '키 열(' + keys.join(', ') + ')이 같은 행끼리' : '조건이 맞는 행끼리'} 연결`;
    }).join(', ');
    list.push({ k: '조회 대상', v: target });
    const items = splitComma(head[2]);
    list.push({ k: '가져올 열', v: items.map(i => describeItem(i, env)).join(' / ') });
    const bodies = {}; CLAUSES.forEach(([name, re]) => { const m = flat.match(re); if (m && m[2].trim()) bodies[name] = m[2].trim(); });
    const aggOnly = items.some(i => /^(COUNT|SUM|AVG|MIN|MAX)\s*\(/i.test(i)) && !bodies['GROUP BY'];
    if (bodies.WHERE) {
      const parts = splitTop(bodies.WHERE, 'AND');
      parts.forEach(pt => { const d = describePred(pt, env); list.push({ k: '조건', v: d.v, why: d.why }); });
      if (single && parts.length) { const last = list[list.length - 1]; last.why = (last.why ? last.why + ' ' : '') + 'SELECT SINGLE은 “키로 딱 한 행”을 읽는 문장이라, 어느 행인지 정하는 조건이 꼭 필요합니다.'; }
    }
    if (bodies['GROUP BY']) list.push({ k: '묶기', v: `${splitComma(bodies['GROUP BY']).map(colKo).join(', ')} 값이 같은 행을 한 줄로 묶어 집계`, why: '묶지 않은 열은 집계 함수 없이 SELECT 목록에 쓸 수 없고, 쓰려면 모두 GROUP BY에 있어야 합니다.' });
    if (bodies.HAVING) splitTop(bodies.HAVING, 'AND').forEach(pt => { const d = describePred(pt, env); list.push({ k: '그룹 조건', v: d.v, why: d.why }); });
    if (bodies['ORDER BY']) { const ob = bodies['ORDER BY']; list.push({ k: '정렬', v: /^PRIMARY KEY$/i.test(ob) ? '테이블의 기본 키 순서로 정렬' : splitComma(ob).map(x => { const mm = x.match(/^(.+?)(?:\s+(ASCENDING|ASC|DESCENDING|DESC))?$/i); return `${colKo(mm[1])} ${/^DESC/i.test(mm[2] || '') ? '내림차순(큰 값부터)' : '오름차순(작은 값부터)'}`; }).join(', ') + ' 정렬' }); }
    const up = flat.match(/\bUP\s+TO\s+(\d+)\s+ROWS\b/i); if (up) list.push({ k: '건수 제한', v: `앞에서 ${up[1]}건까지만 읽기` });
    if (bodies.INTO) { const d = describeInto(bodies.INTO, single, aggOnly, env.classic); list.push({ k: '결과 받기', v: d.v, why: d.why }); }
    const pre = flat.replace(/\bINTO\b[\s\S]*?(?=\bUP\s+TO\b|$)/i, ' ');
    [...new Set((pre.match(/@([A-Za-z_][\w-]*)/g) || []).map(x => x.slice(1)).filter(x => !/^DATA\b/i.test(x)))].forEach(n => {
      const bound = env.bindings[n.toUpperCase()], decl = declOf(env.c.project.source, n.replace(/-.*/, ''));
      const kind = decl ? '프로젝트 코드: ' + decl : /^P_/i.test(n) ? '보통 선택 화면에서 사용자가 입력하는 값(PARAMETERS)' : /^S_/i.test(n) ? '보통 선택 화면에서 사용자가 고르는 범위(SELECT-OPTIONS)' : 'ABAP 프로그램의 변수';
      notes.push(`@${n} — ${kind}${bound !== undefined ? ` · 가상 실행 값: ${showVal(bound)}` : ''}`);
    });
    return { list, notes };
  }
  const declOf = (source, name) => {
    const m = String(source || '').match(new RegExp('^\\s*(?:PARAMETERS|SELECT-OPTIONS|DATA|CONSTANTS|STATICS)\\b[^\\n]*\\b' + rxEsc(name) + '\\b[^\\n]*$', 'im'));
    return m ? m[0].trim().replace(/\s+/g, ' ') : '';
  };
  function sourcePurposes(source) {
    const raw = String(source || '').split(/\r?\n/), stripped = strip(source), out = [], re = /\bSELECT\b(?!-)[\s\S]*?\./gi; let m;
    while ((m = re.exec(stripped))) {
      const parts = [];
      for (let i = stripped.slice(0, m.index).split('\n').length - 2; i >= 0; i--) {
        const t = (raw[i] || '').trim();
        if (!t) { if (parts.length) break; continue; }
        if (/^["*]/.test(t)) { parts.unshift(t.replace(/^["*]+\s*/, '')); continue; }
        break;
      }
      out.push(parts.join(' ').trim());
    }
    return out;
  }
  /* 프로젝트 코드의 @변수에 가상 값을 정해 줌: 첫 행과 겹치지 않게 골라 WHERE를 빼면 결과가 달라지도록 함 */
  function bindSource(sql, c) {
    const flat = flatSql(sql), alias = {};
    const fm = flat.match(/\bFROM\s+(\w+)(?:\s+AS\s+(\w+))?/i); if (fm) alias[(fm[2] || fm[1]).toUpperCase()] = fm[1].toUpperCase();
    const jr = /\bJOIN\s+(\w+)(?:\s+AS\s+(\w+))?/gi; let jm; while ((jm = jr.exec(flat))) alias[(jm[2] || jm[1]).toUpperCase()] = jm[1].toUpperCase();
    const base = fm ? fm[1].toUpperCase() : c.table, re = /(?:(\w+)~)?([A-Z][A-Z0-9_]*)\s*(=|<>|<=|>=|<|>|IN)\s*@([A-Za-z_][\w-]*)/gi, preds = []; let m;
    while ((m = re.exec(flat))) preds.push({ t: m[1] ? (alias[m[1].toUpperCase()] || base) : base, f: m[2].toUpperCase(), name: m[4].toUpperCase(), op: m[3].toUpperCase() });
    /* 같은 테이블의 변수는 '한 행'에서 값을 뽑아 서로 맞게 하고, 첫 행이 아닌 행부터 시도해 조건을 빼면 결과가 달라지게 한다.
       실제로 결과가 나오는 후보를 고른다. */
    const make = rowOf => {
      const b = {};
      preds.forEach(q => {
        if (q.name in b) return;
        const rows = DB()[q.t] || []; if (!rows.length || !(q.f in rows[0])) return;
        const row = rowOf(q.t, rows), v = row[q.f];
        let val = v;
        if (kindOf(q.t, q.f) === 'num' && typeof v === 'number') val = q.op === '>' ? v - 1 : q.op === '<' ? v + 1 : v;
        b[q.name] = q.op === 'IN' || /^S_/i.test(q.name) ? [val] : val;
      });
      return b;
    };
    const baseRows = DB()[base] || [], n = Math.max(1, baseRows.length), start = n > 1 ? 1 + c.r.int(n - 1) : 0;
    let fallback = null;
    for (let k = 0; k < n; k++) {
      const idx = (start + k) % n, b = make((t, rows) => (t === base ? rows[idx] || rows[0] : rows[(idx + 1) % rows.length]));
      if (!fallback) fallback = b;
      if (!window.openSqlRunner || !Object.keys(b).length) return b;
      const res = window.openSqlRunner.run(sql.replace(/\.\s*$/, '') + '.', { data: DB(), project: c.project, bindings: b });
      if (res.ok && res.rows.length) return b;
    }
    return fallback || {};
  }

  function sourceProblem(c, mode, index, variant) {
    const raw = sourceQueries(c.project.source)[index];
    if (!raw) return build(c.project, c.seed, 'projection');
    const sql = stmtText(raw), [topic, level] = sqlInfo(sql), pieces = pieceList(sql);
    const table = (sql.match(/\bFROM\s+([A-Z][A-Z0-9_]*)/i) || [])[1] || c.table;
    const list = (sql.match(/^\s*SELECT\s+(?:SINGLE\s+|DISTINCT\s+)?([\s\S]*?)\s+FROM\b/i) || [, '*'])[1];
    const cols = list.split(',').map(x => x.trim()).filter(Boolean);
    const purpose = sourcePurposes(c.project.source)[index] || '', bindings = bindSource(sql, c);
    const answer = sql + '.', checks = [K.sel, ...pieces.map(p => /^INTO\s/i.test(p) ? K.has(p, p, p.replace(/@DATA\(\s*(\w+)\s*\)/i, '@$1')) : K.has(p, p))];
    let d, spec;
    if (mode === 'blank') {
      const hide = hideable(sql); const name = c.r.pick(hide.length ? hide : ['WHERE']);
      const re = CLAUSES.find(x => x[0] === name)[1];
      const blanked = sql.replace(re, (m, a, b) => a + '____' + (b.match(/\s*$/) || [''])[0]) + '.';
      d = { topic, level, kind: '빈칸 채우기' };
      const ROLE = { 'WHERE': '어떤 행을 읽을지 정하는 조건 (변수·선택 범위와 열을 연결)', 'GROUP BY': '같은 값끼리 묶어 집계할 기준 열', 'HAVING': '묶은 뒤 집계 결과로 그룹을 거르는 조건', 'ORDER BY': '결과를 어떤 열 기준으로 정렬할지', 'INTO': '조회 결과를 받을 곳(내부 테이블 또는 구조/변수)과 그 형태' };
      spec = { story: sourceStory(c, purpose), name: `프로젝트 코드 빈칸 채우기 ${index + 1} (${name})`, table, cols, snippet: blanked, bindings, brief: false,
        reqList: [...(purpose ? [{ k: '목적', v: purpose }] : []), { k: '빈칸', v: `${name} 절 — ${ROLE[name] || '이 절의 내용'}`, why: '위 코드의 나머지 절(SELECT 열, FROM, 다른 조건)과 목적을 단서로 추론해 보세요.' }, { k: '제출 방법', v: '빈칸만이 아니라 SELECT 문 전체를 다시 작성해서 제출합니다.' }], req: (purpose ? `이 SELECT의 목적: “${esc(purpose)}”. ` : '') + `${name} 부분이 빈칸(____)입니다. 목적과 나머지 절을 단서로 빈칸을 복원해 SELECT 전체를 작성하세요.`, answer, checks, h1: '프로젝트 코드의 변수명과 조건을 떠올려 보세요. 빈칸은 ' + name + ' 절입니다.' };
    } else {
      const ty = /\bSINGLE\b/i.test(sql) ? 'SELECT SINGLE 연습' : /\bJOIN\b/i.test(sql) ? '프로젝트 JOIN 연습' : /\bGROUP\s+BY\b/i.test(sql) ? '프로젝트 그룹 집계 연습' : /\bORDER\s+BY\b/i.test(sql) ? '정렬과 행 수 제한 연습' : '프로젝트 조회 패턴 연습';
      d = { topic, level, kind: '프로젝트 코드' };
      spec = { story: sourceStory(c, purpose), name: ty + ' ' + (index + 1) + (purpose ? ' · ' + purpose : ''), table, cols, bindings, purpose, req: (purpose ? `“${esc(purpose)}” — ` : `프로젝트 코드의 조회 패턴 ${index + 1}: `) + '아래 “이 문제에서 해야 할 일”을 모두 만족하는 SELECT 문 한 개를 작성하세요.', answer, checks, h1: '프로젝트 전체 코드에서 이 SELECT 패턴의 목적을 먼저 확인하세요.', h2: 'SELECT, FROM, WHERE·JOIN·GROUP BY 등의 절을 코드의 순서대로 작성하세요.' };
    }
    return finalize(c, spec, d, variant);
  }

  /* ================= 내장 프로젝트 5종 + 비즈니스 케이스 =================
   * 표준 테이블(SCARR/SPFLI/SFLIGHT/SBOOK)만 쓰는 가상 업무 프로그램이다. 사용자가 등록하지 않아도 항상 출제된다.
   * 네이밍은 기본 프로젝트(ZABAP_F05_ZMM001)를 따른다:
   *   프로그램 ZABAP_F##_Z모듈### · 선택 화면 P_(파라미터)/S_(선택 범위) · 전역 결과 GT_/GS_/GV_ · 별칭 UPPER_SNAKE · 테이블 별칭 한 글자
   * 기초 수준은 위 소스의 SELECT와 공통 유형(조회·정렬·선언)으로 출제하고, 중급·고급은 아래 비즈니스 케이스(BIZ_CASES)로 넓힌다.
   * 케이스 추가: BIZ_CASES[bizKey]에 { id, level, topic, tag, title, sit, why, sql, bind?, newOnly? } 한 개를 더하면 된다.
   *   sit/why 안의 {변수명}은 그 문제의 가상 값으로 바뀐다. sql은 새 문법으로 쓰며 클래식 모드에서는 자동 변환된다.
   */
  const BUILTINS = [
    {
      id: 'builtin-sd101', name: 'ZABAP_F10_ZSD101', description: '운항 현황 조회 · 수익관리팀 (SFLIGHT, SCARR)', builtin: true, bizKey: 'sd101', persona: { dept: '수익관리팀', who: '김서연 대리' },
      tables: ['SFLIGHT', 'SCARR'], primaryTable: 'SFLIGHT', fields: ['CARRID', 'CONNID', 'FLDATE', 'PRICE', 'CURRENCY', 'PLANETYPE', 'SEATSMAX', 'SEATSOCC'], resultVar: 'GT_FLIGHT', conditionVars: ['S_CARRID', 'S_CONNID', 'S_FLDATE'],
      source: `REPORT ZABAP_F10_ZSD101.

PARAMETERS     p_carr   TYPE s_carr_id.
SELECT-OPTIONS s_carrid FOR sflight-carrid.
SELECT-OPTIONS s_connid FOR sflight-connid.
SELECT-OPTIONS s_fldate FOR sflight-fldate.
DATA gt_flight TYPE STANDARD TABLE OF sflight.
DATA gv_count  TYPE i.

"운항 일정 목록: 선택 범위로 읽고 날짜순으로 정렬합니다.
SELECT CARRID, CONNID, FLDATE, PRICE, CURRENCY, PLANETYPE, SEATSMAX, SEATSOCC
  FROM SFLIGHT
  WHERE CARRID IN @S_CARRID AND CONNID IN @S_CONNID AND FLDATE IN @S_FLDATE
  ORDER BY CARRID, CONNID, FLDATE
  INTO CORRESPONDING FIELDS OF TABLE @GT_FLIGHT
  UP TO 200 ROWS.

"입력한 항공사의 기본 정보 한 건
SELECT SINGLE CARRID, CARRNAME, CURRCODE
  FROM SCARR
  WHERE CARRID = @P_CARR
  INTO @DATA(GS_CARRIER).

"좌석이 남아 있는 운항 일정만
SELECT CARRID, CONNID, FLDATE, SEATSMAX, SEATSOCC
  FROM SFLIGHT
  WHERE CARRID IN @S_CARRID AND SEATSOCC < SEATSMAX
  ORDER BY CARRID, CONNID, FLDATE
  INTO TABLE @DATA(GT_OPEN).

"조회 조건에 맞는 운항 일정 건수
SELECT COUNT( * )
  FROM SFLIGHT
  WHERE CARRID IN @S_CARRID AND FLDATE IN @S_FLDATE
  INTO @GV_COUNT.
`
    },
    {
      id: 'builtin-sd102', name: 'ZABAP_F11_ZSD102', description: '예약 관리 · 고객서비스팀 (SBOOK, SFLIGHT)', builtin: true, bizKey: 'sd102', persona: { dept: '고객서비스팀', who: '이도윤 사원' },
      tables: ['SBOOK', 'SFLIGHT'], primaryTable: 'SBOOK', fields: ['CARRID', 'CONNID', 'FLDATE', 'BOOKID', 'CUSTOMID', 'CLASS', 'FORCURAM', 'FORCURKEY', 'CANCELLED', 'ORDER_DATE', 'PASSNAME'], resultVar: 'GT_BOOK', conditionVars: ['S_CARRID', 'S_FLDATE', 'P_CUSTOMID'],
      source: `REPORT ZABAP_F11_ZSD102.

PARAMETERS     p_customid TYPE s_customer.
PARAMETERS     p_carr     TYPE s_carr_id.
PARAMETERS     p_conn     TYPE s_conn_id.
PARAMETERS     p_fldate   TYPE s_date.
PARAMETERS     p_bookid   TYPE s_book_id.
SELECT-OPTIONS s_carrid FOR sbook-carrid.
SELECT-OPTIONS s_fldate FOR sbook-fldate.
DATA gt_book  TYPE STANDARD TABLE OF sbook.
DATA gv_count TYPE i.

"고객 번호로 예약 목록 조회 (최근 예약 먼저)
SELECT BOOKID, CARRID, CONNID, FLDATE, CLASS, FORCURAM, FORCURKEY, ORDER_DATE
  FROM SBOOK
  WHERE CUSTOMID = @P_CUSTOMID
  ORDER BY ORDER_DATE DESCENDING, BOOKID
  INTO CORRESPONDING FIELDS OF TABLE @GT_BOOK
  UP TO 50 ROWS.

"취소된 예약만 조회
SELECT BOOKID, CARRID, CONNID, FLDATE, PASSNAME, FORCURAM
  FROM SBOOK
  WHERE CARRID IN @S_CARRID AND CANCELLED = 'X'
  ORDER BY CARRID, FLDATE, BOOKID
  INTO TABLE @DATA(GT_CANCEL).

"예약 키로 예약 한 건 조회
SELECT SINGLE BOOKID, PASSNAME, CLASS, FORCURAM, FORCURKEY
  FROM SBOOK
  WHERE CARRID = @P_CARR AND CONNID = @P_CONN AND FLDATE = @P_FLDATE AND BOOKID = @P_BOOKID
  INTO @DATA(GS_BOOK).

"좌석 등급별 유효 예약 건수 확인
SELECT COUNT( * )
  FROM SBOOK
  WHERE CARRID IN @S_CARRID AND CANCELLED = ' '
  INTO @GV_COUNT.
`
    },
    {
      id: 'builtin-fi103', name: 'ZABAP_F12_ZFI103', description: '매출·정산 집계 · 재무팀 (SBOOK, SCARR)', builtin: true, bizKey: 'fi103', persona: { dept: '재무팀', who: '한지우 과장' },
      tables: ['SBOOK', 'SCARR'], primaryTable: 'SBOOK', fields: ['CARRID', 'CONNID', 'BOOKID', 'FORCURAM', 'FORCURKEY', 'LOCCURAM', 'LOCCURKEY', 'INVOICE', 'CANCELLED', 'ORDER_DATE'], resultVar: 'GT_REVENUE', conditionVars: ['S_CARRID', 'S_ORDER_DATE'],
      source: `REPORT ZABAP_F12_ZFI103.

PARAMETERS     p_carr TYPE s_carr_id.
PARAMETERS     p_from TYPE d.
PARAMETERS     p_to   TYPE d.
SELECT-OPTIONS s_carrid     FOR sbook-carrid.
SELECT-OPTIONS s_order_date FOR sbook-order_date.
DATA gt_revenue  TYPE STANDARD TABLE OF sbook.
DATA gv_unbilled TYPE i.
DATA gv_total    TYPE p LENGTH 15 DECIMALS 2.

"정산 대상 예약: 취소되지 않은 예약을 항공사·예약일 순으로 조회합니다.
SELECT CARRID, BOOKID, FORCURAM, FORCURKEY, ORDER_DATE
  FROM SBOOK
  WHERE CARRID IN @S_CARRID AND ORDER_DATE IN @S_ORDER_DATE AND CANCELLED = ' '
  ORDER BY CARRID, ORDER_DATE
  INTO CORRESPONDING FIELDS OF TABLE @GT_REVENUE.

"정산 항공사 기본 정보 한 건
SELECT SINGLE CARRID, CARRNAME, CURRCODE
  FROM SCARR
  WHERE CARRID = @P_CARR
  INTO @DATA(GS_CARRIER).

"청구서가 아직 발행되지 않은 유효 예약 건수
SELECT COUNT( * )
  FROM SBOOK
  WHERE CARRID IN @S_CARRID AND INVOICE = ' ' AND CANCELLED = ' '
  INTO @GV_UNBILLED.

"유효 예약의 외화 금액 합계
SELECT SUM( FORCURAM )
  FROM SBOOK
  WHERE CARRID IN @S_CARRID AND CANCELLED = ' '
  INTO @GV_TOTAL.
`
    },
    {
      id: 'builtin-pp104', name: 'ZABAP_F13_ZPP104', description: '노선 분석 · 노선기획팀 (SPFLI, SFLIGHT, SCARR)', builtin: true, bizKey: 'pp104', persona: { dept: '노선기획팀', who: '최유나 대리' },
      tables: ['SPFLI', 'SFLIGHT', 'SCARR'], primaryTable: 'SPFLI', fields: ['CARRID', 'CONNID', 'CITYFROM', 'CITYTO', 'COUNTRYFR', 'COUNTRYTO', 'DISTANCE', 'DISTID', 'FLTIME'], resultVar: 'GT_ROUTE', conditionVars: ['S_CARRID', 'P_CITYFROM'],
      source: `REPORT ZABAP_F13_ZPP104.

PARAMETERS     p_cityfrom TYPE s_from_cit.
PARAMETERS     p_carr     TYPE s_carr_id.
PARAMETERS     p_conn     TYPE s_conn_id.
SELECT-OPTIONS s_carrid FOR spfli-carrid.
DATA gt_route TYPE STANDARD TABLE OF spfli.
DATA gv_dist  TYPE i.

"출발 도시 기준 노선 목록 (먼 노선부터)
SELECT CARRID, CONNID, CITYFROM, CITYTO, DISTANCE, DISTID
  FROM SPFLI
  WHERE CITYFROM = @P_CITYFROM
  ORDER BY DISTANCE DESCENDING
  INTO CORRESPONDING FIELDS OF TABLE @GT_ROUTE.

"노선 키로 한 건 조회
SELECT SINGLE CARRID, CONNID, CITYFROM, CITYTO, FLTIME
  FROM SPFLI
  WHERE CARRID = @P_CARR AND CONNID = @P_CONN
  INTO @DATA(GS_ROUTE).

"전세기 노선만
SELECT CARRID, CONNID, CITYFROM, CITYTO
  FROM SPFLI
  WHERE FLTYPE = 'X'
  ORDER BY CARRID, CONNID
  INTO TABLE @DATA(GT_CHARTER).

"선택한 항공사의 가장 긴 노선 거리
SELECT MAX( DISTANCE )
  FROM SPFLI
  WHERE CARRID IN @S_CARRID
  INTO @GV_DIST.
`
    },
    {
      id: 'builtin-bc105', name: 'ZABAP_F14_ZBC105', description: '마스터 데이터 점검 배치 · 시스템운영팀 (SCARR, SPFLI, SFLIGHT, SBOOK)', builtin: true, bizKey: 'bc105', persona: { dept: '시스템운영팀', who: '정민재 대리' },
      tables: ['SCARR', 'SPFLI', 'SFLIGHT', 'SBOOK'], primaryTable: 'SCARR', fields: ['CARRID', 'CARRNAME', 'CURRCODE', 'URL'], resultVar: 'GT_CARRIER', conditionVars: ['S_CARRID'],
      source: `REPORT ZABAP_F14_ZBC105.

PARAMETERS     p_carr   TYPE s_carr_id.
SELECT-OPTIONS s_carrid FOR scarr-carrid.
DATA gt_carrier TYPE STANDARD TABLE OF scarr.
DATA gv_orphan  TYPE i.

"점검 대상 항공사 목록
SELECT CARRID, CARRNAME, CURRCODE, URL
  FROM SCARR
  WHERE CARRID IN @S_CARRID
  ORDER BY CARRID
  INTO CORRESPONDING FIELDS OF TABLE @GT_CARRIER.

"통화 코드 종류 확인
SELECT DISTINCT CURRCODE
  FROM SCARR
  ORDER BY CURRCODE
  INTO TABLE @DATA(GT_CURRENCY).

"항공사별 노선 수
SELECT CARRID, COUNT( * ) AS ROUTE_COUNT
  FROM SPFLI
  GROUP BY CARRID
  ORDER BY CARRID
  INTO TABLE @DATA(GT_ROUTECNT).

"점검 항공사 한 건 확인
SELECT SINGLE CARRID, CARRNAME, URL
  FROM SCARR
  WHERE CARRID = @P_CARR
  INTO @DATA(GS_CARRIER).
`
    }
  ];

  const pickN = (c, t, f, n) => { const v = [...colVals(t, f)]; for (let i = v.length - 1; i > 0; i--) { const j = c.r.int(i + 1); [v[i], v[j]] = [v[j], v[i]]; } return v.slice(0, n).sort(); };
  const medianOf = (rows, key) => { const v = rows.map(r => Number(r[key])).filter(Number.isFinite).sort((a, b) => a - b); return v.length ? v[Math.floor((v.length - 1) / 2)] : 0; };

  const BIZ_CASES = {
    sd101: [
      { id: 'avgprice', level: '중급', topic: T.agg, tag: '운임 분석', title: '항공사별 평균 운임', sit: '운임 정책 회의에서 {S_CARRID}의 항공사별 평균 운임을 비교하려고 해요. 운항 건수가 많아서 엑셀로는 한참 걸려요.', why: '평균은 DB가 가장 빠르게 계산해요. 항공사별로 묶어야 비교표가 만들어져요.',
        bind: (c, x) => ({ S_CARRID: x.pickN('SFLIGHT', 'CARRID', 3) }),
        sql: `SELECT CARRID, AVG( PRICE ) AS AVG_PRICE\n  FROM SFLIGHT\n  WHERE CARRID IN @S_CARRID\n  GROUP BY CARRID\n  ORDER BY CARRID\n  INTO TABLE @DATA(GT_AVGPRICE).` },
      { id: 'tight', level: '중급', topic: T.syn, tag: '좌석 운영', title: '잔여 좌석이 적은 운항 일정 TOP 5', newOnly: true, sit: '{S_CARRID} 항공편 중 아직 좌석이 남아 있지만 거의 다 찬 운항편 5개를 먼저 챙기려고 해요. 남은 좌석 수가 적은 순서로 보고 싶어요.', why: '잔여 좌석이 적은 일정부터 추가 판촉이나 증편을 검토하면 효과가 커요.',
        bind: (c, x) => ({ S_CARRID: x.pickN('SFLIGHT', 'CARRID', 3) }),
        sql: `SELECT CARRID, CONNID, FLDATE, SEATSMAX - SEATSOCC AS SEATS_FREE\n  FROM SFLIGHT\n  WHERE CARRID IN @S_CARRID AND SEATSOCC < SEATSMAX\n  ORDER BY SEATS_FREE ASCENDING, CARRID, CONNID, FLDATE\n  INTO TABLE @DATA(GT_TIGHT)\n  UP TO 5 ROWS.` },
      { id: 'pricerange', level: '중급', topic: T.agg, tag: '운임 분석', title: '통화별 최고·최저 운임', sit: '통화별로 최고·최저 운임을 알아야 환율 영향을 점검할 수 있어요. 대상은 {S_CARRID} 항공편이에요.', why: '통화가 다른 운임을 한 숫자로 섞으면 의미가 없어서, 통화별로 묶어서 봐야 해요.',
        bind: (c, x) => ({ S_CARRID: x.pickN('SFLIGHT', 'CARRID', 4) }),
        sql: `SELECT CURRENCY, MAX( PRICE ) AS MAX_PRICE, MIN( PRICE ) AS MIN_PRICE\n  FROM SFLIGHT\n  WHERE CARRID IN @S_CARRID\n  GROUP BY CURRENCY\n  ORDER BY CURRENCY\n  INTO TABLE @DATA(GT_PRICERANGE).` },
      { id: 'occupancy', level: '고급', topic: T.join, tag: '실적 분석', title: '항공사 이름과 점유 좌석 합계 순위', newOnly: true, sit: '{S_FLDATE} 운항분에서 점유 좌석 합계가 {GV_MIN_OCC} 이상인 항공사만, 이름과 함께 실적이 큰 순서로 보고하려고 해요. 항공사 이름은 마스터 테이블에 있어서 연결이 필요해요.', why: '이름은 항공사 마스터에, 점유 좌석은 운항 일정에 있어서 두 테이블을 연결하고, 집계 결과로 기준 미만을 걸러야 해요.',
        bind: (c, x) => { const b = { S_FLDATE: x.pickN('SFLIGHT', 'FLDATE', 6) }; const rows = x.run('SELECT C~CARRNAME, SUM( F~SEATSOCC ) AS S FROM SCARR AS C INNER JOIN SFLIGHT AS F ON F~CARRID = C~CARRID WHERE F~FLDATE IN @S_FLDATE GROUP BY C~CARRNAME INTO TABLE @T.', b); b.GV_MIN_OCC = medianOf(rows, 'S'); return b; },
        sql: `SELECT C~CARRNAME, COUNT( * ) AS FLIGHT_COUNT, SUM( F~SEATSOCC ) AS TOTAL_OCCUPIED\n  FROM SCARR AS C\n  INNER JOIN SFLIGHT AS F ON F~CARRID = C~CARRID\n  WHERE F~FLDATE IN @S_FLDATE\n  GROUP BY C~CARRNAME\n  HAVING SUM( F~SEATSOCC ) >= @GV_MIN_OCC\n  ORDER BY TOTAL_OCCUPIED DESCENDING\n  INTO TABLE @DATA(GT_OCCUPANCY).` },
      { id: 'fullcarr', level: '고급', topic: T.join, tag: '만석 운항 점검', title: '만석 운항편이 있는 항공사', sit: '한 번이라도 만석이 된 운항편을 가진 항공사를 알고 싶어요. 증편 협의를 시작할 후보예요. 운항 일정을 모두 가져오지 말고 항공사 목록만요.', why: '‘있는지 없는지’만 확인하면 되는 조건은 존재 여부를 따지는 방식이 가장 빠르고 안전해요.',
        sql: `SELECT C~CARRID, C~CARRNAME\n  FROM SCARR AS C\n  WHERE EXISTS ( SELECT F~CARRID\n    FROM SFLIGHT AS F\n    WHERE F~CARRID = C~CARRID AND F~SEATSOCC = F~SEATSMAX )\n  ORDER BY C~CARRID\n  INTO TABLE @DATA(GT_FULLCARR).` },
      { id: 'premium', level: '고급', topic: T.join, tag: '이상치 점검', title: '평균보다 비싼 운항 일정', sit: '{S_CARRID} 항공편 중 전체 평균 운임보다 비싼 운항 일정을 비싼 순서로 점검하려고 해요. 평균은 그때그때 바뀌니까 숫자를 고정하지 말아 주세요.', why: '평균 같은 기준값을 SQL 안에서 계산하면 데이터가 바뀌어도 코드를 고칠 필요가 없어요.',
        bind: (c, x) => ({ S_CARRID: x.pickN('SFLIGHT', 'CARRID', 4) }),
        sql: `SELECT F~CARRID, F~CONNID, F~FLDATE, F~PRICE\n  FROM SFLIGHT AS F\n  WHERE F~CARRID IN @S_CARRID AND F~PRICE > ( SELECT AVG( PRICE ) FROM SFLIGHT )\n  ORDER BY F~PRICE DESCENDING, F~CARRID, F~CONNID, F~FLDATE\n  INTO TABLE @DATA(GT_PREMIUM).` }
    ],
    sd102: [
      { id: 'classcount', level: '중급', topic: T.agg, tag: '예약 현황', title: '좌석 등급별 유효 예약 건수', sit: '{S_CARRID} 예약 현황을 좌석 등급별로 보고 싶어요. 취소된 예약은 빼고 세어야 실제 좌석 판매가 맞아요.', why: '취소된 예약은 좌석을 반환한 것이라 판매 건수에서 제외해야 해요.',
        bind: (c, x) => ({ S_CARRID: x.pickN('SBOOK', 'CARRID', 3) }),
        sql: `SELECT CLASS, COUNT( * ) AS BOOK_COUNT\n  FROM SBOOK\n  WHERE CARRID IN @S_CARRID AND CANCELLED = ' '\n  GROUP BY CLASS\n  ORDER BY CLASS\n  INTO TABLE @DATA(GT_CLASS).` },
      { id: 'recent', level: '중급', topic: T.basic, tag: '고객 응대', title: '고객의 최근 유효 예약 3건', sit: '고객(번호 {P_CUSTOMID})이 ‘최근에 예약한 3건만 알려 달라’고 전화했어요. 취소한 예약은 빼 주세요.', why: '최신순 정렬과 건수 제한을 같이 쓰면 필요한 만큼만 빠르게 읽어요.',
        bind: (c, x) => ({ P_CUSTOMID: x.pickN('SBOOK', 'CUSTOMID', 1)[0] }),
        sql: `SELECT BOOKID, CARRID, CONNID, FLDATE, ORDER_DATE\n  FROM SBOOK\n  WHERE CUSTOMID = @P_CUSTOMID AND CANCELLED = ' '\n  ORDER BY ORDER_DATE DESCENDING, BOOKID\n  INTO TABLE @DATA(GT_RECENT)\n  UP TO 3 ROWS.` },
      { id: 'cancelsum', level: '중급', topic: T.agg, tag: '취소 관리', title: '항공사별 취소 건수', sit: '항공사별 취소 건수를 정리해 달라는 요청이 왔어요. 취소가 있는 항공사만 나오면 돼요.', why: '묶어서 세면 어느 항공사에 취소가 몰리는지 한눈에 볼 수 있어요.',
        sql: `SELECT CARRID, COUNT( * ) AS CANCEL_COUNT\n  FROM SBOOK\n  WHERE CANCELLED = 'X'\n  GROUP BY CARRID\n  ORDER BY CARRID\n  INTO TABLE @DATA(GT_CANCELSUM).` },
      { id: 'itinerary', level: '고급', topic: T.join, tag: '고객 응대', title: '고객 여정표 (예약 + 운항 정보)', sit: '고객(번호 {P_CUSTOMID})의 여정표(예약 번호, 탑승자, 출발 날짜, 운임)를 만들어야 해요. 예약에는 날짜·운임이 없고 운항 정보에만 있어서 연결해야 해요. 취소된 예약은 빼요.', why: '예약과 운항 일정은 항공사·편명·날짜 세 가지가 모두 같아야 같은 항공편이에요. 키를 하나라도 빠뜨리면 다른 날짜의 운임이 붙어요.',
        bind: (c, x) => ({ P_CUSTOMID: x.pickN('SBOOK', 'CUSTOMID', 1)[0] }),
        sql: `SELECT B~BOOKID, B~PASSNAME, F~FLDATE, F~PRICE\n  FROM SBOOK AS B\n  INNER JOIN SFLIGHT AS F ON F~CARRID = B~CARRID AND F~CONNID = B~CONNID AND F~FLDATE = B~FLDATE\n  WHERE B~CUSTOMID = @P_CUSTOMID AND B~CANCELLED = ' '\n  ORDER BY F~FLDATE, B~BOOKID\n  INTO TABLE @DATA(GT_ITINERARY).` },
      { id: 'emptyflights', level: '고급', topic: T.join, tag: '프로모션', title: '예약이 하나도 없는 운항편', sit: '{S_CARRID} 운항편 중 예약이 하나도 없는 항공편을 찾아 프로모션 문자를 보내려고 해요.', why: '‘없는 것’을 찾을 때는 존재 여부를 따지는 방식이 가장 안전해요.',
        bind: (c, x) => ({ S_CARRID: x.pickN('SFLIGHT', 'CARRID', 5) }),
        sql: `SELECT F~CARRID, F~CONNID, F~FLDATE\n  FROM SFLIGHT AS F\n  WHERE F~CARRID IN @S_CARRID\n    AND NOT EXISTS ( SELECT B~BOOKID\n      FROM SBOOK AS B\n      WHERE B~CARRID = F~CARRID AND B~CONNID = F~CONNID AND B~FLDATE = F~FLDATE )\n  ORDER BY F~CARRID, F~CONNID, F~FLDATE\n  INTO TABLE @DATA(GT_EMPTY).` },
      { id: 'allcancelled', level: '고급', topic: T.join, tag: '운항 점검', title: '예약이 전부 취소된 운항편', sit: '예약이 들어왔는데 전부 취소돼서 사실상 비어 있는 운항편을 찾아 주세요. 한 건도 예약되지 않은 운항편은 제외해요. 결항 여부를 검토할 거예요.', why: '‘예약이 있다’와 ‘취소되지 않은 예약은 없다’를 동시에 만족해야 해요. 존재 여부 조건을 두 번 써야 해요.',
        sql: `SELECT F~CARRID, F~CONNID, F~FLDATE\n  FROM SFLIGHT AS F\n  WHERE EXISTS ( SELECT B~BOOKID\n      FROM SBOOK AS B\n      WHERE B~CARRID = F~CARRID AND B~CONNID = F~CONNID AND B~FLDATE = F~FLDATE )\n    AND NOT EXISTS ( SELECT B2~BOOKID\n      FROM SBOOK AS B2\n      WHERE B2~CARRID = F~CARRID AND B2~CONNID = F~CONNID AND B2~FLDATE = F~FLDATE\n        AND B2~CANCELLED = ' ' )\n  ORDER BY F~CARRID, F~CONNID, F~FLDATE\n  INTO TABLE @DATA(GT_ALLCANCEL).` }
    ],
    fi103: [
      { id: 'revcarrier', level: '중급', topic: T.agg, tag: '정산', title: '항공사·통화별 예약 금액 합계', sit: '{S_CARRID} 항공사별·통화별 예약 금액 합계가 필요해요. 월 정산 자료예요. 취소된 예약은 정산에서 빼요.', why: '통화가 다르면 합계를 섞을 수 없어서 항공사와 통화를 함께 묶어요.',
        bind: (c, x) => ({ S_CARRID: x.pickN('SBOOK', 'CARRID', 4) }),
        sql: `SELECT CARRID, FORCURKEY, SUM( FORCURAM ) AS TOTAL_AMOUNT\n  FROM SBOOK\n  WHERE CARRID IN @S_CARRID AND CANCELLED = ' '\n  GROUP BY CARRID, FORCURKEY\n  ORDER BY CARRID, FORCURKEY\n  INTO TABLE @DATA(GT_SUMMARY).` },
      { id: 'unbilled', level: '중급', topic: T.cond, tag: '청구', title: '청구서가 발행되지 않은 유효 예약', sit: '아직 청구서를 발행하지 않은 유효 예약 목록이 필요해요. 대상은 {S_CARRID} 항공사예요. 오래된 예약부터 청구할 거예요.', why: '취소되지 않았는데 청구서가 없는 예약이 매출 누락의 대표적인 원인이에요.',
        bind: (c, x) => ({ S_CARRID: x.pickN('SBOOK', 'CARRID', 5) }),
        sql: `SELECT BOOKID, CARRID, ORDER_DATE, FORCURAM\n  FROM SBOOK\n  WHERE CARRID IN @S_CARRID AND INVOICE = ' ' AND CANCELLED = ' '\n  ORDER BY ORDER_DATE, BOOKID\n  INTO TABLE @DATA(GT_UNBILLED).` },
      { id: 'period', level: '중급', topic: T.agg, tag: '기간 정산', title: '기간별 예약 건수와 현지 통화 금액', sit: '{P_FROM}부터 {P_TO}까지 예약한 건을 항공사별로 건수와 현지 통화 금액 합계로 정리해야 해요.', why: '기간 조건을 먼저 걸고 묶으면 필요한 달의 숫자만 나와요.',
        bind: (c, x) => ({ P_FROM: x.quantStr('SBOOK', 'ORDER_DATE', 0.15), P_TO: x.quantStr('SBOOK', 'ORDER_DATE', 0.85) }),
        sql: `SELECT CARRID, COUNT( * ) AS BOOK_COUNT, SUM( LOCCURAM ) AS LOCAL_AMOUNT\n  FROM SBOOK\n  WHERE ORDER_DATE BETWEEN @P_FROM AND @P_TO AND CANCELLED = ' '\n  GROUP BY CARRID\n  ORDER BY CARRID\n  INTO TABLE @DATA(GT_PERIOD).` },
      { id: 'topcarr', level: '고급', topic: T.join, tag: '매출 순위', title: '매출 상위 항공사 (이름 포함)', newOnly: true, sit: '취소를 뺀 예약 금액 합계가 {GV_MIN_AMOUNT} 이상인 항공사를 이름과 함께 큰 순서로 보고해야 해요. 이사회 자료예요.', why: '이름은 항공사 마스터에 있고 금액은 예약에 있어서 연결하고, 집계한 합계로 기준 미만을 걸러야 해요.',
        bind: (c, x) => { const rows = x.run("SELECT C~CARRNAME, SUM( B~FORCURAM ) AS S FROM SBOOK AS B INNER JOIN SCARR AS C ON C~CARRID = B~CARRID WHERE B~CANCELLED = ' ' GROUP BY C~CARRNAME INTO TABLE @T.", {}); return { GV_MIN_AMOUNT: medianOf(rows, 'S') }; },
        sql: `SELECT C~CARRNAME, SUM( B~FORCURAM ) AS TOTAL_AMOUNT\n  FROM SBOOK AS B\n  INNER JOIN SCARR AS C ON C~CARRID = B~CARRID\n  WHERE B~CANCELLED = ' '\n  GROUP BY C~CARRNAME\n  HAVING SUM( B~FORCURAM ) >= @GV_MIN_AMOUNT\n  ORDER BY TOTAL_AMOUNT DESCENDING\n  INTO TABLE @DATA(GT_TOPCARR).` },
      { id: 'fxmismatch', level: '고급', topic: T.cond, tag: '환율 점검', title: '예약 통화와 현지 통화가 다른 예약', sit: '예약 때 쓴 통화와 현지 정산 통화가 다른 예약만 따로 뽑아 환율 적용을 검증하려고 해요. 취소된 예약은 제외예요.', why: '같은 행 안의 두 열을 서로 비교하면 환율 적용 대상만 바로 걸러져요.',
        sql: `SELECT BOOKID, CARRID, FORCURAM, FORCURKEY, LOCCURAM, LOCCURKEY\n  FROM SBOOK\n  WHERE FORCURKEY <> LOCCURKEY AND CANCELLED = ' '\n  ORDER BY BOOKID\n  INTO TABLE @DATA(GT_FX).` },
      { id: 'large', level: '고급', topic: T.join, tag: '이상 거래', title: '평균보다 큰 예약 금액', sit: '유효 예약의 평균 금액보다 큰 예약만 큰 금액부터 점검하려고 해요. 평균은 항상 최신 데이터로 계산돼야 해요.', why: '기준값을 SQL 안에서 계산하면 데이터가 늘어도 코드를 고칠 필요가 없어요.',
        sql: `SELECT BOOKID, CARRID, FORCURAM\n  FROM SBOOK\n  WHERE CANCELLED = ' ' AND FORCURAM > ( SELECT AVG( FORCURAM ) FROM SBOOK WHERE CANCELLED = ' ' )\n  ORDER BY FORCURAM DESCENDING, BOOKID\n  INTO TABLE @DATA(GT_LARGE).` }
    ],
    pp104: [
      { id: 'countryroutes', level: '중급', topic: T.agg, tag: '노선 구성', title: '출발·도착 국가 조합별 노선 수', sit: '출발 국가와 도착 국가 조합별로 노선이 몇 개씩인지 알고 싶어요. 노선 포트폴리오 검토 자료예요.', why: '두 기준으로 묶으면 국가 간 연결 현황이 교차표로 나와요.',
        sql: `SELECT COUNTRYFR, COUNTRYTO, COUNT( * ) AS ROUTE_COUNT\n  FROM SPFLI\n  GROUP BY COUNTRYFR, COUNTRYTO\n  ORDER BY COUNTRYFR, COUNTRYTO\n  INTO TABLE @DATA(GT_COUNTRY).` },
      { id: 'longhaul', level: '중급', topic: T.cond, tag: '장거리 분석', title: '킬로미터 노선 중 장거리 노선', sit: '킬로미터 단위로 등록된 노선 중 거리가 {GV_MIN_DIST} 이상인 장거리 노선을 먼 순서로 보고 싶어요.', why: '거리 단위가 마일과 킬로미터로 섞여 있어서, 단위부터 맞춰 걸러야 숫자를 비교할 수 있어요.',
        bind: (c, x) => ({ GV_MIN_DIST: x.quant('SPFLI', 'DISTANCE', 0.5) }),
        sql: `SELECT CARRID, CONNID, CITYFROM, CITYTO, DISTANCE\n  FROM SPFLI\n  WHERE DISTID = 'KM' AND DISTANCE >= @GV_MIN_DIST\n  ORDER BY DISTANCE DESCENDING, CARRID, CONNID\n  INTO TABLE @DATA(GT_LONG).` },
      { id: 'carrierroutes', level: '중급', topic: T.agg, tag: '항공사 비교', title: '항공사별 노선 수와 총 거리', sit: '{S_CARRID}의 노선 수와 총 거리(킬로미터 기준)를 항공사별로 비교하려고 해요.', why: '항공사별로 묶어 건수와 합계를 한 번에 구하면 비교표가 바로 나와요.',
        bind: (c, x) => ({ S_CARRID: ['JL', 'LH', 'SQ'].filter(k => colVals('SPFLI', 'CARRID').includes(k)).slice(0, 3) }),
        sql: `SELECT CARRID, COUNT( * ) AS ROUTE_COUNT, SUM( DISTANCE ) AS TOTAL_DISTANCE\n  FROM SPFLI\n  WHERE CARRID IN @S_CARRID AND DISTID = 'KM'\n  GROUP BY CARRID\n  ORDER BY CARRID\n  INTO TABLE @DATA(GT_CARRSUM).` },
      { id: 'flightcount', level: '고급', topic: T.join, tag: '운영 점검', title: '노선별 운항 일정 수 (0건 포함)', sit: '모든 노선에 대해 날짜별 운항 일정이 몇 건 열려 있는지 세어 주세요. 일정이 하나도 없는 노선도 0으로 보여야 해요.', why: '운항 일정이 없는 노선이 목록에서 사라지면 판매 개시 누락을 놓쳐요. 오른쪽 테이블의 열을 세야 0이 나와요.',
        sql: `SELECT P~CARRID, P~CONNID, P~CITYFROM, P~CITYTO, COUNT( F~FLDATE ) AS FLIGHT_COUNT\n  FROM SPFLI AS P\n  LEFT OUTER JOIN SFLIGHT AS F ON F~CARRID = P~CARRID AND F~CONNID = P~CONNID\n  GROUP BY P~CARRID, P~CONNID, P~CITYFROM, P~CITYTO\n  ORDER BY P~CARRID, P~CONNID\n  INTO TABLE @DATA(GT_ROUTECOUNT).` },
      { id: 'noflight', level: '고급', topic: T.join, tag: '판매 누락 점검', title: '운항 일정이 열리지 않은 노선', sit: '노선은 등록했는데 운항 일정이 아직 하나도 열리지 않은 노선만 찾아 주세요. 고객이 검색해도 안 나오는 노선이에요.', why: '‘없는 것’을 찾을 때는 존재 여부를 따지는 방식이 가장 안전해요.',
        sql: `SELECT P~CARRID, P~CONNID, P~CITYFROM, P~CITYTO\n  FROM SPFLI AS P\n  WHERE NOT EXISTS ( SELECT F~CARRID\n    FROM SFLIGHT AS F\n    WHERE F~CARRID = P~CARRID AND F~CONNID = P~CONNID )\n  ORDER BY P~CARRID, P~CONNID\n  INTO TABLE @DATA(GT_NOFLIGHT).` },
      { id: 'far', level: '고급', topic: T.join, tag: '노선 개편', title: '평균보다 먼 노선', sit: '킬로미터 노선의 평균 거리보다 먼 노선만 먼 순서로 보려고 해요. 개편 우선순위를 정할 거예요.', why: '평균을 SQL 안에서 계산하면 노선이 추가돼도 기준이 자동으로 따라와요.',
        sql: `SELECT P~CARRID, P~CONNID, P~CITYFROM, P~CITYTO, P~DISTANCE\n  FROM SPFLI AS P\n  WHERE P~DISTID = 'KM' AND P~DISTANCE > ( SELECT AVG( DISTANCE ) FROM SPFLI WHERE DISTID = 'KM' )\n  ORDER BY P~DISTANCE DESCENDING, P~CARRID, P~CONNID\n  INTO TABLE @DATA(GT_FAR).` }
    ],
    bc105: [
      { id: 'bigcarr', level: '중급', topic: T.agg, tag: '데이터 점검', title: '노선이 많은 항공사만 점검', sit: '노선이 {GV_MIN_ROUTES}개 이상인 항공사만 점검 대상으로 삼으려고 해요. 대상은 {S_CARRID}예요.', why: '묶어서 센 결과로 대상을 줄일 때는 묶은 뒤에 거르는 조건을 써요.',
        bind: (c, x) => ({ S_CARRID: x.pickN('SPFLI', 'CARRID', 4), GV_MIN_ROUTES: 2 }),
        sql: `SELECT CARRID, COUNT( * ) AS ROUTE_COUNT\n  FROM SPFLI\n  WHERE CARRID IN @S_CARRID\n  GROUP BY CARRID\n  HAVING COUNT( * ) >= @GV_MIN_ROUTES\n  ORDER BY CARRID\n  INTO TABLE @DATA(GT_BIGCARR).` },
      { id: 'currgroup', level: '중급', topic: T.agg, tag: '마스터 점검', title: '통화 코드별 항공사 수', sit: '항공사 마스터의 통화 코드별 항공사 수를 확인하고 싶어요. 오타로 등록된 통화가 있는지 보려고요.', why: '값의 종류와 개수를 함께 보면 오입력을 쉽게 찾을 수 있어요.',
        sql: `SELECT CURRCODE, COUNT( * ) AS CARRIER_COUNT\n  FROM SCARR\n  GROUP BY CURRCODE\n  ORDER BY CURRCODE\n  INTO TABLE @DATA(GT_CURRCNT).` },
      { id: 'charter', level: '중급', topic: T.cond, tag: '노선 점검', title: '전세기 표시가 붙은 노선', sit: '전세기 표시가 붙은 노선만 따로 뽑아 달라는 요청이에요. 정기 노선과 섞이면 정산이 틀어져요.', why: "플래그 필드는 설정됨('X') 여부로 구분해요.",
        sql: `SELECT CARRID, CONNID, CITYFROM, CITYTO\n  FROM SPFLI\n  WHERE FLTYPE = 'X'\n  ORDER BY CARRID, CONNID\n  INTO TABLE @DATA(GT_CHARTER).` },
      { id: 'orphancarrier', level: '고급', topic: T.join, tag: '누락 점검', title: '노선이 없는 항공사', sit: '제휴 항공사 마스터는 있는데 노선이 하나도 없는 항공사를 찾는 야간 점검이에요. 계약 정리 대상이 돼요.', why: '노선이 없는 항공사를 찾으려면 모든 항공사를 남긴 채 노선 쪽 키가 비어 있는 행만 골라요.',
        sql: `SELECT C~CARRID, C~CARRNAME\n  FROM SCARR AS C\n  LEFT OUTER JOIN SPFLI AS P ON P~CARRID = C~CARRID\n  WHERE P~CARRID IS NULL\n  ORDER BY C~CARRID\n  INTO TABLE @DATA(GT_ORPHAN).` },
      { id: 'coverage', level: '고급', topic: T.join, tag: '운항 커버리지', title: '항공사별 운항 일정 수 (0건 포함)', sit: '모든 항공사의 운항 일정 수를 이름과 함께 보여 주세요. 일정이 없는 항공사는 0으로 보여야 점검 보고서가 맞아요.', why: '일정이 없는 항공사가 사라지지 않도록 왼쪽 행을 모두 남기고, 오른쪽 열을 세야 0이 나와요.',
        sql: `SELECT C~CARRID, C~CARRNAME, COUNT( F~CONNID ) AS FLIGHT_COUNT\n  FROM SCARR AS C\n  LEFT OUTER JOIN SFLIGHT AS F ON F~CARRID = C~CARRID\n  GROUP BY C~CARRID, C~CARRNAME\n  ORDER BY C~CARRID\n  INTO TABLE @DATA(GT_COVERAGE).` },
      { id: 'cancelcarr', level: '고급', topic: T.join, tag: '취소 분석', title: '취소 예약이 있는 항공사', sit: '취소된 예약이 한 건이라도 있는 항공사를 이름과 함께 알려 주세요. 취소 비율 점검을 시작할 대상이에요.', why: '예약 테이블에서 조건에 맞는 항공사 코드 목록을 먼저 구하고, 그 목록에 속하는 항공사만 마스터에서 읽어요.',
        sql: `SELECT C~CARRID, C~CARRNAME\n  FROM SCARR AS C\n  WHERE C~CARRID IN ( SELECT B~CARRID\n    FROM SBOOK AS B\n    WHERE B~CANCELLED = 'X' )\n  ORDER BY C~CARRID\n  INTO TABLE @DATA(GT_CANCELCARR).` },
      { id: 'schedule', level: '고급', topic: T.join, tag: '일정 조회', title: '항공사 노선·운항 일정 한 표', sit: '{P_CARR} 항공사의 노선(출발·도착 도시)과 운항 날짜, 운임을 한 표로 보고 싶다는 문의예요. 정보가 세 테이블에 나뉘어 있어요.', why: '항공사 → 노선 → 운항 일정 순서로 키를 따라 연결하면 한 표가 돼요.',
        bind: (c, x) => ({ P_CARR: x.pickN('SFLIGHT', 'CARRID', 1)[0] }),
        sql: `SELECT C~CARRNAME, P~CITYFROM, P~CITYTO, F~FLDATE, F~PRICE\n  FROM SCARR AS C\n  INNER JOIN SPFLI AS P ON P~CARRID = C~CARRID\n  INNER JOIN SFLIGHT AS F ON F~CARRID = P~CARRID AND F~CONNID = P~CONNID\n  WHERE C~CARRID = @P_CARR\n  ORDER BY F~FLDATE, P~CONNID\n  INTO TABLE @DATA(GT_SCHEDULE).` }
    ]
  };

  /* 비즈니스 케이스 → 문제. 채점·설명·가상 실행은 프로젝트 소스 문제와 같은 파이프라인(finalize)을 쓴다. */
  function bizProblem(c, cs, variant) {
    const sql = stmtText(cs.sql.trim()), flat = flatSql(sql);
    const x = { pickN: (t, f, n) => pickN(c, t, f, n), quant, quantStr, run: (q, b) => (window.openSqlRunner.run(q, { data: DB(), project: c.project, bindings: b || {} }).rows || []) };
    const bindings = { ...bindSource(sql, c), ...(cs.bind ? cs.bind(c, x) : {}) };
    const fill = t => String(t).replace(/\{(\w+)\}/g, (m, n) => { const v = bindings[n]; if (v === undefined) return m; const f = bindField(n); return Array.isArray(v) ? v.map(y => pretty(f, y)).join(', ') : pretty(f, v); });
    const per = c.project.persona || { dept: '업무팀', who: '담당자' };
    const story = { who: `${per.dept} · ${per.who}`, tag: cs.tag, sit: quoteFix(fixJosa(fill(cs.sit))), why: quoteFix(fixJosa(fill(cs.why))) };
    const head = flat.match(/^SELECT\s+(?:SINGLE\s+|DISTINCT\s+)?(.*?)\s+FROM\s+(\w+)/i);
    const cols = head ? splitComma(head[1]).map(it => { const m = it.match(/\s+AS\s+(\w+)$/i); return m ? m[1] : it.replace(/^\w+~/, ''); }) : [];
    const tables = uniq([...flat.matchAll(/\b(?:FROM|JOIN)\s+(\w+)/gi)].map(m => m[1].toUpperCase()));
    const schemaText = tables.filter(t => SCHEMA[t]).map(t => `${t}: ${Object.keys(SCHEMA[t].f).join(', ')}`).join(' · ');
    const checks = [K.sel, ...pieceList(sql).map(p => (/^INTO\s/i.test(p) ? K.has(p, p, p.replace(/@DATA\(\s*(\w+)\s*\)/i, '@$1')) : K.has(p, p)))];
    const spec = { name: cs.title, req: '이 업무 요청을 처리하는 SELECT 문 한 개를 작성하세요. 아래 “이 문제에서 해야 할 일”을 모두 만족해야 합니다.', table: tables.join(' + '), schemaText, cols, bindings, story, answer: sql + '.', checks, ordered: /\bORDER BY\b/i.test(sql), level: cs.level, h1: cs.hint };
    return finalize(c, spec, { topic: cs.topic, level: cs.level, kind: cs.kind || '작성' }, variant);
  }

  /* 자동완성 컨텍스트: 문제에 연결된 변수·테이블·열·별칭 (문제 문장에 드러난 이름과 프로젝트가 선언한 이름만 사용) */
  function acContext(c, spec, newAnswer, texts) {
    const src = String(c.project.source || ''), vars = new Map(), bind = spec.bindings || {};
    const sv = v => (Array.isArray(v) ? '[' + v.map(x => "'" + x + "'").join(', ') + ']' : typeof v === 'number' ? String(v) : "'" + v + "'");
    const add = (name, help) => {
      const n = String(name || '').toUpperCase().replace(/-.*$/, '');
      if (!/^[A-Z_][A-Z0-9_]*$/.test(n) || /^(DATA|FINAL|ABAP_TRUE|ABAP_FALSE)$/.test(n) || n.length < 2) return;
      const prev = vars.get(n), b = bind[n] !== undefined ? ` · 가상 값 ${sv(bind[n])}` : '';
      if (!prev || (!prev.base && help)) vars.set(n, { name: n, base: help || (prev && prev.base) || '', help: (help || (prev && prev.base) || '프로그램 변수') + b });
    };
    src.split(/\r?\n/).forEach(line => { const m = line.match(/^\s*(PARAMETERS|SELECT-OPTIONS|DATA|CONSTANTS|STATICS)\s+([A-Za-z_][\w-]*)/i); if (m) add(m[2], ({ PARAMETERS: '선택 화면 입력값(PARAMETERS)', 'SELECT-OPTIONS': '선택 범위(SELECT-OPTIONS)' })[m[1].toUpperCase()] || 'ABAP 변수(DATA)'); });
    [...src.matchAll(/@DATA\(\s*(\w+)\s*\)/gi)].forEach(m => add(m[1], 'SELECT 결과를 받는 변수'));
    add(c.rv, '결과를 받는 내부 테이블');
    Object.keys(bind).forEach(n => add(n));
    const vis = (texts || []).filter(Boolean).join(' ');
    [...vis.matchAll(/@([A-Za-z_][\w-]*)/g)].forEach(m => add(m[1]));
    [...vis.matchAll(/\b((?:P|S|GT|GS|GV|LT|LS|LV)_[A-Z0-9_]+)\b/g)].forEach(m => add(m[1]));
    const tabs = uniq([...String(spec.table || c.table).split(/\s*\+\s*/), ...(c.project.tables || []), ...[...String(newAnswer || '').matchAll(/\b(?:FROM|JOIN)\s+(\w+)/gi)].map(m => m[1])].map(t => t.toUpperCase()).filter(t => /^[A-Z][A-Z0-9_]*$/.test(t)));
    const fields = uniq([...(spec.cols || []).map(x => String(x).replace(/^\w+~/, '').replace(/\s+AS\s+\w+$/i, '')), ...(c.fields || []), ...tabs.flatMap(t => (SCHEMA[t] ? Object.keys(SCHEMA[t].f) : []))].filter(f => /^[A-Z][A-Z0-9_]*$/.test(f)));
    const aliases = uniq([...vis.matchAll(/\bAS\s+([A-Z][A-Z0-9_]*)\b/g)].map(m => m[1]));
    return { vars: [...vars.values()].slice(0, 30).map(v => ({ name: v.name, help: v.help })), tables: tabs, fields, aliases };
  }


  /* ================= 4. 공개 API ================= */
  function build(project, seed, variant = 'projection', opts) {
    const c = ctxOf(project, seed, opts && opts.syntax);
    const m = String(variant).match(/^source_(query|blank)_(\d+)$/);
    if (m) return sourceProblem(c, m[1], Number(m[2]), variant);
    const bm = String(variant).match(/^biz_(.+)$/);
    if (bm) { const cs = (BIZ_CASES[c.project.bizKey] || []).find(k => k.id === bm[1]); if (cs) return bizProblem(c, cs, variant); }
    const d = REG[variant] || REG.projection;
    return finalize(c, d.make(c), d, REG[variant] ? variant : 'projection');
  }
  function variants(project, opts) {
    const classic = !!opts && opts.syntax === 'classic', c = ctxOf(project, '00000000', classic ? 'classic' : 'new');
    // Keep the practice pool focused on answers that execute as one Open SQL SELECT.
    const ids = ORDER.filter(id => {
      try {
        if (!REG[id].ok(c)) return false;
        if (classic && NEW_ONLY.has(id)) return false;
        const spec = REG[id].make(c);
        return !!window.openSqlRunner && window.openSqlRunner.run(spec.answer, {
          data: DB(),
          project,
          bindings: spec.bindings || {}
        }).ok;
      } catch (e) { return false; }
    });
    sourceQueries(project.source).forEach((q, i) => { if (classic && NEW_ONLY_SQL.test(q)) return; ids.push('source_query_' + i); if (hideable(q).length) ids.push('source_blank_' + i); });
    (BIZ_CASES[project.bizKey] || []).forEach(cs => { if (classic && cs.newOnly) return; ids.push('biz_' + cs.id); });
    return ids;
  }
  function meta(project, variant) {
    const bm = /^biz_(.+)$/.exec(String(variant));
    if (bm) { const cs = (BIZ_CASES[project.bizKey] || []).find(k => k.id === bm[1]); if (cs) return { topic: cs.topic, level: cs.level, kind: cs.kind || '작성' }; }
    if (REG[variant]) { const d = REG[variant]; return { topic: d.topic, level: d.level, kind: d.kind }; }
    const m = /^source_(query|blank)_(\d+)$/.exec(String(variant));
    if (m) { const [topic, level] = sqlInfo(stmtText(sourceQueries(project.source)[+m[2]] || '')); return { topic, level, kind: m[1] === 'blank' ? '빈칸 채우기' : '프로젝트 코드' }; }
    return { topic: T.basic, level: '기초', kind: '작성' };
  }
  window.openSqlProjectProblem = { build, variants, meta, topics: Object.values(T), builtins: BUILTINS };
})();
