const SCHOOL_MONTH_DEFS = [
 { num: '03', name: 'Marzo', semester: 'S1' },
 { num: '04', name: 'Abril', semester: 'S1' },
 { num: '05', name: 'Mayo', semester: 'S1' },
 { num: '06', name: 'Junio', semester: 'S1' },
 { num: '07', name: 'Julio', semester: 'S1' },
 { num: '08', name: 'Agosto', semester: 'S2' },
 { num: '09', name: 'Septiembre', semester: 'S2' },
 { num: '10', name: 'Octubre', semester: 'S2' },
 { num: '11', name: 'Noviembre', semester: 'S2' },
 { num: '12', name: 'Diciembre', semester: 'S2' }
];

function getSchoolMonthsList() {
 const year = state.schoolYear || 2026;
 return SCHOOL_MONTH_DEFS.map(m => ({
 id: `${year}-${m.num}`,
 label: `${m.name} ${year}`,
 semester: m.semester
 }));
}

const DAY_NAMES_SHORT = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];

function getSchoolDaysForMonth(monthId) {
 const [yearStr, monthStr] = monthId.split('-');
 const year = parseInt(yearStr, 10);
 const month = parseInt(monthStr, 10);
 const daysInMonth = new Date(year, month, 0).getDate();
 const schoolDays = [];

 for (let d = 1; d <= daysInMonth; d++) {
 const dateObj = new Date(year, month - 1, d);
 const dow = dateObj.getDay();
 if (dow >= 1 && dow <= 5) {
 const iso = `${yearStr}-${monthStr}-${String(d).padStart(2, '0')}`;
 schoolDays.push({
 day: d,
 iso,
 label: DAY_NAMES_SHORT[dow]
 });
 }
 }
 return schoolDays;
}

function getStudentAttendanceStats(student, semesterFilter = null) {
 const cal = student.attendanceCalendar || {};
 const entries = Object.entries(cal);
 const monthsList = getSchoolMonthsList();
 let total = 0;
 let attended = 0;
 let justified = 0;

 entries.forEach(([isoDate, status]) => {
 if (!status || status === '') return;
 if (semesterFilter) {
 const monthPrefix = isoDate.slice(0, 7);
 const mObj = monthsList.find(m => m.id === monthPrefix);
 if (!mObj || mObj.semester !== semesterFilter) return;
 }
 total++;
 if (status === 'P') {
 attended++;
 } else if (status === 'J') {
 attended++;
 justified++;
 }
 });

 if (total === 0 && student.attendance && student.attendance.total > 0 && entries.length === 0) {
 total = student.attendance.total;
 attended = student.attendance.attended;
 }

 const pct = total > 0 ? Math.round((attended / total) * 100) : 100;
 return { total, attended, justified, pct };
}

function changeAttendanceMonth(monthId) {
 state.currentAttendanceMonth = monthId;
 const mObj = getSchoolMonthsList().find(m => m.id === monthId);
 if (mObj && state.currentSemester !== mObj.semester) {
 state.currentSemester = mObj.semester;
 }
 syncState();
 renderAll();
}

function toggleDayAttendance(studentId, isoDate) {
 const student = state.students.find(s => s.id === studentId);
 if (!student) return;

 pushHistorySnapshot();
 if (!student.attendanceCalendar) student.attendanceCalendar = {};

 const order = ['', 'P', 'A', 'J'];
 const current = student.attendanceCalendar[isoDate] || '';
 const next = order[(order.indexOf(current) + 1) % order.length];

 if (next === '') {
 delete student.attendanceCalendar[isoDate];
 } else {
 student.attendanceCalendar[isoDate] = next;
 }

 const stats = getStudentAttendanceStats(student, null);
 student.attendance = { total: stats.total, attended: stats.attended };

 syncState();
 renderAttendanceTable();
 generateReport();
}

