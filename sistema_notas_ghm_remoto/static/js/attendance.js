const SCHOOL_MONTH_NAMES = [
    { num: '03', label: 'Marzo', sem: 'S1' },
    { num: '04', label: 'Abril', sem: 'S1' },
    { num: '05', label: 'Mayo', sem: 'S1' },
    { num: '06', label: 'Junio', sem: 'S1' },
    { num: '07', label: 'Julio', sem: 'S1' },
    { num: '08', label: 'Agosto', sem: 'S2' },
    { num: '09', label: 'Septiembre', sem: 'S2' },
    { num: '10', label: 'Octubre', sem: 'S2' },
    { num: '11', label: 'Noviembre', sem: 'S2' },
    { num: '12', label: 'Diciembre', sem: 'S2' }
];

function getSchoolMonthsForYear(year) {
    const y = year || state.schoolYear || 2026;
    return SCHOOL_MONTH_NAMES.map(m => ({
        value: `${y}-${m.num}`,
        label: `${m.label} ${y}`,
        sem: m.sem
    }));
}

function changeAttendanceMonth(monthVal) {
    state.currentAttendanceMonth = monthVal;
    const months = getSchoolMonthsForYear();
    const found = months.find(m => m.value === monthVal);
    if (found && state.currentSemester !== found.sem && state.currentSemester !== 'ANUAL') {
        state.currentSemester = found.sem;
    }
    syncState();
    renderAttendanceTable();
}

function getWorkingDaysInMonth(yearMonth) {
    const [yStr, mStr] = yearMonth.split('-');
    const year = parseInt(yStr, 10);
    const month = parseInt(mStr, 10);
    const daysInMonth = new Date(year, month, 0).getDate();
    const dayNames = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
    const result = [];

    for (let d = 1; d <= daysInMonth; d++) {
        const dateObj = new Date(year, month - 1, d);
        const dow = dateObj.getDay();
        if (dow !== 0 && dow !== 6) {
            const iso = `${yStr}-${mStr}-${String(d).padStart(2, '0')}`;
            result.push({ day: d, label: dayNames[dow], iso });
        }
    }
    return result;
}

function getStudentSemesterAttendanceStats(student, semester) {
    const year = state.schoolYear || 2026;
    const sem = semester === 'S2' ? 'S2' : 'S1';
    const cal = student.attendanceCalendar || {};
    let total = 0;
    let present = 0;

    Object.entries(cal).forEach(([dateKey, status]) => {
        if (!dateKey.startsWith(`${year}-`)) return;
        const mNum = parseInt(dateKey.split('-')[1], 10);
        const belongsToSem = (sem === 'S1') ? (mNum >= 3 && mNum <= 7) : (mNum >= 8 && mNum <= 12);
        if (!belongsToSem) return;

        if (status === 'P' || status === 'J') {
            total++;
            present++;
        } else if (status === 'A') {
            total++;
        }
    });

    if (total === 0) {
        return { total: 0, attended: 0, pct: 100 };
    }
    return {
        total,
        attended: present,
        pct: Math.round((present / total) * 100)
    };
}

function getStudentAnnualAttendanceStats(student) {
    const s1 = getStudentSemesterAttendanceStats(student, 'S1');
    const s2 = getStudentSemesterAttendanceStats(student, 'S2');
    const total = s1.total + s2.total;
    const attended = s1.attended + s2.attended;
    return {
        total,
        attended,
        pct: total === 0 ? 100 : Math.round((attended / total) * 100)
    };
}

