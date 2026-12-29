/* DeryCode School Report Maker — web app
   Runs entirely in the browser: the workspace is saved in localStorage.
   Grading schemes follow core/grading/Grading.kt (PLE, UCE 2025, UACE). */
(function () {
  'use strict';

  var KEY = 'srm-web-v1';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var uid = function (p) { return p + '-' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3); };
  var key = function (sid, subid) { return sid + '|' + subid; };

  // ── Grading schemes ────────────────────────────────────────────────────────
  var SCHEMES = {
    PRIMARY: {
      name: 'PLE', best: 4,
      boundaries: [[90, '1', 'Distinction', 1], [80, '2', 'Distinction', 2], [70, '3', 'Credit', 3], [60, '4', 'Credit', 4], [50, '5', 'Credit', 5], [40, '6', 'Pass', 6], [30, '7', 'Pass', 7], [20, '8', 'Fail', 8], [0, '9', 'Fail', 9]],
      divisions: [[12, 'Division 1'], [17, 'Division 2'], [22, 'Division 3'], [26, 'Division 4'], [Infinity, 'Division U']]
    },
    O_LEVEL: {
      name: 'UCE', weighted: true,
      boundaries: [[80, 'A', 'Exceptional', 5], [70, 'B', 'Outstanding', 4], [60, 'C', 'Satisfactory', 3], [50, 'D', 'Basic', 2], [0, 'E', 'Elementary', 1]]
    },
    A_LEVEL: {
      name: 'UACE', best: 3,
      boundaries: [[80, 'A', 'Excellent', 6], [70, 'B', 'Very good', 5], [60, 'C', 'Good', 4], [50, 'D', 'Credit', 3], [40, 'E', 'Pass', 2], [30, 'O', 'Ordinary', 1], [0, 'F', 'Fail', 0]]
    }
  };
  var LEVEL_LABEL = { PRIMARY: 'Primary', O_LEVEL: 'O-Level', A_LEVEL: 'A-Level' };
  var COMPONENTS = { PRIMARY: ['eot'], O_LEVEL: ['bot', 'mid', 'eot'], A_LEVEL: ['bot', 'mid', 'eot'] };
  var COMP_LABEL = { bot: 'BOT', mid: 'MID', eot: 'EOT' };

  function gradeFor(level, pct) {
    var b = SCHEMES[level].boundaries;
    for (var i = 0; i < b.length; i++) {
      if (pct >= b[i][0]) return { grade: b[i][1], label: b[i][2], points: b[i][3] };
    }
    var last = b[b.length - 1];
    return { grade: last[1], label: last[2], points: last[3] };
  }
  function divisionFor(agg) {
    var d = SCHEMES.PRIMARY.divisions;
    for (var i = 0; i < d.length; i++) if (agg <= d[i][0]) return d[i][1];
    return 'Division U';
  }
  function subjectResult(level, m) {
    var comps = COMPONENTS[level];
    var present = comps.filter(function (c) { return m && typeof m[c] === 'number' && !isNaN(m[c]); });
    if (!present.length) return null;
    var pct;
    if (SCHEMES[level].weighted) {
      var ca = present.filter(function (c) { return c !== 'eot'; }).map(function (c) { return m[c]; });
      var caAvg = ca.length ? ca.reduce(function (a, b) { return a + b; }, 0) / ca.length : 0;
      var exam = present.indexOf('eot') >= 0 ? m.eot : 0;
      pct = caAvg * 0.2 + exam * 0.8;
    } else {
      pct = present.reduce(function (a, c) { return a + m[c]; }, 0) / present.length;
    }
    pct = Math.round(pct * 10) / 10;
    var g = gradeFor(level, pct);
    return { pct: pct, grade: g.grade, label: g.label, points: g.points };
  }
  function clampMark(v) {
    if (v === '' || v == null) return null;
    var n = Number(v);
    if (isNaN(n)) return null;
    return Math.max(0, Math.min(100, Math.round(n * 10) / 10));
  }

  // ── State ──────────────────────────────────────────────────────────────────
  var state = null;
  var ui = { view: 'overview', classId: '', subjectId: '', authMode: 'signin', authErr: '', authEmail: '' };

  function load() {
    try { var raw = localStorage.getItem(KEY); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }

  async function hashPw(pw, salt) {
    var data = new TextEncoder().encode(salt + '|' + pw);
    if (window.crypto && crypto.subtle) {
      var buf = await crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
    }
    var h = 0;
    for (var i = 0; i < data.length; i++) { h = (h * 31 + data[i]) >>> 0; }
    return 'fallback-' + h.toString(16);
  }

  // ── Defaults ───────────────────────────────────────────────────────────────
  var DEFAULT_SUBJECTS = {
    PRIMARY: [['Mathematics', 'MATH'], ['English', 'ENG'], ['Science', 'SCI'], ['Social Studies', 'SST']],
    O_LEVEL: [['Mathematics', 'MATH'], ['English', 'ENG'], ['Physics', 'PHY'], ['Chemistry', 'CHE'], ['Biology', 'BIO'], ['Geography', 'GEO'], ['History', 'HIST'], ['Entrepreneurship', 'ENT']],
    A_LEVEL: [['Mathematics', 'MATH'], ['Physics', 'PHY'], ['Chemistry', 'CHE'], ['Biology', 'BIO'], ['Economics', 'ECON'], ['Geography', 'GEO'], ['History', 'HIST'], ['Divinity', 'DIV'], ['Literature', 'LIT'], ['General Paper', 'GP']]
  };

  function classes() { return state.classes; }
  function classById(id) { return state.classes.find(function (c) { return c.id === id; }); }
  function subjectsFor(level) { return state.subjects.filter(function (s) { return s.level === level; }); }
  function studentsIn(classId) { return state.students.filter(function (s) { return s.classId === classId; }); }

  function classResults(classId) {
    var cls = classById(classId);
    if (!cls) return { cls: null, subs: [], rows: [] };
    var subs = subjectsFor(cls.level);
    var studs = studentsIn(classId);
    var rows = studs.map(function (st) {
      var cells = subs.map(function (sub) {
        var m = state.marks[key(st.id, sub.id)] || {};
        return { sub: sub, marks: m, r: subjectResult(cls.level, m) };
      });
      var attempted = cells.filter(function (c) { return c.r; });
      var avg = attempted.length ? Math.round(attempted.reduce(function (a, c) { return a + c.r.pct; }, 0) / attempted.length * 10) / 10 : null;
      var row = { student: st, cells: cells, avg: avg, attempted: attempted, pos: null };
      row.overall = overallFor(cls.level, row);
      return row;
    });
    var ranked = rows.filter(function (r) { return r.avg !== null; }).slice().sort(function (a, b) { return b.avg - a.avg; });
    ranked.forEach(function (r) { r.pos = ranked.findIndex(function (x) { return x.avg === r.avg; }) + 1; });
    return { cls: cls, subs: subs, rows: rows };
  }

  function overallFor(level, row) {
    var att = row.attempted;
    if (!att.length) return { text: '—', tone: 'grey' };
    if (level === 'PRIMARY') {
      if (att.length < SCHEMES.PRIMARY.best) return { text: '—', tone: 'grey' };
      var best = att.slice().sort(function (a, b) { return a.r.points - b.r.points; }).slice(0, SCHEMES.PRIMARY.best);
      var agg = best.reduce(function (a, c) { return a + c.r.points; }, 0);
      return { text: divisionFor(agg), tone: 'teal', agg: agg };
    }
    if (level === 'A_LEVEL') {
      var top = att.slice().sort(function (a, b) { return b.r.points - a.r.points; }).slice(0, SCHEMES.A_LEVEL.best);
      var pts = top.reduce(function (a, c) { return a + c.r.points; }, 0);
      return { text: pts + ' points', tone: 'gold', points: pts };
    }
    var allE = att.every(function (c) { return c.r.grade === 'E'; });
    return allE ? { text: 'Result 3', tone: 'rust' } : { text: 'Result 1', tone: 'teal' };
  }

  // ── Auth screen ────────────────────────────────────────────────────────────
  function renderAuth() {
    var body = $('#authBody');
    if (ui.authMode === 'signup') {
      body.innerHTML =
        '<h1>Create your school workspace</h1>' +
        '<p class="hint">Set up a school, add classes and students, then print report cards. Everything stays in this browser.</p>' +
        (ui.authErr ? '<div class="form-err">' + esc(ui.authErr) + '</div>' : '') +
        '<form id="signupForm">' +
        '<div class="field"><label>Your name</label><input name="name" autocomplete="name" required></div>' +
        '<div class="field"><label>Email</label><input name="email" type="email" autocomplete="email" required></div>' +
        '<div class="field"><label>Password</label><input name="password" type="password" minlength="6" autocomplete="new-password" required></div>' +
        '<div class="field-row">' +
        '<div class="field"><label>School name</label><input name="school" required></div>' +
        '<div class="field"><label>District</label><input name="district"></div>' +
        '</div>' +
        '<button class="btn" type="submit">Create workspace</button>' +
        '</form>' +
        '<p class="auth-switch">Already have a workspace? <a href="#" data-action="auth-mode" data-mode="signin">Sign in</a></p>';
    } else {
      body.innerHTML =
        '<h1>Sign in</h1>' +
        '<p class="hint">Welcome back. Enter your email and password to open your school workspace.</p>' +
        (ui.authErr ? '<div class="form-err">' + esc(ui.authErr) + '</div>' : '') +
        '<form id="signinForm">' +
        '<div class="field"><label>Email</label><input name="email" type="email" autocomplete="email" value="' + esc(ui.authEmail) + '" required></div>' +
        '<div class="field"><label>Password</label><input name="password" type="password" autocomplete="current-password" required autofocus></div>' +
        '<button class="btn" type="submit">Sign in</button>' +
        '</form>' +
        '<p class="auth-switch">New here? <a href="#" data-action="auth-mode" data-mode="signup">Create a school workspace</a></p>';
    }
  }

  function showAuth() { $('#app').hidden = true; $('#auth').hidden = false; renderAuth(); }
  function showApp() { $('#auth').hidden = true; $('#app').hidden = false; render(); }

  async function onSignup(e) {
    e.preventDefault();
    var f = e.target;
    var name = f.name.value.trim(), email = f.email.value.trim().toLowerCase(), pw = f.password.value;
    var school = f.school.value.trim(), district = f.district.value.trim();
    if (pw.length < 6) { ui.authErr = 'Password must be at least 6 characters.'; return renderAuth(); }
    var salt = Math.random().toString(36).slice(2) + Date.now().toString(36);
    var hash = await hashPw(pw, salt);
    state = {
      account: { name: name, email: email, salt: salt, hash: hash, school: school, district: district },
      term: { year: new Date().getFullYear(), term: 3 },
      classes: [], subjects: [], students: [], marks: {}, comments: {}, session: true
    };
    save();
    ui.view = 'overview'; ui.authErr = '';
    showApp();
  }

  async function onSignin(e) {
    e.preventDefault();
    var f = e.target;
    var email = f.email.value.trim().toLowerCase(), pw = f.password.value;
    ui.authEmail = email;
    var existing = load();
    if (!existing || !existing.account || existing.account.email !== email) {
      ui.authErr = 'No workspace found for that email in this browser.'; return renderAuth();
    }
    var hash = await hashPw(pw, existing.account.salt);
    if (hash !== existing.account.hash) { ui.authErr = 'Wrong password. Try again.'; return renderAuth(); }
    existing.session = true; state = existing; save();
    ui.authErr = '';
    showApp();
  }

  // ── Shell ──────────────────────────────────────────────────────────────────
  var NAV = [
    ['overview', 'Overview', '01'], ['classes', 'Classes', '02'], ['subjects', 'Subjects', '03'],
    ['students', 'Students', '04'], ['marks', 'Marks', '05'], ['results', 'Results', '06'], ['reports', 'Reports', '07']
  ];
  var TITLES = {
    overview: ['Overview', 'Your school at a glance'],
    classes: ['Classes', 'The classes and streams in your school'],
    subjects: ['Subjects', 'What each class sits, by level'],
    students: ['Students', 'The learners on your roll'],
    marks: ['Marks entry', 'Enter BOT, MID and EOT marks; everything saves as you type'],
    results: ['Results', 'Averages, positions, grades and divisions'],
    reports: ['Reports', 'Print report cards for a student or the whole class']
  };

  function render() {
    if (!state) return showAuth();
    $('#sideSchool').textContent = state.account.school;
    $('#sideTerm').innerHTML = '<b>' + esc(state.account.school) + '</b>Term ' + state.term.term + ' · ' + state.term.year;
    $('#sideNav').innerHTML = NAV.map(function (n) {
      return '<button data-action="go" data-view="' + n[0] + '" class="' + (ui.view === n[0] ? 'on' : '') + '"><span class="n">' + n[2] + '</span>' + n[1] + '</button>';
    }).join('');
    var t = TITLES[ui.view] || TITLES.overview;
    $('#pageTitle').textContent = t[0];
    $('#pageSub').textContent = t[1];
    $('#topRight').innerHTML = '<span class="chip">Term ' + state.term.term + ' · ' + state.term.year + '</span>' +
      '<span class="chip"><b>' + state.students.length + '</b> students</span>';
    var v = $('#view');
    var fn = { overview: viewOverview, classes: viewClasses, subjects: viewSubjects, students: viewStudents, marks: viewMarks, results: viewResults, reports: viewReports }[ui.view];
    v.innerHTML = fn();
  }

  // ── Overview ───────────────────────────────────────────────────────────────
  function viewOverview() {
    if (!state.classes.length) {
      return '<div class="panel"><div class="empty"><b>Welcome, ' + esc(state.account.name.split(' ')[0]) + '.</b>' +
        'Start by adding a class, or load a demo class to see how marks, results and report cards look.<br><br>' +
        '<span class="row" style="justify-content:center">' +
        '<button class="btn" data-action="go" data-view="classes">Add your first class</button>' +
        '<button class="btn gold" data-action="demo">Load a demo class</button>' +
        '</span></div></div>';
    }
    var totalMarks = 0, expected = 0;
    state.classes.forEach(function (c) {
      var subs = subjectsFor(c.level).length;
      var studs = studentsIn(c.id).length;
      expected += subs * studs * COMPONENTS[c.level].length;
      studentsIn(c.id).forEach(function (st) {
        subs && state.subjects.filter(function (s) { return s.level === c.level; }).forEach(function (sub) {
          var m = state.marks[key(st.id, sub.id)] || {};
          COMPONENTS[c.level].forEach(function (cp) { if (typeof m[cp] === 'number') totalMarks++; });
        });
      });
    });
    var pctDone = expected ? Math.round(totalMarks / expected * 100) : 0;
    var html = '<div class="stats">' +
      '<div class="stat-card"><div class="k">Students</div><div class="v">' + state.students.length + '</div><div class="s">on the roll</div></div>' +
      '<div class="stat-card"><div class="k">Classes</div><div class="v">' + state.classes.length + '</div><div class="s">' + state.subjects.length + ' subjects set up</div></div>' +
      '<div class="stat-card teal"><div class="k">Marks entered</div><div class="v">' + pctDone + '%</div><div class="s">' + totalMarks + ' of ' + expected + ' marks</div></div>' +
      '<div class="stat-card"><div class="k">Term</div><div class="v">' + state.term.term + ' · ' + state.term.year + '</div><div class="s">' + esc(state.account.school) + '</div></div>' +
      '</div>';
    html += '<div class="panel"><div class="panel-head"><div><h2>Quick actions</h2></div></div><div class="quick">' +
      '<button data-action="go" data-view="students"><b>Add students</b><span>Type names in or paste a whole list.</span></button>' +
      '<button data-action="go" data-view="marks"><b>Enter marks</b><span>BOT, MID and EOT per subject.</span></button>' +
      '<button data-action="go" data-view="reports"><b>Print report cards</b><span>One student or the whole class.</span></button>' +
      '</div></div>';
    html += '<div class="panel"><div class="panel-head"><div><h2>Classes</h2><p>Progress and average per class this term.</p></div></div>' + classSummaryTable() + '</div>';
    return html;
  }

  function classSummaryTable() {
    var rows = state.classes.map(function (c) {
      var r = classResults(c.id);
      var withAvg = r.rows.filter(function (x) { return x.avg !== null; });
      var avg = withAvg.length ? Math.round(withAvg.reduce(function (a, x) { return a + x.avg; }, 0) / withAvg.length * 10) / 10 : null;
      return '<tr><td><b>' + esc(c.name) + (c.stream ? ' ' + esc(c.stream) : '') + '</b></td>' +
        '<td><span class="pill grey">' + LEVEL_LABEL[c.level] + '</span></td>' +
        '<td class="r">' + r.rows.length + '</td>' +
        '<td class="r">' + r.subs.length + '</td>' +
        '<td class="r">' + (avg === null ? '—' : avg + '%') + '</td>' +
        '<td class="r"><button class="btn ghost sm" data-action="open-class" data-id="' + c.id + '">Open</button></td></tr>';
    }).join('');
    return '<div class="tbl-wrap"><table class="t"><thead><tr><th>Class</th><th>Level</th><th class="r">Students</th><th class="r">Subjects</th><th class="r">Average</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>';
  }

  // ── Classes ────────────────────────────────────────────────────────────────
  function viewClasses() {
    var rows = state.classes.map(function (c) {
      return '<tr><td><b>' + esc(c.name) + '</b></td><td>' + esc(c.stream || '—') + '</td><td><span class="pill grey">' + LEVEL_LABEL[c.level] + '</span></td>' +
        '<td class="r">' + studentsIn(c.id).length + '</td>' +
        '<td class="r"><button class="btn danger sm" data-action="del-class" data-id="' + c.id + '">Remove</button></td></tr>';
    }).join('');
    return '<div class="panel"><div class="panel-head"><div><h2>Add a class</h2><p>A class has one level: Primary (PLE), O-Level (UCE) or A-Level (UACE).</p></div></div>' +
      '<form id="classForm" class="row">' +
      '<input class="inp" name="name" placeholder="Class name, e.g. Senior 4" required>' +
      '<input class="inp" name="stream" placeholder="Stream, e.g. East" style="width:150px">' +
      '<select class="inp" name="level"><option value="PRIMARY">Primary (PLE)</option><option value="O_LEVEL" selected>O-Level (UCE)</option><option value="A_LEVEL">A-Level (UACE)</option></select>' +
      '<button class="btn" type="submit">Add class</button>' +
      '</form></div>' +
      '<div class="panel"><div class="panel-head"><div><h2>Your classes</h2><p>' + state.classes.length + ' class' + (state.classes.length === 1 ? '' : 'es') + '</p></div></div>' +
      (state.classes.length ? '<div class="tbl-wrap"><table class="t"><thead><tr><th>Class</th><th>Stream</th><th>Level</th><th class="r">Students</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>'
        : '<div class="empty"><b>No classes yet</b>Add the first class above.</div>') +
      '</div>';
  }

  // ── Subjects ───────────────────────────────────────────────────────────────
  function viewSubjects() {
    var html = '';
    ['PRIMARY', 'O_LEVEL', 'A_LEVEL'].forEach(function (level) {
      var subs = subjectsFor(level);
      var rows = subs.map(function (s) {
        return '<tr><td><b>' + esc(s.name) + '</b></td><td>' + esc(s.code) + '</td>' +
          '<td class="r"><button class="btn danger sm" data-action="del-subject" data-id="' + s.id + '">Remove</button></td></tr>';
      }).join('');
      html += '<div class="panel"><div class="panel-head"><div><h2>' + LEVEL_LABEL[level] + ' subjects <span class="pill grey">' + SCHEMES[level].name + '</span></h2>' +
        '<p>' + subs.length + ' subject' + (subs.length === 1 ? '' : 's') + '</p></div>' +
        '<div class="row">' +
        (subs.length ? '' : '<button class="btn gold sm" data-action="default-subjects" data-level="' + level + '">Add standard subjects</button>') +
        '</div></div>' +
        (subs.length ? '<div class="tbl-wrap"><table class="t"><thead><tr><th>Subject</th><th>Code</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>' : '<div class="empty">No subjects yet for this level.</div>') +
        '<form class="row subjForm" data-level="' + level + '" style="margin-top:14px">' +
        '<input class="inp" name="name" placeholder="Subject name" required>' +
        '<input class="inp" name="code" placeholder="Code, e.g. MATH" style="width:140px" required>' +
        '<button class="btn ghost sm" type="submit">Add subject</button></form>' +
        '</div>';
    });
    return html;
  }

  // ── Students ───────────────────────────────────────────────────────────────
  function viewStudents() {
    if (!state.classes.length) return '<div class="panel"><div class="empty"><b>Add a class first</b>Students join a class, so create one on the Classes page.</div></div>';
    if (!ui.classId || !classById(ui.classId)) ui.classId = state.classes[0].id;
    var cls = classById(ui.classId);
    var list = studentsIn(cls.id);
    var tabs = state.classes.map(function (c) {
      return '<button class="tab ' + (c.id === cls.id ? 'on' : '') + '" data-action="pick-class" data-id="' + c.id + '">' + esc(c.name) + (c.stream ? ' ' + esc(c.stream) : '') + '</button>';
    }).join('');
    var rows = list.map(function (st, i) {
      return '<tr><td class="r" style="color:var(--muted)">' + (i + 1) + '</td><td><b>' + esc(st.name) + '</b></td><td>' + esc(st.gender || '—') + '</td>' +
        '<td class="r"><button class="btn danger sm" data-action="del-student" data-id="' + st.id + '">Remove</button></td></tr>';
    }).join('');
    return '<div class="tabs">' + tabs + '</div>' +
      '<div class="panel"><div class="panel-head"><div><h2>Add students to ' + esc(cls.name) + (cls.stream ? ' ' + esc(cls.stream) : '') + '</h2><p>One at a time, or paste a list (one name per line).</p></div></div>' +
      '<form id="studentForm" class="row">' +
      '<input class="inp" name="name" placeholder="Student name" required style="min-width:220px">' +
      '<select class="inp" name="gender"><option value="">Gender</option><option>F</option><option>M</option></select>' +
      '<button class="btn" type="submit">Add student</button>' +
      '<button class="btn ghost" type="button" data-action="bulk-students">Paste a list</button>' +
      '</form></div>' +
      '<div class="panel"><div class="panel-head"><div><h2>Roll — ' + esc(cls.name) + '</h2><p>' + list.length + ' student' + (list.length === 1 ? '' : 's') + '</p></div></div>' +
      (list.length ? '<div class="tbl-wrap"><table class="t"><thead><tr><th class="r">#</th><th>Name</th><th>Gender</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>'
        : '<div class="empty"><b>No students yet</b>Add the first student above.</div>') +
      '</div>';
  }

  // ── Marks ──────────────────────────────────────────────────────────────────
  function viewMarks() {
    if (!state.classes.length) return '<div class="panel"><div class="empty"><b>Add a class first</b>Marks are entered per class and subject.</div></div>';
    if (!ui.classId || !classById(ui.classId)) ui.classId = state.classes[0].id;
    var cls = classById(ui.classId);
    var subs = subjectsFor(cls.level);
    if (!subs.length) return '<div class="panel"><div class="empty"><b>No subjects for ' + LEVEL_LABEL[cls.level] + '</b>Add them on the Subjects page.</div></div>';
    if (!ui.subjectId || !subs.some(function (s) { return s.id === ui.subjectId; })) ui.subjectId = subs[0].id;
    var sub = subs.find(function (s) { return s.id === ui.subjectId; });
    var list = studentsIn(cls.id);
    var classTabs = state.classes.map(function (c) {
      return '<button class="tab ' + (c.id === cls.id ? 'on' : '') + '" data-action="pick-class" data-id="' + c.id + '">' + esc(c.name) + (c.stream ? ' ' + esc(c.stream) : '') + '</button>';
    }).join('');
    var subTabs = subs.map(function (s) {
      return '<button class="tab ' + (s.id === sub.id ? 'on' : '') + '" data-action="pick-subject" data-id="' + s.id + '">' + esc(s.name) + '</button>';
    }).join('');
    var comps = COMPONENTS[cls.level];
    var head = '<th>Student</th>' + comps.map(function (c) { return '<th class="c">' + COMP_LABEL[c] + ' <span style="font-weight:400;text-transform:none;letter-spacing:0">/100</span></th>'; }).join('') + '<th class="r">Final</th><th class="c">Grade</th>';
    var rows = list.map(function (st) {
      var m = state.marks[key(st.id, sub.id)] || {};
      var r = subjectResult(cls.level, m);
      var cells = comps.map(function (c) {
        var v = typeof m[c] === 'number' ? m[c] : '';
        return '<td class="c"><input class="inp num" inputmode="decimal" data-mark="' + st.id + '|' + sub.id + '|' + c + '" value="' + v + '" placeholder="—"></td>';
      }).join('');
      return '<tr data-row="' + st.id + '"><td><b>' + esc(st.name) + '</b></td>' + cells +
        '<td class="r" data-final>' + (r ? r.pct + '%' : '—') + '</td>' +
        '<td class="c" data-grade>' + (r ? '<span class="pill ' + (r.points >= 3 ? 'teal' : r.points >= 1 ? 'gold' : 'rust') + '">' + esc(r.grade) + '</span>' : '—') + '</td></tr>';
    }).join('');
    return '<div class="tabs">' + classTabs + '</div>' +
      (list.length ? '<div class="panel"><div class="panel-head"><div><h2>' + esc(sub.name) + ' — ' + esc(cls.name) + (cls.stream ? ' ' + esc(cls.stream) : '') + '</h2>' +
        '<p>' + (cls.level === 'O_LEVEL' ? 'UCE: CA (BOT + MID) is 20% and EOT is 80%.' : cls.level === 'PRIMARY' ? 'PLE: end of term mark out of 100.' : 'UACE: average of the marks entered, out of 100.') + ' Marks save as you type.</p></div></div>' +
        '<div class="tbl-wrap"><table class="t"><thead><tr>' + head + '</tr></thead><tbody>' + rows + '</tbody></table></div></div>' +
        '<div class="panel"><div class="panel-head"><div><h2>Subject</h2><p>Switch subject</p></div></div><div class="tabs" style="margin:0">' + subTabs + '</div></div>'
        : '<div class="panel"><div class="empty"><b>No students in ' + esc(cls.name) + '</b>Add students on the Students page, then come back to enter marks.</div></div>' +
          '<div class="panel"><div class="panel-head"><div><h2>Subject</h2><p>Switch subject</p></div></div><div class="tabs" style="margin:0">' + subTabs + '</div></div>');
  }

  function onMarkInput(el) {
    var parts = el.dataset.mark.split('|');
    var sid = parts[0], subid = parts[1], comp = parts[2];
    var k = key(sid, subid);
    var m = state.marks[k] || {};
    var v = clampMark(el.value);
    if (v === null) delete m[comp]; else m[comp] = v;
    if (Object.keys(m).length) state.marks[k] = m; else delete state.marks[k];
    save();
    var cls = classById(state.classes.find(function (c) { return studentsIn(c.id).some(function (s) { return s.id === sid; }); }).id);
    var r = subjectResult(cls.level, m);
    var tr = el.closest('tr');
    var fin = $('[data-final]', tr), gr = $('[data-grade]', tr);
    if (fin) fin.textContent = r ? r.pct + '%' : '—';
    if (gr) gr.innerHTML = r ? '<span class="pill ' + (r.points >= 3 ? 'teal' : r.points >= 1 ? 'gold' : 'rust') + '">' + esc(r.grade) + '</span>' : '—';
  }

  // ── Results ────────────────────────────────────────────────────────────────
  function viewResults() {
    if (!state.classes.length) return '<div class="panel"><div class="empty"><b>Nothing to show yet</b>Add a class, students and marks first.</div></div>';
    if (!ui.classId || !classById(ui.classId)) ui.classId = state.classes[0].id;
    var cls = classById(ui.classId);
    var res = classResults(cls.id);
    var tabs = state.classes.map(function (c) {
      return '<button class="tab ' + (c.id === cls.id ? 'on' : '') + '" data-action="pick-class" data-id="' + c.id + '">' + esc(c.name) + (c.stream ? ' ' + esc(c.stream) : '') + '</button>';
    }).join('');
    if (!res.rows.length) return '<div class="tabs">' + tabs + '</div><div class="panel"><div class="empty"><b>No students in ' + esc(cls.name) + '</b>Add students and enter their marks.</div></div>';
    var ranked = res.rows.slice().sort(function (a, b) {
      if (a.pos === null && b.pos === null) return a.student.name.localeCompare(b.student.name);
      if (a.pos === null) return 1; if (b.pos === null) return -1;
      return a.pos - b.pos;
    });
    var subHead = res.subs.map(function (s) { return '<th class="c">' + esc(s.code) + '</th>'; }).join('');
    var rows = ranked.map(function (r) {
      var cells = r.cells.map(function (c) {
        return '<td class="c">' + (c.r ? '<b>' + esc(c.r.grade) + '</b> <span style="color:var(--muted);font-size:12px">' + c.r.pct + '</span>' : '<span style="color:var(--muted)">—</span>') + '</td>';
      }).join('');
      var tone = r.overall.tone === 'teal' ? 'teal' : r.overall.tone === 'gold' ? 'gold' : r.overall.tone === 'rust' ? 'rust' : 'grey';
      return '<tr><td class="r"><b>' + (r.pos === null ? '—' : r.pos) + '</b></td><td><b>' + esc(r.student.name) + '</b></td>' + cells +
        '<td class="r"><b>' + (r.avg === null ? '—' : r.avg + '%') + '</b></td>' +
        '<td class="c"><span class="pill ' + tone + '">' + esc(r.overall.text) + '</span></td></tr>';
    }).join('');
    var marked = res.rows.filter(function (r) { return r.avg !== null; });
    var avg = marked.length ? Math.round(marked.reduce(function (a, r) { return a + r.avg; }, 0) / marked.length * 10) / 10 : null;
    return '<div class="tabs">' + tabs + '</div>' +
      '<div class="stats" style="grid-template-columns:repeat(3,1fr)">' +
      '<div class="stat-card"><div class="k">Scheme</div><div class="v">' + SCHEMES[cls.level].name + '</div><div class="s">' + LEVEL_LABEL[cls.level] + '</div></div>' +
      '<div class="stat-card"><div class="k">Class average</div><div class="v">' + (avg === null ? '—' : avg + '%') + '</div><div class="s">' + marked.length + ' of ' + res.rows.length + ' with marks</div></div>' +
      '<div class="stat-card teal"><div class="k">Top of class</div><div class="v" style="font-size:20px">' + (marked.length ? esc(ranked[0].student.name) : '—') + '</div><div class="s">' + (marked.length ? ranked[0].avg + '%' : 'no marks yet') + '</div></div>' +
      '</div>' +
      '<div class="panel"><div class="panel-head"><div><h2>' + esc(cls.name) + (cls.stream ? ' ' + esc(cls.stream) : '') + ' — results</h2><p>Grades and percentages per subject, with position in class.</p></div>' +
      '<button class="btn ghost sm" data-action="go" data-view="reports">Print reports</button></div>' +
      '<div class="tbl-wrap"><table class="t"><thead><tr><th class="r">Pos</th><th>Student</th>' + subHead + '<th class="r">Average</th><th class="c">Result</th></tr></thead><tbody>' + rows + '</tbody></table></div></div>';
  }

  // ── Reports ────────────────────────────────────────────────────────────────
  function viewReports() {
    if (!state.classes.length) return '<div class="panel"><div class="empty"><b>Nothing to print yet</b>Add a class, students and marks first.</div></div>';
    if (!ui.classId || !classById(ui.classId)) ui.classId = state.classes[0].id;
    var cls = classById(ui.classId);
    var res = classResults(cls.id);
    var tabs = state.classes.map(function (c) {
      return '<button class="tab ' + (c.id === cls.id ? 'on' : '') + '" data-action="pick-class" data-id="' + c.id + '">' + esc(c.name) + (c.stream ? ' ' + esc(c.stream) : '') + '</button>';
    }).join('');
    if (!res.rows.length) return '<div class="tabs">' + tabs + '</div><div class="panel"><div class="empty"><b>No students in ' + esc(cls.name) + '</b>Add students and marks first.</div></div>';
    var rows = res.rows.map(function (r) {
      return '<tr><td><b>' + esc(r.student.name) + '</b></td><td class="r">' + (r.pos === null ? '—' : r.pos) + '</td><td class="r">' + (r.avg === null ? '—' : r.avg + '%') + '</td>' +
        '<td class="c">' + esc(r.overall.text) + '</td>' +
        '<td class="r"><button class="btn sm" data-action="report" data-id="' + r.student.id + '">Report card</button></td></tr>';
    }).join('');
    return '<div class="tabs">' + tabs + '</div>' +
      '<div class="panel"><div class="panel-head"><div><h2>' + esc(cls.name) + (cls.stream ? ' ' + esc(cls.stream) : '') + ' — report cards</h2><p>Open a report card to add comments and print it, or print the whole class.</p></div>' +
      '<button class="btn gold" data-action="report-all">Print all ' + res.rows.length + '</button></div>' +
      '<div class="tbl-wrap"><table class="t"><thead><tr><th>Student</th><th class="r">Position</th><th class="r">Average</th><th class="c">Result</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div></div>';
  }

  function reportCardHtml(row, cls) {
    var level = cls.level;
    var comps = COMPONENTS[level];
    var school = state.account.school, district = state.account.district;
    var head = '<tr><th>Subject</th>' + comps.map(function (c) { return '<th class="c">' + COMP_LABEL[c] + '</th>'; }).join('') +
      '<th class="c">Final</th><th class="c">Grade</th><th>Remark</th></tr>';
    var body = row.cells.map(function (c) {
      var marks = comps.map(function (cp) {
        return '<td class="c">' + (typeof c.marks[cp] === 'number' ? c.marks[cp] : '—') + '</td>';
      }).join('');
      return '<tr><td>' + esc(c.sub.name) + '</td>' + marks +
        '<td class="c"><b>' + (c.r ? c.r.pct + '%' : '—') + '</b></td>' +
        '<td class="c"><b>' + (c.r ? esc(c.r.grade) : '—') + '</b></td>' +
        '<td>' + (c.r ? esc(c.r.label) : '—') + '</td></tr>';
    }).join('');
    var comment = (state.comments && state.comments[row.student.id]) || {};
    var ov = row.overall;
    var summary = '<div class="summary">' +
      '<div><b>Average</b><span>' + (row.avg === null ? '—' : row.avg + '%') + '</span></div>' +
      '<div><b>Position</b><span>' + (row.pos === null ? '—' : row.pos + ' of ' + classResults(cls.id).rows.filter(function (x) { return x.avg !== null; }).length) + '</span></div>' +
      '<div><b>' + (level === 'PRIMARY' ? 'Aggregate' : level === 'A_LEVEL' ? 'Points' : 'Result') + '</b><span>' +
      (level === 'PRIMARY' ? (ov.agg != null ? ov.agg : '—') : level === 'A_LEVEL' ? (ov.points != null ? ov.points : '—') : esc(ov.text)) + '</span></div>' +
      '<div><b>' + (level === 'PRIMARY' ? 'Division' : level === 'A_LEVEL' ? 'Result' : 'Scheme') + '</b><span>' +
      (level === 'PRIMARY' ? esc(ov.text) : level === 'A_LEVEL' ? esc(ov.text) : 'UCE') + '</span></div>' +
      '</div>';
    var comm = '<div class="sign" style="grid-template-columns:1fr; gap:10px">' +
      '<div style="border-top:none; padding-top:0"><b style="font-family:Arial,sans-serif;font-size:10px;letter-spacing:.8px;text-transform:uppercase;color:#6d7d75">Class teacher\'s comment</b>' +
      '<p style="margin:4px 0 0; font-size:13px; color:#18352e">' + (comment.teacher ? esc(comment.teacher) : '&nbsp;') + '</p></div>' +
      '<div style="border-top:none; padding-top:0"><b style="font-family:Arial,sans-serif;font-size:10px;letter-spacing:.8px;text-transform:uppercase;color:#6d7d75">Head teacher\'s comment</b>' +
      '<p style="margin:4px 0 0; font-size:13px; color:#18352e">' + (comment.head ? esc(comment.head) : '&nbsp;') + '</p></div>' +
      '</div>';
    return '<div class="rcard">' +
      '<div class="rhead"><div><h2>' + esc(school) + '</h2><p>' + esc(district || '') + '</p></div>' +
      '<div class="term">TERM ' + state.term.term + ' · ' + state.term.year + '<br>' + SCHEMES[level].name + ' report card</div></div>' +
      '<div class="who">' +
      '<div><b>Student</b>' + esc(row.student.name) + '</div>' +
      '<div><b>Class</b>' + esc(cls.name + (cls.stream ? ' ' + cls.stream : '')) + '</div>' +
      '<div><b>Position</b>' + (row.pos === null ? '—' : row.pos) + '</div>' +
      '</div>' +
      '<table><thead>' + head + '</thead><tbody>' + body + '</tbody></table>' +
      summary + comm +
      '<div class="sign"><div>Class teacher signature</div><div>Head teacher signature</div></div>' +
      '<div class="foot">Generated with DeryCode School Report Maker</div>' +
      '</div>';
  }

  function printStudents(studentIds) {
    var cls = classById(ui.classId);
    var res = classResults(cls.id);
    var rows = res.rows.filter(function (r) { return studentIds.indexOf(r.student.id) >= 0; });
    rows.sort(function (a, b) { return (a.pos || 999) - (b.pos || 999); });
    $('#print').innerHTML = rows.map(function (r) { return reportCardHtml(r, cls); }).join('');
    window.print();
  }

  // ── Modal ──────────────────────────────────────────────────────────────────
  function openModal(html) { $('#modalBox').innerHTML = html; $('#modal').hidden = false; }
  function closeModal() { $('#modal').hidden = true; $('#modalBox').innerHTML = ''; }

  function openReportModal(studentId) {
    var st = state.students.find(function (s) { return s.id === studentId; });
    var c = (state.comments && state.comments[studentId]) || {};
    openModal('<h2>' + esc(st.name) + '</h2><p class="hint">Add comments if you like, then print.</p>' +
      '<div class="field"><label>Class teacher\'s comment</label><textarea class="inp" id="mTeacher" rows="3">' + esc(c.teacher || '') + '</textarea></div>' +
      '<div class="field"><label>Head teacher\'s comment</label><textarea class="inp" id="mHead" rows="3">' + esc(c.head || '') + '</textarea></div>' +
      '<div class="row"><button class="btn" data-action="print-one" data-id="' + studentId + '">Print report card</button>' +
      '<button class="btn ghost" data-action="close-modal">Cancel</button></div>');
  }

  // ── Demo data ──────────────────────────────────────────────────────────────
  function loadDemo() {
    if (!state.subjects.some(function (s) { return s.level === 'O_LEVEL'; })) addDefaultSubjects('O_LEVEL');
    var cls = { id: uid('cls'), name: 'Senior 4', stream: 'East', level: 'O_LEVEL' };
    state.classes.push(cls);
    var subs = subjectsFor('O_LEVEL');
    var names = ['Aine Mary', 'Atuhaire Grace', 'Byamukama Peter', 'Katusabe Sarah', 'Mugisha Daniel', 'Nabasa Ruth', 'Ochieng David', 'Tumusiime Joel'];
    var seedMarks = {
      'Aine Mary': [88, 92, 95, 84, 90, 86, 82, 88],
      'Atuhaire Grace': [76, 80, 72, 68, 74, 78, 70, 72],
      'Byamukama Peter': [64, 58, 60, 55, 62, 66, 59, 61],
      'Katusabe Sarah': [92, 88, 85, 90, 94, 87, 89, 91],
      'Mugisha Daniel': [55, 49, 52, 48, 58, 54, 50, 53],
      'Nabasa Ruth': [81, 78, 84, 79, 77, 83, 80, 79],
      'Ochieng David': [68, 72, 65, 70, 66, 69, 71, 67],
      'Tumusiime Joel': [45, 52, 41, 47, 49, 44, 50, 46]
    };
    names.forEach(function (nm, i) {
      var st = { id: uid('st'), name: nm, classId: cls.id, gender: i % 2 ? 'F' : 'M' };
      state.students.push(st);
      subs.forEach(function (sub, j) {
        var base = seedMarks[nm][j % seedMarks[nm].length];
        var m = { bot: Math.max(0, base - 6), mid: Math.max(0, base - 2), eot: Math.min(100, base + 1) };
        state.marks[key(st.id, sub.id)] = m;
      });
    });
    save();
  }

  function addDefaultSubjects(level) {
    DEFAULT_SUBJECTS[level].forEach(function (pair) {
      if (!state.subjects.some(function (s) { return s.level === level && s.code === pair[1]; })) {
        state.subjects.push({ id: uid('sub'), name: pair[0], code: pair[1], level: level });
      }
    });
    save();
  }

  // ── Events ─────────────────────────────────────────────────────────────────
  document.addEventListener('submit', function (e) {
    var f = e.target;
    if (f.id === 'signupForm') return onSignup(e);
    if (f.id === 'signinForm') return onSignin(e);
    if (f.id === 'classForm') {
      e.preventDefault();
      var name = f.name.value.trim(), stream = f.stream.value.trim(), level = f.level.value;
      if (!name) return;
      state.classes.push({ id: uid('cls'), name: name, stream: stream, level: level });
      save(); render(); return;
    }
    if (f.id === 'studentForm') {
      e.preventDefault();
      var nm = f.name.value.trim(); if (!nm) return;
      state.students.push({ id: uid('st'), name: nm, classId: ui.classId, gender: f.gender.value });
      save(); render(); return;
    }
    if (f.classList.contains('subjForm')) {
      e.preventDefault();
      var sname = f.name.value.trim(), scode = f.code.value.trim().toUpperCase();
      if (!sname || !scode) return;
      state.subjects.push({ id: uid('sub'), name: sname, code: scode, level: f.dataset.level });
      save(); render(); return;
    }
  });

  document.addEventListener('input', function (e) {
    if (e.target.matches('[data-mark]')) onMarkInput(e.target);
  });

  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-action]');
    if (!el) { if (e.target.id === 'modal') closeModal(); return; }
    var a = el.dataset.action;
    if (a === 'auth-mode') { e.preventDefault(); ui.authMode = el.dataset.mode; ui.authErr = ''; renderAuth(); return; }
    if (a === 'go') { ui.view = el.dataset.view; render(); window.scrollTo(0, 0); return; }
    if (a === 'signout') { state.session = false; save(); state = null; ui.authMode = 'signin'; ui.authErr = ''; showAuth(); return; }
    if (a === 'pick-class') { ui.classId = el.dataset.id; ui.subjectId = ''; render(); return; }
    if (a === 'pick-subject') { ui.subjectId = el.dataset.id; render(); return; }
    if (a === 'open-class') { ui.classId = el.dataset.id; ui.subjectId = ''; ui.view = 'results'; render(); window.scrollTo(0, 0); return; }
    if (a === 'del-class') {
      if (!confirm('Remove this class and its students? Marks for the class will be removed too.')) return;
      var cid = el.dataset.id;
      state.students.filter(function (s) { return s.classId === cid; }).forEach(function (s) {
        Object.keys(state.marks).forEach(function (k) { if (k.indexOf(s.id + '|') === 0) delete state.marks[k]; });
        delete state.comments[s.id];
      });
      state.students = state.students.filter(function (s) { return s.classId !== cid; });
      state.classes = state.classes.filter(function (c) { return c.id !== cid; });
      save(); render(); return;
    }
    if (a === 'del-subject') {
      if (!confirm('Remove this subject? Marks entered for it will be removed.')) return;
      var sid = el.dataset.id;
      Object.keys(state.marks).forEach(function (k) { if (k.split('|')[1] === sid) delete state.marks[k]; });
      state.subjects = state.subjects.filter(function (s) { return s.id !== sid; });
      save(); render(); return;
    }
    if (a === 'del-student') {
      if (!confirm('Remove this student?')) return;
      var id = el.dataset.id;
      Object.keys(state.marks).forEach(function (k) { if (k.indexOf(id + '|') === 0) delete state.marks[k]; });
      delete state.comments[id];
      state.students = state.students.filter(function (s) { return s.id !== id; });
      save(); render(); return;
    }
    if (a === 'default-subjects') { addDefaultSubjects(el.dataset.level); render(); return; }
    if (a === 'demo') { loadDemo(); render(); return; }
    if (a === 'bulk-students') {
      openModal('<h2>Paste a list of students</h2><p class="hint">One name per line. They all join ' + esc(classById(ui.classId).name) + '.</p>' +
        '<div class="field"><textarea class="inp" id="bulkNames" rows="8" placeholder="Aine Mary&#10;Byamukama Peter"></textarea></div>' +
        '<div class="row"><button class="btn" data-action="bulk-add">Add students</button><button class="btn ghost" data-action="close-modal">Cancel</button></div>');
      return;
    }
    if (a === 'bulk-add') {
      var txt = ($('#bulkNames') || {}).value || '';
      var added = 0;
      txt.split(/\r?\n/).forEach(function (line) {
        var nm = line.replace(/^\s*\d+[\.\)]\s*/, '').trim();
        if (nm) { state.students.push({ id: uid('st'), name: nm, classId: ui.classId, gender: '' }); added++; }
      });
      save(); closeModal(); render(); return;
    }
    if (a === 'close-modal') { closeModal(); return; }
    if (a === 'report') { openReportModal(el.dataset.id); return; }
    if (a === 'print-one') {
      var sid = el.dataset.id;
      var t = $('#mTeacher'), h = $('#mHead');
      state.comments[sid] = { teacher: t ? t.value.trim() : '', head: h ? h.value.trim() : '' };
      save(); closeModal();
      setTimeout(function () { printStudents([sid]); }, 30);
      return;
    }
    if (a === 'report-all') {
      var cls = classById(ui.classId);
      var ids = studentsIn(cls.id).map(function (s) { return s.id; });
      if (!ids.length) return;
      printStudents(ids);
      return;
    }
  });

  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeModal(); });

  // ── Boot ───────────────────────────────────────────────────────────────────
  state = load();
  if (state && state.session && state.account) {
    ui.authMode = 'signin';
    showApp();
  } else {
    ui.authMode = state && state.account ? 'signin' : 'signup';
    showAuth();
  }
})();
