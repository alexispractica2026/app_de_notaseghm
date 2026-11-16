const SCHOOL_MONTHS = [
 { id: '2026-03', name: 'Marzo 2026', year: 2026, month: 2, sem: 'S1' },
 { id: '2026-04', name: 'Abril 2026', year: 2026, month: 3, sem: 'S1' },
 { id: '2026-05', name: 'Mayo 2026', year: 2026, month: 4, sem: 'S1' },
 { id: '2026-06', name: 'Junio 2026', year: 2026, month: 5, sem: 'S1' },
 { id: '2026-07', name: 'Julio 2026', year: 2026, month: 6, sem: 'S1' },
 { id: '2026-08', name: 'Agosto 2026', year: 2026, month: 7, sem: 'S2' },
 { id: '2026-09', name: 'Septiembre 2026', year: 2026, month: 8, sem: 'S2' },
 { id: '2026-10', name: 'Octubre 2026', year: 2026, month: 9, sem: 'S2' },
 { id: '2026-11', name: 'Noviembre 2026', year: 2026, month: 10, sem: 'S2' },
 { id: '2026-12', name: 'Diciembre 2026', year: 2026, month: 11, sem: 'S2' }
];

const DAY_NAMES_SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

function getSchoolDaysForMonth(monthId) {
 const mObj = SCHOOL_MONTHS.find(m => m.id === monthId) || SCHOOL_MONTHS[0];
 const days = [];
 const date = new Date(mObj.year, mObj.month, 1);
 while (date.getMonth() === mObj.month) {
 const dow = date.getDay();
 if (dow >= 1 && dow <= 5) { // Lunes a Viernes
 const dd = String(date.getDate()).padStart(2, '0');
 const iso = `${mObj.id}-${dd}`;
 days.push({
 iso,
 dayNum: dd,
 dayName: DAY_NAMES_SHORT[dow]
 });
 }
 date.setDate(date.getDate() + 1);
 }
 return days;
}

function getStudentAttendanceStats(student, sem = null) {
 const records = student.attendanceCalendar || {};
 let totalDays = 0;
 let presentDays = 0;
 let justifiedDays = 0;

 Object.entries(records).forEach(([dateIso, status]) => {
 if (!status || status === '-') return;
 const monthPrefix = dateIso.substring(0, 7);
 const mObj = SCHOOL_MONTHS.find(m => m.id === monthPrefix);
 if (sem && mObj && mObj.sem !== sem) return;

 if (status === 'P') {
 totalDays++;
 presentDays++;
 } else if (status === 'A') {
 totalDays++;
 } else if (status === 'J') {
 totalDays++;
 justifiedDays++;
 }
 });

 // Si aún no hay marcas en el calendario, usar respaldo numérico si existía
 if (totalDays === 0 && student.attendance) {
 const fallback = sem ? (student.attendance[sem] || student.attendance) : student.attendance;
 if (fallback && fallback.total > 0) {
 totalDays = fallback.total;
 presentDays = fallback.attended !== undefined ? fallback.attended : fallback.total;
 }
 }

 const pct = totalDays > 0 ? Math.round((presentDays / totalDays) * 100) : 100;
 return { total: totalDays, attended: presentDays, justified: justifiedDays, pct };
}

function changeAttendanceMonth(monthId) {
 state.currentAttendanceMonth = monthId;
 const mObj = SCHOOL_MONTHS.find(m => m.id === monthId);
 if (mObj && mObj.sem !== state.currentSemester) {
 state.currentSemester = mObj.sem;
 }
 syncState();
 renderAll();
}

function cycleAttendanceCell(studentId, dateIso) {
 const student = state.students.find(s => s.id === studentId);
 if (!student) return;
 if (!student.attendanceCalendar) student.attendanceCalendar = {};

 pushHistorySnapshot();
 const order = ['', 'P', 'A', 'J'];
 const current = student.attendanceCalendar[dateIso] || '';
 const next = order[(order.indexOf(current) + 1) % order.length];

 if (next === '') {
 delete student.attendanceCalendar[dateIso];
 } else {
 student.attendanceCalendar[dateIso] = next;
 }

 syncState();
 renderAttendanceTable();
}

function updateStudentAttendanceObs(studentId, obsText) {
 const student = state.students.find(s => s.id === studentId);
 if (!student) return;
 const sem = state.currentSemester || 'S1';
 if (!student.attendanceObs || typeof student.attendanceObs !== 'object') {
 student.attendanceObs = { S1: '', S2: '' };
 }
 student.attendanceObs[sem] = obsText.trim();
 syncState();
}