function renderAttendanceTable() {
    const headEl = document.getElementById('attendance-calendar-head');
    const bodyEl = document.getElementById('attendance-list-body');
    const monthSel = document.getElementById('attendance-month-selector');
    if (!headEl || !bodyEl) return;

    const year = state.schoolYear || 2026;
    const sem = (state.currentSemester === 'S2') ? 'S2' : 'S1';
    const months = getSchoolMonthsForYear(year);

    if (monthSel) {
        monthSel.innerHTML = months.map(m => `<option value="${m.value}">${m.label} (${m.sem === 'S1' ? '1° Sem' : '2° Sem'})</option>`).join('');
        if (!state.currentAttendanceMonth || !state.currentAttendanceMonth.startsWith(`${year}-`)) {
            state.currentAttendanceMonth = sem === 'S2' ? `${year}-08` : `${year}-03`;
        }
        monthSel.value = state.currentAttendanceMonth;
    }

    const activeMonth = state.currentAttendanceMonth || `${year}-03`;
    const workingDays = getWorkingDaysInMonth(activeMonth);
    const filtered = getFilteredStudents();

    let sumPct = 0;
    let okCount = 0;
    let riskCount = 0;

    filtered.forEach(st => {
        const stats = getStudentSemesterAttendanceStats(st, sem);
        sumPct += stats.pct;
        if (stats.pct >= 85) okCount++;
        else riskCount++;
    });

    const avgEl = document.getElementById('att-summary-avg');
    const okEl = document.getElementById('att-summary-ok');
    const riskEl = document.getElementById('att-summary-risk');
    if (avgEl) avgEl.textContent = filtered.length ? `${Math.round(sumPct / filtered.length)}%` : '100%';
    if (okEl) okEl.textContent = okCount;
    if (riskEl) riskEl.textContent = riskCount;

    const daysHeaderHtml = workingDays.map(d => `
        <th onclick="toggleColumnAttendance('${d.iso}')" title="Clic para marcar a todo el curso en ${d.iso}" class="px-1 py-2 text-center border border-blue-800 cursor-pointer hover:bg-blue-700 transition min-w-[28px]">
            <div class="text-[9px] text-yellow-300 font-normal">${d.label}</div>
            <div class="text-xs font-bold">${d.day}</div>
        </th>
    `).join('');

    headEl.innerHTML = `
        <tr>
            <th class="px-2 py-2.5 text-center border border-blue-800 w-10">N°</th>
            <th class="px-3 py-2.5 text-left border border-blue-800 min-w-[190px]">Estudiante</th>
            ${daysHeaderHtml}
            <th class="px-2 py-2.5 text-center border border-blue-800 bg-blue-950 w-16">% SEM</th>
            <th class="px-3 py-2.5 text-left border border-blue-800 min-w-[160px]">Observación / Justificativo</th>
        </tr>
    `;

    if (filtered.length === 0) {
        bodyEl.innerHTML = `<tr><td colspan="${workingDays.length + 4}" class="p-8 text-center text-gray-400">No hay estudiantes registrados en este curso.</td></tr>`;
        return;
    }

    bodyEl.innerHTML = filtered.map((st, idx) => {
        if (!st.attendanceCalendar) st.attendanceCalendar = {};
        if (!st.attendanceObs) st.attendanceObs = { S1: '', S2: '' };

        const stats = getStudentSemesterAttendanceStats(st, sem);
        const pctColor = stats.pct < 85 ? 'text-red-600 bg-red-50' : 'text-emerald-700 bg-emerald-50/60';

        const cells = workingDays.map(d => {
            const val = st.attendanceCalendar[d.iso] || '';
            let badgeClass = 'bg-gray-50 text-gray-400 hover:bg-gray-100';
            let text = '·';

            if (val === 'P') {
                badgeClass = 'bg-emerald-100 text-emerald-800 font-black';
                text = 'P';
            } else if (val === 'A') {
                badgeClass = 'bg-red-100 text-red-700 font-black';
                text = 'A';
            } else if (val === 'J') {
                badgeClass = 'bg-amber-100 text-amber-800 font-black';
                text = 'J';
            }

            return `
                <td onclick="cycleAttendanceCell('${st.id}', '${d.iso}')" class="p-1 text-center border border-gray-200 cursor-pointer select-none ${badgeClass}">
                    ${text}
                </td>
            `;
        }).join('');

        return `
            <tr class="hover:bg-blue-50/20">
                <td class="px-2 py-2 text-center font-bold text-gray-400 border border-gray-200">${idx + 1}</td>
                <td class="px-3 py-2 font-semibold text-gray-900 border border-gray-200 whitespace-nowrap">${escapeHtml(st.name)}</td>
                ${cells}
                <td class="px-2 py-2 text-center font-black border border-gray-200 ${pctColor}">${stats.pct}%</td>
                <td class="p-1 border border-gray-200">
                    <input type="text" value="${escapeHtml(st.attendanceObs[sem] || '')}" onchange="saveAttendanceObs('${st.id}', this.value)" placeholder="Ej: Licencia médica..." class="w-full px-2 py-1 text-xs border border-transparent hover:border-gray-300 focus:border-blue-500 rounded focus:outline-none">
                </td>
            </tr>
        `;
    }).join('');
}