function toggleColumnDayAttendance(isoDate) {
 const filtered = getFilteredStudents();
 if (filtered.length === 0) return;

 pushHistorySnapshot();
 const allPresent = filtered.every(s => s.attendanceCalendar?.[isoDate] === 'P');
 const nextStatus = allPresent ? '' : 'P';

 filtered.forEach(student => {
 if (!student.attendanceCalendar) student.attendanceCalendar = {};
 if (nextStatus === '') {
 delete student.attendanceCalendar[isoDate];
 } else {
 student.attendanceCalendar[isoDate] = nextStatus;
 }
 const stats = getStudentAttendanceStats(student, null);
 student.attendance = { total: stats.total, attended: stats.attended };
 });

 syncState();
 renderAttendanceTable();
 generateReport();
 showToast(nextStatus === 'P' ? `Todo el curso marcado Presente (${isoDate}).` : `Registro limpiado para ${isoDate}.`, 'info');
}

function markWholeMonthPresent() {
 const filtered = getFilteredStudents();
 if (filtered.length === 0) return;

 const monthId = state.currentAttendanceMonth || `${state.schoolYear || 2026}-03`;
 const schoolDays = getSchoolDaysForMonth(monthId);

 pushHistorySnapshot();
 filtered.forEach(student => {
 if (!student.attendanceCalendar) student.attendanceCalendar = {};
 schoolDays.forEach(d => {
 if (!student.attendanceCalendar[d.iso]) {
 student.attendanceCalendar[d.iso] = 'P';
 }
 });
 const stats = getStudentAttendanceStats(student, null);
 student.attendance = { total: stats.total, attended: stats.attended };
 });

 syncState();
 renderAttendanceTable();
 generateReport();
 showToast('Días hábiles vacíos del mes completados como Presente (P).', 'success');
}

function clearCurrentMonthAttendance() {
 const filtered = getFilteredStudents();
 if (filtered.length === 0) return;

 const monthId = state.currentAttendanceMonth || `${state.schoolYear || 2026}-03`;
 const mObj = getSchoolMonthsList().find(m => m.id === monthId);

 if (!confirm(`¿Limpiar toda la asistencia registrada en ${mObj ? mObj.label : monthId} para este curso?`)) return;

 pushHistorySnapshot();
 filtered.forEach(student => {
 if (!student.attendanceCalendar) return;
 Object.keys(student.attendanceCalendar).forEach(iso => {
 if (iso.startsWith(monthId)) {
 delete student.attendanceCalendar[iso];
 }
 });
 const stats = getStudentAttendanceStats(student, null);
 student.attendance = { total: stats.total, attended: stats.attended };
 });

 syncState();
 renderAttendanceTable();
 generateReport();
 showToast('Asistencia del mes limpiada.', 'info');
}

function saveAttendanceObservation(studentId, obsText) {
 const student = state.students.find(s => s.id === studentId);
 if (!student) return;

 const sem = (state.currentSemester === 'S2') ? 'S2' : 'S1';
 if (!student.attendanceObs || typeof student.attendanceObs !== 'object') {
 student.attendanceObs = { S1: '', S2: '' };
 }
 if (student.attendanceObs[sem] === obsText) return;

 pushHistorySnapshot();
 student.attendanceObs[sem] = obsText;
 syncState();
 generateReport();
 showToast('Justificativo guardado.', 'success');
}