function toggleColumnAttendance(dateIso) {
 const filtered = getFilteredStudents();
 if (filtered.length === 0) return;

 pushHistorySnapshot();
 const allPresent = filtered.every(s => s.attendanceCalendar?.[dateIso] === 'P');

 filtered.forEach(s => {
 if (!s.attendanceCalendar) s.attendanceCalendar = {};
 if (allPresent) {
 delete s.attendanceCalendar[dateIso];
 } else {
 s.attendanceCalendar[dateIso] = 'P';
 }
 });

 syncState();
 renderAttendanceTable();
 showToast(allPresent ? `Día ${dateIso.slice(8)} desmarcado.` : `Todo el curso marcado Presente (${dateIso.slice(8)}).`, 'success');
}

function markWholeMonthPresent() {
 const filtered = getFilteredStudents();
 if (filtered.length === 0) {
 showToast('No hay alumnos registrados en este curso.', 'error');
 return;
 }
 const monthId = state.currentAttendanceMonth || '2026-03';
 const days = getSchoolDaysForMonth(monthId);

 pushHistorySnapshot();
 filtered.forEach(s => {
 if (!s.attendanceCalendar) s.attendanceCalendar = {};
 days.forEach(d => {
 if (!s.attendanceCalendar[d.iso]) {
 s.attendanceCalendar[d.iso] = 'P';
 }
 });
 });

 syncState();
 renderAttendanceTable();
 showToast('Días hábiles del mes completados como Presente (P).', 'success');
}

function clearCurrentMonthAttendance() {
 const filtered = getFilteredStudents();
 if (filtered.length === 0) return;
 const monthId = state.currentAttendanceMonth || '2026-03';
 const mObj = SCHOOL_MONTHS.find(m => m.id === monthId);
 if (!confirm(`¿Limpiar todas las marcas de asistencia de ${mObj?.name || monthId} para este curso?`)) return;

 const days = getSchoolDaysForMonth(monthId);
 pushHistorySnapshot();
 filtered.forEach(s => {
 if (s.attendanceCalendar) {
 days.forEach(d => delete s.attendanceCalendar[d.iso]);
 }
 });

 syncState();
 renderAttendanceTable();
 showToast('Asistencia del mes limpiada.', 'info');
}