function cycleAttendanceCell(studentId, dateIso) {
    const st = state.students.find(s => s.id === studentId);
    if (!st) return;
    if (!st.attendanceCalendar) st.attendanceCalendar = {};

    const order = ['', 'P', 'A', 'J'];
    const curr = st.attendanceCalendar[dateIso] || '';
    const next = order[(order.indexOf(curr) + 1) % order.length];

    pushHistorySnapshot();
    if (next === '') delete st.attendanceCalendar[dateIso];
    else st.attendanceCalendar[dateIso] = next;

    syncState();
    renderAttendanceTable();
}

function toggleColumnAttendance(dateIso) {
    const filtered = getFilteredStudents();
    if (filtered.length === 0) return;

    const allPresent = filtered.every(st => st.attendanceCalendar?.[dateIso] === 'P');
    pushHistorySnapshot();

    filtered.forEach(st => {
        if (!st.attendanceCalendar) st.attendanceCalendar = {};
        if (allPresent) delete st.attendanceCalendar[dateIso];
        else st.attendanceCalendar[dateIso] = 'P';
    });

    syncState();
    renderAttendanceTable();
}

function markWholeMonthPresent() {
    const filtered = getFilteredStudents();
    if (filtered.length === 0) return;
    const activeMonth = state.currentAttendanceMonth || `${state.schoolYear || 2026}-03`;
    const workingDays = getWorkingDaysInMonth(activeMonth);

    pushHistorySnapshot();
    filtered.forEach(st => {
        if (!st.attendanceCalendar) st.attendanceCalendar = {};
        workingDays.forEach(d => {
            if (!st.attendanceCalendar[d.iso]) {
                st.attendanceCalendar[d.iso] = 'P';
            }
        });
    });

    syncState();
    renderAttendanceTable();
    showToast('Días sin marcar completados como Presente (P).', 'success');
}

function clearCurrentMonthAttendance() {
    const filtered = getFilteredStudents();
    if (filtered.length === 0) return;
    if (!confirm('¿Limpiar toda la asistencia registrada en este mes?')) return;

    const activeMonth = state.currentAttendanceMonth || `${state.schoolYear || 2026}-03`;
    const workingDays = getWorkingDaysInMonth(activeMonth);

    pushHistorySnapshot();
    filtered.forEach(st => {
        if (!st.attendanceCalendar) return;
        workingDays.forEach(d => {
            delete st.attendanceCalendar[d.iso];
        });
    });

    syncState();
    renderAttendanceTable();
    showToast('Asistencia del mes limpiada.', 'info');
}

function saveAttendanceObs(studentId, text) {
    const st = state.students.find(s => s.id === studentId);
    if (!st) return;
    const sem = (state.currentSemester === 'S2') ? 'S2' : 'S1';
    if (!st.attendanceObs) st.attendanceObs = { S1: '', S2: '' };
    st.attendanceObs[sem] = text.trim();
    syncState();
}