function renderAttendanceTable() {
 const tbody = document.getElementById('attendance-list-body');
 const thead = document.getElementById('attendance-calendar-head');
 const monthSelect = document.getElementById('attendance-month-selector');
 if (!tbody || !thead) return;

 const year = state.schoolYear || 2026;
 const sem = (state.currentSemester === 'S2') ? 'S2' : 'S1';
 const schoolMonths = getSchoolMonthsList();

 if (!state.currentAttendanceMonth || !state.currentAttendanceMonth.startsWith(String(year))) {
 state.currentAttendanceMonth = sem === 'S2' ? `${year}-08` : `${year}-03`;
 }

 if (monthSelect) {
 monthSelect.innerHTML = schoolMonths.map(m =>
 `<option value="${m.id}" ${m.id === state.currentAttendanceMonth ? 'selected' : ''}>${m.label} (${m.semester === 'S1' ? '1° Sem' : '2° Sem'})</option>`
 ).join('');
 }

 const schoolDays = getSchoolDaysForMonth(state.currentAttendanceMonth);
 const filtered = getFilteredStudents();

 const daysHeaderHtml = schoolDays.map(d => `
 <th onclick="toggleColumnDayAttendance('${d.iso}')" title="Clic para marcar todo el curso el ${d.iso}" class="px-1 py-2 text-center border border-blue-800 cursor-pointer hover:bg-blue-700 transition select-none min-w-[28px]">
 <span class="block text-[9px] text-yellow-300 font-normal">${d.label}</span>
 <span class="block text-[11px] font-black">${d.day}</span>
 </th>
 `).join('');

 thead.innerHTML = `
 <tr>
 <th class="px-2 py-2.5 text-center border border-blue-800 w-9 font-bold">N°</th>
 <th class="px-3 py-2.5 text-left border border-blue-800 min-w-[175px]">Estudiante</th>
 ${daysHeaderHtml}
 <th class="px-2 py-2.5 text-center border border-blue-800 bg-blue-950 w-16 font-black">% Sem.</th>
 <th class="px-3 py-2.5 text-left border border-blue-800 min-w-[170px]">Justificativo / Obs.</th>
 </tr>
 `;

 if (filtered.length === 0) {
 tbody.innerHTML = `<tr><td colspan="${schoolDays.length + 4}" class="p-8 text-center text-gray-400">Registra alumnos en este curso para llevar el control de asistencia diaria.</td></tr>`;
 updateAttendanceSummaryCards(0, 0, 0);
 return;
 }

 let sumPct = 0;
 let okCount = 0;
 let riskCount = 0;

 tbody.innerHTML = filtered.map((student, index) => {
 const stats = getStudentAttendanceStats(student, sem);
 sumPct += stats.pct;
 if (stats.pct < 85 && stats.total > 0) riskCount++;
 else okCount++;

 const obsVal = student.attendanceObs?.[sem] || '';

 const dayCellsHtml = schoolDays.map(d => {
 const val = student.attendanceCalendar?.[d.iso] || '';
 let badgeClass = 'bg-gray-50 text-gray-300 hover:bg-gray-100';
 let label = '·';

 if (val === 'P') {
 badgeClass = 'bg-emerald-100 text-emerald-800 font-black hover:bg-emerald-200';
 label = 'P';
 } else if (val === 'A') {
 badgeClass = 'bg-red-100 text-red-700 font-black hover:bg-red-200';
 label = 'A';
 } else if (val === 'J') {
 badgeClass = 'bg-amber-100 text-amber-800 font-black hover:bg-amber-200';
 label = 'J';
 }

 return `
 <td onclick="toggleDayAttendance('${student.id}', '${d.iso}')" class="p-0.5 text-center border border-gray-200 cursor-pointer select-none">
 <div class="w-6 h-6 mx-auto rounded flex items-center justify-center text-[11px] transition ${badgeClass}">${label}</div>
 </td>
 `;
 }).join('');

 return `
 <tr class="hover:bg-blue-50/30 transition">
 <td class="px-2 py-1.5 text-center font-bold text-gray-400 border-r border-gray-100">${index + 1}</td>
 <td class="px-3 py-1.5 font-semibold text-gray-900 border-r border-gray-100 whitespace-nowrap">${escapeHtml(student.name)}</td>
 ${dayCellsHtml}
 <td class="px-2 py-1.5 text-center font-black border-l border-gray-200 ${stats.pct < 85 && stats.total > 0 ? 'text-red-600 bg-red-50/60' : 'text-emerald-700 bg-emerald-50/40'}">
 ${stats.pct}%
 </td>
 <td class="px-2 py-1 border-l border-gray-200">
 <input type="text" value="${escapeHtml(obsVal)}" onchange="saveAttendanceObservation('${student.id}', this.value)" placeholder="Licencia, certificado..." class="w-full px-2 py-1 text-xs border border-gray-200 rounded bg-white focus:ring-1 focus:ring-blue-500 focus:outline-none">
 </td>
 </tr>
 `;
 }).join('');

 const avgPct = Math.round(sumPct / filtered.length);
 updateAttendanceSummaryCards(avgPct, okCount, riskCount);
}

function updateAttendanceSummaryCards(avgPct, okCount, riskCount) {
 const avgEl = document.getElementById('att-summary-avg');
 const okEl = document.getElementById('att-summary-ok');
 const riskEl = document.getElementById('att-summary-risk');
 if (avgEl) avgEl.innerText = `${avgPct}%`;
 if (okEl) okEl.innerText = okCount;
 if (riskEl) riskEl.innerText = riskCount;
}