function renderAttendanceTable() {
 const headEl = document.getElementById('attendance-calendar-head');
 const bodyEl = document.getElementById('attendance-list-body');
 const monthSelector = document.getElementById('attendance-month-selector');
 const semSelector = document.getElementById('attendance-semester-selector');
 if (!headEl || !bodyEl) return;

 const sem = state.currentSemester || 'S1';
 if (semSelector) semSelector.value = sem;

 if (!state.currentAttendanceMonth) {
 state.currentAttendanceMonth = sem === 'S2' ? '2026-08' : '2026-03';
 }

 if (monthSelector) {
 if (monthSelector.options.length === 0) {
 monthSelector.innerHTML = SCHOOL_MONTHS.map(m =>
 `<option value="${m.id}">${m.name} (${m.sem === 'S1' ? '1° Sem.' : '2° Sem.'})</option>`
 ).join('');
 }
 monthSelector.value = state.currentAttendanceMonth;
 }

 const days = getSchoolDaysForMonth(state.currentAttendanceMonth);
 const filtered = getFilteredStudents();

 headEl.innerHTML = `
 <tr>
 <th class="px-2 py-2.5 text-center border border-blue-800 w-9 sticky left-0 bg-blue-900 z-10">N°</th>
 <th class="px-3 py-2.5 text-left border border-blue-800 min-w-[170px] sticky left-9 bg-blue-900 z-10">Estudiante</th>
 ${days.map(d => `
 <th class="p-1 text-center border border-blue-800 min-w-[34px]">
 <button onclick="toggleColumnAttendance('${d.iso}')" class="w-full hover:bg-blue-700 rounded py-0.5 transition flex flex-col items-center leading-tight" title="Clic para marcar/desmarcar todo el curso el ${d.dayName} ${d.dayNum}">
 <span class="text-[9px] text-yellow-300 font-normal">${d.dayName}</span>
 <span class="text-[11px] font-extrabold">${d.dayNum}</span>
 </button>
 </th>
 `).join('')}
 <th class="px-2 py-2.5 text-center border border-blue-800 bg-blue-950 min-w-[54px]" title="Días Presente en el Mes">Mes</th>
 <th class="px-2 py-2.5 text-center border border-blue-800 bg-blue-950 min-w-[62px]" title="Porcentaje Acumulado del Semestre">% Sem.</th>
 <th class="px-3 py-2.5 text-left border border-blue-800 bg-blue-950 min-w-[165px]">Justificativo / Obs.</th>
 </tr>
 `;

 const avgBadge = document.getElementById('att-summary-avg');
 const riskBadge = document.getElementById('att-summary-risk');
 const okBadge = document.getElementById('att-summary-ok');

 if (filtered.length === 0) {
 if (avgBadge) avgBadge.innerText = '100%';
 if (riskBadge) riskBadge.innerText = '0';
 if (okBadge) okBadge.innerText = '0';
 bodyEl.innerHTML = `
 <tr>
 <td colspan="${days.length + 5}" class="px-4 py-10 text-center text-gray-400">
 No hay alumnos registrados en este curso. Agrega estudiantes en "Ingreso de Alumnos".
 </td>
 </tr>
 `;
 return;
 }

 let sumPct = 0;
 let riskCount = 0;
 let okCount = 0;

 bodyEl.innerHTML = filtered.map((student, idx) => {
 const cal = student.attendanceCalendar || {};
 if (!student.attendanceObs || typeof student.attendanceObs !== 'object') {
 student.attendanceObs = { S1: '', S2: '' };
 }
 let monthPresent = 0;
 let monthActive = 0;

 const dayCellsHtml = days.map(d => {
 const val = cal[d.iso] || '';
 if (val === 'P') { monthPresent++; monthActive++; }
 else if (val === 'A' || val === 'J') { monthActive++; }

 let btnStyle = 'bg-gray-50 text-gray-300 border-gray-200 hover:border-blue-400';
 let label = '·';
 if (val === 'P') {
 btnStyle = 'bg-emerald-100 text-emerald-800 border-emerald-300 font-black';
 label = 'P';
 } else if (val === 'A') {
 btnStyle = 'bg-red-100 text-red-700 border-red-300 font-black';
 label = 'A';
 } else if (val === 'J') {
 btnStyle = 'bg-amber-100 text-amber-800 border-amber-300 font-black';
 label = 'J';
 }

 return `
 <td class="p-0.5 border border-gray-200 text-center">
 <button onclick="cycleAttendanceCell('${student.id}', '${d.iso}')" class="w-7 h-7 rounded border text-xs transition ${btnStyle}" title="${escapeHtml(student.name)} - ${d.dayName} ${d.dayNum}">
 ${label}
 </button>
 </td>
 `;
 }).join('');

 const semStats = getStudentAttendanceStats(student, sem);
 sumPct += semStats.pct;
 if (semStats.pct < 85) riskCount++;
 else okCount++;

 const obsVal = student.attendanceObs[sem] || '';

 return `
 <tr class="hover:bg-slate-50 transition">
 <td class="px-2 py-2 text-center border border-gray-200 text-xs font-bold text-gray-400 sticky left-0 bg-white">${idx + 1}</td>
 <td class="px-3 py-2 border border-gray-200 text-xs font-bold text-gray-800 truncate max-w-[170px] sticky left-9 bg-white" title="${escapeHtml(student.name)}">
 ${escapeHtml(student.name)}
 </td>
 ${dayCellsHtml}
 <td class="px-2 py-2 border border-gray-200 bg-slate-50 text-center text-xs font-bold text-gray-700">
 ${monthPresent}/${monthActive}
 </td>
 <td class="px-2 py-2 border border-gray-200 bg-blue-50 text-center text-xs font-black ${semStats.pct < 85 ? 'text-red-600' : 'text-emerald-700'}">
 ${semStats.pct}%
 </td>
 <td class="p-1.5 border border-gray-200">
 <input 
 type="text" 
 value="${escapeHtml(obsVal)}" 
 onchange="updateStudentAttendanceObs('${student.id}', this.value)"
 placeholder="Ej: Licencia médica..."
 class="w-full px-2 py-1 border border-gray-200 rounded text-xs text-gray-700 focus:ring-2 focus:ring-blue-500 focus:outline-none bg-gray-50 focus:bg-white"
 >
 </td>
 </tr>
 `;
 }).join('');

 if (avgBadge) avgBadge.innerText = `${Math.round(sumPct / filtered.length)}%`;
 if (riskBadge) riskBadge.innerText = riskCount;
 if (okBadge) okBadge.innerText = okCount;
}
